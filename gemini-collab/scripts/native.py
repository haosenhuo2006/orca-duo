#!/usr/bin/python3
"""Gemini collaboration for a Codex thread. No network traffic at MCP discovery."""
import base64
import functools
import json
import os
from pathlib import Path
import re
import secrets
import sys
import time

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from side.roles import ROLES

ENGLISH = os.environ.get("ORCA_LANGUAGE") == "en"
WEB = HERE / "side/web"
VERSION = "3.7.0"
URI = "ui://orca-duo/gemini-v370.html"
MIME = "text/html;profile=mcp-app"
READ = (
    "state",
    "preview",
    "show",
    "material",
    "project",
    "history",
    "files",
    "file",
    "diff",
    "compute",
    "draft_read",
    "progress",
    "memory",
)
PANEL_TOOLS = {
    "panel_read": ("读取本轮协作", READ, True, False, False),
    "panel_action": (
        "保存面板设置和草稿",
        (
            "prefs",
            "draft_save",
            "progress_save",
            "quote_update",
            "handoff",
            "stop",
            "compute_pref",
            "memory_save",
        ),
        False,
        False,
        False,
    ),
    "panel_refresh": (
        "查询已登录的模型或算力",
        ("compute_refresh", "models"),
        True,
        True,
        False,
    ),
    "panel_submit": ("发给 Gemini", ("ask", "approve"), False, True, False),
    "panel_clear": (
        "删除已选择的记忆或本轮记录",
        ("clear", "memory_remove"),
        False,
        False,
        True,
    ),
}
SESSIONS = {}
INFO = {
    "name": "orca-duo",
    "title": "Gemini" if ENGLISH else "Gemini 协作",
    "version": VERSION,
}
CAPS = {
    "tools": {"listChanged": False},
    "resources": {"subscribe": False, "listChanged": False},
}
ID = {"type": "string", "pattern": "^[A-Za-z0-9_-]{12,60}$"}
THREAD = re.compile(r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}")


def asset(name, mime):
    return (
        "data:"
        + mime
        + ";base64,"
        + base64.b64encode((WEB / name).read_bytes()).decode()
    )


# The host already caches the resource. Rebuild only on a resource read,
# and release the large HTML document once the response is written.
def html():
    """One immutable document. No web server credentials, network origins or user data."""

    def read(name):
        return (WEB / name.split("?")[0]).read_text("utf-8")

    doc = read("index.html")

    def style(m):
        css = read(m[1])
        if "katex" in m[1]:
            css = re.sub(
                r',url\(fonts/[^)]+\.(?:woff|ttf)\) format\("[^"]+"\)', "", css
            )
            css = re.sub(
                r"url\((fonts/[\w-]+\.woff2)\)",
                lambda f: "url(" + asset("vendor/" + f[1], "font/woff2") + ")",
                css,
            )
        return "<style>" + css + "</style>"

    def script(m):
        text = re.sub(r"(?mi)^\s*//[#@] sourceMappingURL=.*$", "", read(m[1]))
        return "<script>" + re.sub(r"(?i)</script", r"<\\/script", text) + "</script>"

    doc = re.sub(r'<link rel="stylesheet" href="([^"]+)">', style, doc)
    doc = re.sub(r'<script src="([^"]+)"></script>', script, doc)
    doc = doc.replace("</head>", "<script>window.ORCA_MCP=true</script></head>", 1)
    for f in ("duo.svg", "codex.svg", "gemini.png"):
        doc = doc.replace(
            f, asset(f, "image/png" if f.endswith("png") else "image/svg+xml")
        )
    return doc


def schema(props=None, needs=()):
    return {
        "type": "object",
        "properties": props or {},
        "required": list(needs),
        "additionalProperties": False,
    }


def tool(name, title, description, inputs, read=True, external=False, meta=None):
    return dict(
        name=name,
        title=title,
        description=description,
        inputSchema=inputs,
        annotations=dict(
            readOnlyHint=read,
            destructiveHint=False,
            openWorldHint=external,
            idempotentHint=read,
        ),
        _meta=meta or {},
    )


