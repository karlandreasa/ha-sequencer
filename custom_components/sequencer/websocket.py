"""Websocket API used by the sidebar panel."""

from __future__ import annotations

import json
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.const import EVENT_STATE_CHANGED, MATCH_ALL
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later

from . import graph, netcontrol
from .dmx import parse_channels
from .const import ALL_ZONES, DOMAIN, NODE_OFF_ACTIONS, NODE_ON_ACTIONS, RANKS, ZONE_ACTIONS, VERSION
from .i18n import identity, tr, translator
from .manager import SequencerManager, migrate_remotes, migrate_zone_leds

LEARN_SECONDS = 60

_delay = vol.All(vol.Coerce(float), vol.Range(min=0, max=3600))


# Translator for validation messages; set by ws_save before validating.
_TR = {"fn": identity}


def _t(sv: str, **kwargs: Any) -> str:
    return _TR["fn"](sv, **kwargs)


def _action_spec(actions: list[str]):
    def validate(value: dict[str, Any]) -> dict[str, Any]:
        action = value.get("action")
        if action == "service":
            cv.service(value.get("service") or "")
        elif action == "wol":
            try:
                netcontrol.normalize_mac(value.get("mac", ""), _t)
            except ValueError as err:
                raise vol.Invalid(str(err)) from err
        elif action == "rpc_shutdown":
            if not value.get("host") or not value.get("username"):
                raise vol.Invalid(_t("Windows-avstängning kräver värd och användarnamn"))
        elif action == "dmx":
            try:
                parse_channels(value.get("channels"), _t)
            except ValueError as err:
                raise vol.Invalid(str(err)) from err
        return value

    return vol.All(
        vol.Schema(
            {
                vol.Optional("action", default=actions[0]): vol.In(actions),
                vol.Optional("service", default=""): vol.Any(None, cv.string),
                vol.Optional("data", default={}): dict,
            },
            extra=vol.ALLOW_EXTRA,
        ),
        validate,
    )


WAIT_SCHEMA = vol.Any(
    None,
    vol.Schema(
        {
            vol.Optional("mode", default="all"): vol.In(["all", "any"]),
            vol.Optional("timeout", default=60): vol.All(vol.Coerce(float), vol.Range(min=1, max=3600)),
            vol.Optional("on_timeout", default="continue"): vol.In(["continue", "abort"]),
            vol.Optional("conditions", default=[]): [
                vol.Schema(
                    {
                        vol.Required("entity_id"): cv.entity_id,
                        vol.Optional("state", default=""): vol.Any(None, cv.string),
                        vol.Optional("attribute", default=""): vol.Any(None, cv.string),
                    },
                    extra=vol.REMOVE_EXTRA,
                )
            ],
        },
        extra=vol.REMOVE_EXTRA,
    ),
)

MOMENT_ACTIONS = ["turn_on", "turn_off", "light", "light_off", "dmx", "wol", "rpc_shutdown", "service", "none"]


def _step(value: Any) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise vol.Invalid("ogiltigt steg")
    if value.get("kind") == "action":
        return MOMENT_SCHEMA(value)
    return NODE_STEP_SCHEMA(value)


NODE_STEP_SCHEMA = vol.Schema(
    {
        vol.Required("node"): cv.string,
        vol.Optional("delay", default=None): vol.Any(None, vol.All(vol.Coerce(float), vol.Range(min=0, max=3600))),
        vol.Optional("force", default=False): bool,
    },
    extra=vol.REMOVE_EXTRA,
)

EXTRAS_SCHEMA = vol.Schema(
    {
        vol.Optional("start", default=[]): [vol.Schema({vol.Optional("after", default=None): vol.Any(None, cv.string), vol.Required("step"): _step}, extra=vol.REMOVE_EXTRA)],
        vol.Optional("stop", default=[]): [vol.Schema({vol.Optional("after", default=None): vol.Any(None, cv.string), vol.Required("step"): _step}, extra=vol.REMOVE_EXTRA)],
    },
    extra=vol.REMOVE_EXTRA,
)

