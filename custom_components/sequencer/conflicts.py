"""Find automations and scripts that *control* equipment Sequencer also controls.

Only actions count (turning something on/off, setting a light …) – automations that
merely react to or check the equipment (triggers, conditions) are fine and ignored.
Sequencer's own group switches are not counted either: switching a group on or off from
an automation is the intended way to use Sequencer from automations.
"""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr, entity_registry as er

# Keys whose content is a condition (reading, not controlling).
_CONDITION_KEYS = {"condition", "conditions", "if", "while", "until"}


def _ids(value: Any) -> list[str]:
    if isinstance(value, str):
        return [v.strip() for v in value.split(",") if v.strip() and "{" not in v]
    if isinstance(value, list):
        return [v for v in value if isinstance(v, str) and "{" not in v]
    return []


def _walk(node: Any, out: dict[str, set[str]]) -> None:
    """Collect entity/device/area ids targeted by actions in an automation/script config."""
    if isinstance(node, list):
        for item in node:
            _walk(item, out)
        return
    if not isinstance(node, dict):
        return
    if "action" in node or "service" in node:
        target = node.get("target") or {}
        data = node.get("data") or node.get("service_data") or {}
        for src in (node, target if isinstance(target, dict) else {}, data if isinstance(data, dict) else {}):
            out["entity"].update(_ids(src.get("entity_id")))
            out["device"].update(_ids(src.get("device_id")))
            out["area"].update(_ids(src.get("area_id")))
    elif "device_id" in node and "type" in node and "condition" not in node and "trigger" not in node and "platform" not in node:
        out["device"].update(_ids(node.get("device_id")))  # device action
        out["entity"].update(_ids(node.get("entity_id")))
    for key, value in node.items():
        if key in _CONDITION_KEYS or key in ("triggers", "trigger"):
            continue
        if isinstance(value, (dict, list)):
            _walk(value, out)


def _component_entities(hass: HomeAssistant, domain: str) -> list[Any]:
    comp = hass.data.get(domain)
    if comp is None:
        try:  # newer HA keeps the component under a typed key
            from homeassistant.helpers.entity_component import DATA_INSTANCES

            comp = hass.data.get(DATA_INSTANCES, {}).get(domain)
        except Exception:  # noqa: BLE001
            comp = None
    return list(getattr(comp, "entities", []) or [])


def _actions_of(ent: Any, domain: str) -> Any:
    raw = getattr(ent, "raw_config", None)
    if isinstance(raw, dict):
        if domain == "automation":
            return raw.get("actions", raw.get("action"))
        return raw.get("sequence")
    script = getattr(ent, "script", None) or getattr(ent, "action_script", None)
    return getattr(script, "sequence", None)


def find_conflicts(hass: HomeAssistant, controlled: dict[str, str]) -> list[dict[str, Any]]:
    """controlled: entity_id -> equipment name, for everything Sequencer switches."""
    if not controlled:
        return []
    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    device_of: dict[str, str] = {}
    area_of: dict[str, str] = {}
    for eid in controlled:
        entry = ent_reg.async_get(eid)
        if entry is None:
            continue
        if entry.device_id:
            device_of[eid] = entry.device_id
        area = entry.area_id
        if not area and entry.device_id and (dev := dev_reg.async_get(entry.device_id)):
            area = dev.area_id
        if area:
            area_of[eid] = area

    result = []
    for domain in ("automation", "script"):
        for ent in _component_entities(hass, domain):
            try:
                out = {"entity": set(), "device": set(), "area": set()}
                _walk(_actions_of(ent, domain), out)
            except Exception:  # noqa: BLE001
                continue
            hits = {eid for eid in controlled if eid in out["entity"]}
            hits |= {eid for eid, dev in device_of.items() if dev in out["device"]}
            hits |= {eid for eid, area in area_of.items() if area in out["area"]}
            if not hits:
                continue
            raw = getattr(ent, "raw_config", None) or {}
            result.append({
                "entity_id": ent.entity_id,
                "name": getattr(ent, "name", None) or ent.entity_id,
                "domain": domain,
                "edit_id": raw.get("id") if domain == "automation" else (ent.entity_id.split(".", 1)[1] if ent.entity_id else None),
                "enabled": (st.state != "off") if (st := hass.states.get(ent.entity_id)) else True,
                "targets": sorted({controlled[e] for e in hits}),
            })
    return sorted(result, key=lambda r: (r["domain"], str(r["name"]).lower()))


def _flat(obj: Any) -> str:
    import json

    try:
        return json.dumps(obj, default=str)
    except Exception:  # noqa: BLE001
        return str(obj)


def recommended_status(hass: HomeAssistant) -> dict[str, dict[str, Any]]:
    """Which of the recommended automations exist (wifi button, Led fel, watchdog)."""
    found: dict[str, dict[str, Any]] = {}
    for ent in _component_entities(hass, "automation"):
        raw = getattr(ent, "raw_config", None) or {}
        text = _flat(raw)
        actions = _flat(raw.get("actions", raw.get("action")))
        info = {"entity_id": ent.entity_id, "name": getattr(ent, "name", None) or ent.entity_id,
                "edit_id": raw.get("id"), "enabled": (st.state != "off") if (st := hass.states.get(ent.entity_id)) else True}
        if "reload_config_entry" in actions and "binary_sensor.sequencer_ok" in text:
            found.setdefault("watchdog", {**info, "ok": True})
        elif "switch.led_fel" in actions:
            ok = "binary_sensor.sequencer_ok" in text and "fault_since_ha_start" in text and "homeassistant" in text
            if "led_fel" not in found or ok:
                found["led_fel"] = {**info, "ok": ok}
        elif "power_button" in text and ("addon_start" in actions or "app_start" in actions):
            found.setdefault("wifi", {**info, "ok": True})
    return found