@functools.lru_cache(1)
def descriptors():
    uri = {
        "ui": {"resourceUri": URI, "visibility": ["model", "app"]},
        "openai/outputTemplate": URI,
        "openai/widgetAccessible": True,
        "openai/ui": {
            "entrypoints": [{"type": "thread"}],
            "preferredModelDisplayMode": "fullscreen",
        },
    }
    show = tool(
        "gemini",
        "Gemini 协作",
        "在当前对话打开 Gemini 协作面板，查看分工、切换模型或手动提问。仅打开，不向 Google 提交聊天内容。",
        schema(),
        meta=uri,
    )
    show["icons"] = [{"src": asset("gemini.png", "image/png"), "mimeType": "image/png"}]
    # File entrypoints use a dedicated app-only tool. Never open or parse a file.
    marker = tool(
        "open_orcaduo",
        "Gemini 协作",
        "用专用启动文件打开当前对话的协作面板，无需读取文件内容。",
        schema(
            {
                "file": schema(
                    {
                        "name": {"type": "string", "maxLength": 255},
                        "resourceUri": {"type": "string", "maxLength": 8192},
                    },
                    ["name", "resourceUri"],
                )
            },
            ["file"],
        ),
        meta={
            **uri,
            "ui": {"resourceUri": URI, "visibility": ["app"]},
            "openai/visibility": "private",
            "openai/ui": {
                "entrypoints": [{"type": "file", "extensions": [".orcaduo"]}],
                "preferredModelDisplayMode": "fullscreen",
            },
        },
    )
    marker["icons"] = show["icons"]
    tools = [
        show,
        marker,
        tool(
            "gemini_quote",
            "引用到 Gemini 草稿",
            "用户在主对话选中文字后明确说「给 Gemini」「引用到 Gemini」时，把当前 response-annotations 中所选 id 按顺序放进本对话的协作草稿。只引用，不发给模型。不要传正文、历史引用或替用户发送。面板未显示时再用 gemini 打开。",
            schema(
                {
                    "ids": {
                        "type": "array",
                        "minItems": 1,
                        "maxItems": 12,
                        "items": {
                            "type": "string",
                            "pattern": "^" + THREAD.pattern + "$",
                        },
                    }
                },
                ["ids"],
            ),
            False,
        ),
        tool(
            "gemini_progress",
            "同步协作进度",
            "只在本机更新当前协作步骤，不调用模型。先读 gemini_status 的 progress 取得 revision。start 开一步，update 校准当前步，finish 携带已核实的 result，advance 同时提供旧步 result 与新步 title、criterion。project 修改本项目公开目标或里程碑。只有明确要跨对话同步时才写 goal、milestone 或 publish。只写用户可见的简短事实，不写私有材料、秘密或内部过程。",
            schema(
                {
                    "action": {
                        "type": "string",
                        "enum": ["project", "start", "update", "advance", "finish"],
                    },
                    "revision": {"type": "string", "maxLength": 24},
                    "goal": {"type": "string", "maxLength": 160},
                    "milestone": {"type": "string", "maxLength": 420},
                    "title": {"type": "string", "maxLength": 100},
                    "criterion": {"type": "string", "maxLength": 200},
                    "checkpoint": {"type": "string", "maxLength": 420},
                    "result": {"type": "string", "maxLength": 420},
                    "publish": {"type": "boolean"},
                },
                ["action", "revision"],
            ),
            False,
        ),
        tool(
            "gemini_status",
            "查看 Gemini 协作",
            "读取当前对话状态、启用的协作偏好和项目记忆、待核对的回复或指定消息。记忆和模型回答仅作参考。",
            schema(
                {
                    "view": {
                        "type": "string",
                        "enum": [
                            "status",
                            "inbox",
                            "show",
                            "recent",
                            "memory",
                            "progress",
                            "surface",
                        ],
                    },
                    "id": ID,
                },
                ["view"],
            ),
        ),
        tool(
            "gemini_consult",
            "请 Gemini 协作",
            "仅在用户明确委托 Gemini 协作时提交必要的已脱敏问题。使用面板所选模型和上下文，遵守逐条确认设置。可设 draft 只起草，返回 id 和 state。禁止发密钥、私有对话全文或工具日志。",
            schema(
                {
                    "body": {"type": "string", "minLength": 1, "maxLength": 48000},
                    "id": dict(
                        ID, description="本次提问唯一编号，重试同一提问必须沿用该编号。"
                    ),
                    "role": {
                        "type": "string",
                        "enum": list(ROLES),
                        "description": "默认省略，沿用面板分工。peer 自动，writer 文字主笔，editor 轻润色，explain 换个讲法，review 复核，challenge 找反例，independent 独立分析，general 通用协作。遵守手选。",
                    },
                    "depth": {"type": "integer", "enum": [0, 1, 2, 4]},
                    "draft": {"type": "boolean"},
                    "progressRev": {
                        "type": "string",
                        "maxLength": 24,
                        "description": "当前协作进度的 revision。变化后拒绝按旧步骤发送。",
                    },
                },
                ["body", "id"],
            ),
            False,
            True,
        ),
        tool(
            "codex_review",
            "写回 Codex 核验结论",
            "将本对话独立核验 Gemini 回复的公开结论同步到协作面板。ref 必须是本对话已完成的提问编号。仅保存在本机。",
            schema(
                {
                    "ref": ID,
                    "body": {"type": "string", "minLength": 1, "maxLength": 12000},
                },
                ["ref", "body"],
            ),
            False,
        ),
    ]
    for name, (label, ops, readonly, external, destructive) in PANEL_TOOLS.items():
        private = {
            "ui": {"visibility": ["app"]},
            "openai/visibility": "private",
            "openai/widgetAccessible": True,
        }
        entry = tool(
            name,
            label,
            "仅供当前对话中打开的 Gemini 面板使用。",
            schema(
                {
                    "handle": {"type": "string", "maxLength": 80},
                    "op": {"type": "string", "enum": list(ops)},
                    "args": {"type": "object"},
                },
                ["handle", "op", "args"],
            ),
            readonly,
            external,
            private,
        )
        entry["annotations"]["destructiveHint"] = destructive
        tools.append(entry)
    if ENGLISH:
        from side.english_tools import localize

        localize(tools)
    return tools


