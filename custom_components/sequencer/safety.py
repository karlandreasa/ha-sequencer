"""Safe mode and backups of the settings.

Safe mode
---------
Every start of Sequencer is counted as "unfinished" until it has run stably for a
while. If several starts in a row never get there – Sequencer fails to start, or HA
keeps restarting – the next start is made in *safe mode*: with empty settings, as after
a new installation. The user's own settings are kept untouched (and also saved as a
backup) and the panel explains what happened. If Sequencer works in safe mode, the
problem is in the settings; if it fails in safe mode too, it is in Sequencer itself.

Backups
-------
The settings are backed up every time they are saved (the previous version), when
safe mode starts, and before a restore. Backups are stored compressed.
"""

from __future__ import annotations

import base64
from copy import deepcopy
import json
import time
from typing import Any
import uuid
import zlib

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN, VERSION

STORE_VERSION = 1
UNFINISHED_LIMIT = 3  # this many unfinished starts in a row → the next start is in safe mode
STABLE_SECONDS = 60  # a start counts as finished when Sequencer has run this long
BACKUPS_MAX = 15


def _pack(cfg: dict[str, Any]) -> str:
    return base64.b64encode(zlib.compress(json.dumps(cfg, separators=(",", ":")).encode(), 9)).decode()


def _unpack(blob: str) -> dict[str, Any]:
    return json.loads(zlib.decompress(base64.b64decode(blob)))


def summary(cfg: dict[str, Any] | None) -> dict[str, int]:
    cfg = cfg or {}
    return {
        "nodes": len(cfg.get("nodes", [])),
        "zones": len([z for z in cfg.get("zones", []) if not z.get("standalone")]),
        "sequences": len([z for z in cfg.get("zones", []) if z.get("standalone")]),
        "remotes": len(cfg.get("remotes", [])),
    }


class Safety:
    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._boot: Store[dict[str, Any]] = Store(hass, STORE_VERSION, f"{DOMAIN}.boot")
        self._backups: Store[dict[str, Any]] = Store(hass, STORE_VERSION, f"{DOMAIN}.backups")
        self.boot: dict[str, Any] = {}
        self.backups: list[dict[str, Any]] = []

    async def async_load(self) -> None:
        self.boot = await self._boot.async_load() or {}
        self.backups = (await self._backups.async_load() or {}).get("backups", [])

    # ------------------------------------------------------------- safe mode
    @property
    def safe_mode(self) -> bool:
        return bool(self.boot.get("safe"))

    async def async_begin_start(self) -> bool:
        """Count this start. Returns True if it must be made in safe mode."""
        unfinished = int(self.boot.get("unfinished", 0))
        if not self.safe_mode and unfinished >= UNFINISHED_LIMIT:
            self.boot.update(safe=True, safe_since=time.time(), safe_attempts=unfinished,
                             safe_reason=self.boot.get("last_error") or "")
        self.boot["unfinished"] = unfinished + 1
        await self._boot.async_save(self.boot)  # now – the next thing could be a crash
        return self.safe_mode

    async def async_start_failed(self, err: BaseException) -> None:
        self.boot["last_error"] = f"{type(err).__name__}: {err}"
        await self._boot.async_save(self.boot)

    async def async_mark_stable(self) -> None:
        if self.boot.get("unfinished") or self.boot.get("last_error"):
            self.boot["unfinished"] = 0
            self.boot.pop("last_error", None)
            await self._boot.async_save(self.boot)

    async def async_save_boot(self) -> None:
        await self._boot.async_save(self.boot)

    async def async_leave_safe_mode(self) -> None:
        self.boot = {"unfinished": 0}
        await self._boot.async_save(self.boot)

    def info(self) -> dict[str, Any] | None:
        if not self.safe_mode:
            return None
        return {
            "since": self.boot.get("safe_since"),
            "attempts": self.boot.get("safe_attempts"),
            "reason": self.boot.get("safe_reason"),
            "backup_id": self.boot.get("safe_backup"),
            "report_id": self.boot.get("safe_report"),
        }

    # ------------------------------------------------------------- backups
    def _save_backups(self) -> None:
        self._backups.async_delay_save(lambda: {"backups": self.backups}, 1)

    def add_backup(self, cfg: dict[str, Any], note: str, *, dedupe: bool = True, manual: bool = False) -> dict[str, Any] | None:
        if not manual and (not cfg or not (cfg.get("nodes") or cfg.get("zones") or cfg.get("remotes"))):
            return None  # nothing worth keeping
        packed = _pack(cfg)
        if dedupe and not manual and self.backups and self.backups[0]["packed"] == packed:
            return self.backups[0]
        entry = {"id": uuid.uuid4().hex[:10], "time": time.time(), "note": note, "version": VERSION,
                 "manual": manual, **summary(cfg), "packed": packed}
        self.backups.insert(0, entry)
        # Only automatic copies are rotated; copies made by hand stay until removed.
        autos = [b for b in self.backups if not b.get("manual")]
        for old in autos[BACKUPS_MAX:]:
            self.backups.remove(old)
        self._save_backups()
        return entry

    def rename_backup(self, backup_id: str, note: str) -> bool:
        b = next((x for x in self.backups if x["id"] == backup_id), None)
        if b is None:
            return False
        b["note"] = note.strip()[:120] or b["note"]
        self._save_backups()
        return True

    def get_backup(self, backup_id: str) -> dict[str, Any] | None:
        b = next((x for x in self.backups if x["id"] == backup_id), None)
        return deepcopy(_unpack(b["packed"])) if b else None

    def delete_backup(self, backup_id: str) -> None:
        self.backups = [b for b in self.backups if b["id"] != backup_id]
        self._save_backups()

    def list_backups(self) -> list[dict[str, Any]]:
        return [{k: v for k, v in b.items() if k != "packed"} for b in self.backups]

    async def async_store_safe_backup(self, cfg: dict[str, Any], note: str) -> None:
        entry = self.add_backup(cfg, note, dedupe=False)
        self.boot["safe_backup"] = entry["id"] if entry else None
        await self._boot.async_save(self.boot)


async def async_get_safety(hass: HomeAssistant) -> Safety:
    key = f"{DOMAIN}_safety"
    s: Safety | None = hass.data.get(key)
    if s is None:
        s = Safety(hass)
        hass.data[key] = s
        await s.async_load()
    return s