CUSTOM_SCHEMA = vol.Schema(
    {
        vol.Optional("start", default=[]): [_step],
        vol.Optional("stop", default=[]): [_step],
        vol.Optional("base_start", default=[]): [cv.string],
        vol.Optional("base_stop", default=[]): [cv.string],
    },
    extra=vol.REMOVE_EXTRA,
)

MOMENT_SCHEMA = vol.Schema(
    {
        vol.Required("kind"): "action",
        vol.Required("id"): cv.string,
        vol.Optional("name", default=""): vol.Any(None, cv.string),
        vol.Optional("entities", default=[]): vol.All(cv.ensure_list, [cv.entity_id]),
        vol.Optional("spec", default={}): _action_spec(MOMENT_ACTIONS),
        vol.Optional("wait", default=None): WAIT_SCHEMA,
        vol.Optional("delay", default=None): vol.Any(None, vol.All(vol.Coerce(float), vol.Range(min=0, max=3600))),
    },
    extra=vol.REMOVE_EXTRA,
)

NODE_SCHEMA = vol.Schema(
    {
        vol.Required("id"): cv.string,
        vol.Optional("name", default=""): vol.Any(None, cv.string),
        vol.Optional("image", default="generic"): cv.string,
        vol.Optional("entities", default=[]): vol.All(cv.ensure_list, [cv.entity_id]),
        vol.Optional("on", default={}): _action_spec(NODE_ON_ACTIONS),
        vol.Optional("off", default={}): _action_spec(NODE_OFF_ACTIONS),
        vol.Optional("delay_on", default=0): _delay,
        vol.Optional("delay_off", default=0): _delay,
        vol.Optional("verify_on", default=None): vol.Any(None, vol.All(vol.Coerce(float), vol.Range(min=0, max=3600))),
        vol.Optional("rank", default="normal"): vol.In(RANKS),
        vol.Optional("wait_on", default=None): WAIT_SCHEMA,
        vol.Optional("wait_off", default=None): WAIT_SCHEMA,
        vol.Optional("x", default=0): vol.Coerce(float),
        vol.Optional("y", default=0): vol.Coerce(float),
    },
    extra=vol.REMOVE_EXTRA,
)