def result(text="", data=None, error=False):
    out = {"content": [{"type": "text", "text": text}] if text else []}
    if data is not None:
        out["_meta"] = {"orca": data}
    if error:
        out["isError"] = True
    return out


def local(port, route, key, body):
    """Use a room-scoped web session even for app-only MCP calls."""
    import http.client

    host = "127.0.0.1"
    conn = http.client.HTTPConnection(host, int(port), timeout=40)
    try:
        conn.request(
            "POST",
            route,
            json.dumps(body, ensure_ascii=False).encode(),
            {
                "Content-Type": "application/json",
                "Origin": f"http://{host}:{port}",
                "X-Duo-Key": key,
                "Sec-Fetch-Site": "same-origin",
            },
        )
        resp = conn.getresponse()
        reply = json.loads(resp.read())
        if resp.status == 403:
            raise PermissionError
        if resp.status != 200:
            raise ValueError(reply.get("error", "面板操作未完成。"))
        return reply["data"]
    finally:
        conn.close()


def bind(tid, root, entry="panel"):
    import panel

    auth = panel.connect()
    session = panel.post(auth, dict(op="native", thread=tid, root=root, entry=entry))
    now = time.monotonic()
    for h, old in list(SESSIONS.items()):
        if now - old["seen"] > 86400:
            SESSIONS.pop(h, None)
    if len(SESSIONS) >= 128:
        SESSIONS.pop(min(SESSIONS, key=lambda h: SESSIONS[h]["seen"]))
    handle = secrets.token_urlsafe(28)
    SESSIONS[handle] = dict(
        thread=tid,
        root=root,
        room=session["room"],
        port=auth["port"],
        key=session["key"],
        seen=now,
    )
    return dict(room=session["room"], handle=handle, desktop=False)


def widget(name, a, tid, root):
    handle = a["handle"]
    bound = SESSIONS.get(handle)
    if (
        not bound
        or bound["thread"] != tid
        or bound["root"] != root
        or time.monotonic() - bound["seen"] > 86400
    ):
        raise PermissionError
    if a["op"] not in PANEL_TOOLS[name][1]:
        raise PermissionError
    q = dict(a["args"])
    if any(k in q for k in ("thread", "root", "op", "room", "desktop", "admin")):
        raise PermissionError
    if a["op"] in ("compute", "compute_pref", "compute_refresh"):
        import compute

        preference = q["preference"] if a["op"] == "compute_pref" else None
        return result(
            data={"value": compute.read(root, preference, a["op"] == "compute_refresh")}
        )
    q.update(op=a["op"], room=bound["room"])
    bound["seen"] = time.monotonic()
    return result(data={"value": local(bound["port"], "/api", bound["key"], q)})


