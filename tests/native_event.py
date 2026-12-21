"""Replay one deterministic Responses tool call into Codex. No model or real chat."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os, subprocess, json, tempfile, shutil, threading, time, sys

sys.dont_write_bytecode = True
RELEASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RELEASE / "gemini-collab/scripts"))
MODE = "before" if "--baseline" in sys.argv else "current"
CODE_MODE = "--code-mode" in sys.argv
CLI = shutil.which("codex")
assert CLI, "Codex CLI needed"
calls = []
expected = []


class Responses(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        self.send_error(404)

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        if not self.path.endswith("/responses"):
            return self.send_error(404)
        request = json.loads(body)
        call_name = "mcp__orca__gemini"
        matches = []
        helpers = []
        for t in request.get("tools", []):
            if "orca" in t.get("name", ""):
                matches.append(
                    (t["type"], t["name"], [s.get("name") for s in t.get("tools", [])])
                )
            if t.get("name") in ("exec", "tool_search", "search_tools"):
                helpers.append(t["name"])
        calls.append(len(matches))
        if len(calls) == 1:
            print("CLI discovery", matches, helpers, flush=True)
            if not CODE_MODE:
                assert not any(
                    any(t.startswith("panel_") or t == "open_orcaduo" for t in tools)
                    for _, _, tools in matches
                )
            if CODE_MODE:
                print(
                    "wrapper",
                    [(t.get("name"), t.get("type")) for t in request.get("tools", [])][
                        :12
                    ],
                    flush=True,
                )
            item = dict(
                type="function_call",
                call_id="local-open",
                name=call_name,
                arguments="{}",
            )
            for typ, name, tools in matches:
                if typ == "namespace" and "gemini" in tools:
                    item.update(namespace=name, name="gemini")
            if CODE_MODE and "exec" in helpers:
                item = dict(
                    type="custom_tool_call",
                    call_id="exec-open",
                    name="exec",
                    input="await tools.mcp__orca__gemini({})",
                )
        else:
            # No actual tool data, including UI handles, is written to disk by this test.
            outputs = [
                x
                for x in request.get("input", [])
                if x.get("type") in ("function_call_output", "custom_tool_call_output")
            ]
            expected.append(
                len(outputs) > 0
                and not any("handle" in str(x.get("output", "")) for x in outputs)
            )
            if CODE_MODE:
                print(
                    "wrapper output shape",
                    [(x["type"], len(str(x.get("output", "")))) for x in outputs],
                    flush=True,
                )
            item = dict(
                type="message",
                role="assistant",
                id="done",
                status="completed",
                content=[dict(type="output_text", text="OK", annotations=[])],
            )
        rid = "fixture-%d" % len(calls)
        resp = dict(
            id=rid,
            object="response",
            model=request["model"],
            created_at=int(time.time()),
            output=[],
        )
        stream = [
            dict(type="response.created", response=dict(resp, status="in_progress")),
            dict(type="response.output_item.done", item=item, output_index=0),
            dict(
                type="response.completed",
                response=dict(resp, output=[item], status="completed"),
            ),
        ]
        payload = "".join(
            "event: " + e["type"] + "\ndata: " + json.dumps(e) + "\n\n" for e in stream
        ).encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


def check(base):
    home = base / "home"
    root = base / "test_project"
    root.mkdir()
    env = {
        k: v
        for k, v in os.environ.items()
        if k in ("PATH", "TMPDIR", "SHELL", "USER", "LOGNAME", "LANG")
    }
    env.update(
        HOME=str(base),
        CODEX_HOME=str(home),
        DUO_DATA=str(base / "data"),
        NO_PROXY="localhost,127.0.0.1",
    )
    os.environ.update(DUO_DATA=str(base / "data"))
    import duo, panel
    from side import agent, service, sources

    duo.AGY = duo.CODEX = "/usr/bin/false"
    agent.refresh = lambda: None
    sources.thread = lambda root, tid: {"title": "Fixture"}
    service_thread = threading.Thread(target=service.run, daemon=True)
    service_thread.start()
    for _ in range(240):
        if panel.connection():
            break
        time.sleep(0.025)
    auth = panel.connection()
    assert auth and str(service.ACCESS).startswith(str(base) + os.sep)
    subprocess.run(
        [
            "/usr/bin/python3",
            "-I",
            str(RELEASE / "install-plugin.py"),
            "--test",
            str(base),
        ],
        env=env,
        cwd=root,
        timeout=42,
        check=True,
        stdout=subprocess.DEVNULL,
    )
    server = ThreadingHTTPServer(("127.0.0.1", 0), Responses)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    config = home / "config.toml"
    existing = config.read_text()
    local = f"""model_provider = "orcatest"
