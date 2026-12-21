"""Gemini-only execution. No Codex CLI generation is started here."""

import json
import os
import re
import subprocess as sp
import tempfile
import threading
import time
import selectors
import duo
from . import store, sources

refresh_lock = threading.Lock()


def version():
    try:
        p = sp.run(
            [duo.AGY, "--version"],
            stdin=sp.DEVNULL,
            capture_output=True,
            timeout=6,
            text=True,
            env=sources.clean_env(),
        )
        return p.stdout.strip()[:60]
    except (OSError, sp.TimeoutExpired):
        return ""


def catalog():
    with store.db() as c:
        data = json.loads(store.key(c, "catalog") or "{}")
    data.setdefault("models", [])
    data["default"] = next(
        (v["id"] for v in data["models"] if v["id"].endswith("-medium")),
        next((v["id"] for v in data["models"]), ""),
    )
    data["refreshing"] = refresh_lock.locked()
    return data


def parse_catalog(text):
    found = {}
    for line in text.splitlines():
        row = line.strip().split(None, 1)
        if not row or not re.fullmatch(r"gemini-[A-Za-z0-9._-]+", row[0]):
            continue
        slug = row[0]
        title = row[1].strip() if len(row) > 1 else slug
        m = re.search(r"-(low|medium|high|xhigh|max|none)$", slug)
        effort = m.group(1) if m else ""
        family = slug[: m.start()] if m else slug
        name = re.sub(r"(?i)\s*\((low|medium|high|xhigh|max|none)\)\s*$", "", title)
        found[slug] = dict(
            id=slug, name=name, family=family, effort=effort, label=title
        )
    return list(found.values())


def refresh():
    if not refresh_lock.acquire(False):
        return
    try:
        data = catalog()
        data["version"] = version()
        data["auth"] = duo.check([duo.AGY, "login", "--status"])
        data["error"] = ""
        try:
            if data["auth"] == "ok":
                p = sp.run(
                    [duo.AGY, "models"],
                    cwd=duo.ROOT,
                    stdin=sp.DEVNULL,
                    capture_output=True,
                    text=True,
                    timeout=32,
                    env=sources.clean_env(),
                )
                rows = parse_catalog(p.stdout)
                if p.returncode or not rows:
                    raise ValueError
                data.update(models=rows, updated=time.time())
            else:
                data["error"] = "请在终端运行 agy login 完成 Google 登录，再刷新。"
        except (ValueError, OSError, sp.TimeoutExpired):
            data["error"] = (
                "型号列表暂时不可用。已保存的型号仍可尝试，失败时不会自动切换。"
            )
        with store.db(True) as c:
            store.key(c, "catalog", json.dumps(data, ensure_ascii=False))
    finally:
        refresh_lock.release()


def available():
    cat = catalog()
    if not cat["models"]:
        if refresh_lock.locked():
            with refresh_lock:
                pass
        if not catalog()["models"]:
            refresh()
        cat = catalog()
    return cat["default"], [m["id"] for m in cat["models"]]


def error_message(code):
    if re.search(
        r"agent not found|unknown agent|no agent named|agent .+not found|flag provided but not defined.+agent",
        code,
        re.I,
    ):
        return (
            "当前 Antigravity 无法加载只读配置。请检查 agy 版本。没有自动改用其他模式。"
        )
    if re.search("unauth|sign in|login|authentication", code, re.I):
        return "Antigravity 登录已失效。请用 agy login 登录。"
    if re.search("quota|capacity|resource.exhausted|rate.limit|429", code, re.I):
        return "该型号暂时没有可用额度或已限流。请稍后重试，或手动切换型号。"
    if re.search(
        "unavailable model|unsupported model|model not found|invalid model|unknown model",
        code,
        re.I,
    ):
        return "该型号当前不可用，请刷新列表并手动选择。"
    if re.search("timeout|timed out|deadline exceeded", code, re.I):
        return "Gemini 请求超时，未自动重发。"
    if re.search("permission|denied", code, re.I):
        return "模型或工具权限不足，本次请求未完成。"
    return "Antigravity 没有返回完整回答。请检查账号、型号和网络，再决定是否重试。"


class Response:
    PREVIEW_LIMIT = 160000

    def __init__(self):
        self.parts = {}
        self._preview = ""
        self._remaining = self.PREVIEW_LIMIT
        self.actual = ""
        self.final = None
        self.usage = {}
        self.error = ""

    def accept(self, item):
        event = item.get("event")
        if event == "init":
            model = item.get("init", {}).get("model")
            if isinstance(model, str) and re.fullmatch(
                r"gemini-[A-Za-z0-9._-]+", model
            ):
                self.actual = model
        elif event == "step_update":
            step = item.get("step_update") or {}
            if step.get("step_type") == "agent_response" and isinstance(
                step.get("text_delta"), str
            ):
                # Buffer only the visible preview. A successful final response
                # arrives separately and is never truncated to the preview size.
                if self._remaining <= 0 or not step["text_delta"]:
                    return
                i = step.get("step_index", 0)
                if i not in self.parts:
                    if self.parts:
                        self._remaining -= 2
                    self.parts[i] = []
                part = step["text_delta"][: max(0, self._remaining)]
                self.parts[i].append(part)
                self._remaining -= len(part)
                self._preview = None
            if step.get("step_type") == "tool":
                raise ValueError(
                    "Gemini 尝试调用工具，已停止本轮。仅支持基于所选材料的分析。"
                )
        elif event == "result":
            r = item.get("result") or {}
            if r.get("status") == "SUCCESS" and isinstance(r.get("response"), str):
                self.final = r["response"].strip()
                self.usage = {
                    k: v
                    for k, v in (r.get("usage") or {}).items()
                    if k in ("input_tokens", "output_tokens", "total_tokens")
                    and isinstance(v, int)
                }
            else:
                self.error = str(r.get("error", ""))

    @property
    def partial(self):
        if self._preview is None:
            for chunks in self.parts.values():
                if len(chunks) > 1:
                    chunks[:] = ["".join(chunks)]
            self._preview = "\n\n".join(v[0] for v in self.parts.values())[
                : self.PREVIEW_LIMIT
            ]
        return self._preview


