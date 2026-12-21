#!/usr/bin/python3
"""Orca Duo front-end for the current Codex conversation. Use python3 -I."""
from pathlib import Path
import os
import sys
import json
import time
import http.client
import secrets

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from side.runtime import ACCESS, ROOT, VERSION, clean_env, validate_text


def connection():
    if ACCESS.is_file():
        try:
            auth = json.loads(ACCESS.read_text())
            if not 1023 < int(auth["port"]) < 65536:
                return
            resp = post(auth, dict(op="ping", client=VERSION), timeout=1)
            if resp["version"] != VERSION:
                raise ValueError("正在运行另一版本，请先结束旧版本的本机服务。")
            return auth
        except (OSError, http.client.HTTPException, json.JSONDecodeError, KeyError):
            return


def connect():
    auth = connection()
    if auth:
        return auth
    import subprocess

    ROOT.mkdir(parents=True, exist_ok=True, mode=0o700)
    env = clean_env()
    if "DUO_DATA" in os.environ:
        env["DUO_DATA"] = str(ROOT.resolve())
    p = subprocess.Popen(
        [sys.executable, "-I", str(HERE / "panel.py"), "_serve"],
        cwd=ROOT,
        env=env,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        close_fds=True,
        start_new_session=True,
    )
    for _ in range(80):
        time.sleep(0.08)
        auth = connection()
        if auth:
            return auth
        if p.poll() not in (None, 0):
            break
    raise RuntimeError("无法启动本机面板服务，请检查本机端口和应用数据目录权限。")


def post(auth, q, timeout=55):
    c = http.client.HTTPConnection("127.0.0.1", int(auth["port"]), timeout=timeout)
    try:
        c.request(
            "POST",
            "/control",
            json.dumps(q, ensure_ascii=False).encode(),
            headers={"Content-Type": "application/json", "X-Duo-Key": auth["key"]},
        )
        response = c.getresponse()
        data = json.loads(response.read())
        if response.status != 200:
            raise ValueError(data.get("error", "请求未完成"))
        return data["data"]
    finally:
        c.close()


def attachment(root, s):
    from side import sources

    rel = s
    portion = ""
    if ":" in s:
        import re

        path, _, suffix = s.rpartition(":")
        if re.fullmatch(r"[0-9]+-[0-9]+", suffix):
            rel, portion = path, suffix
    text = sources.contents(root, rel)
    if portion:
        a, b = map(int, portion.split("-"))
        if not 1 <= a <= b:
            raise ValueError("无效行号。")
        text = "\n".join(text.splitlines()[a - 1 : b])
    return dict(name=s, text=sources.validate_text(text))


def receive_selection():
    body = validate_text(sys.stdin.buffer.read(192001).decode("utf-8"))
    auth = connection()
    if not auth:
        raise ValueError("请先在当前主对话中打开 Gemini 侧栏。")
    result = post(auth, dict(op="selection", text=body), timeout=8)
    print(json.dumps(result))


