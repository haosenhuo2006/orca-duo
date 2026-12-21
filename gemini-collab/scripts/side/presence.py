"""Volatile renderer evidence. No content, file paths, view keys or remote telemetry."""

from threading import Lock
from time import monotonic

# Longer than two idle poll intervals. Stale observations never bypass fallback.
VISIBLE = 10
# Two idle polls plus headroom. Older frames cannot displace a fresh card.
FRESH = 4.5
LIFETIME = 86400


class Presence:
    def __init__(self):
        self.lock = Lock()
        self.native = {}
        self.browser = {}

    def start(self, room, ident, entry):
        with self.lock:
            now = monotonic()
            self.native = {
                k: v for k, v in self.native.items() if now - v["seen"] < LIFETIME
            }
            if len(self.native) >= 256:
                self.native.pop(min(self.native, key=lambda k: self.native[k]["seen"]))
            self.native[ident] = dict(
                room=room,
                seen=now,
                stage="bound",
                entry=entry,
                mode="",
                host="",
                frame=None,
            )

    def web(self, room, accepts_quotes=False, progress_ui=False):
        with self.lock:
            now = monotonic()
            if len(self.browser) > 128:
                self.browser = {k: v for k, v in self.browser.items() if now - v[0] < 7}
            self.browser[room] = (now, accepts_quotes, progress_ui)

    def observe(self, room, ident, details, accepts_quotes=False, progress_ui=False):
        with self.lock:
            row = self.native.get(ident)
            if not row or row["room"] != room:
                raise PermissionError
            row["seen"] = monotonic()
            if row["stage"] == "bound":
                row["stage"] = "connected"
            if not isinstance(details, dict):
                return
            # An opaque session comes only from the local native transport. Keep only enums.
            if details.get("visible") is not True:
                row["frame"] = None
                return
            if details.get("mounted") is not True:
                return
            mode = details.get("mode")
            host = details.get("host")
            row["mode"] = mode if mode in ("fullscreen", "inline") else "unknown"
            row["host"] = (
                host if host in ("codex", "chatgpt", "test", "other") else "other"
            )
            row["acceptsQuotes"] = accepts_quotes
            row["progressUI"] = progress_ui
            row["frame"] = row["seen"]
            if details.get("interaction") is True:
                row["stage"] = "interactive"
            elif row["stage"] != "interactive":
                row["stage"] = "rendered"

    @staticmethod
    def active(row, now):
        return row["frame"] is not None and now - row["frame"] < VISIBLE

    def selection_room(self):
        """macOS Services has no thread ID. Refuse stale, absent or ambiguous panels."""
        with self.lock:
            now = monotonic()
            live = [r for r in self.native.values() if self.active(r, now)]
            ready_web = {
                room
                for room, (seen, ready, _) in self.browser.items()
                if ready and now - seen < FRESH
            }
            rooms = {r["room"] for r in live} | ready_web
            if len(rooms) > 1:
                raise ValueError("有多个 Gemini 侧栏，请把选中文字拖到目标面板。")
            if not ready_web and not any(
                r["mode"] == "fullscreen"
                and r["host"] in ("codex", "chatgpt")
                and r.get("acceptsQuotes")
                and now - r["frame"] < FRESH
                for r in live
            ):
                raise ValueError(
                    "请在当前主对话打开新版 Gemini 侧栏，等面板显示后再引用。"
                )
            return rooms.pop()

    def status(self, room):
        with self.lock:
            now = monotonic()
            web_seen, web_ready, web_progress = self.browser.get(
                room, (-1000, False, False)
            )
            web = now - web_seen < 7
            rows = [
                v
                for v in self.native.values()
                if v["room"] == room and now - v["seen"] < LIFETIME
            ]
            # A thread can keep its inline card mounted beside the expanded sidebar.
            # Report one intact view. A closed sidebar can stop polling silently.
            def priority(view):
                live = self.active(view, now)
                prefer = (
                    live
                    and view["mode"] == "fullscreen"
                    and now - view["frame"] < FRESH
                )
                return live, prefer, view["seen"]

            row = max(rows, key=priority, default=None)
            visible = bool(row and self.active(row, now))
            result = dict(stage="idle", visible=visible)
            if row:
                result["acceptsQuotes"] = bool(row.get("acceptsQuotes"))
                result["progressUI"] = bool(row.get("progressUI"))
                result.update({k: row[k] for k in ("stage", "mode", "entry", "host")})
            return dict(
                surface="native" if visible else "browser" if web else "",
                browserVisible=web,
                browserProgressUI=web and web_progress,
                browserAcceptsQuotes=web_ready and now - web_seen < FRESH,
                native=result,
            )

    def counts(self):
        with self.lock:
            now = monotonic()
            rows = [v for v in self.native.values() if now - v["seen"] < LIFETIME]
            return dict(
                active=sum(self.active(v, now) for v in rows),
                rendered=any(
                    v["frame"] is not None or v["stage"] in ("rendered", "interactive")
                    for v in rows
                ),
                interactive=any(v["stage"] == "interactive" for v in rows),
                connected=any(v["stage"] != "bound" for v in rows),
                bound=bool(rows),
            )
