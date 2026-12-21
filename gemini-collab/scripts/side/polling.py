"""Low-cost change checks for an open panel. No message or prompt cache."""

import sqlite3
import threading
import time
from collections import OrderedDict

import duo
from . import agent, store


class StateReader:
    """One serialized, query-only SQLite handle for all windows in this service.

    SQLite data_version is meaningful across reads on the same connection.
    All application writes use other connections. No read transaction survives
    a call, so the handle does not pin a WAL snapshot during a long answer.
    """

    def __init__(self):
        self.lock = threading.Lock()
        self.connection = None
        self.identity = None
        self.last = 0
        self.marks = OrderedDict()

    def _close(self):
        if self.connection is not None:
            self.connection.close()
            self.connection = None
        self.marks.clear()
        self.identity = None

    def close(self, idle=0):
        with self.lock:
            if time.monotonic() - self.last >= idle:
                self._close()

    def _connection(self):
        self.last = time.monotonic()
        info = duo.DB.stat()
        identity = info.st_dev, info.st_ino
        if self.identity != identity:
            self._close()
            c = sqlite3.connect(
                duo.DB.as_uri() + "?mode=rw",
                uri=True,
                timeout=1,
                check_same_thread=False,
                isolation_level=None,
                cached_statements=8,
            )
            c.row_factory = sqlite3.Row
            c.execute("PRAGMA query_only=ON")
            c.execute("PRAGMA cache_size=-128")
            self.connection = c
            self.identity = identity
        return self.connection

    def read(self, room, desktop, admin, query):
        aside = (
            not admin and query.get("progressUI") is True and query.get("aside") is True
        )
        count = min(500, max(10, int(query.get("count", 35))))
        scope = room, desktop, aside, count
        known = query.get("known", "")
        catalog_key = query.get("catalogKey")
        quote_rev = None if admin else query.get("quoteRev")
        with self.lock:
            c = self._connection()
            # Capture before reading. A commit while building the response will
            # invalidate the stamp on the next poll, even for external writers.
            clock = c.execute("PRAGMA data_version").fetchone()[0]
            stamp = clock, known, catalog_key, agent.refresh_lock.locked()
            if known and self.marks.get(scope) == stamp:
                self.marks.move_to_end(scope)
                state = dict(same=True, catalogKey=catalog_key)
                # The draft is independent of the timeline. It may also expire
                # just by the passage of time, without a database write.
                if isinstance(quote_rev, str):
                    changed = store.quotes(c, room, quote_rev)
                    if changed is not None:
                        state["quotes"] = changed
                return state

            state = store.snap(
                room, desktop, known, count, query.get("previous"), quote_rev, aside
            )
            cat = agent.catalog()
            epoch = (
                str(cat.get("updated", ""))
                + str(bool(cat.get("refreshing")))
                + str(cat.get("auth", ""))
                + str(cat.get("error", ""))
            )
            state["catalogKey"] = epoch
            if catalog_key != epoch:
                state["catalog"] = cat
            self.marks[scope] = (
                clock,
                state.get("version", known),
                epoch,
                bool(cat.get("refreshing")),
            )
            self.marks.move_to_end(scope)
            if len(self.marks) > 32:
                self.marks.popitem(last=False)
            return state