def main():
    if sys.argv[1:] == ["selection"]:
        return receive_selection()
    if sys.argv[1:] == ["_serve"]:
        from side import service

        return service.run()
    import argparse
    from side import roles, sources

    cli = argparse.ArgumentParser(
        description="在当前 Codex 对话中使用 Gemini，问题及核验结论经 stdin 提交。"
    )
    verbs = cli.add_subparsers(dest="op", required=True)
    for op in (
        "_serve",
        "desktop",
        "shutdown",
        "sync",
        "inbox",
        "models",
        "status",
        "list",
    ):
        verbs.add_parser(op)
    verbs.add_parser(
        "selection", help="从 macOS 服务接收选中文字，只限已确认的原生面板"
    )
    quote = verbs.add_parser("quote", help="只将本次选中文本放入本机草稿")
    quote.add_argument("ids", nargs="+")
    surface = verbs.add_parser("surface")
    surface.add_argument(
        "--wait", type=int, default=0, choices=range(0, 31), metavar="SECONDS"
    )
    brief = verbs.add_parser("brief")
    brief.add_argument("--save", action="store_true")
    progress = verbs.add_parser(
        "progress", help="读取本对话当前步骤或从标准输入更新本机进度"
    )
    progress.add_argument("--save", action="store_true")
    memory = verbs.add_parser("memory")
    memory.add_argument("--merge", action="store_true")
    panel = verbs.add_parser("panel")
    panel.add_argument("--title", default="")
    for op in ("ask", "preview"):
        ask = verbs.add_parser(op)
        ask.add_argument("--role", choices=list(roles.ROLES))
        ask.add_argument(
            "--attach", action="append", default=[], metavar="path[:start-end]"
        )
        ask.add_argument("--draft", action="store_true")
        ask.add_argument("--depth", type=int, choices=[0, 1, 2, 4])
        ask.add_argument("--model")
        ask.add_argument("--id")
        ask.add_argument("--progress-rev", dest="progressRev")
        if op == "ask":
            ask.add_argument(
                "--proof", help="使用 preview 返回的校验值，内容或分工改变时拒绝发送"
            )
    note = verbs.add_parser("note")
    note.add_argument("--ref", default="")
    note.add_argument("--id")
    for op in ("show", "material", "stop", "wait"):
        cmd = verbs.add_parser(op)
        cmd.add_argument("id")
        if op == "wait":
            cmd.add_argument("--seconds", type=int, default=120)
            cmd.add_argument("--include-pending", action="store_true")
    opts = cli.parse_args()
    op = opts.op
    if op == "selection":
        return receive_selection()
    if op == "shutdown":
        a = connection()
        if a:
            post(a, dict(op="shutdown"))
        return
    q = {k: v for k, v in vars(opts).items() if v != None}
    if op == "sync":
        q["payload"] = json.load(sys.stdin)
    if op not in ("desktop", "sync"):
        root = os.getcwd()
        tid = os.environ.get("CODEX_THREAD_ID", "")
        if not sources.ID.fullmatch(tid):
            raise ValueError("请从 Codex 对话中执行，或打开 Orca Duo 桌面应用。")
        q.update(root=root, thread=tid)
        if op == "brief" and q.get("save"):
            q["body"] = sys.stdin.read().strip()
        if op == "progress" and q.pop("save", False):
            q["op"] = "progress_save"
            q["payload"] = json.load(sys.stdin)
        if op == "memory" and q.get("merge"):
            q["op"] = "memory_merge"
            q["payload"] = json.load(sys.stdin)
        if op in ("ask", "note", "preview"):
            q["body"] = sys.stdin.read()
            if op != "note":
                q["attachments"] = [attachment(root, path) for path in q.pop("attach")]
            if "id" not in q:
                q["id"] = secrets.token_hex(10)
        if op in ("list", "status"):
            q["op"] = "state"
        if op == "wait":
            q["op"] = "show"
    if op == "surface":
        # Does not start the sidecar, look up user messages or change focus.
        deadline = time.monotonic() + q.pop("wait", 0)
        auth = None
        while True:
            auth = auth or connection()
            result = (
                post(auth, q, timeout=2)
                if auth
                else dict(
                    version=VERSION,
                    surface="",
                    browserVisible=False,
                    native=dict(stage="idle", visible=False),
                )
            )
            if result["native"]["visible"] or time.monotonic() >= deadline:
                print(json.dumps(result))
                return
            time.sleep(0.4)
    auth = connect()
    result = post(auth, q)
    if op == "wait":
        until = time.monotonic() + min(900, max(0, opts.seconds))
        states = (
            ("running", "stopping", "pending")
            if opts.include_pending
            else ("running", "stopping")
        )
        while result["state"] in states and time.monotonic() < until:
            time.sleep(1)
            result = post(auth, q)
    if op == "list":
        result = [
            dict(
                id=x["id"],
                agent=x["agent"],
                state=x["state"],
                topic=x["body"][:72],
                role=x.get("role"),
                choice=x.get("choice"),
                boundary=x.get("boundary"),
                checked=x["reviewed"],
                waiting=x["handoff"],
                model=x["model"],
            )
            for x in result["posts"]
            if x.get("scope") != "aside" or x.get("handoff")
        ]
    if op == "status":
        p = result["project"]
        cat = result["catalog"]
        result = dict(
            room=result["room"],
            progress=result["progress"],
            surface=result.get("surface", ""),
            native=result.get("native", {}),
            version=result.get("versionApp", ""),
            compact=p.get("compact", False),
            memory=p["memory"],
            project=p["name"],
            root=p["root"],
            model=p["slug"] or cat["default"],
            confirm=bool(p["confirm"]),
            role=p["role"],
            writingModel=p["writingModel"],
            depth=p["depth"],
            agy=cat.get("version", ""),
            auth=cat.get("auth", "checking"),
            models=[x["id"] for x in cat["models"]],
            error=cat.get("error", ""),
        )
    if op == "desktop":
        print(result["url"])
    else:
        print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, RuntimeError, OSError, http.client.HTTPException) as e:
        print("Orca Duo · " + str(e), file=sys.stderr)
        sys.exit(1)