CONFIG_SCHEMA = vol.Schema(
    {
        vol.Optional("nodes", default=[]): [NODE_SCHEMA],
        vol.Optional("edges", default=[]): [
            vol.Schema({vol.Required("from"): cv.string, vol.Required("to"): cv.string}, extra=vol.REMOVE_EXTRA)
        ],
        vol.Optional("zones", default=[]): [
            vol.Schema(
                {
                    vol.Required("id"): cv.string,
                    vol.Required("name"): vol.All(cv.string, vol.Length(min=1)),
                    vol.Optional("icon", default=""): vol.Any(None, cv.string),
                    vol.Optional("color", default="#2196f3"): cv.string,
                    vol.Optional("nodes", default=[]): [cv.string],
                    vol.Optional("standalone", default=False): bool,
                    vol.Optional("custom", default=None): vol.Any(None, CUSTOM_SCHEMA),
                    vol.Optional("extras", default=None): vol.Any(None, EXTRAS_SCHEMA),
                    vol.Optional("leds", default=[]): [cv.entity_id],
                    vol.Optional("led_minutes", default=30): vol.All(vol.Coerce(float), vol.Range(min=0, max=1440)),
                    vol.Optional("led_after_stop", default="direct"): vol.In(["confirm", "direct", "same"]),
                    vol.Optional("led_confirm_seconds", default=10): vol.All(vol.Coerce(float), vol.Range(min=1, max=600)),
                    vol.Optional("status_light", default=None): vol.Any(None, vol.Schema({
                        vol.Required("entity_id"): cv.entity_id,
                        vol.Optional("busy", default=[255, 140, 0]): vol.All([vol.All(vol.Coerce(int), vol.Range(min=0, max=255))], vol.Length(min=3, max=3)),
                        vol.Optional("ok", default=[0, 200, 0]): vol.All([vol.All(vol.Coerce(int), vol.Range(min=0, max=255))], vol.Length(min=3, max=3)),
                        vol.Optional("fail", default=[255, 0, 0]): vol.All([vol.All(vol.Coerce(int), vol.Range(min=0, max=255))], vol.Length(min=3, max=3)),
                        vol.Optional("timeout", default=0): vol.All(vol.Coerce(float), vol.Range(min=0, max=86400)),
                    }, extra=vol.REMOVE_EXTRA)),
                },
                extra=vol.REMOVE_EXTRA,
            )
        ],
        vol.Optional("remotes", default=[]): [
            vol.Schema(
                {
                    vol.Required("id"): cv.string,
                    vol.Optional("name", default=""): vol.Any(None, cv.string),
                    vol.Optional("enabled", default=True): bool,
                    vol.Optional("target", default=None): vol.Any(None, cv.string),  # None = no group chosen yet
                    vol.Optional("buttons", default=[]): [
                        vol.Schema(
                            {
                                vol.Required("id"): cv.string,
                                vol.Optional("kind", default="event"): cv.string,
                                vol.Optional("trigger", default=None): vol.Any(None, dict),
                                vol.Optional("event_type", default=None): vol.Any(None, cv.string),
                                vol.Optional("action", default="toggle"): vol.In(ZONE_ACTIONS),
                            },
                            extra=vol.REMOVE_EXTRA,
                        )
                    ],
                },
                extra=vol.REMOVE_EXTRA,
            )
        ],
    },
    extra=vol.REMOVE_EXTRA,
)


def _validate_config(raw: dict[str, Any]) -> dict[str, Any]:
    raw = {**raw, "remotes": migrate_remotes(raw.get("remotes", [])), "zones": migrate_zone_leds(raw.get("zones", []))}
    cfg = CONFIG_SCHEMA(raw)
    node_ids = [n["id"] for n in cfg["nodes"]]
    if len(node_ids) != len(set(node_ids)):
        raise vol.Invalid(_t("Två utrustningar har samma id"))
    ids = set(node_ids)
    seen_edges = set()
    edges = []
    for e in cfg["edges"]:
        key = (e["from"], e["to"])
        if e["from"] in ids and e["to"] in ids and e["from"] != e["to"] and key not in seen_edges:
            seen_edges.add(key)
            edges.append(e)
    cfg["edges"] = edges
    if graph.has_cycle(cfg):
        raise vol.Invalid(_t("Kopplingarna bildar en loop – något kan inte startas före sig självt"))
    for z in cfg["zones"]:
        z["nodes"] = [n for n in z["nodes"] if n in ids]
        if z.get("custom"):
            for key in ("start", "stop"):
                z["custom"][key] = [st for st in z["custom"][key] if st.get("kind") == "action" or st["node"] in ids]
    zone_ids = {z["id"] for z in cfg["zones"]}
    for r in cfg["remotes"]:
        if r["target"] and r["target"] != ALL_ZONES and r["target"] not in zone_ids:
            raise vol.Invalid(_t("Fjärrkontrollen '{name}' styr en grupp som inte finns", name=r["name"]))
    return cfg


@callback
def async_register(hass: HomeAssistant) -> None:
    for handler in (ws_config, ws_save, ws_subscribe, ws_zone, ws_test_node, ws_learn,
                    ws_reports, ws_report_get, ws_report_delete, ws_report_create,
                    ws_backups, ws_backup_get, ws_backup_restore, ws_backup_delete, ws_backup_import,
                    ws_safe_retry, ws_safe_keep, ws_backup_create, ws_backup_rename, ws_conflicts,
                    ws_led_candidates):
        websocket_api.async_register_command(hass, handler)