def validate(name, args):
    spec = next((t["inputSchema"] for t in descriptors() if t["name"] == name), None)
    if (
        not spec
        or not isinstance(args, dict)
        or not set(spec["required"]).issubset(args)
    ):
        raise ValueError("缺少参数或无法识别工具。")
    for k, v in args.items():
        rule = spec["properties"].get(k)
        types = {
            "string": str,
            "integer": int,
            "boolean": bool,
            "object": dict,
            "array": list,
        }
        if (
            not rule
            or type(v) is not types[rule["type"]]
            or ("enum" in rule and v not in rule["enum"])
        ):
            raise ValueError("请检查工具参数。")
        if type(v) is list and (
            not rule["minItems"] <= len(v) <= rule["maxItems"]
            or any(
                not isinstance(i, str) or not re.fullmatch(rule["items"]["pattern"], i)
                for i in v
            )
        ):
            raise ValueError("请指定本条消息中 1 至 12 个引用编号。")
        if type(v) is str and (
            not rule.get("minLength", 0) <= len(v) <= rule.get("maxLength", 50000)
            or ("pattern" in rule and not re.fullmatch(rule["pattern"], v))
        ):
            raise ValueError("参数内容或长度无效。")


def invoke(params):
    # The thread comes from Codex App Server metadata. Never select the latest thread.
    tid = (params.get("_meta") or {}).get("threadId")
    if not isinstance(tid, str) or not THREAD.fullmatch(tid):
        raise ValueError(
            "需要在本机 Codex 对话中打开。也可以在主对话说「打开 Gemini 面板」。"
        )
    root = str(Path.cwd().resolve())
    if root in ("/", str(Path.home())):
        raise ValueError("请先在具体项目中打开协作。")
    name, args = params["name"], params.get("arguments") or {}
    validate(name, args)
    if name in PANEL_TOOLS:
        return widget(name, args, tid, root)
    if name in ("gemini", "open_orcaduo"):
        if name == "open_orcaduo":
            file = args["file"]
            if (
                set(file) != {"name", "resourceUri"}
                or not isinstance(file["name"], str)
                or not re.fullmatch(
                    r"[^/\\\x00-\x1f]{1,246}\.orcaduo", file["name"], re.I
                )
                or not isinstance(file["resourceUri"], str)
                or not 1 <= len(file["resourceUri"].strip()) <= 8192
            ):
                raise ValueError("请选择 Gemini 协作启动文件。")
        return result(
            (
                "Gemini is linked to this thread. Check panel status to confirm it is visible."
                if ENGLISH
                else "Gemini 协作已关联本对话，显示状态请以面板回执为准。"
            ),
            bind(tid, root, "file" if name == "open_orcaduo" else "panel"),
        )
    import panel

    auth = panel.connect()

    def ctrl(op, **fields):
        return panel.post(auth, dict(op=op, thread=tid, root=root, **fields))

    def compact(x):
        return {
            k: v
            for k, v in x.items()
            if k
            in (
                "id",
                "agent",
                "kind",
                "ref",
                "state",
                "role",
                "choice",
                "scope",
                "stepNumber",
                "boundary",
                "model",
                "actual",
                "body",
                "answer",
                "error",
                "handoff",
                "reviewed",
                "depth",
            )
        }

    if name == "gemini_quote":
        val = ctrl("quote", ids=args["ids"])
    elif name == "gemini_progress":
        val = ctrl("progress_save", payload=args)
    elif name == "gemini_status":
        view = args["view"]
        if view == "surface":
            val = ctrl("surface")
        elif view == "show":
            val = compact(ctrl("show", id=args["id"]))
        elif view == "inbox":
            val = [compact(x) for x in ctrl("inbox")]
        elif view == "progress":
            val = ctrl("progress")
        elif view == "memory":
            val = ctrl("memory")
        else:
            s = ctrl("state", count=10)
            p, cat = s["project"], s["catalog"]
            val = dict(
                project=p["name"],
                title=s["room"]["title"],
                progress=s["progress"],
                model=p["slug"] or cat["default"],
                confirm=bool(p["confirm"]),
                role=p["role"],
                writingModel=p["writingModel"],
                depth=p["depth"],
                surface=s.get("surface", ""),
                native=s.get("native", {}),
                compact=p.get("compact", False),
                memory=p["memory"],
                models=[m["id"] for m in cat["models"]],
                auth=cat.get("auth"),
                error=cat.get("error"),
            )
            if view == "recent":
                val["posts"] = [
                    compact(x)
                    for x in s["posts"]
                    if x.get("scope") != "aside" or x.get("handoff")
                ]
            else:
                val["active"] = [
                    x["id"]
                    for x in s["posts"]
                    if x["state"] in ("pending", "running", "stopping")
                ]
    elif name == "gemini_consult":
        val = compact(ctrl("ask", **args))
    elif name == "codex_review":
        turn = ctrl("show", id=args["ref"])
        if turn["kind"] != "ask" or turn["state"] != "done":
            raise ValueError("请先等待 Gemini 完整回答。")
        if turn["reviewed"] and not turn["handoff"]:
            raise ValueError("该回复已经核验过。")
        val = compact(ctrl("note", **args))
    else:
        raise ValueError("未知操作。")
    return result(json.dumps(val, ensure_ascii=False))


