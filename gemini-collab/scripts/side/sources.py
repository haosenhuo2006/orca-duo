"""User-selected local context. No project content is sent by this module."""

import contextlib
import html
import json
import os
import re
import stat
import subprocess
import threading
import time
import unicodedata
from pathlib import Path
import duo
from .runtime import SENSITIVE, LIMIT, validate_text, clean_env

ID = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F-]{27,35}")
IGNORED = {
    "node_modules",
    "__pycache__",
    "venv",
    "env",
    "build",
    "target",
    "dist",
    "vendor",
    "coverage",
    "Pods",
    "DerivedData",
    ".git",
    ".codex",
    ".ssh",
}
BANNED = re.compile(
    r"(^|[/_.-])(secrets?|tokens?|passwords?|credentials?|auth|oauth|apikey|id_rsa|id_ed25519|cookies?|private[-_]?key)([/_.-]|$)|\.(key|pem|p8|p12|pfx|jks|kdbx|mobileprovision|crt|der|gpg|keystore|ovpn|env|sqlite3?|db)$",
    re.I,
)


class _PageTooLarge(ValueError):
    pass


class _Unsupported(ValueError):
    pass


@contextlib.contextmanager
def _client(timeout=14, *, paged=False):
    """One read-only app-server for this operation. No background CLI pool."""
    p = subprocess.Popen(
        [duo.CODEX, "app-server", "--stdio"],
        cwd=duo.ROOT,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
        env=clean_env(),
    )
    timer = threading.Timer(timeout, duo.terminate, args=(p,))
    timer.start()
    sequence = 0
    try:

        def send(i, method, params):
            data = dict(method=method, params=params)
            if i is not None:
                data["id"] = i
            p.stdin.write((json.dumps(data) + "\n").encode())
            p.stdin.flush()
            if i is None:
                return
            # A mostly ASCII JSON string containing even one emoji can expand
            # to four bytes per character in CPython. Split before decoding.
            bound = 192 * 1024 if params.get("limit", 1) > 1 else 1024 * 1024
            while True:
                # Avoid decoding a large inline image or a long command output.
                line = p.stdout.readline(bound + 1 if paged else -1)
                if not line:
                    raise ValueError("读取 Codex 记录超时或连接已关闭。")
                if paged and len(line) > bound:
                    while line and not line.endswith(b"\n"):
                        line = p.stdout.readline(65536)
                    raise _PageTooLarge("本页内容过长，无法确认原文。")
                reply = json.loads(line)
                if reply.get("id") != i:
                    continue
                if "error" in reply:
                    if reply["error"].get("code") in (-32600, -32601, -32602):
                        raise _Unsupported("此版本的 Codex 不支持该读取方式。")
                    raise ValueError("Codex 没有提供该对话的可读记录。")
                return reply["result"]

        def query(method, params):
            nonlocal sequence
            if method not in {
                "thread/list",
                "thread/read",
                "thread/turns/list",
                "thread/items/list",
            }:
                raise ValueError("不支持此请求。")
            sequence += 1
            return send(sequence, method, params)

        hello = dict(
            clientInfo=dict(name="orca_duo", title="Orca Duo", version="3.7.0")
        )
        # Negotiated only for this short-lived local process. No config changes.
        if paged:
            hello["capabilities"] = {"experimentalApi": True}
        send(0, "initialize", hello)
        send(None, "initialized", {})
        yield query
    finally:
        timer.cancel()
        try:
            p.stdin.close()
        except BrokenPipeError:
            pass
        p.stdout.close()
        try:
            p.wait(timeout=0.45)
        except subprocess.TimeoutExpired:
            duo.terminate(p)


def app_query(method, params):
    with _client() as query:
        return query(method, params)