def _manager(hass: HomeAssistant, connection, msg) -> SequencerManager | None:
    manager = hass.data.get(DOMAIN)
    if manager is None:
        connection.send_error(msg["id"], "not_loaded", tr(hass, "Sequencer är inte laddad"))
    return manager


@websocket_api.websocket_command({vol.Required("type"): "sequencer/config"})
@callback
def ws_config(hass: HomeAssistant, connection, msg) -> None:
    if (m := _manager(hass, connection, msg)) is None:
        return
    connection.send_result(
        msg["id"],
        {"config": m.config, "state": m.snapshot(), "setup": {"start_page": getattr(m, "start_page", False)},
         "safe_mode": m.safety.info() if m.safety else None, "version": VERSION},
    )


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "sequencer/config/save", vol.Required("config"): dict})
@websocket_api.async_response
async def ws_save(hass: HomeAssistant, connection, msg) -> None:
    if (m := _manager(hass, connection, msg)) is None:
        return
    _TR["fn"] = translator(hass)
    try:
        cfg = _validate_config(msg["config"])
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_format", str(err))
        return
    saved = await m.async_set_config(cfg)
    connection.send_result(msg["id"], {"config": saved, "state": m.snapshot()})


@websocket_api.websocket_command({vol.Required("type"): "sequencer/subscribe"})
@callback
def ws_subscribe(hass: HomeAssistant, connection, msg) -> None:
    if (m := _manager(hass, connection, msg)) is None:
        return

    @callback
    def forward(kind: str) -> None:
        payload: dict[str, Any] = {"type": kind}
        if kind == "state":
            payload["state"] = m.snapshot()
        connection.send_message(websocket_api.event_message(msg["id"], payload))

    connection.subscriptions[msg["id"]] = m.async_add_listener(forward)
    connection.send_result(msg["id"])
    forward("state")


@websocket_api.websocket_command(
    {
        vol.Required("type"): "sequencer/zone",
        vol.Required("zone_id"): str,
        vol.Required("action"): vol.In(ZONE_ACTIONS),
    }
)
@websocket_api.async_response
async def ws_zone(hass: HomeAssistant, connection, msg) -> None:
    if (m := _manager(hass, connection, msg)) is None:
        return
    try:
        await m.async_zone(msg["zone_id"], msg["action"])
    except KeyError:
        connection.send_error(msg["id"], "not_found", tr(hass, "Gruppen finns inte"))
        return
    connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "sequencer/node/test", vol.Required("node"): dict, vol.Required("on"): bool}
)
@websocket_api.async_response
async def ws_test_node(hass: HomeAssistant, connection, msg) -> None:
    if (m := _manager(hass, connection, msg)) is None:
        return
    try:
        node = NODE_SCHEMA(msg["node"])
        await m.async_test_node(node, msg["on"])
    except Exception as err:  # noqa: BLE001
        connection.send_error(msg["id"], "failed", str(err))
        return
    connection.send_result(msg["id"])


# --------------------------------------------------------------------- reports
def _hub(hass: HomeAssistant):
    return hass.data.get(f"{DOMAIN}_reports")


@websocket_api.websocket_command({vol.Required("type"): "sequencer/reports"})
@websocket_api.require_admin
@callback
def ws_reports(hass: HomeAssistant, connection, msg) -> None:
    hub = _hub(hass)
    items = [{k: r.get(k) for k in ("id", "time", "reason", "source", "version", "count", "last_time")} for r in (hub.reports if hub else [])]
    connection.send_result(msg["id"], {"reports": items})


@websocket_api.websocket_command({vol.Required("type"): "sequencer/reports/get", vol.Required("id"): str})
@websocket_api.require_admin
@callback
def ws_report_get(hass: HomeAssistant, connection, msg) -> None:
    hub = _hub(hass)
    report = hub.get(msg["id"]) if hub else None
    if report is None:
        connection.send_error(msg["id"], "not_found", tr(hass, "Rapporten finns inte"))
        return
    connection.send_result(msg["id"], report)


