"""Engine: equipment graph, zones (groups) with shared equipment, remote controls."""

from __future__ import annotations

import asyncio
import contextlib
from collections.abc import Callable
from copy import deepcopy
from functools import partial
import logging
import time
from typing import Any

from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.helpers.storage import Store
from homeassistant.helpers.trigger import (
    async_initialize_triggers,
    async_validate_trigger_config,
)

from . import graph, netcontrol
from .dmx import DmxEngine, parse_channels
from .i18n import tr, translator
from .const import (
    ALL_ZONES,
    DOMAIN,
    EVENT_SEQUENCER,
    OFF_STATES,
    REMOTE_DEBOUNCE,
    SERVICE_TIMEOUT,
    SIGNAL_ZONE_ADDED,
    SIGNAL_ZONE_REMOVED,
    STORAGE_KEY_CONFIG,
    STORAGE_KEY_STATE,
    STORAGE_KEY_V1,
    STORAGE_VERSION,
)

_LOGGER = logging.getLogger(__name__)

ENTITY_STATE_ACTIONS = {"turn_on", "light", "wol"}
VERIFY_SECONDS = 10
VERIFY_WOL_SECONDS = 180
HEALTH_DELAY = 10  # equipment offline/off this long while its group is on = error
HEALTH_STARTUP_DELAY = 20  # after HA start, give integrations time before checking
HEALTH_RECOVER = 1  # equipment back on: clear the error after this long
LED_CONFIRM_SECONDS = 10
LED_MODE_VALUES = {"off": 0, "on": 1, "slow": 2, "fast": 3}  # number-entity LEDs

EMPTY_CONFIG: dict[str, Any] = {"nodes": [], "edges": [], "zones": [], "remotes": []}


def zone_leds(zone: dict[str, Any] | None) -> list[str]:
    """All status-LED entities of a group (old configs have a single 'led')."""
    if not zone:
        return []
    leds = zone.get("leds")
    if leds is None:
        leds = [zone["led"]] if zone.get("led") else []
    return [e for e in leds if e]


