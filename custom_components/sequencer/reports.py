"""Debug reports.

A journal of what Sequencer did (actions, results, errors, health changes …) and the
latest warnings/errors from Sequencer's own log are kept in memory and saved to disk
now and then, so they survive a crash or reload. A report is a snapshot of these plus
state, versions and an optional traceback. Reports are listed under Settings in the
panel.

Reports are created:
- when Sequencer fails to start (once until it has started successfully again),
- when Sequencer logs an unexpected exception (once per kind per session),
- by the service sequencer.create_report (e.g. from a watchdog automation),
- by hand from the panel.
"""

from __future__ import annotations

from collections import deque
import logging
import time
import traceback
from typing import Any
import uuid

from homeassistant.const import __version__ as HA_VERSION
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .const import DOMAIN, VERSION
from .i18n import tr

_LOGGER = logging.getLogger(__name__)
PACKAGE_LOGGER = __name__.rsplit(".", 1)[0]  # custom_components.sequencer

STORE_VERSION = 1
JOURNAL_MAX = 300
LOG_MAX = 150
REPORTS_MAX = 25
DATA_KEY = f"{DOMAIN}_reports"


class _LogBuffer(logging.Handler):
    """Collects Sequencer's own warnings and errors (never changes what is logged)."""

    def __init__(self, hub: ReportHub) -> None:
        super().__init__(logging.WARNING)
        self._hub = hub

    def emit(self, record: logging.LogRecord) -> None:
        try:
            text = record.getMessage()
            exc = "".join(traceback.format_exception(*record.exc_info)) if record.exc_info else None
            entry = {"t": record.created, "level": record.levelname, "logger": record.name, "msg": text}
            if exc:
                entry["exc"] = exc
            self._hub.log.append(entry)
            self._hub.schedule_save()
            if exc and record.levelno >= logging.ERROR and record.name != __name__:
                self._hub.on_exception(record, text, exc)
        except Exception:  # noqa: BLE001 – logging must never fail
            pass


class ReportHub:
    """Journal, log buffer and stored reports. One per HA instance, lives across reloads."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.journal: deque[dict[str, Any]] = deque(maxlen=JOURNAL_MAX)
        self.log: deque[dict[str, Any]] = deque(maxlen=LOG_MAX)
        self.reports: list[dict[str, Any]] = []
        self.setup_failure_reported = False
        self._seen_exceptions: set[str] = set()
        self._journal_store: Store[dict[str, Any]] = Store(hass, STORE_VERSION, f"{DOMAIN}.journal")
        self._report_store: Store[dict[str, Any]] = Store(hass, STORE_VERSION, f"{DOMAIN}.reports")
        self._handler = _LogBuffer(self)
        self.state_provider = None  # set by the manager: () -> dict
        # True once something went wrong (failed start, unexpected error, watchdog report).
        # Lives in memory only, so it is cleared when the whole of HA restarts – not by a reload.
        self.fault_since_start = False
        self.listeners: list = []

    async def async_load(self) -> None:
        data = await self._journal_store.async_load() or {}
        self.journal.extend(data.get("journal", [])[-JOURNAL_MAX:])
        self.log.extend(data.get("log", [])[-LOG_MAX:])
        rep = await self._report_store.async_load() or {}
        self.reports = rep.get("reports", [])
        self.setup_failure_reported = rep.get("setup_failure_reported", False)
        logging.getLogger(PACKAGE_LOGGER).addHandler(self._handler)

    def remove_handler(self) -> None:
        logging.getLogger(PACKAGE_LOGGER).removeHandler(self._handler)

    # ------------------------------------------------------------- journal
    @callback
    def add(self, kind: str, msg: str, **extra: Any) -> None:
        entry = {"t": time.time(), "kind": kind, "msg": msg}
        if extra:
            entry.update(extra)
        self.journal.append(entry)
        self.schedule_save()

    def schedule_save(self) -> None:
        self._journal_store.async_delay_save(
            lambda: {"journal": list(self.journal), "log": list(self.log)}, 5
        )

    async def async_flush(self) -> None:
        await self._journal_store.async_save({"journal": list(self.journal), "log": list(self.log)})

    # ------------------------------------------------------------- reports
    def _save_reports(self) -> None:
        self._report_store.async_delay_save(
            lambda: {"reports": self.reports, "setup_failure_reported": self.setup_failure_reported}, 1
        )

    @staticmethod
    def _signature(reason: str, source: str, exc: str | None) -> str:
        last = exc.strip().splitlines()[-1] if exc else ""
        return f"{source}|{reason}|{last}"

    @callback
    def create(self, reason: str, *, source: str = "manual", exc: str | None = None) -> dict[str, Any]:
        sig = self._signature(reason, source, exc)
        if source != "manual":
            self.fault_since_start = True
            same = next((r for r in self.reports if r.get("signature") == sig), None)
            if same is not None:
                # The same problem again: no new report – count it on the existing one.
                now = time.time()
                same["count"] = same.get("count", 1) + 1
                same["last_time"] = now
                same.setdefault("times", [same["time"]]).append(now)
                del same["times"][:-50]
                self._save_reports()
                self.add("report", f"Same problem again (x{same['count']}): {reason}")
                for listener in list(self.listeners):
                    listener()
                return same
        state = None
        if self.state_provider:
            try:
                state = self.state_provider()
            except Exception as err:  # noqa: BLE001
                state = {"error": str(err)}
        report = {
            "id": uuid.uuid4().hex[:12],
            "signature": sig,
            "count": 1,
            "time": time.time(),
            "reason": reason,
            "source": source,
            "version": VERSION,
            "ha_version": HA_VERSION,
            "language": self.hass.config.language,
            "traceback": exc,
            "state": state,
            "journal": list(self.journal),
            "log": list(self.log),
        }
        self.reports.insert(0, report)
        del self.reports[REPORTS_MAX:]
        self._save_reports()
        self.add("report", f"Report created: {reason}")
        _LOGGER.info("Sequencer debug report created: %s", reason)
        for listener in list(self.listeners):
            listener()
        return report

    @callback
    def on_exception(self, record: logging.LogRecord, text: str, exc: str) -> None:
        key = f"{record.name}:{text}:{exc.strip().splitlines()[-1] if exc else ''}"
        if key in self._seen_exceptions:
            return
        self._seen_exceptions.add(key)
        self.hass.loop.call_soon_threadsafe(
            lambda: self.create(tr(self.hass, "Oväntat fel: {text}", text=text), source="exception", exc=exc)
        )

    @callback
    def setup_failed(self, exc: BaseException) -> None:
        tb = "".join(traceback.format_exception(type(exc), exc, exc.__traceback__))
        self.add("setup", f"Setup failed: {exc!r}")
        self.fault_since_start = True
        if self.setup_failure_reported:
            return
        self.setup_failure_reported = True
        self.create(tr(self.hass, "Sequencer kunde inte starta: {err}", err=str(exc)), source="setup", exc=tb)

    @callback
    def setup_ok(self) -> None:
        self.add("setup", f"Sequencer {VERSION} started")
        if self.setup_failure_reported:
            self.setup_failure_reported = False
            self._save_reports()

    @callback
    def delete(self, report_id: str | None) -> None:
        self.reports = [] if report_id is None else [r for r in self.reports if r["id"] != report_id]
        self._save_reports()
        for listener in list(self.listeners):
            listener()


async def async_get_hub(hass: HomeAssistant) -> ReportHub:
    hub: ReportHub | None = hass.data.get(DATA_KEY)
    if hub is None:
        hub = ReportHub(hass)
        hass.data[DATA_KEY] = hub
        await hub.async_load()
    return hub