@websocket_api.websocket_command(
    {vol.Required("type"): "sequencer/reports/delete", vol.Optional("report_id"): vol.Any(None, str)}
)
@websocket_api.require_admin
@callback
def ws_report_delete(hass: HomeAssistant, connection, msg) -> None:
    if hub := _hub(hass):
        hub.delete(msg.get("report_id"))
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "sequencer/reports/create", vol.Optional("reason"): str})
@websocket_api.require_admin
@callback
def ws_report_create(hass: HomeAssistant, connection, msg) -> None:
    hub = _hub(hass)
    if hub is None:
        connection.send_error(msg["id"], "not_loaded", tr(hass, "Sequencer är inte laddad"))
        return
    report = hub.create(msg.get("reason") or tr(hass, "Skapad för hand"), source="manual")
    connection.send_result(msg["id"], {"id": report["id"]})


# --------------------------------------------------------------------- backups & safe mode
def _safety(hass: HomeAssistant):
    return hass.data.get(f"{DOMAIN}_safety")


def _reload_soon(hass: HomeAssistant) -> None:
    for entry in hass.config_entries.async_entries(DOMAIN):
        hass.async_create_task(hass.config_entries.async_reload(entry.entry_id))


@websocket_api.websocket_command({vol.Required("type"): "sequencer/backups"})
@websocket_api.require_admin
@callback
def ws_backups(hass: HomeAssistant, connection, msg) -> None:
    s = _safety(hass)
    connection.send_result(msg["id"], {"backups": s.list_backups() if s else []})


@websocket_api.websocket_command({vol.Required("type"): "sequencer/backups/get", vol.Required("backup_id"): str})
@websocket_api.require_admin
@callback
def ws_backup_get(hass: HomeAssistant, connection, msg) -> None:
    s = _safety(hass)
    cfg = s.get_backup(msg["backup_id"]) if s else None
    if cfg is None:
        connection.send_error(msg["id"], "not_found", tr(hass, "Ingen sådan säkerhetskopia"))
        return
    connection.send_result(msg["id"], {"config": cfg})


async def _apply_config(hass: HomeAssistant, connection, msg, m, raw: dict[str, Any], note: str) -> None:
    _TR["fn"] = translator(hass)
    try:
        cfg = _validate_config(raw)
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_format", str(err))
        return
    saved = await m.async_set_config(cfg, note=note)
    connection.send_result(msg["id"], {"config": saved, "state": m.snapshot()})


@websocket_api.websocket_command({vol.Required("type"): "sequencer/backups/restore", vol.Required("backup_id"): str})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_backup_restore(hass: HomeAssistant, connection, msg) -> None:
    if (m := _manager(hass, connection, msg)) is None:
        return
    cfg = m.safety.get_backup(msg["backup_id"]) if m.safety else None
    if cfg is None:
        connection.send_error(msg["id"], "not_found", tr(hass, "Ingen sådan säkerhetskopia"))
        return
    await _apply_config(hass, connection, msg, m, cfg, tr(hass, "Före återställning"))


@websocket_api.websocket_command({vol.Required("type"): "sequencer/backups/delete", vol.Required("backup_id"): str})
@websocket_api.require_admin
@callback
def ws_backup_delete(hass: HomeAssistant, connection, msg) -> None:
    if s := _safety(hass):
        s.delete_backup(msg["backup_id"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "sequencer/backups/import", vol.Required("config"): dict})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_backup_import(hass: HomeAssistant, connection, msg) -> None:
    if (m := _manager(hass, connection, msg)) is None:
        return
    raw = msg["config"].get("sequencer_config", msg["config"])
    await _apply_config(hass, connection, msg, m, raw, tr(hass, "Före inläsning från fil"))


