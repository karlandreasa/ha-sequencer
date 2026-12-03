"""Settings → Devices & services → Sequencer → ⋮ → Download diagnostics.

Same content as a debug report (setup, events, logs, state) but freshly collected.
"""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.core import HomeAssistant

from . import SequencerConfigEntry
from .reports import async_get_hub

TO_REDACT = {"password", "username", "token", "secret"}


async def async_get_config_entry_diagnostics(hass: HomeAssistant, entry: SequencerConfigEntry) -> dict[str, Any]:
    hub = await async_get_hub(hass)
    manager = entry.runtime_data
    return async_redact_data(
        {
            "system": hub.system,
            "setup_text": manager.debug_state().get("setup_text"),
            "state": manager.debug_state(),
            "journal": list(hub.journal),
            "log": list(hub.log),
            "other_log": list(hub.other),
            "reports": [{k: r.get(k) for k in ("id", "time", "reason", "source", "count", "last_time", "version")} for r in hub.reports],
        },
        TO_REDACT,
    )
