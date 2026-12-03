"""Heartbeat: binary_sensor.sequencer_ok.

On while Sequencer is loaded and running. The attribute last_heartbeat is updated
every HEARTBEAT_SECONDS. An automation can treat "not on" or a stale heartbeat as
Sequencer having stopped working (e.g. reload the integration, then light an LED).
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from homeassistant.components.binary_sensor import BinarySensorEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from . import SequencerConfigEntry
from .const import DOMAIN, VERSION
from .i18n import tr
from .manager import SequencerManager

HEARTBEAT_SECONDS = 15


async def async_setup_entry(
    hass: HomeAssistant,
    entry: SequencerConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    async_add_entities([SequencerOk(entry.runtime_data)])


class SequencerOk(BinarySensorEntity):
    _attr_should_poll = False
    _attr_icon = "mdi:heart-pulse"
    # The heartbeat changes every few seconds – keep it out of the history database.
    _unrecorded_attributes = frozenset({"last_heartbeat"})

    def __init__(self, manager: SequencerManager) -> None:
        self._manager = manager
        self._attr_unique_id = f"{DOMAIN}_heartbeat"
        self._attr_name = tr(manager.hass, "Sekvensstyrning OK")
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, "sequencer")},
            name=tr(manager.hass, "Sekvensstyrning"),
            manufacturer="Sequencer",
            sw_version=VERSION,
        )
        self._last = dt_util.utcnow()
        # Same entity_id in every language, so the watchdog automation can rely on it.
        self.entity_id = "binary_sensor.sequencer_ok"

    @property
    def is_on(self) -> bool:
        return True

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        hub = self.hass.data.get(f"{DOMAIN}_reports") if self.hass else None
        return {
            "last_heartbeat": self._last.isoformat(),
            "version": VERSION,
            # Something has gone wrong since HA was started (only an HA restart clears it).
            "fault_since_ha_start": bool(hub and hub.fault_since_start),
        }

    async def async_added_to_hass(self) -> None:
        @callback
        def _beat(_now=None) -> None:
            self._last = dt_util.utcnow()
            self.async_write_ha_state()

        self.async_on_remove(async_track_time_interval(self.hass, _beat, timedelta(seconds=HEARTBEAT_SECONDS)))
        if hub := self.hass.data.get(f"{DOMAIN}_reports"):
            hub.listeners.append(_beat)
            self.async_on_remove(lambda: hub.listeners.remove(_beat) if _beat in hub.listeners else None)