model = "gpt-5.4"
[model_providers.orcatest]
name = "Orca test"
base_url = "http://127.0.0.1:{server.server_port}/v1"
wire_api = "responses"
requires_openai_auth = false
request_max_retries = 0
stream_max_retries = 0
"""
    config.write_text(local + existing)
    cmd = [CLI, "--enable", "enable_mcp_apps", "app-server", "--stdio"]
    if CODE_MODE:
        cmd[1:1] = ["--enable", "code_mode", "--enable", "code_mode_only"]
    p = subprocess.Popen(
        cmd,
        env=env,
        cwd=base,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
    )
    timer = threading.Timer(32, p.kill)
    timer.start()
    events = []
    ui_results = []

    def req(i, method, params):
        payload = {"method": method, "params": params}
        if i:
            payload.update(id=i)
        p.stdin.write((json.dumps(payload) + "\n").encode())
        p.stdin.flush()
        if not i:
            return
        while True:
            msg = read()
            if msg.get("id") == i:
                assert "error" not in msg, str(msg.get("error", ""))[:240]
                return msg["result"]

    def read():
        line = p.stdout.readline()
        if not line:
            raise RuntimeError("Codex fixture did not complete")
        obj = json.loads(line)
        m = obj.get("method")
        params = obj.get("params", {})
        it = params.get("item", {})
        if m == "error":
            print(str(params.get("error"))[:200], flush=True)
        if m in ["item/started", "item/completed"] and it.get("type") == "mcpToolCall":
            event = {
                k: it.get(k)
                for k in (
                    "server",
                    "tool",
                    "pluginId",
                    "status",
                    "mcpAppResourceUri",
                    "mcpAppUi",
                )
            }
            event["error"] = bool(
                it.get("error") or (it.get("result") or {}).get("isError")
            )
            if m == "item/completed":
                result = it.get("result") or {}
                ui_data = (result.get("_meta") or {}).get("orca") or {}
                event["uiHandle"] = bool(ui_data.get("handle") and ui_data.get("room"))
                if event["uiHandle"]:
                    ui_results.append(ui_data)
            print(m, event, flush=True)
            events.append(event)
        return obj

    try:
        req(
            1,
            "initialize",
            dict(
                clientInfo=dict(name="orca_test", version="1.0.0"),
                capabilities=dict(experimentalApi=True),
            ),
        )
        req(None, "initialized", {})
        started = req(
            2,
            "thread/start",
            dict(
                ephemeral=True,
                cwd=str(root),
                approvalPolicy="never",
                sandbox="read-only",
                modelProvider="orcatest",
            ),
        )
        assert started["modelProvider"] == "orcatest"
        assert Path(started["cwd"]).resolve() == root and root != base
        tid = started["thread"]["id"]
        status = req(
            3,
            "mcpServerStatus/list",
            dict(threadId=tid, serverName="orca", detail="full"),
        )["data"]
        descriptor = next(x for x in status if x["name"] == "orca")["tools"]["gemini"]
        uri = descriptor["_meta"]["ui"]["resourceUri"]
        assert uri.startswith("ui://orca-duo/")
        req(
            4,
            "turn/start",
            dict(
                threadId=tid,
                input=[dict(type="text", text="Local MCP UI test", text_elements=[])],
            ),
        )
        while True:
            msg = read()
            if msg.get("method") == "turn/completed":
                print(
                    "turn",
                    msg["params"]["turn"]["status"],
                    "HTTP fixture calls",
                    len(calls),
                    flush=True,
                )
                break
        assert len(events) == 2 and calls and expected and all(expected)
        if CODE_MODE:
            assert not calls[0]
        else:
            assert calls[0] > 0
        assert [e["status"] for e in events] == ["inProgress", "completed"]
        for e in events:
            assert (
                e["server"] == "orca"
                and e["tool"] == "gemini"
                and not e["error"]
                and e["mcpAppResourceUri"] == uri
            )
            if MODE == "before":
                assert not e["mcpAppUi"]
            else:
                assert e["mcpAppUi"] == dict(
                    resourceUri=uri, preferredModelDisplayMode="fullscreen"
                )
        state = panel.post(auth, dict(op="state", thread=tid, root=str(root)))
        assert not state["surface"], "A tool event alone is not a rendered view"
        if MODE != "before":
            assert state["native"]["stage"] == "bound"
        assert len(ui_results) == 1, "The frontend needs the app-only result to connect"
        assert ui_results[0]["room"] == state["room"]["id"]
        scoped = req(
            5,
            "mcpServer/tool/call",
            dict(
                threadId=tid,
                server="orca",
                tool="panel_read",
                arguments=dict(handle=ui_results[0]["handle"], op="state", args={}),
            ),
        )
        assert not scoped.get("isError")
        scope = scoped["_meta"]["orca"]["value"]
        assert (
            scope["room"]["thread"] == tid
            and scope["room"]["id"] == ui_results[0]["room"]
        )
        if MODE == "before":
            # For use from a 3.3 test checkout only. No iframe was created.
            assert scope["surface"] == "native"
            print("Baseline only: a nonvisual state read previously looked like a native panel.")
            return
        assert not scope["surface"]
        assert scope["native"]["stage"] == "connected"
        print(
            "PASS",
            MODE,
            "model tool UI metadata and scoped read, no fabricated heartbeat",
        )
    finally:
        timer.cancel()
        p.stdin.close()
        try:
            p.wait(3)
        except subprocess.TimeoutExpired:
            p.terminate()
            p.wait(4)
        server.shutdown()
        server.server_close()
        panel.post(auth, dict(op="shutdown"))
        service_thread.join(3)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="orca-mcp-event-") as tmp:
        check(Path(tmp).resolve())