@websocket_api.websocket_command({vol.Required("type"): "sequencer/backups/create", vol.Optional("note"): str})
@websocket_api.require_admin
@callback
def ws_backup_create(hass: HomeAssistant, connection, msg) -> None:
    """Backup made by hand – kept until the user removes it."""
    m = hass.data.get(DOMAIN)
    s = _safety(hass)
    if m is None or s is None:
        connection.send_error(msg["id"], "not_loaded", tr(hass, "Sequencer är inte laddad"))
        return
    entry = s.add_backup(m.config, (msg.get("note") or "").strip() or tr(hass, "Skapad för hand"), dedupe=False, manual=True)
    connection.send_result(msg["id"], {"id": entry["id"] if entry else None})


@websocket_api.websocket_command(
    {vol.Required("type"): "sequencer/backups/rename", vol.Required("backup_id"): str, vol.Required("note"): str}
)
@websocket_api.require_admin
@callback
def ws_backup_rename(hass: HomeAssistant, connection, msg) -> None:
    s = _safety(hass)
    if s is None or not s.rename_backup(msg["backup_id"], msg["note"]):
        connection.send_error(msg["id"], "not_found", tr(hass, "Ingen sådan säkerhetskopia"))
        return
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "sequencer/led_candidates"})
@websocket_api.require_admin
@callback
def ws_led_candidates(hass: HomeAssistant, connection, msg) -> None:
    """The LEDs that make sense as status LEDs: the Pi's GPIO LEDs named "Led <n>" and the
    LEDs of Sequencer's own Zigbee remote (model seq-remote). For the remote, one entry
    per LED: its "LED mode" number entity (blinks by itself) if there is one, else its switch."""
    import re

    from homeassistant.helpers import device_registry as dr, entity_registry as er

    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    out = []
    remote: dict[tuple[str, int], dict] = {}  # (device, endpoint) -> best entity
    remote_devices: set[str] = set()
    for entry in ent_reg.entities.values():
        if entry.domain not in ("switch", "light", "number") or entry.disabled_by:
            continue
        name = entry.name or entry.original_name or ""
        st = hass.states.get(entry.entity_id)
        shown = name or (st.attributes.get("friendly_name") if st else "") or entry.entity_id
        if entry.domain != "number" and entry.platform in ("rpi_gpio", "rpi_gpio_pwm", "remote_rpi_gpio") \
                and re.fullmatch(r"\s*led[\s_-]*\d+\s*", shown, re.I):
            out.append({"entity_id": entry.entity_id, "name": shown.strip(), "kind": "gpio", "order": int(re.sub(r"\D", "", shown) or 0)})
            continue
        dev = dev_reg.async_get(entry.device_id) if entry.device_id else None
        if dev is None or (dev.model or "").lower() != "seq-remote":
            continue
        parts = (entry.unique_id or "").split("-")
        try:
            ep = int(parts[1])
        except (IndexError, ValueError):
            ep = 0
        if ep and not 1 <= ep <= 8:
            continue  # button endpoints etc.
        remote_devices.add(dev.id)
        key = (dev.id, ep or hash(entry.entity_id))
        cand = {"entity_id": entry.entity_id, "kind": "remote", "device": dev.name_by_user or dev.name or "", "ep": ep,
                "blinks": entry.domain == "number"}
        # Prefer the self-blinking number entity over the plain switch.
        if key not in remote or (cand["blinks"] and not remote[key]["blinks"]):
            remote[key] = cand
    several = len(remote_devices) > 1
    for c in remote.values():
        label = tr(hass, "Fjärr-LED {n}", n=c["ep"]) if c["ep"] else c["entity_id"]
        out.append({"entity_id": c["entity_id"], "kind": "remote", "order": c["ep"],
                    "name": f"{c['device']} – {label}" if several else label, "blinks": c["blinks"]})
    out.sort(key=lambda x: (x["kind"], x.get("name") if x["kind"] == "remote" and several else "", x["order"]))
    connection.send_result(msg["id"], {"leds": out})


