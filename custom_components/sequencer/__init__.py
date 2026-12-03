"""Sequencer – start and stop audio systems (or anything) in sequence, with a sidebar panel."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_HOMEASSISTANT_STOP, Platform
from homeassistant.core import HomeAssistant, ServiceCall
import voluptuous as vol
from homeassistant.helpers.start import async_at_started

from . import websocket
from .const import (
    DOMAIN,
    PANEL_COMPONENT,
    PANEL_ICON,
    PANEL_TITLE,
    PANEL_URL_PATH,
    STATIC_URL,
    VERSION,
)
from .i18n import tr
from .manager import SequencerManager
from .reports import async_get_hub
from .safety import STABLE_SECONDS, async_get_safety
from homeassistant.helpers.event import async_call_later

PLATFORMS = [Platform.SWITCH, Platform.BINARY_SENSOR]

type SequencerConfigEntry = ConfigEntry[SequencerManager]


async def async_setup_entry(hass: HomeAssistant, entry: SequencerConfigEntry) -> bool:
    hub = await async_get_hub(hass)
    safety = await async_get_safety(hass)
    safe = await safety.async_begin_start()
    try:
        await _async_setup(hass, entry, hub, safety, safe)
    except Exception as err:
        # Write a debug report (once per failure) – then let HA show the setup error as usual.
        await safety.async_start_failed(err)
        hub.setup_failed(err, safe_mode=safe)
        await hub.async_flush()
        raise
    hub.setup_ok()

    # A start counts as finished once Sequencer has run stably for a while.
    async def _stable(_now) -> None:
        await safety.async_mark_stable()

    entry.async_on_unload(async_call_later(hass, STABLE_SECONDS, _stable))
    # A clean HA shutdown or reload is not a crash either.
    entry.async_on_unload(hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, _stable))
    return True


async def _async_setup(hass: HomeAssistant, entry: SequencerConfigEntry, hub, safety, safe: bool) -> None:
    manager = SequencerManager(hass)
    manager.reports = hub
    manager.safety = safety
    hub.state_provider = manager.debug_state
    await manager.async_load(safe_mode=safe)
    # Older installs have no choice stored: treat as "yes" (applied once per user, can be undone in the panel).
    manager.start_page = entry.data.get("start_page", True)
    entry.runtime_data = manager
    hass.data[DOMAIN] = manager

    await _async_register_panel(hass)
    websocket.async_register(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)

    async def _create_report(call: ServiceCall) -> None:
        hub.create(call.data.get("reason") or tr(hass, "Rapport skapad av en tjänst"), source="service")

    hass.services.async_register(
        DOMAIN, "create_report", _create_report, schema=vol.Schema({vol.Optional("reason"): str})
    )
    entry.async_on_unload(lambda: hass.services.async_remove(DOMAIN, "create_report"))

    # Remote triggers (e.g. ZHA/Z2M device triggers) need their integrations loaded first.
    async def _start_remotes(_hass: HomeAssistant) -> None:
        await manager.async_setup_remotes()
        manager.async_reset_leds()

    entry.async_on_unload(async_at_started(hass, _start_remotes))


async def async_unload_entry(hass: HomeAssistant, entry: SequencerConfigEntry) -> bool:
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        if safety := hass.data.get(f"{DOMAIN}_safety"):
            await safety.async_mark_stable()
        await entry.runtime_data.async_shutdown()
        if hub := hass.data.get(f"{DOMAIN}_reports"):
            hub.add("setup", "Sequencer unloaded")
            await hub.async_flush()
        frontend.async_remove_panel(hass, PANEL_URL_PATH, warn_if_unknown=False)
        hass.data.pop(DOMAIN, None)
    return unloaded


async def _async_register_panel(hass: HomeAssistant) -> None:
    static_key = f"{DOMAIN}_static_registered"
    if not hass.data.get(static_key):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "frontend"), False)]
        )
        hass.data[static_key] = True

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_COMPONENT,
        sidebar_title=tr(hass, PANEL_TITLE),
        sidebar_icon=PANEL_ICON,
        module_url=f"{STATIC_URL}/sequencer-panel.js?v={VERSION}",
        require_admin=True,
        config={},
    )