def metadata(row, root):
    if (
        not ID.fullmatch(row.get("id", ""))
        or not row.get("cwd")
        or Path(row["cwd"]).resolve() != Path(root).resolve()
    ):
        raise ValueError("对话与项目目录不匹配。")
    return dict(
        thread=row["id"],
        title=(row.get("name") or "未命名对话")[:140],
        lead=row.get("model") or "",
        effort=row.get("reasoningEffort") or "",
        updated=row.get("updatedAt") or 0,
    )


def thread(root, tid, *, query=None):
    if not ID.fullmatch(tid):
        raise ValueError("请先关联 Codex 对话。")
    return metadata(
        (query or app_query)("thread/read", dict(threadId=tid, includeTurns=False))[
            "thread"
        ],
        root,
    )


def threads(root, cursor=None):
    params = dict(
        limit=24,
        cwd=root,
        sortKey="updated_at",
        sourceKinds=["cli", "appServer", "vscode"],
        modelProviders=[],
        useStateDbOnly=True,
    )
    if cursor:
        params["cursor"] = cursor
    res = app_query("thread/list", params)
    result = []
    for row in res["data"]:
        try:
            result.append(metadata(row, root))
        except ValueError:
            continue
    return {"threads": result, "next": res.get("nextCursor")}


ANNOTATION_ID = re.compile(r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}")


def annotation_items(message):
    """Decode the native selection envelope only. Quoted markup remains literal data."""
    if message.get("type") != "userMessage":
        return []
    for part in message.get("content", []):
        raw = part.get("text")
        if part.get("type") != "text" or not isinstance(raw, str):
            continue
        if not raw.lstrip().startswith("# Response annotations:"):
            continue
        _, tag, body = raw.partition("<response-annotations>")
        if not tag:
            continue
        body = body.lstrip()
        try:
            values, end = json.JSONDecoder().raw_decode(body)
        except (ValueError, RecursionError):
            continue
        if not isinstance(values, list) or not re.match(
            r"\s*</response-annotations>\s*## My request:", body[end:]
        ):
            continue
        return [
            v
            for v in values
            if isinstance(v, dict)
            and isinstance(v.get("id"), str)
            and isinstance(v.get("source"), dict)
            and v["source"].get("messageId")
            and v["source"].get("turnId")
        ]
    return []


def quoted(root, tid, ids):
    """Resolve explicit selection IDs in one user message, in the bound project only."""
    if (
        not isinstance(ids, list)
        or not 1 <= len(ids) <= 12
        or any(not isinstance(i, str) or not ANNOTATION_ID.fullmatch(i) for i in ids)
    ):
        raise ValueError("请使用本次主对话引用的编号，最多 12 段。")
    if thread(root, tid)["thread"] != tid:
        raise ValueError("对话与项目目录不匹配。")
    turns = app_query(
        "thread/turns/list",
        dict(threadId=tid, limit=10, sortDirection="desc", itemsView="summary"),
    )["data"]
    requested = list(dict.fromkeys(ids))
    for turn in turns:
        for m in reversed(turn.get("items", [])):
            items = annotation_items(m)
            found = {v["id"]: v.get("text") for v in items}
            if len(items) == len(found) and all(i in found for i in requested):
                return [dict(id=i, text=validate_text(found[i])) for i in requested]
    raise ValueError("未找到本次主对话引用。请重新引用，或直接把选中文字拖进协作面板。")


def history(root, tid):
    thread(root, tid)
    data = app_query(
        "thread/turns/list",
        dict(threadId=tid, limit=10, sortDirection="desc", itemsView="summary"),
    )["data"]
    result = []
    for turn in data:
        for m in reversed(turn.get("items", [])):
            if m["type"] == "userMessage":
                text = "\n".join(
                    x["text"]
                    for x in m.get("content", [])
                    if x.get("type") == "text" and isinstance(x.get("text"), str)
                )
                actor = "你"
                if text.lstrip().startswith(
                    (
                        "<environment_context>",
                        "# AGENTS.md instructions",
                        "<permissions instructions>",
                    )
                ):
                    continue
            elif m["type"] == "agentMessage" and m.get("phase") == "final_answer":
                text = m.get("text", "")
                actor = "Codex"
            else:
                continue
            text = re.sub(
                r"<oai-mem-citation>.*?</oai-mem-citation>", "", text, flags=re.S
            ).strip()
            if text and not SENSITIVE.search(text):
                result.append(
                    dict(actor=actor, text=text[:16000], truncated=len(text) > 16000)
                )
    return result