def migrate_zone_leds(zones: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    for z in zones:
        z = dict(z)
        z["leds"] = zone_leds(z)
        z.pop("led", None)
        out.append(z)
    return out


def migrate_remotes(remotes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Old format: one trigger per remote. New: remote = target + list of buttons."""
    out = []
    for r in remotes:
        if "buttons" in r:
            out.append(r)
            continue
        button = {
            "id": f"{r['id']}_b",
            "kind": r.get("kind") or "event",
            "trigger": r.get("trigger"),
            "event_type": r.get("event_type"),
            "action": r.get("action") or "toggle",
        }
        out.append({
            "id": r["id"],
            "name": r.get("name") or "",
            "enabled": r.get("enabled", True),
            "target": r.get("target") or ALL_ZONES,
            "buttons": [button] if r.get("trigger") else [],
        })
    return out


class SequenceAborted(Exception):
    """A wait condition timed out with on_timeout = abort."""


class SequencerManager:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY_CONFIG)
        self._state_store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY_STATE)
        self.config: dict[str, Any] = deepcopy(EMPTY_CONFIG)

        self.zones_active: set[str] = set()
        self.tracked: dict[str, bool] = {}  # node id -> on (for non entity-based nodes)
        self.transient: dict[str, str] = {}  # node id -> "starting" | "stopping"
        self.ops: dict[str, dict[str, Any]] = {}  # zone id / ALL -> run status
        self.reports = None  # ReportHub, set at setup
        self.safety = None  # Safety (safe mode + backups), set at setup
        self.safe_mode = False
        # Live health of running groups: equipment that should be on but is offline/off.
        self.health: dict[str, list[str]] = {}
        self._health_unsub: Callable[[], None] | None = None
        self._health_timers: dict[str, Any] = {}
        self._health_fixed: set[tuple[str, str]] = set()  # (group, equipment) switched on again once
        self.remote_status: dict[str, dict[str, Any]] = {}

        self._lock = asyncio.Lock()
        self._tasks: dict[str, asyncio.Task] = {}
        self._listeners: list[Callable[[str], None]] = []
        self._remote_unsubs: list[Callable[[], None]] = []
        self._remote_last: dict[str, float] = {}
        self._started = False
        self.dmx = DmxEngine(hass)
        self._led_tasks: dict[str, asyncio.Task] = {}  # led entity -> blink/hold task
        self.led_modes: dict[str, str] = {}  # zone id -> slow | fast | on | off
        self._led_until: dict[str, float | None] = {}  # zone id -> when a steady LED turns off (None = stays on)
        self._led_ts: dict[str, int] = {}  # zone id -> order of its latest LED command
        self._led_seq = 0
        self._led_timers: dict[str, Any] = {}  # zone id -> cancel confirmation timer
        self._led_shown: dict[str, str] = {}  # led entity -> mode currently shown
        self._light_timers: dict[str, Any] = {}  # zone id -> cancel "back to white" timer
        self._light_phase: dict[str, str] = {}  # zone id -> busy | ok | fail | off

    # ================================================================ storage
    async def async_load(self, safe_mode: bool = False) -> None:
        if safe_mode:
            await self._async_load_safe()
            return
        data = await self._store.async_load()
        if data is None:
            old = await Store(self.hass, STORAGE_VERSION, STORAGE_KEY_V1).async_load()
            if old and old.get("sequences"):
                data = graph.migrate_v1(old)
                await self._store.async_save(data)
                _LOGGER.info("Migrated %d sequences to the new group model", len(old["sequences"]))
        self.config = {**deepcopy(EMPTY_CONFIG), **(data or {})}
        self.config["remotes"] = migrate_remotes(self.config.get("remotes", []))
        self.config["zones"] = migrate_zone_leds(self.config.get("zones", []))
        self._update_watch()

        state = await self._state_store.async_load() or {}
        zone_ids = {z["id"] for z in self.config["zones"]}
        node_ids = {n["id"] for n in self.config["nodes"]}
        self.zones_active = set(state.get("zones_active", [])) & zone_ids
        self.tracked = {k: bool(v) for k, v in state.get("tracked", {}).items() if k in node_ids}

    async def _async_load_safe(self) -> None:
        """Safe mode: start with empty settings. The user's settings are not even read
        into the engine (they might be what crashes) – only copied to a backup."""
        self.safe_mode = True
        self.config = deepcopy(EMPTY_CONFIG)
        self._update_watch()
        if self.safety is not None and not self.safety.boot.get("safe_backup"):
            try:
                raw = await self._store.async_load()
            except Exception as err:  # noqa: BLE001
                raw = None
                _LOGGER.error("Could not read the settings in safe mode: %s", err)
            if raw:
                await self.safety.async_store_safe_backup(raw, tr(self.hass, "Inställningarna som Sequencer inte kunde starta med"))
            info = self.safety.info() or {}
            if self.reports is not None:
                report = self.reports.create(
                    tr(self.hass, "Säkert läge: Sequencer kunde inte starta {n} gånger i rad med dina inställningar", n=info.get("attempts") or "?"),
                    source="safe",
                )
                self.safety.boot["safe_report"] = report["id"]
                await self.safety.async_save_boot()
        _LOGGER.warning("Sequencer started in SAFE MODE with empty settings")

    @callback
    def _save_state(self) -> None:
        self._state_store.async_delay_save(
            lambda: {"zones_active": sorted(self.zones_active), "tracked": self.tracked}, 1
        )

    async def async_set_config(self, cfg: dict[str, Any], note: str | None = None) -> dict[str, Any]:
        if self.safety is not None and not self.safe_mode:
            self.safety.add_backup(deepcopy(self.config), note or tr(self.hass, "Före ändring"))
        old_zones = {z["id"] for z in self.config["zones"]}
        old_leds = {z["id"]: set(zone_leds(z)) for z in self.config["zones"]}
        self.config = cfg
        await self._store.async_save(cfg)
        self._j("config", "Configuration saved")
        self._update_watch()

        zone_ids = {z["id"] for z in cfg["zones"]}
        node_ids = {n["id"] for n in cfg["nodes"]}
        self.zones_active &= zone_ids
        self.tracked = {k: v for k, v in self.tracked.items() if k in node_ids}
        for zid in old_zones - zone_ids:
            await self._cancel(zid)
            self.ops.pop(zid, None)
            async_dispatcher_send(self.hass, SIGNAL_ZONE_REMOVED, zid)
        for zid in zone_ids - old_zones:
            async_dispatcher_send(self.hass, SIGNAL_ZONE_ADDED, zid)
        self._save_state()
        self._reconcile_leds(old_leds)
        if self._started:
            self._health_watch(recheck=True)

        if self._started:
            await self.async_setup_remotes()
        self._notify("config")
        self._notify("state")
        return cfg

    # ============================================================== listeners
    @callback
    def async_add_listener(self, listener: Callable[[str], None]) -> Callable[[], None]:
        self._listeners.append(listener)

        @callback
        def _remove() -> None:
            with contextlib.suppress(ValueError):
                self._listeners.remove(listener)

        return _remove

    @callback
    def _notify(self, kind: str = "state") -> None:
        for listener in list(self._listeners):
            try:
                listener(kind)
            except Exception:  # noqa: BLE001
                _LOGGER.exception("Error in sequencer listener")

    def _update_watch(self) -> None:
        """Tell the report hub which log lines from other integrations concern our setup:
        lines from the integrations our entities belong to, or mentioning our entities/hosts."""
        if self.reports is None:
            return
        words: set[str] = set()
        loggers: set[str] = set()
        try:
            from homeassistant.helpers import entity_registry as er

            reg = er.async_get(self.hass)
        except Exception:  # noqa: BLE001
            reg = None
        def collect(spec: dict[str, Any] | None) -> None:
            for k in ("host", "mac", "service"):
                if (spec or {}).get(k):
                    words.add(str(spec[k]))
        for n in self.config.get("nodes", []):
            for e in n.get("entities", []):
                words.add(e)
                ent = reg.async_get(e) if reg else None
                if ent and ent.platform:
                    loggers.update({f"homeassistant.components.{ent.platform}", f"custom_components.{ent.platform}"})
            collect(n.get("on")); collect(n.get("off"))
        for z in self.config.get("zones", []):
            words.update(zone_leds(z))
        for r in self.config.get("remotes", []):
            for b in r.get("buttons", []):
                t = b.get("trigger") or {}
                ids = t.get("entity_id")
                for e in ids if isinstance(ids, list) else [ids]:
                    if e:
                        words.add(e)
                if t.get("domain"):
                    loggers.update({f"homeassistant.components.{t['domain']}", f"custom_components.{t['domain']}"})
        loggers.discard("homeassistant.components.homeassistant")
        self.reports.watch(loggers, words)

    @callback
    def _j(self, kind: str, msg: str, **extra: Any) -> None:
        """Add an entry to the debug journal (see reports.py)."""
        if self.reports is not None:
            self.reports.add(kind, msg, **extra)

    def debug_state(self) -> dict[str, Any]:
        """State + configuration for a debug report – passwords and similar are removed."""
        def redact(obj: Any) -> Any:
            if isinstance(obj, dict):
                return {k: ("***" if any(w in k.lower() for w in ("pass", "secret", "token", "key")) and v else redact(v)) for k, v in obj.items()}
            if isinstance(obj, list):
                return [redact(v) for v in obj]
            return obj
        nodes = graph.node_map(self.config)
        entities = {e: (st.state if (st := self.hass.states.get(e)) else None)
                    for n in nodes.values() for e in n.get("entities", [])}
        safe_cfg = redact(deepcopy(self.config))
        return {
            "setup_text": self._setup_text(safe_cfg),
            "snapshot": deepcopy(self.snapshot()),
            "entity_states": entities,
            "started": self._started,
            "running_tasks": [k for k, t in self._tasks.items() if not t.done()],
            "config": safe_cfg,
        }

    def _setup_text(self, cfg: dict[str, Any]) -> str:
        """The whole setup as readable text, for debug reports."""
        t = partial(tr, self.hass)
        nodes = graph.node_map(cfg)
        name = lambda nid: (nodes.get(nid) or {}).get("name") or nid  # noqa: E731
        zname = lambda zid: next((z["name"] for z in cfg["zones"] if z["id"] == zid), t("Alla grupper") if zid == ALL_ZONES else zid)  # noqa: E731

        def spec(sp: dict[str, Any] | None) -> str:
            sp = dict(sp or {})
            act = sp.pop("action", "-")
            rest = ", ".join(f"{k}={v}" for k, v in sp.items() if v not in (None, "", [], {}))
            return f"{act}" + (f" ({rest})" if rest else "")

        def wait(w: Any) -> str:
            return f" · {t('vänta')}: {w}" if w else ""

        def step(s: dict[str, Any]) -> str:
            if graph.is_moment(s):
                ents = ", ".join(s.get("entities") or [])
                return f"[{t('moment')}] {s.get('name') or ''} {spec(s.get('spec'))}{(' → ' + ents) if ents else ''}" + (
                    f" · {s['delay']} s" if s.get("delay") else "") + wait(s.get("wait"))
            return name(s.get("node")) + (f" ({t('stängs alltid av')})" if s.get("force") else "")

        out: list[str] = []
        out.append(f"{t('UTRUSTNING')} ({len(cfg['nodes'])})")
        for nid in graph.order(cfg):
            n = nodes[nid]
            ents = ", ".join(f"{e} [{(st.state if (st := self.hass.states.get(e)) else '?')}]" for e in n.get("entities", [])) or "-"
            out.append(f"- {n.get('name') or nid}  ({t('prioritet')}: {n.get('rank') or 'normal'})")
            out.append(f"    {t('entiteter')}: {ents}")
            out.append(f"    {t('på')}: {spec(n.get('on'))} · {t('fördröjning')} {n.get('delay_on', 0)} s{wait(n.get('wait_on'))}"
                       + (f" · {t('kontroll')} {n['verify_on']} s" if n.get("verify_on") is not None else ""))
            out.append(f"    {t('av')}: {spec(n.get('off'))} · {t('fördröjning')} {n.get('delay_off', 0)} s{wait(n.get('wait_off'))}")
        out.append("")
        out.append(f"{t('PILAR')} ({len(cfg.get('edges', []))}) – {t('före vid start, efter vid avstängning')}")
        for e in cfg.get("edges", []):
            out.append(f"- {name(e['from'])} → {name(e['to'])}")
        for standalone in (False, True):
            zones = [z for z in cfg["zones"] if bool(z.get("standalone")) == standalone]
            out.append("")
            out.append(f"{t('EGNA SEKVENSER') if standalone else t('GRUPPER')} ({len(zones)})")
            for z in zones:
                zid = z["id"]
                state = t("igång") if zid in self.zones_active else t("av")
                kind = t("anpassad för hand") if z.get("custom") else t("automatisk")
                out.append(f"- {z['name']}  [{state}] · {t('sekvens')}: {kind}")
                if not standalone:
                    chosen = [name(n) for n in z.get("nodes", [])]
                    auto = [name(n) for n in graph.zone_needs(cfg, zid) if n not in z.get("nodes", [])]
                    out.append(f"    {t('vald utrustning')}: {', '.join(chosen) or '-'}" + (f" · {t('automatiskt')}: {', '.join(auto)}" if auto else ""))
                leds = ", ".join(zone_leds(z))
                if leds:
                    after = z.get("led_after_stop") or "direct"
                    out.append(f"    LED: {leds} · {t('efter avstängning')}: {after}" + (f" ({z.get('led_confirm_seconds', LED_CONFIRM_SECONDS)} s)" if after != "direct" else ""))
                out.append(f"    {t('start')}: " + " → ".join(step(s) for s in graph.start_steps(cfg, zid)))
                out.append(f"    {t('stopp')}: " + " → ".join(step(s) for s in graph.stop_steps(cfg, zid, [])))
        remotes = cfg.get("remotes", [])
        out.append("")
        out.append(f"{t('FJÄRRKONTROLLER')} ({len(remotes)})")
        for r in remotes:
            out.append(f"- {r.get('name') or r['id']} → {zname(r.get('target'))}" + ("" if r.get("enabled", True) else f" ({t('avstängd')})"))
            for b in r.get("buttons", []):
                trig = b.get("trigger") or {}
                desc = ", ".join(f"{k}={v}" for k, v in trig.items() if k not in ("platform", "trigger") and v not in (None, "", {}))
                st = self.remote_status.get(b["id"]) or {}
                out.append(f"    {b.get('action')}: {trig.get('platform') or trig.get('trigger') or '?'} {desc}"
                           + (f" · event_type={b['event_type']}" if b.get("event_type") else "")
                           + (f" · {t('fel')}: {st['error']}" if st.get("error") else ""))
        return "\n".join(out)

    def _zone_switches(self) -> dict[str, str]:
        """zone id -> the entity_id its switch actually got in HA (the user may have renamed it)."""
        try:
            from homeassistant.helpers import entity_registry as er

            reg = er.async_get(self.hass)
        except Exception:  # noqa: BLE001
            return {}
        out = {}
        for z in self.config.get("zones", []):
            if eid := reg.async_get_entity_id("switch", DOMAIN, f"{DOMAIN}_{z['id']}"):
                out[z["id"]] = eid
        return out

    def snapshot(self) -> dict[str, Any]:
        return {
            "zones_active": sorted(self.zones_active),
            "tracked": self.tracked,
            "transient": self.transient,
            "ops": self.ops,
            "remotes": self.remote_status,
            "leds": self.led_modes,
            "health": self.health,
            "switches": self._zone_switches(),
        }

    @callback
    def _set_op(self, key: str, **changes: Any) -> None:
        self.ops.setdefault(key, {"op": None, "node": None, "wait_until": None, "waiting": None, "errors": []})
        self.ops[key].update(changes)
        self._notify()

    # ================================================================ helpers
    def zone(self, zone_id: str) -> dict[str, Any] | None:
        return next((z for z in self.config["zones"] if z["id"] == zone_id), None)

    def _is_off(self, entity_id: str) -> bool:
        st = self.hass.states.get(entity_id)
        return st is None or st.state in OFF_STATES

    def _maybe_on(self, entity_id: str) -> bool:
        st = self.hass.states.get(entity_id)
        return st is not None and st.state not in ("off", "standby")

    @staticmethod
    def _entity_based(node: dict[str, Any]) -> bool:
        """Running state is read from the entities (switches, lights, a ping sensor for WoL …)."""
        return bool(node.get("entities")) and (node.get("on") or {}).get("action", "turn_on") in ENTITY_STATE_ACTIONS

    def _needs_on(self, node: dict[str, Any]) -> bool:
        if (node.get("on") or {}).get("action", "turn_on") == "none":
            return False
        if self._entity_based(node):
            return any(self._is_off(e) for e in node["entities"])
        return not self.tracked.get(node["id"], False)

    def _needs_off(self, node: dict[str, Any]) -> bool:
        if (node.get("off") or {}).get("action", "turn_off") == "none":
            return False
        if self._entity_based(node):
            # Offline/unknown counts as "maybe on": sending off does no harm.
            return any(self._maybe_on(e) for e in node["entities"])
        return self.tracked.get(node["id"], False)

    # ============================================================== execution
    async def _cancel(self, key: str) -> None:
        task = self._tasks.pop(key, None)
        if task and not task.done() and task is not asyncio.current_task():
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task

    async def async_zone(self, zone_id: str, action: str) -> None:
        """start | stop | toggle a zone. Returns immediately; the run happens in the background."""
        if zone_id == ALL_ZONES:
            await self.async_all(action)
            return
        if self.zone(zone_id) is None:
            raise KeyError(zone_id)
        if action == "toggle":
            action = "stop" if zone_id in self.zones_active else "start"

        await self._cancel(zone_id)
        starting = action == "start"
        self._j("action", f"{(self.zone(zone_id) or {}).get('name', zone_id)}: {'start' if starting else 'stop'}", zone=zone_id)
        if starting:
            self.zones_active.add(zone_id)
        else:
            self.zones_active.discard(zone_id)
        self._save_state()
        self._set_op(zone_id, op="starting" if starting else "stopping", node=None, wait_until=None, waiting=None, errors=[])
        self.health.pop(zone_id, None)
        self._health_fixed = {x for x in self._health_fixed if x[0] != zone_id}
        self._led([zone_id], "slow")
        self._status_light(zone_id, "busy")
        self._health_watch()
        self._tasks[zone_id] = self.hass.async_create_background_task(
            self._async_run(zone_id, starting), f"sequencer_{zone_id}_{action}"
        )

    async def async_all(self, action: str) -> None:
        if action == "toggle":
            action = "stop" if self.zones_active else "start"
        if action == "start":
            for z in self.config["zones"]:
                await self.async_zone(z["id"], "start")
            return
        for key in list(self._tasks):
            await self._cancel(key)
        self._j("action", "All off")
        self.zones_active.clear()
        self._save_state()
        for z in self.config["zones"]:
            self.ops.pop(z["id"], None)
        self.health.clear()
        self._health_fixed.clear()
        self._health_watch()
        self._set_op(ALL_ZONES, op="stopping", node=None, wait_until=None, waiting=None, errors=[])
        self._led([z["id"] for z in self.config["zones"]], "slow")
        for z in self.config["zones"]:
            self._status_light(z["id"], "busy", only_if_on=True)
        self._tasks[ALL_ZONES] = self.hass.async_create_background_task(
            self._async_run(ALL_ZONES, False), "sequencer_all_off"
        )

    async def _async_run(self, key: str, starting: bool) -> None:
        zone = self.zone(key)
        name = zone["name"] if zone else tr(self.hass, "Alla")
        errors: list[str] = []
        completed = False
        verifies: list[asyncio.Task] = []
        try:
            async with self._lock:
                if starting:
                    seq = graph.start_steps(self.config, key)
                else:
                    seq = graph.stop_steps(self.config, None if key == ALL_ZONES else key, self.zones_active)
                self.hass.bus.async_fire(
                    EVENT_SEQUENCER,
                    {"zone_id": key, "name": name, "action": "start" if starting else "stop", "type": "started"},
                )
                errors = await self._run_nodes(key, seq, starting, verifies)
            if verifies:
                # Start checks run outside the lock, so other groups are not held up.
                # The result (and the LED) waits until we know for sure.
                self._set_op(key, node=None, wait_until=None, waiting=tr(self.hass, "bekräftelse att allt startat"))
                for res in await asyncio.gather(*verifies):
                    if res:
                        errors.append(res)
                        self._set_op(key, errors=list(errors))
            completed = True
            self.hass.bus.async_fire(
                EVENT_SEQUENCER,
                {
                    "zone_id": key,
                    "name": name,
                    "action": "start" if starting else "stop",
                    "type": "finished",
                    "errors": errors,
                },
            )
        finally:
            for task in verifies:
                if not task.done():
                    task.cancel()
            if completed:
                if key == ALL_ZONES:
                    # Don't overwrite the LED of a group that was started while "all off" ran –
                    # that group's own run sets its LED.
                    zones = [z["id"] for z in self.config["zones"] if not ((t := self._tasks.get(z["id"])) and not t.done())]
                else:
                    zones = [key]
                self._led(zones, "fast" if errors else "on", stopped=not starting)
                for zid in zones:
                    self._status_light(zid, "fail" if errors else ("ok" if starting else "off"))
                self._j("result", f"{name}: {'started' if starting else 'stopped'} – {'errors: ' + '; '.join(errors) if errors else 'OK'}", zone=key)
                if starting and zone:
                    self._health_schedule(key, HEALTH_DELAY)
            if key in self.ops:
                self.ops[key].update(op=None, node=None, wait_until=None, waiting=None)
                if key == ALL_ZONES and not self.ops[key].get("errors"):
                    self.ops.pop(key, None)
            if self._tasks.get(key) is asyncio.current_task():
                self._tasks.pop(key, None)
            self._notify()

    async def _run_nodes(self, key: str, steps: list[dict[str, Any]], on: bool, verifies: list | None = None) -> list[str]:
        """Run steps in order. Equipment that is already in the right state is skipped
        (including its wait and delay), so a room never gets stuck on something another
        room already started."""
        nodes = graph.node_map(self.config)
        errors: list[str] = []
        todo: list[tuple[dict[str, Any], dict[str, Any]]] = []
        for step in steps:
            if graph.is_moment(step):
                # Free moment (colour change, pause, DMX scene …): always runs, no state tracking.
                todo.append(({
                    "id": f"moment_{step.get('id')}",
                    "name": step.get("name") or tr(self.hass, "Moment"),
                    "entities": step.get("entities") or [],
                    "on": step.get("spec") or {"action": "none"},
                    "wait_on": step.get("wait"),
                    "_moment": True,
                }, step))
                continue
            nid = step.get("node")
            node = nodes.get(nid)
            if node is None:
                continue
            if self._needs_on(node) if on else self._needs_off(node):
                todo.append((node, step))
            else:
                self.tracked[nid] = on  # already in the right state, or visual-only
        self._save_state()
        self._notify()

        if verifies is None:
            verifies = []
        for idx, (node, step) in enumerate(todo):
            nid = node["id"]
            label = node.get("name") or "?"
            moment = node.get("_moment", False)
            if not moment and self._skip_now(key, node, step, on):
                _LOGGER.debug("[%s] skip '%s' (%s): already %s or needed elsewhere", key, node.get("name"), "on" if on else "off", "on" if on else "off/kept")
                continue
            if not moment:
                self.transient[nid] = "starting" if on else "stopping"
            self._set_op(key, node=label, wait_until=None, waiting=None)
            try:
                wait = node.get("wait_on") if moment else node.get("wait_on" if on else "wait_off")
                if wait and wait.get("conditions"):
                    try:
                        await self._async_wait(key, wait)
                    except SequenceAborted as err:
                        errors.append(f"{label}: {err}")
                        self._set_op(key, errors=list(errors))
                        _LOGGER.warning("Sequence '%s' aborted at '%s': %s", key, label, err)
                        return errors
                    except TimeoutError:
                        errors.append(tr(self.hass, "{label}: väntade för länge, fortsätter", label=label))
                        self._set_op(key, errors=list(errors))

                if not moment:
                    # Count it as switched as soon as the command goes out, so an interrupted
                    # run is still undone correctly (e.g. a Wake-on-LAN packet that was sent).
                    self.tracked[nid] = on
                try:
                    await self._async_execute(node, True if moment else on)
                except Exception as err:  # noqa: BLE001
                    _LOGGER.error("'%s' failed: %s", label, err)
                    errors.append(f"{label}: {err}")
                    self._set_op(key, errors=list(errors))
                else:
                    secs = self._verify_seconds(node) if on and not moment else 0
                    if secs > 0:
                        verifies.append(asyncio.create_task(self._async_verify_on(node, secs)))
                if not moment:
                    self.tracked[nid] = on
                    self._save_state()

                override = step.get("delay")
                default = 0 if moment else (node.get("delay_on" if on else "delay_off") or 0)
                delay = float(override if override not in (None, "") else default)
                if delay > 0 and idx < len(todo) - 1:
                    self._set_op(key, wait_until=time.time() + delay, waiting=None)
                    await asyncio.sleep(delay)
            finally:
                self.transient.pop(nid, None)
                self._notify()
        return errors

    @staticmethod
    def _verify_seconds(node: dict[str, Any]) -> float:
        """How long to wait for confirmation that the equipment really started (0 = no check)."""
        if not node.get("entities") or (node.get("on") or {}).get("action", "turn_on") not in ENTITY_STATE_ACTIONS:
            return 0
        value = node.get("verify_on")
        if value is None:
            return VERIFY_WOL_SECONDS if (node.get("on") or {}).get("action") == "wol" else VERIFY_SECONDS
        return float(value)

    async def _async_verify_on(self, node: dict[str, Any], seconds: float) -> str | None:
        """Wait (without holding up the sequence) until all entities report on."""
        label = node.get("name") or "?"
        deadline = time.monotonic() + seconds
        while True:
            if not any(self._is_off(e) for e in node["entities"]):
                return None
            if time.monotonic() >= deadline:
                break
            await asyncio.sleep(0.5)
        offline = [e for e in node["entities"] if (st := self.hass.states.get(e)) is None or st.state in ("unavailable", "unknown")]
        if offline:
            return tr(self.hass, "{label}: är offline", label=label)
        return tr(self.hass, "{label}: startade inte inom {seconds} s", label=label, seconds=f"{seconds:g}")

    def _skip_now(self, key: str, node: dict[str, Any], step: dict[str, Any], on: bool) -> bool:
        """Re-check right before a step: things may have changed while earlier steps ran
        (another group started, someone switched the device manually …)."""
        if on:
            return not self._needs_on(node)
        if not step.get("force"):
            others = [z for z in self.zones_active if z != key]
            if node["id"] in graph.needs_of(self.config, others):
                return True  # another group now needs it – don't cycle it off and on
        return not self._needs_off(node)

    def _conditions_met(self, wait: dict[str, Any]) -> bool:
        results = []
        for cond in wait["conditions"]:
            st = self.hass.states.get(cond.get("entity_id", ""))
            wanted = [s.strip() for s in str(cond.get("state", "")).split(",") if s.strip()]
            if st is None:
                results.append(False)
                continue
            attr = (cond.get("attribute") or "").strip()
            value = st.attributes.get(attr) if attr else st.state
            results.append(str(value) in wanted if wanted else value not in (None, "unavailable", "unknown"))
        return any(results) if wait.get("mode") == "any" else all(results)

    async def _async_wait(self, key: str, wait: dict[str, Any]) -> None:
        """Wait until the conditions are met. Raises TimeoutError / SequenceAborted."""
        if self._conditions_met(wait):
            return
        timeout = float(wait.get("timeout") or 60)
        entities = [c["entity_id"] for c in wait["conditions"] if c.get("entity_id")]
        joiner = f" {tr(self.hass, 'eller' if wait.get('mode') == 'any' else 'och')} "
        anything = tr(self.hass, "något")
        text = joiner.join(
            f"{self._friendly(c.get('entity_id'))}{'.' + c['attribute'] if c.get('attribute') else ''} = {c.get('state') or anything}"
            for c in wait["conditions"]
        )
        self._set_op(key, waiting=text, wait_until=time.time() + timeout)

        done = asyncio.Event()

        @callback
        def _changed(_event: Event) -> None:
            if self._conditions_met(wait):
                done.set()

        unsub = async_track_state_change_event(self.hass, entities, _changed)
        try:
            async with asyncio.timeout(timeout):
                await done.wait()
        except TimeoutError:
            if wait.get("on_timeout") == "abort":
                raise SequenceAborted(tr(self.hass, "villkoret uppfylldes inte inom {timeout} s", timeout=f"{timeout:g}")) from None
            raise
        finally:
            unsub()
            self._set_op(key, waiting=None, wait_until=None)

    def _friendly(self, entity_id: str | None) -> str:
        st = self.hass.states.get(entity_id or "")
        return (st and st.attributes.get("friendly_name")) or (entity_id or "?")

    async def _async_execute(self, node: dict[str, Any], on: bool) -> None:
        spec = node.get("on" if on else "off") or {}
        action = spec.get("action") or ("turn_on" if on else "turn_off")
        entities = node.get("entities") or []
        _LOGGER.debug("execute '%s' %s: action=%s entities=%s states=%s", node.get("name"), "on" if on else "off", action,
                      entities, {e: (st.state if (st := self.hass.states.get(e)) else None) for e in entities})
        data = dict(spec.get("data") or {})
        wait = 0.0

        if action == "none":
            return
        if action == "light" or action == "light_off":
            lights = [e for e in entities if e.startswith("light.")]
            if not lights:
                raise ValueError(tr(self.hass, "inga light-entiteter att dimma"))
            data["entity_id"] = lights
            transition = float(spec.get("transition") or 0)
            if transition > 0:
                data["transition"] = transition
            if action == "light":
                if spec.get("brightness") not in (None, ""):
                    data["brightness_pct"] = max(0, min(100, int(float(spec["brightness"]))))
                if spec.get("color_mode") == "rgb" and spec.get("rgb"):
                    hexv = str(spec["rgb"]).lstrip("#")
                    data["rgb_color"] = [int(hexv[i : i + 2], 16) for i in (0, 2, 4)]
                elif spec.get("color_mode") == "temp" and spec.get("kelvin"):
                    data["color_temp_kelvin"] = int(spec["kelvin"])
            if spec.get("wait"):
                wait = transition
            await self._async_call("light", "turn_on" if action == "light" else "turn_off", data)
        elif action == "wol":
            await self.hass.async_add_executor_job(
                netcontrol.send_magic_packet, spec.get("mac", ""), spec.get("broadcast") or None, spec.get("port") or 9
            )
        elif action == "rpc_shutdown":
            await netcontrol.async_ensure_impacket(self.hass)
            await self.hass.async_add_executor_job(
                netcontrol.windows_shutdown,
                spec.get("host", ""),
                spec.get("username", ""),
                spec.get("password", ""),
                spec.get("domain", ""),
                int(spec.get("timeout") or 0),
                spec.get("force", True) is not False,
                bool(spec.get("reboot")),
                translator(self.hass),
            )
        elif action in ("dmx", "dmx_off"):
            src = spec if action == "dmx" else (node.get("on") or {})
            if src.get("action") != "dmx":
                raise ValueError(tr(self.hass, "DMX-släckning kräver att påslaget är DMX"))
            values = parse_channels(src.get("channels"), translator(self.hass))
            if action == "dmx_off":
                values = {ch: 0 for ch in values}
            fade = float(spec.get("fade") or 0)
            await self.dmx.async_set(src.get("protocol") or "artnet", src.get("host") or "", int(src.get("universe") or 0), values, fade)
            if spec.get("wait"):
                wait = fade
        elif action == "service":
            service = spec.get("service") or ""
            if "." not in service:
                raise ValueError(tr(self.hass, "ogiltig tjänst '{service}'", service=service))
            if entities and "entity_id" not in data:
                data["entity_id"] = entities
            domain, service_name = service.split(".", 1)
            await self._async_call(domain, service_name, data)
        else:  # turn_on / turn_off
            if not entities:
                return
            data.setdefault("entity_id", entities)
            await self._async_call("homeassistant", action, data)

        if wait > 0:
            await asyncio.sleep(wait)

    async def _async_call(self, domain: str, service: str, data: dict[str, Any]) -> None:
        async with asyncio.timeout(SERVICE_TIMEOUT):
            await self.hass.services.async_call(domain, service, data, blocking=True)

    async def async_test_node(self, node: dict[str, Any], on: bool) -> None:
        await self._async_execute(node, on)
        if node.get("id") in graph.node_map(self.config):
            self.tracked[node["id"]] = on
            self._save_state()
            self._notify()

    async def async_shutdown(self) -> None:
        self._unsub_remotes()
        if self._health_unsub:
            self._health_unsub()
            self._health_unsub = None
        for unsub in self._health_timers.values():
            unsub()
        self._health_timers.clear()
        for unsub in [*self._led_timers.values(), *self._light_timers.values()]:
            unsub()
        self._led_timers.clear()
        self._light_timers.clear()
        for task in self._led_tasks.values():
            task.cancel()
        self._led_tasks.clear()
        await self.dmx.async_stop()
        for key in list(self._tasks):
            await self._cancel(key)
        self._listeners.clear()


    # ============================================================ status LEDs
    @callback
    def _led(self, zone_ids: list[str], mode: str, stopped: bool = False) -> None:
        """Set a group's LED status: slow = running, on = OK, fast = error, off = dark.

        After a successful start the LED stays lit as long as the group is on.
        After a successful stop it follows led_after_stop: off directly (default)
        or a short confirmation. An error blinks fast until the group runs again.
        Several groups may share an LED: see _led_desired.
        """
        touched: set[str] = set()
        for zid in zone_ids:
            zone = self.zone(zid)
            entities = zone_leds(zone)
            if not entities:
                continue
            zone_mode, seconds = mode, 0.0
            if mode == "on" and stopped:
                if (zone.get("led_after_stop") or "direct") == "direct":
                    zone_mode = "off"
                else:  # confirm (older "same" is treated as confirm)
                    seconds = float(zone.get("led_confirm_seconds") or LED_CONFIRM_SECONDS)
            self._led_seq += 1
            token = self._led_seq
            self.led_modes[zid] = zone_mode
            self._led_ts[zid] = token
            self._led_until[zid] = (time.time() + seconds) if seconds > 0 else None
            if unsub := self._led_timers.pop(zid, None):
                unsub()
            if seconds > 0:
                self._led_timers[zid] = async_call_later(self.hass, seconds, partial(self._led_expired, zid, token))
            touched.update(entities)
        for entity in touched:
            self._led_apply(entity)
        self._notify()

    # ---------------------------------------------------------- status lamp
    @callback
    def _status_light(self, zid: str, phase: str, only_if_on: bool = False, dedupe: bool = False) -> None:
        """An ordinary lamp as status indicator: on last at start, off last at stop.
        Colour lamps show busy (orange) → OK (green) / failed (red); after the timeout
        the OK colour changes to normal white light. Errors stay until the next run."""
        spec = (self.zone(zid) or {}).get("status_light")
        if not spec or not spec.get("entity_id"):
            return
        eid = spec["entity_id"]
        st = self.hass.states.get(eid)
        if only_if_on and (st is None or st.state != "on"):
            return
        if dedupe and self._light_phase.get(zid) == phase:
            return
        self._light_phase[zid] = phase
        modes = set((st.attributes.get("supported_color_modes") or []) if st else [])
        color = bool(modes & {"rgb", "rgbw", "rgbww", "hs", "xy"})
        if unsub := self._light_timers.pop(zid, None):
            unsub()
        data: dict[str, Any] | None = None
        if phase == "off":
            data = None
        elif color:
            data = {"rgb_color": list(spec.get({"busy": "busy", "ok": "ok", "fail": "fail"}[phase]) or [255, 255, 255])}
        elif phase == "ok":
            data = {}
        else:
            return  # a plain lamp only shows on/off: on when the start succeeded
        self._j("lamp", f"{(self.zone(zid) or {}).get('name', zid)}: {eid} {phase}")
        self.hass.async_create_background_task(self._async_light(eid, data), f"sequencer_lamp_{eid}")
        timeout = float(spec.get("timeout") or 0)
        if color and phase == "ok" and timeout > 0:
            white = {"color_temp_kelvin": 2700} if modes & {"color_temp", "rgbww"} else {"rgb_color": [255, 255, 255]}
            self._light_timers[zid] = async_call_later(
                self.hass, timeout, lambda _now: self.hass.async_create_background_task(self._async_light(eid, white), f"sequencer_lamp_{eid}"))

    async def _async_light(self, eid: str, data: dict[str, Any] | None) -> None:
        try:
            if data is None:
                await self.hass.services.async_call("homeassistant", "turn_off", {"entity_id": eid}, blocking=True)
            elif eid.startswith("light."):
                await self.hass.services.async_call("light", "turn_on", {"entity_id": eid, **data}, blocking=True)
            else:
                await self.hass.services.async_call("homeassistant", "turn_on", {"entity_id": eid}, blocking=True)
        except Exception as err:  # noqa: BLE001
            _LOGGER.warning("Status lamp %s: %s", eid, err)

    @callback
    def _led_expired(self, zid: str, token: int, _now=None) -> None:
        self._led_timers.pop(zid, None)
        if self._led_ts.get(zid) != token:
            return
        self.led_modes[zid] = "off"
        self._led_until[zid] = None
        for entity in zone_leds(self.zone(zid)):
            self._led_apply(entity)
        self._notify()

    def _led_desired(self, entity: str) -> str:
        """An LED shared by several groups: an error (fast) wins, then a running
        sequence (slow), then steady on. A dark group never switches off the LED of
        another group. Within the same level the latest command wins."""
        rank = {"fast": 3, "slow": 2, "on": 1}
        best = (0, 0, "off")
        for z in self.config["zones"]:
            if entity not in zone_leds(z):
                continue
            mode = self.led_modes.get(z["id"], "off")
            if mode in rank:
                cand = (rank[mode], self._led_ts.get(z["id"], 0), mode)
                best = max(best, cand)
        return best[2]

    @callback
    def _led_apply(self, entity: str) -> None:
        mode = self._led_desired(entity)
        task = self._led_tasks.get(entity)
        if mode in ("slow", "fast") and self._led_shown.get(entity) == mode and task and not task.done():
            return  # already blinking like that – don't restart the rhythm
        if entity.startswith("number.") and self._led_shown.get(entity) == mode:
            return  # self-blinking LED already has this mode – no extra message
        if task and not task.done():
            task.cancel()
        self._led_shown[entity] = mode
        self._led_tasks[entity] = self.hass.async_create_background_task(
            self._async_led(entity, mode), f"sequencer_led_{entity}"
        )

    @callback
    def _reconcile_leds(self, old_leds: dict[str, set[str]]) -> None:
        """After a config change: switch off LEDs no longer used and show the right
        status on all others (e.g. an LED newly assigned to a running group)."""
        new_leds = {z["id"]: set(zone_leds(z)) for z in self.config["zones"]}
        for zid in [z for z in list(self.led_modes) if z not in new_leds]:
            self.led_modes.pop(zid, None)
            self._led_until.pop(zid, None)
            self._led_ts.pop(zid, None)
            if unsub := self._led_timers.pop(zid, None):
                unsub()
        old_all = set().union(*old_leds.values()) if old_leds else set()
        new_all = set().union(*new_leds.values()) if new_leds else set()
        for entity in old_all - new_all:
            task = self._led_tasks.pop(entity, None)
            if task and not task.done():
                task.cancel()
            self._led_shown.pop(entity, None)
            self.hass.async_create_background_task(self._led_set(entity, False), f"sequencer_led_{entity}_off")
        for entity in new_all:
            self._led_apply(entity)
        self._notify()

    @callback
    def async_reset_leds(self) -> None:
        """At startup: running groups lit, the others dark (blink/timer state was lost).
        A little later, running groups are checked: equipment that is offline or off
        gives an error (fast blinking) – their errors from before the restart were lost."""
        self._j("startup", f"HA started – groups on: {', '.join(sorted(self.zones_active)) or 'none'}")
        with_led = [z["id"] for z in self.config["zones"] if zone_leds(z)]
        self._led([z for z in with_led if z not in self.zones_active], "off")
        self._led([z for z in with_led if z in self.zones_active], "on")
        self._health_watch()
        for zid in self.zones_active:
            self._health_schedule(zid, HEALTH_STARTUP_DELAY)

    # ================================================================ health
    def _health_entities(self) -> dict[str, set[str]]:
        """entity -> running groups whose (entity-based) equipment it belongs to."""
        nodes = graph.node_map(self.config)
        out: dict[str, set[str]] = {}
        for zid in self.zones_active:
            if self.zone(zid) is None:
                continue
            for nid in graph.zone_needs(self.config, zid):
                node = nodes.get(nid)
                if node and self._entity_based(node):
                    for e in node["entities"]:
                        out.setdefault(e, set()).add(zid)
        return out

    @callback
    def _health_watch(self, recheck: bool = False) -> None:
        if self._health_unsub:
            self._health_unsub()
            self._health_unsub = None
        ents = self._health_entities()
        if ents:
            self._health_unsub = async_track_state_change_event(self.hass, list(ents), self._health_changed)
        for zid in list(self.health):
            if zid not in self.zones_active:
                self.health.pop(zid, None)
        if recheck:
            for zid in self.zones_active:
                self._health_schedule(zid, 1)

    @callback
    def _health_changed(self, event: Event) -> None:
        if event is None:
            return
        new = event.data.get("new_state")
        bad = new is None or new.state in ("unavailable", "unknown") or new.state in OFF_STATES
        for zid in self._health_entities().get(event.data.get("entity_id"), ()):
            # Problems must last a while before they count; recovery is shown quickly.
            self._health_schedule(zid, HEALTH_DELAY if bad else HEALTH_RECOVER)

    async def _async_fix(self, node: dict[str, Any]) -> None:
        try:
            await self._async_execute(node, True)
        except Exception as err:  # noqa: BLE001 – the follow-up check reports it
            _LOGGER.warning("Could not switch on '%s' again: %s", node.get("name"), err)

    @callback
    def _health_schedule(self, zid: str, delay: float) -> None:
        if unsub := self._health_timers.pop(zid, None):
            unsub()
        self._health_timers[zid] = async_call_later(self.hass, delay, partial(self._health_eval, zid))

    @callback
    def _health_eval(self, zid: str, _now=None) -> None:
        self._health_timers.pop(zid, None)
        task = self._tasks.get(zid)
        if zid not in self.zones_active or (task and not task.done()) or self.zone(zid) is None:
            return
        nodes = graph.node_map(self.config)
        needs = graph.zone_needs(self.config, zid)
        parents = graph.parents_map(self.config)
        has_child = {p for nid in needs for p in parents.get(nid, set()) if p in needs}
        # Priority rules count too: "always first" starts before everything, and anything
        # not marked "always last" starts before the ones that are.
        ranks = {nid: (nodes[nid].get("rank") or "normal") for nid in needs if nid in nodes}
        any_last = any(r == "last" for r in ranks.values())
        for nid, r in ranks.items():
            if (r == "first" and len(ranks) > 1) or (r != "last" and any_last):
                has_child.add(nid)
        msgs: list[str] = []
        for nid in graph.order(self.config):
            if nid not in needs:
                continue
            node = nodes[nid]
            if not self._entity_based(node):
                continue
            label = node.get("name") or "?"
            states = [self.hass.states.get(e) for e in node["entities"]]
            if any(st is None or st.state in ("unavailable", "unknown") for st in states):
                msgs.append(tr(self.hass, "{label}: är offline", label=label))
            elif any(st.state in OFF_STATES for st in states):
                if nid not in has_child and (zid, nid) not in self._health_fixed:
                    # Last in the chain (nothing in the group starts after it): safe to switch
                    # on again. Only one attempt until it has been seen on.
                    self._health_fixed.add((zid, nid))
                    _LOGGER.info("Group %s: '%s' is off – switching it on again", zid, label)
                    self._j("fix", f"{label} was off – switching it on again", zone=zid)
                    self.hass.async_create_background_task(self._async_fix(node), f"sequencer_fix_{nid}")
                    self._health_schedule(zid, self._verify_seconds(node) or VERIFY_SECONDS)
                    continue
                msgs.append(tr(self.hass, "{label}: är avstängd", label=label))
            else:
                self._health_fixed.discard((zid, nid))
        was_bad = bool(self.health.get(zid))
        if msgs != self.health.get(zid, []):
            self._j("health", f"{(self.zone(zid) or {}).get('name', zid)}: {'; '.join(msgs) or 'OK again'}", zone=zid)
        if msgs:
            self.health[zid] = msgs
        else:
            self.health.pop(zid, None)
            if was_bad and zid in self.ops:
                # Everything is back: earlier start errors no longer apply.
                self.ops[zid]["errors"] = []
        has_errors = bool(msgs) or bool((self.ops.get(zid) or {}).get("errors"))
        want = "fast" if has_errors else "on"
        if self.led_modes.get(zid) != want:
            self._led([zid], want)
        self._status_light(zid, "fail" if has_errors else "ok", dedupe=True)
        self._notify()

    async def _led_set(self, entity: str, on: bool) -> None:
        if entity.startswith("number."):
            await self._led_set_mode(entity, "on" if on else "off")
            return
        try:
            # Blocking (with a short timeout) so a cancelled blink can't land after the final state.
            async with asyncio.timeout(3):
                await self.hass.services.async_call(
                    "homeassistant", "turn_on" if on else "turn_off", {"entity_id": [entity]}, blocking=True
                )
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("LED %s: %s", entity, err)

    async def _led_set_mode(self, entity: str, mode: str) -> None:
        """LED that blinks by itself (e.g. seq-remote firmware): a number entity
        taking the mode 0 off, 1 on, 2 slow blink, 3 fast blink. One message per
        change instead of one per blink."""
        try:
            async with asyncio.timeout(3):
                await self.hass.services.async_call(
                    "number", "set_value", {"entity_id": entity, "value": LED_MODE_VALUES[mode]}, blocking=True
                )
        except Exception as err:  # noqa: BLE001
            _LOGGER.debug("LED %s: %s", entity, err)

    async def _async_led(self, entity: str, mode: str) -> None:
        if entity.startswith("number."):
            await self._led_set_mode(entity, mode)
            return
        if mode in ("slow", "fast"):
            half = 0.7 if mode == "slow" else 0.18
            state = True
            while True:
                await self._led_set(entity, state)
                state = not state
                await asyncio.sleep(half)
        else:
            await self._led_set(entity, mode == "on")

    # ================================================================ remotes
    def _unsub_remotes(self) -> None:
        for unsub in self._remote_unsubs:
            with contextlib.suppress(Exception):
                unsub()
        self._remote_unsubs.clear()

    async def async_setup_remotes(self) -> None:
        """One trigger per button. Status is kept per button and per remote."""
        self._started = True
        self._unsub_remotes()
        self.remote_status = {}
        for remote in self.config.get("remotes", []):
            rid = remote["id"]
            self.remote_status[rid] = {"error": None, "last": None}
            for button in remote.get("buttons", []):
                bid = button["id"]
                status: dict[str, Any] = {"error": None, "last": None}
                self.remote_status[bid] = status
                if not remote.get("enabled", True) or not button.get("trigger"):
                    continue
                name = f"Sequencer: {remote.get('name') or rid} ({button.get('action')})"
                try:
                    conf = await async_validate_trigger_config(self.hass, [deepcopy(button["trigger"])])
                    unsub = await async_initialize_triggers(
                        self.hass,
                        conf,
                        partial(self._async_remote_fired, rid, bid),
                        "sequencer",
                        name,
                        partial(self._log_trigger, name),
                    )
                except Exception as err:  # noqa: BLE001
                    status["error"] = str(err)
                    _LOGGER.warning("Could not set up remote '%s': %s", name, err)
                    continue
                if unsub is None:
                    status["error"] = tr(self.hass, "Kunde inte starta utlösaren")
                else:
                    self._remote_unsubs.append(unsub)
            errors = [self.remote_status[b["id"]]["error"] for b in remote.get("buttons", []) if self.remote_status.get(b["id"], {}).get("error")]
            self.remote_status[rid]["error"] = errors[0] if errors else None
        self._notify()

    @staticmethod
    def _log_trigger(name: str, level: int, msg: str, **kwargs: Any) -> None:
        _LOGGER.log(level, "%s: %s", name, msg)

    async def _async_remote_fired(self, rid: str, bid: str, run_variables: dict[str, Any], context=None) -> None:
        remote = next((r for r in self.config.get("remotes", []) if r["id"] == rid), None)
        button = next((b for b in (remote or {}).get("buttons", []) if b["id"] == bid), None)
        if remote is None or button is None:
            return
        trig = (run_variables or {}).get("trigger") or {}
        to_state = trig.get("to_state")
        if to_state is not None and to_state.state in ("unavailable", "unknown"):
            return
        wanted_event = button.get("event_type")
        if wanted_event and (to_state is None or to_state.attributes.get("event_type") != wanted_event):
            return

        now = time.monotonic()
        if now - self._remote_last.get(bid, 0) < REMOTE_DEBOUNCE:
            return
        self._remote_last[bid] = now
        stamp = time.time()
        self.remote_status.setdefault(bid, {"error": None})["last"] = stamp
        self.remote_status.setdefault(rid, {"error": None})["last"] = stamp
        self._j("remote", f"{remote.get('name') or rid}: {button.get('action') or 'toggle'}")
        self._notify()

        if not remote.get("target"):  # not connected to a group yet – chosen by hand in the panel
            self.remote_status[rid]["error"] = tr(self.hass, "Ingen grupp vald")
            self._notify()
            return
        try:
            await self.async_zone(remote["target"], button.get("action") or "toggle")
        except KeyError:
            self.remote_status[rid]["error"] = tr(self.hass, "Gruppen finns inte längre")
            self._notify()