def consult(prompt, model, output, tick):
    """Share one guarded text-only CLI path between the side panel and the desktop."""
    if duo.check([duo.AGY, "login", "--status"]) != "ok":
        raise ValueError("请在终端用 agy login 登录 Antigravity，再刷新。")
    packet = memoryview(
        (
            json.dumps(
                {"event": "user", "message": {"content": prompt}}, ensure_ascii=False
            )
            + "\n"
        ).encode()
    )
    tick()
    with (
        tempfile.TemporaryDirectory(dir=duo.ROOT) as cwd,
        tempfile.TemporaryFile() as err,
        selectors.DefaultSelector() as events,
    ):
        cmd = duo.analysis_command(cwd, model)
        p = sp.Popen(
            cmd,
            cwd=cwd,
            env=sources.clean_env(),
            stdin=sp.PIPE,
            stdout=sp.PIPE,
            stderr=err,
            start_new_session=True,
            bufsize=0,
        )
        try:
            for f in (p.stdin, p.stdout):
                os.set_blocking(f.fileno(), False)
            events.register(p.stdout, selectors.EVENT_READ)
            start = time.monotonic()
            next_check = start
            accepted = False
            end_of_stream = False
            buf = bytearray()
            while not end_of_stream:
                now = time.monotonic()
                if now - start > 620:
                    raise ValueError("本次调用超过 620 秒，已停止。")
                if not accepted and now - start > 30:
                    raise ValueError(
                        "Antigravity 未及时确认只读配置和型号，本轮问题未发出。"
                    )
                if now >= next_check:
                    next_check = now + 0.24
                    tick()
                for key, _ in events.select(0.24):
                    if key.fileobj == p.stdin:
                        try:
                            written = os.write(p.stdin.fileno(), packet[:16384])
                        except BlockingIOError:
                            continue
                        except BrokenPipeError:
                            raise ValueError(
                                "Antigravity 在接收问题时退出，请先检查状态。"
                            )
                        packet = packet[written:]
                        if not packet:
                            events.unregister(p.stdin)
                            p.stdin.close()
                        continue
                    try:
                        chunk = os.read(p.stdout.fileno(), 65536)
                    except BlockingIOError:
                        continue
                    if not chunk:
                        end_of_stream = True
                    buf.extend(chunk or b"\n")
                    if len(buf) > 8 * 1024 * 1024:
                        raise ValueError("Antigravity 返回的数据行过长，请分段处理。")
                    while b"\n" in buf:
                        line, _, rest = buf.partition(b"\n")
                        buf = rest
                        try:
                            item = json.loads(line)
                        except (ValueError, UnicodeError):
                            continue
                        if not isinstance(item, dict):
                            continue
                        if item.get("event") == "init":
                            init = item.get("init") or {}
                            if accepted:
                                raise ValueError(
                                    "Antigravity 重置了本轮连接，未重复发送。"
                                )
                            if init.get("agent") != "orca-review":
                                raise ValueError(
                                    "未加载只读分析配置，本轮问题未发出。请检查 agy 版本。"
                                )
                            if init.get("model") != model:
                                raise ValueError(
                                    "CLI 返回的型号与选择不符，本轮问题未发出。请刷新模型列表。"
                                )
                            if init.get("permission_mode") not in (
                                "request-review",
                                "plan",
                            ):
                                raise ValueError(
                                    "CLI 的权限模式与预期不符，本轮问题未发出。"
                                )
                            tick()
                            accepted = True
                            events.register(p.stdin, selectors.EVENT_WRITE)
                        output.accept(item)
            p.wait(timeout=6)
            if p.returncode or output.error or not output.final:
                err.seek(0)
                raise ValueError(
                    error_message(
                        output.error + " " + err.read(12000).decode(errors="replace")
                    )
                )
            if not accepted or packet:
                raise ValueError(
                    "Antigravity 未确认接收问题。请先核查本次请求，避免重复提交。"
                )
            return output.final
        finally:
            duo.terminate(p)
            p.stdin.close()
            p.stdout.close()


def run(rid, id):
    output = Response()
    last = ""

    def check():
        nonlocal last
        text = output.partial
        store.stream(c, rid, id, last, text, output.actual)
        last = text

    try:
        d = store.material(rid, id)
        if d["turn"]["state"] != "running":
            store.finish(rid, id, "cancelled")
            return
        with store.db() as c:
            consult(d["prompt"], d["turn"]["model"], output, check)
        store.finish(
            rid, id, "done", output.final, actual=output.actual, usage=output.usage
        )
    except Exception as exc:
        msg = (
            str(exc)
            if type(exc) is ValueError
            else "本机调用异常，未自动重试。请检查 CLI 与连接。"
        )
        store.finish(rid, id, "failed", error=msg, actual=output.actual)


def ask(rid, q, actor, approve=False):
    default, models = available()
    if not models:
        raise ValueError(catalog().get("error") or "未获取到可用型号。")
    turn, launch = store.create(rid, q, actor, default, models, approve)
    if launch:
        threading.Thread(target=run, args=(rid, turn["id"]), daemon=True).start()
    return turn