def _visible_user_parts(item):
    """Only text rendered in a user bubble. Exclude paths, system envelopes and IDs."""
    for part in item.get("content", []):
        if part.get("type") != "text" or not isinstance(part.get("text"), str):
            continue
        body = part["text"].strip()
        if body.startswith(
            (
                "<environment_context>",
                "# AGENTS.md instructions",
                "<permissions instructions>",
                "<developer_instructions>",
                "<user_instructions>",
                "<app-context>",
            )
        ):
            continue
        if body.startswith("<send_user_message_question_reply>"):
            try:
                replies = json.loads(body.partition(">")[2].partition("</")[0])
            except (ValueError, RecursionError):
                continue
            if isinstance(replies, list):
                for reply in replies:
                    if isinstance(reply, dict) and isinstance(reply.get("answer"), str):
                        yield reply["answer"]
            continue
        if body.startswith("# Response annotations:"):
            for annotation in annotation_items(
                dict(type="userMessage", content=[part])
            ):
                if isinstance(annotation.get("text"), str):
                    yield annotation["text"]
            body = body.partition("</response-annotations>")[2].partition(
                "## My request:"
            )[2]
        if body.startswith("# Files mentioned by the user:"):
            body = body.partition("## My request:")[2]
        yield body


def _visible_selection_sources(turns):
    # Full turns can also contain internal events, tool output and reasoning.
    # Strict allowlist: none of that content may serve as evidence for a quote.
    for turn in turns:
        for item in reversed(turn.get("items", [])):
            if item.get("type") == "userMessage":
                texts = _visible_user_parts(item)
            elif item.get("type") == "agentMessage" and item.get("phase") in (
                "commentary",
                "final_answer",
            ):
                texts = (item.get("text", ""),)
            else:
                continue
            for text in texts:
                if not isinstance(text, str):
                    continue
                text = text.partition("<oai-mem-citation>")[0].strip()
                if text and not SENSITIVE.search(text):
                    yield text


