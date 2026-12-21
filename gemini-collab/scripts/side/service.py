"""Small authenticated local transport shared by the in-app tab and macOS window."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import time, os, json, threading, hmac, secrets, mimetypes, re, sqlite3
from pathlib import Path
from . import sources, store, agent, memory, progress
from .presence import Presence
from .polling import StateReader
from .runtime import ACCESS, VERSION
import duo

WEB = Path(__file__).with_name("web")
IDLE_NATIVE = 15 * 60
IDLE_LEGACY = 8 * 3600


def token():
    return secrets.token_urlsafe(32)


class Hub:
    def __init__(self):
        self.key = token()
        self.access = {}
        self.presence = Presence()
        self.reader = StateReader()
        self.guard = threading.Lock()
        self.last = time.monotonic()
        self.port = None
        self.shutdown = False

    def idle_timeout(self):
        """Only called during an idle accept interval, never instead of a request."""
        now = time.monotonic()
        elapsed = now - self.last
        if elapsed < IDLE_NATIVE:
            return False
        # Native state requests automatically renew a dropped session. Browser
        # and desktop handles are bound to a port and retain the old lifetime.
        with self.guard:
            if elapsed < IDLE_LEGACY and any(
                info[0] > now and info[4] is None for info in self.access.values()
            ):
                return False
        with store.db() as c:
            active = c.execute(
                "SELECT 1 FROM turns_v2 WHERE state IN ('running','stopping','pending') LIMIT 1"
            ).fetchone()
        if active or agent.refresh_lock.locked():
            self.last = time.monotonic()
            return False
        return self.last <= now - IDLE_NATIVE

    def native_session(self, room, entry):
        # No ticket URL. This key is never given to the iframe or a browser.
        if entry not in ("panel", "file"):
            raise PermissionError
        key, ident = token(), token()
        now = time.monotonic()
        with self.guard:
            self.access = {k: v for k, v in self.access.items() if v[0] > now}
            self.access[key] = (now + 86400, False, room, False, ident)
        self.presence.start(room, ident, entry)
        return dict(key=key, room=room)

    def mint(self, room, desktop):
        ticket = token()
        now = time.monotonic()
        with self.guard:
            self.access = {k: v for k, v in self.access.items() if v[0] > now}
            self.access[ticket] = (now + 120, True, room, desktop, None)
        scope = "desktop" if desktop else room
        state = self.presence.status(room)
        return dict(
            url=f"http://127.0.0.1:{self.port}/?view={scope}#{ticket}",
            room=room,
            visible=bool(state["surface"]),
            browserVisible=state["browserVisible"],
            progressUI=state["browserProgressUI"]
            or (
                state["native"]["visible"] and state["native"].get("progressUI", False)
            ),
            acceptsQuotes=state["browserAcceptsQuotes"]
            or (
                state["native"]["visible"]
                and state["native"].get("acceptsQuotes", False)
            ),
            surface=state["surface"],
        )

    def login(self, ticket):
        with self.guard:
            val = self.access.get(ticket)
            if not val or val[0] < time.monotonic() or not val[1]:
                raise PermissionError
            self.access.pop(ticket)
            session = token()
            self.access[session] = (time.monotonic() + 86400, False, *val[2:])
            return dict(key=session, room=val[2], desktop=val[3])

    def identity(self, credential):
        with self.guard:
            val = self.access.get(credential)
            if not val or val[0] < time.monotonic() or val[1]:
                raise PermissionError
            self.access[credential] = (time.monotonic() + 86400, *val[1:])
            return val[2:]

    def api(self, q, admin, room="", desktop=False, native_id=None):
        op = q["op"]
        self.last = time.monotonic()
        if admin:
            if op == "ping":
                # A still-open 3.4 client checks its protocol version before renewing a
                # panel after an upgrade. Versioned clients check the release as well.
                return dict(
                    version=(
                        "3.5.0"
                        if q.get("client") == "3.5.0"
                        else VERSION if q.get("client") else "3.4.0"
                    ),
                    serverVersion=VERSION,
                    native=self.presence.counts(),
                )
            if op == "selection":
                # Only the local macOS service uses this route. Never use last focus.
                start = time.monotonic()
                target = self.presence.selection_room()
                with store.db() as c:
                    r, p = store.context(c, target)
                text = sources.validate_text(q.get("text"))
                sources.verify_selection(p["root"], r["thread"], text)
                if (
                    time.monotonic() - start > 6
                    or self.presence.selection_room() != target
                ):
                    raise ValueError("侧栏已切换或验证超时，未添加引用。")
                state = store.add_quotes(target, [dict(id=store.uid(), text=text)])
                return dict(added=state["added"], total=len(state["items"]), sent=False)
            if op == "shutdown":
                with store.db() as c:
                    if c.execute(
                        "SELECT 1 FROM turns_v2 WHERE state IN ('running','stopping')"
                    ).fetchone():
                        raise ValueError("还有请求在运行。")
                self.shutdown = True
                return True
            if op == "sync":
                return store.sync(q["payload"])
            if op == "desktop":
                with store.db() as c:
                    rid = store.key(c, "focus")
                    if not rid:
                        row = c.execute(
                            "SELECT id FROM spaces WHERE active=1 ORDER BY position LIMIT 1"
                        ).fetchone()
                        pid = row[0] if row else None
                if not rid and pid:
                    rid = store.switch(pid)
                if not rid:
                    with store.db(True) as c:
                        folder = duo.ROOT / "本机协作"
                        folder.mkdir(exist_ok=True)
                        rid = store.room(
                            c, store.space(c, str(folder), "本机协作", "local")
                        )
                return self.mint(rid, True)
            root, tid = q["root"], q["thread"]
            room = store.find(root, tid)
            if op == "surface":
                return dict(version=VERSION, **self.presence.status(room))
            if op in ("panel", "native") or not room:
                room = store.bind(root, tid, q.get("title", ""))
            if op == "quote":
                state = store.add_quotes(room, sources.quoted(root, tid, q.get("ids")))
                # Give the host a receipt, never the draft or the quoted text.
                return dict(
                    added=state["added"],
                    total=len(state["items"]),
                    sent=False,
                    **self.presence.status(room),
                )
            if op == "panel":
                return self.mint(room, False)
            if op == "native":
                return self.native_session(room, q.get("entry"))
            if op in ("note", "ask", "progress_save"):
                with store.db(True) as c:
                    store.key(c, "focus", room)
            if op == "note":
                return store.note(room, q)
            if op == "brief":
                with store.db() as c:
                    _, p = store.context(c, room)
                if q.get("save"):
                    store.set_prefs(room, dict(brief=q["body"]), [])
                    return dict(saved=True)
                return dict(brief=p["brief"])
            if op == "inbox":
                with store.db() as c:
                    c.execute("BEGIN")
                    scope = progress.read(c, room)["scope"]
                    return [
                        store.visible(x, True)
                        for x in c.execute(
                            store.SELECT
                            + " WHERE t.room=? AND (t.handoff=1 OR (t.kind='ask' AND t.reviewed=0 AND t.state='done' AND COALESCE(ts.scope,'')=?)) ORDER BY t.handoff DESC,t.created DESC LIMIT 8",
                            (room, scope),
                        )
                    ]
        if not admin and op in ("selection", "quote"):
            raise PermissionError
        if desktop:
            room = q.get("room") or room
            if op == "select":
                return store.switch(q["project"], q.get("thread"))
            if op == "threads":
                with store.db() as c:
                    p = store.project(c, q["project"])
                if not p["active"]:
                    raise PermissionError
                return sources.threads(p["root"], q.get("cursor"))
        if not room or q.get("room", room) != room:
            raise PermissionError
        if op == "state":
            state = self.reader.read(room, desktop, admin, q)
            if native_id and not admin and not desktop:
                self.presence.observe(
                    room,
                    native_id,
                    q.get("presence"),
                    isinstance(q.get("quoteRev"), str),
                    q.get("progressUI") is True,
                )
            elif not desktop and not admin:
                self.presence.web(
                    room,
                    q.get("webQuoteReady") is True
                    and isinstance(q.get("quoteRev"), str),
                    q.get("progressUI") is True,
                )
            state.update(versionApp=VERSION, **self.presence.status(room))
            if not admin and q.get("routing") is True:
                state["routing"] = store.roles.presentation()
            return state
        with store.db() as c:
            r, p = store.context(c, room)
        if op == "progress":
            with store.db() as c:
                c.execute("BEGIN")
                info = progress.read(c, room, details=True)
                if admin:
                    info["history"] = info["history"][:3]
                return info
        if op == "progress_save":
            with store.db(True) as c:
                return progress.save(
                    c, room, q["payload"], "codex" if admin else "user"
                )
        if op == "draft_read" and not admin:
            return store.draft_read(room, q.get("aside"))
        if op == "memory":
            with store.db() as c:
                c.execute("BEGIN")
                return memory.snapshot(c, p["id"], editor=not admin)
        if op == "memory_merge" and admin:
            with store.db(True) as c:
                return memory.apply(c, p["id"], q["payload"], trusted=True)
        if op in ("memory_save", "memory_remove") and not admin:
            if (op == "memory_remove") != (q.get("action") == "remove"):
                raise PermissionError
            with store.db(True) as c:
                return memory.apply(c, p["id"], q)
        if op == "quote_update" and not admin:
            return store.edit_quote(room, q)
        if op == "draft_save" and not admin:
            return store.draft_save(room, q)
        if op == "models":
            threading.Thread(target=agent.refresh, daemon=True).start()
            return True
        if op == "prefs":
            return store.set_prefs(
                room, q["prefs"], [x["id"] for x in agent.catalog()["models"]]
            )
        if op == "ask":
            return agent.ask(room, q, "codex" if admin else "user")
        if op == "approve" and not admin:
            return agent.ask(room, q, "codex", True)
        if op == "preview":
            return store.preview(
                room,
                q,
                "codex" if admin or q.get("pendingId") else "user",
                agent.catalog()["default"],
            )
        if op == "show":
            return store.get(room, q["id"])
        if op == "material":
            return store.material(room, q["id"])
        if op == "stop":
            return store.stop(room, q["id"])
        if op == "handoff":
            return store.request_review(room, q["id"])
        if op == "clear" and not admin:
            return store.erase(room)
        if op in ("compute", "compute_pref", "compute_refresh") and not admin:
            import compute

            mode = q["preference"] if op == "compute_pref" else None
            return compute.read(p["root"], mode, op == "compute_refresh")
        if op == "project":
            return sources.project_info(p["root"])
        if op == "history":
            return sources.history(p["root"], r["thread"])
        if op == "files":
            return sources.listing(p["root"], q.get("path", ""))
        if op == "file":
            return sources.contents(p["root"], q["path"])
        if op == "diff":
            return sources.diff(p["root"], q["path"])
        raise PermissionError


class Handler(BaseHTTPRequestHandler):
    server_version = "OrcaDuo"
    sys_version = ""

    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def send(self, status, data, typ="application/json; charset=utf-8"):
        if not isinstance(data, bytes):
            data = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(data)))
        self.send_header(
            "Cache-Control",
            "no-store" if "json" in typ or "html" in typ else "private,max-age=120",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; img-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
        )
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        self.end_headers()
        try:
            self.wfile.write(data)
        except (ConnectionError, OSError):
            pass

    def allowed(self):
        return self.headers.get_all("Host") == [
            "127.0.0.1:" + str(self.server.server_port)
        ]

    def do_GET(self):
        route = self.path.split("?", 1)[0]
        if not self.allowed():
            return self.send(403, {})
        if route == "/":
            route = "/index.html"
        if not re.fullmatch(
            r"/(?:vendor/(?:fonts/)?)?[a-zA-Z0-9_.-]+\.(?:html|js|css|png|svg|woff2)",
            route,
        ):
            return self.send(404, {})
        f = WEB / route[1:]
        if not f.is_file() or f.is_symlink() or WEB not in f.resolve().parents:
            return self.send(404, {})
        typ = mimetypes.guess_type(str(f))[0] or "application/octet-stream"
        self.send(200, f.read_bytes(), typ)

    def do_POST(self):
        h = self.server.hub
        try:
            origin = self.headers.get("Origin")
            if (
                not self.allowed()
                or self.headers.get("Transfer-Encoding")
                or self.headers.get_content_type() != "application/json"
            ):
                raise PermissionError
            if origin and origin != "http://" + self.headers["Host"]:
                raise PermissionError
            n = int(self.headers.get("Content-Length", "0"))
            if not 1 <= n <= 850000:
                raise ValueError("内容过长，请减少材料。")
            cred = self.headers.get("X-Duo-Key", "")
            admin = self.path == "/control"
            if admin:
                if origin or not hmac.compare_digest(cred, h.key):
                    raise PermissionError
            elif self.path == "/api":
                if (
                    not origin
                    or self.headers.get("Sec-Fetch-Site", "same-origin")
                    != "same-origin"
                ):
                    raise PermissionError
                room, desktop, native_id = h.identity(cred)
            elif self.path == "/session" and origin:
                self.rfile.read(n)
                return self.send(200, {"data": h.login(cred)})
            else:
                raise PermissionError
            body = json.loads(self.rfile.read(n))
            if not isinstance(body, dict):
                raise PermissionError
            value = (
                h.api(body, True)
                if admin
                else h.api(body, False, room, desktop, native_id)
            )
            return self.send(200, dict(data=value))
        except PermissionError:
            self.send(
                403,
                dict(
                    error="此面板未授权或连接已过期，请在 Codex 中重新打开 Gemini 面板。"
                ),
            )
        except (FileNotFoundError, NotADirectoryError):
            self.send(400, dict(error="本机没有找到该目录或文件。"))
        except ValueError as e:
            self.send(400, dict(error=str(e)[:250]))
        except (TypeError, KeyError, AttributeError):
            self.send(400, dict(error="请求格式有误，请刷新后重试。"))
        except sqlite3.IntegrityError:
            self.send(409, dict(error="该请求正在处理，未重复发送。"))
        except Exception:
            self.send(500, dict(error="本机操作未完成，请刷新检查已有记录。"))


class Server(ThreadingHTTPServer):
    allow_reuse_address = False
    request_queue_size = 32

    def get_request(self):
        # accept() wakes immediately on a connection even with a long timeout.
        self.timeout = 1
        return super().get_request()

    def handle_timeout(self):
        h = self.hub
        if time.monotonic() - h.last >= 45:
            self.timeout = 15
            if h.idle_timeout():
                h.shutdown = True

    def server_close(self):
        super().server_close()
        if hasattr(self, "hub"):
            self.hub.reader.close()

    def handle_error(self, request, address):
        pass


def run():
    import fcntl

    with open(duo.ROOT / "server.lock", "a") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        store.init()
        with Server(("127.0.0.1", 0), Handler) as srv:
            h = Hub()
            srv.hub = h
            srv.timeout = 1
            h.port = srv.server_port
            tmp = ACCESS.with_suffix(".new")
            tmp.write_text(
                json.dumps({"key": h.key, "port": h.port, "version": VERSION})
            )
            tmp.chmod(0o600)
            tmp.replace(ACCESS)
            threading.Thread(target=agent.refresh, daemon=True).start()
            try:
                while not h.shutdown:
                    srv.handle_request()
                    if (
                        h.reader.connection is not None
                        and time.monotonic() - h.reader.last > 45
                    ):
                        h.reader.close(idle=45)
            finally:
                ACCESS.unlink(missing_ok=True)