@websocket_api.websocket_command({vol.Required("type"): "sequencer/conflicts"})
@websocket_api.require_admin
@callback
def ws_conflicts(hass: HomeAssistant, connection, msg) -> None:
    """Automations/scripts whose actions control equipment or LEDs Sequencer controls."""
    if (m := _manager(hass, connection, msg)) is None:
        return
    from .conflicts import find_conflicts
    from .manager import zone_leds

    controlled: dict[str, str] = {}
    for n in m.config.get("nodes", []):
        for e in n.get("entities", []):
            controlled[e] = n.get("name") or e
    for z in m.config.get("zones", []):
        # One entity = one job (the panel enforces it), so no entity is both equipment and LED/lamp.
        for e in zone_leds(z):
            controlled[e] = tr(hass, "Status-LED för {name}", name=z.get("name") or z["id"])
        if lamp := (z.get("status_light") or {}).get("entity_id"):
            controlled[lamp] = tr(hass, "Statuslampa för {name}", name=z.get("name") or z["id"])
    from .conflicts import recommended_status

    try:
        items = find_conflicts(hass, controlled)
        recommended = recommended_status(hass)
    except Exception as err:  # noqa: BLE001
        connection.send_error(msg["id"], "failed", str(err))
        return
    # The recommended automations are wanted – never warn about them.
    wanted = {r["entity_id"] for r in recommended.values()}
    connection.send_result(msg["id"], {"conflicts": [c for c in items if c["entity_id"] not in wanted], "recommended": recommended})