def _selection_pages(tid, query):
    """Keep only one bounded page in memory and omit binary and tool payloads."""
    started = time.monotonic()

    def page(method, params):
        while True:
            try:
                return query(method, params)
            except _PageTooLarge:
                if params["limit"] <= 1:
                    raise
                params["limit"] = max(1, params["limit"] // 2)
            except _Unsupported:
                if "deferOutput" not in params and "deferImages" not in params:
                    raise
                params.pop("deferOutput", None)
                params.pop("deferImages", None)

    params = dict(
        threadId=tid,
        limit=48,
        sortDirection="desc",
        itemsView="summary",
        deferImages=True,
    )
    recent, seen, remaining = [], set(), 48
    while remaining and time.monotonic() - started < 4.0:
        params["limit"] = min(remaining, params["limit"])
        summary = page("thread/turns/list", params)
        turns = summary.get("data", [])[:remaining]
        yield from _visible_selection_sources(turns)
        recent.extend(
            t["id"] for t in turns if isinstance(t.get("id"), str) and t["id"]
        )
        remaining -= len(turns)
        cursor = summary.get("nextCursor")
        if not turns or not isinstance(cursor, str) or not cursor or cursor in seen:
            break
        seen.add(cursor)
        params["cursor"] = cursor
        del turns, summary
    if not recent:
        return

    def items(turn, once=False):
        params = dict(
            threadId=tid,
            turnId=turn,
            limit=8,
            sortDirection="desc",
            deferImages=True,
            deferOutput=dict(commandExecution=True, mcpToolCall=True),
        )
        seen = set()
        while time.monotonic() - started < 4.0:
            batch = page("thread/items/list", params)
            for entry in batch.get("data", []):
                item = entry.get("item")
                if (
                    entry.get("turnId") == turn
                    and isinstance(item, dict)
                    and item.get("type") in ("agentMessage", "userMessage")
                ):
                    yield from _visible_selection_sources([dict(items=[item])])
            cursor = batch.get("nextCursor")
            if once or not isinstance(cursor, str) or not cursor or cursor in seen:
                break
            seen.add(cursor)
            params["cursor"] = cursor
            params["limit"] = min(8, 2 * params["limit"])
            del batch

    try:
        for turn in recent[:10]:
            yield from items(turn)
        # A renderer can be one write ahead of the persisted thread. Retry
        # only the newest page, once, inside the original time budget.
        delay = 0.35 - (time.monotonic() - started)
        if delay > 0:
            time.sleep(delay)
        yield from items(recent[0], once=True)
    except _Unsupported:
        # Older app servers can still serve a small completed/current turn.
        older = page(
            "thread/turns/list",
            dict(
                threadId=tid,
                limit=1,
                sortDirection="desc",
                itemsView="full",
                deferImages=True,
            ),
        )
        yield from _visible_selection_sources(older.get("data", []))


def selection_messages(root, tid):
    # The metadata check and every subsequent read are in the same pinned session.
    with _client(4.5, paged=True) as query:
        if thread(root, tid, query=query)["thread"] != tid:
            raise ValueError("对话与项目目录不匹配。")
        yield from _selection_pages(tid, query)


_INVISIBLE = re.compile(r"[\s\u00ad\u200b\ufeff\ufffc]+")
_LINK = re.compile(r"!?\[([^\[\]\n]{1,512})\]\([^\n)]{1,4096}\)")
_PREFIX = re.compile(
    r"(?m)^ {0,3}(?:#{1,6}[ \t]+|>[ \t]?|[-+*][ \t]+|\d{1,6}[.)][ \t]+)"
)


def _selection_key(text):
    return _INVISIBLE.sub("", unicodedata.normalize("NFC", text))


def _rendered_selection(text):
    # Compare displayed text without rewriting the user's actual selection.
    text = _LINK.sub(r"\1", text)
    text = _PREFIX.sub("", text)
    text = re.sub(r"(?m)^ {0,3}(?:`{3,}|~{3,})[^\n]*$", "", text)
    text = re.sub(r"(?<!\w)_(?=\S)|(?<=\S)_(?!\w)", "", text)
    text = text.replace("**", "").replace("__", "").replace("~~", "")
    text = re.sub(r"(?<!\w)\*(?=\S)|(?<=\S)\*(?!\w)", "", text)
    return html.unescape(text.replace("`", ""))


def verify_selection(root, tid, text):
    selected = _selection_key(validate_text(text))
    if selected:
        for source in selection_messages(root, tid):
            if selected in _selection_key(source) or selected in _selection_key(
                _rendered_selection(source)
            ):
                return
    raise ValueError("无法在当前侧栏对应的最近消息中确认原文，请直接拖入目标侧栏。")


def safe_name(name):
    return (
        isinstance(name, str)
        and name not in IGNORED
        and not name.startswith(".")
        and name not in ("", "..")
        and not BANNED.search(name)
        and "/" not in name
        and "\\" not in name
        and len(name) <= 255
        and not any(ord(c) < 32 for c in name)
    )


def parts(rel):
    if not isinstance(rel, str):
        raise ValueError("无效路径。")
    items = rel.split("/") if rel else []
    if len(items) > 28 or not all(safe_name(i) for i in items):
        raise ValueError("不允许访问此路径。")
    return items


def open_at(root, rel, directory=False):
    if Path(root).resolve() != Path(root):
        raise ValueError("项目目录已改变，请重新关联。")
    names = parts(rel)
    target = Path(root).joinpath(*names)
    if (
        (duo.ROOT == target or duo.ROOT in target.parents)
        and duo.ROOT / "本机协作" not in target.parents
        and target != duo.ROOT / "本机协作"
    ):
        raise ValueError("不能把协作服务目录作为项目材料。")
    if not names and not directory:
        raise ValueError("请选择文件。")
    fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for n, name in enumerate(names):
            flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
            if directory or n < len(names) - 1:
                flags |= os.O_DIRECTORY
            child = os.open(name, flags, dir_fd=fd)
            os.close(fd)
            fd = child
        if not directory and not stat.S_ISREG(os.fstat(fd).st_mode):
            raise ValueError("仅支持普通文本文件。")
        return fd
    except BaseException:
        os.close(fd)
        raise


def listing(root, rel):
    fd = open_at(root, rel, True)
    out = []
    try:
        with os.scandir(fd) as items:
            for x in items:
                if not safe_name(x.name) or x.is_symlink():
                    continue
                d = x.is_dir(follow_symlinks=False)
                if not d and not x.is_file(follow_symlinks=False):
                    continue
                out.append(dict(name=x.name, folder=d))
                if len(out) >= 1200:
                    break
    finally:
        os.close(fd)
    return sorted(out, key=lambda x: (not x["folder"], x["name"].lower()))


def contents(root, rel):
    with os.fdopen(open_at(root, rel), "rb") as f:
        raw = f.read(256001)
    if len(raw) > 256000:
        raise ValueError("文件超过 250 KB，请手动选取片段。")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise ValueError("请选择 UTF-8 文本文件。")
    return validate_text(text, 256000)


def git(root, *args):
    env = dict(
        PATH="/usr/bin:/bin",
        LANG="en_US.UTF-8",
        HOME=str(duo.HOME),
        GIT_TERMINAL_PROMPT="0",
        GIT_OPTIONAL_LOCKS="0",
        GIT_PAGER="cat",
        GIT_LITERAL_PATHSPECS="1",
    )
    p = subprocess.run(
        [
            "/usr/bin/git",
            "--no-pager",
            "-c",
            "core.fsmonitor=false",
            "-c",
            "core.hooksPath=/dev/null",
            *args,
        ],
        cwd=root,
        env=env,
        capture_output=True,
        timeout=7,
    )
    if p.returncode:
        raise ValueError("当前目录没有可读的 Git 记录。")
    return p.stdout.decode("utf8", "replace")


def project_info(root):
    result = dict(branch="", changes=[], docs=[], available=Path(root).is_dir())
    if not result["available"]:
        return result
    for name in ("AGENTS.override.md", "AGENTS.md", "README.md", "README.zh-CN.md"):
        if (Path(root) / name).is_file() and not (Path(root) / name).is_symlink():
            result["docs"].append(name)
    try:
        data = git(
            root,
            "status",
            "-z",
            "-b",
            "--short",
            "--no-renames",
            "--untracked-files=normal",
            "--ignore-submodules=all",
            "--",
            ".",
        ).split("\x00")
        result["branch"] = data[0].replace("## ", "").split("...")[0][:120]
        for line in data[1:]:
            if not line:
                continue
            name = line[3:].rstrip("/")
            if not name or line[3:].endswith("/"):
                continue
            try:
                parts(name)
            except ValueError:
                continue
            result["changes"].append(dict(path=name, status=line[:2].strip()))
            if len(result["changes"]) == 100:
                break
    except (ValueError, subprocess.TimeoutExpired, OSError):
        pass
    return result


def diff(root, rel):
    if not parts(rel):
        raise ValueError("请选择已修改的文件。")
    data = git(
        root,
        "diff",
        "--no-ext-diff",
        "--no-textconv",
        "--no-color",
        "--no-renames",
        "--ignore-submodules=all",
        "HEAD",
        "--",
        rel,
    )
    if not data.strip():
        raise ValueError("没有可用的 Git 差异。请用文件预览。")
    return validate_text(data, 256000)