def rpc(method, params):
    if method == "initialize":
        return dict(
            protocolVersion=params.get("protocolVersion", "2025-11-25"),
            serverInfo=INFO,
            capabilities=CAPS,
        )
    if method == "server/discover":
        return dict(
            resultType="complete",
            cacheScope="private",
            ttlMs=300000,
            supportedVersions=["2026-07-28", "2025-11-25"],
            capabilities=CAPS,
            _meta={"io.modelcontextprotocol/serverInfo": INFO},
        )
    if method == "ping":
        return {}
    if method == "tools/list":
        return dict(tools=descriptors())
    if method == "resources/list":
        return dict(
            resources=[dict(uri=URI, name="gemini", title=INFO["title"], mimeType=MIME)]
        )
    if method == "resources/templates/list":
        return dict(resourceTemplates=[])
    if method == "resources/read":
        if params["uri"] != URI:
            raise LookupError
        meta = {
            "ui": {
                "prefersBorder": False,
                "csp": {"connectDomains": [], "resourceDomains": []},
            },
            "openai/ui": {
                "availableDisplayModes": ["fullscreen", "inline"],
                "preferredDisplayMode": "fullscreen",
            },
            "openai/widgetDescription": (
                "Choose a Gemini model, review messages and verify findings in this thread."
                if ENGLISH
                else "当前对话里的 Gemini 模型、消息与核验。"
            ),
        }
        return dict(contents=[dict(uri=URI, mimeType=MIME, text=html(), _meta=meta)])
    if method == "tools/call":
        import http.client

        try:
            return invoke(params)
        except PermissionError:
            return result("当前对话的连接已过期，请重新打开 Gemini 协作。", error=True)
        except ValueError as ex:
            return result(str(ex)[:200], error=True)
        except (TypeError, AttributeError, KeyError):
            return result("面板请求不完整，请检查参数。", error=True)
        except (OSError, http.client.HTTPException, RuntimeError):
            return result("本机面板服务不可用，请重新打开 Gemini 协作。", error=True)
    raise NotImplementedError


def main():
    for line in sys.stdin.buffer:
        mid = None
        try:
            req = json.loads(line)
            if "id" not in req:
                continue
            mid = req["id"]
            params = req.get("params") or {}
            result = rpc(req["method"], params)
            version = (params.get("_meta") or {}).get(
                "io.modelcontextprotocol/protocolVersion", ""
            )
            if version == "2026-07-28" and req["method"] != "initialize":
                result.setdefault("resultType", "complete")
                if req["method"] in (
                    "tools/list",
                    "resources/list",
                    "resources/templates/list",
                    "resources/read",
                ):
                    result.update(cacheScope="private", ttlMs=60000)
            msg = {"result": result}
        except NotImplementedError:
            msg = {"error": {"code": -32601, "message": "Method not found"}}
        except LookupError:
            msg = {"error": {"code": -32602, "message": "Invalid request or resource"}}
        except Exception:
            msg = {"error": {"code": -32603, "message": "Local extension error"}}
        print(
            json.dumps(dict(id=mid, jsonrpc="2.0", **msg), ensure_ascii=False),
            flush=True,
        )
        # The next stdin read may block for hours. Do not retain the last
        # resource, tool arguments or reply for the duration of that wait.
        line = req = params = result = msg = None


if __name__ == "__main__":
    main()