@websocket_api.websocket_command({vol.Required("type"): "sequencer/safe_mode/retry"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_safe_retry(hass: HomeAssistant, connection, msg) -> None:
    """Leave safe mode and start again with the user's own settings (may fail again)."""
    if (m := _manager(hass, connection, msg)) is None:
        return
    s = m.safety
    backup_id = (s.info() or {}).get("backup_id") if s else None
    if s:
        s.add_backup(m.config, tr(hass, "Skapat i säkert läge"))
    if backup_id and (cfg := s.get_backup(backup_id)) is not None:
        await m._store.async_save(cfg)  # noqa: SLF001 – put the original settings back as they were
    if s:
        await s.async_leave_safe_mode()
    connection.send_result(msg["id"])
    _reload_soon(hass)


@websocket_api.websocket_command({vol.Required("type"): "sequencer/safe_mode/keep"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_safe_keep(hass: HomeAssistant, connection, msg) -> None:
    """Leave safe mode and keep the current (empty or new) settings. The old ones stay in the backups."""
    if (m := _manager(hass, connection, msg)) is None:
        return
    await m._store.async_save(m.config)  # noqa: SLF001
    if m.safety:
        await m.safety.async_leave_safe_mode()
    m.safe_mode = False
    connection.send_result(msg["id"])
    _reload_soon(hass)


# --------------------------------------------------------------------- learn mode
_IGNORED_EVENTS = {
    "call_service", "service_registered", "service_removed", "component_loaded",
    "core_config_updated", "automation_triggered", "automation_reloaded", "script_started",
    "logbook_entry", "panels_updated", "themes_updated", "lovelace_updated",
    "entity_registry_updated", "device_registry_updated", "area_registry_updated",
    "floor_registry_updated", "label_registry_updated", "category_registry_updated",
    "persistent_notifications_updated", "repairs_issue_registry_updated", "user_added",
    "user_removed", "user_updated", "timer_out_of_sync", "config_entry_discovered",
    "data_entry_flow_progressed", "recorder_5min_compile_statistics",
    "recorder_hourly_statistics_generated", "sequencer_event", "state_reported",
    "labs_updated", "assist_satellite_announce", "homeassistant_started", "homeassistant_start",
}
_VOLATILE_KEYS = {"context", "timestamp", "last_seen", "linkquality", "rssi", "lqi"}


def _json_safe(data: Any) -> Any:
    return json.loads(json.dumps(data, default=str))


def _candidate(event: Event) -> dict[str, Any] | None:
    etype = event.event_type
    if etype == EVENT_STATE_CHANGED:
        eid: str = event.data.get("entity_id", "")
        new = event.data.get("new_state")
        old = event.data.get("old_state")
        if new is None or new.state in ("unavailable", "unknown", ""):
            return None
        domain = eid.split(".", 1)[0]
        name = new.attributes.get("friendly_name") or eid
        if domain == "event":
            return {"kind": "event_entity", "entity_id": eid, "event_type": new.attributes.get("event_type"), "name": name}
        if domain in ("button", "input_button"):
            return {"kind": "button", "entity_id": eid, "name": name}
        if domain in ("sensor", "select", "text") and any(k in eid for k in ("action", "click", "button", "remote", "scene")):
            if old is None or old.state != new.state:
                return {"kind": "state", "entity_id": eid, "to": new.state, "name": name}
        return None
    if etype in _IGNORED_EVENTS or etype.startswith(("recorder_", "homeassistant_", "hacs", "marketplace")):
        return None
    data = {k: v for k, v in (event.data or {}).items() if k not in _VOLATILE_KEYS}
    return {"kind": "event", "event_type": etype, "event_data": _json_safe(data)}


_SKIP_DOMAINS = {
    "sun", "weather", "zone", "person", "device_tracker", "update", "automation", "script",
    "scene", "event", "button", "input_button", "timer", "counter", "image", "camera",
    "calendar", "todo", "conversation", "tts", "stt", "wake_word", "assist_satellite",
    "time", "date", "datetime", "input_datetime", "tag", "image_processing", "group",
}


def _entity_candidate(hass: HomeAssistant, event: Event) -> dict[str, Any] | None:
    """Learn mode for equipment: something physically changed state (e.g. a plug button)."""
    if event.event_type != EVENT_STATE_CHANGED:
        return None
    eid: str = event.data.get("entity_id", "")
    new = event.data.get("new_state")
    old = event.data.get("old_state")
    if new is None or old is None or old.state == new.state:
        return None
    if {old.state, new.state} & {"unavailable", "unknown"}:
        return None
    domain = eid.split(".", 1)[0]
    if domain in _SKIP_DOMAINS:
        return None
    try:
        float(new.state)
        return None  # numeric sensors change all the time
    except ValueError:
        pass
    entry = er.async_get(hass).async_get(eid)
    if entry is not None and entry.platform == DOMAIN:
        return None
    return {
        "kind": "entity",
        "entity_id": eid,
        "domain": domain,
        "name": new.attributes.get("friendly_name") or eid,
        "from": old.state,
        "to": new.state,
    }


@websocket_api.require_admin
@websocket_api.websocket_command(
    {vol.Required("type"): "sequencer/learn", vol.Optional("mode", default="remote"): vol.In(["remote", "entity"])}
)
@callback
def ws_learn(hass: HomeAssistant, connection, msg) -> None:
    active = {"on": True}
    unsubs: list = []
    entity_mode = msg["mode"] == "entity"

    @callback
    def handle(event: Event) -> None:
        if not active["on"]:
            return
        cand = _entity_candidate(hass, event) if entity_mode else _candidate(event)
        if cand is not None:
            connection.send_message(websocket_api.event_message(msg["id"], cand))

    @callback
    def stop(*_args) -> None:
        if not active["on"]:
            return
        active["on"] = False
        for unsub in unsubs:
            unsub()

    unsubs.append(hass.bus.async_listen(MATCH_ALL, handle))
    unsubs.append(async_call_later(hass, LEARN_SECONDS, stop))
    connection.subscriptions[msg["id"]] = stop
    connection.send_result(msg["id"])
