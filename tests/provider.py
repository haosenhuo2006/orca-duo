"""Protocol-level test, with Codex's real local plugin registry and an ephemeral thread."""

import json, os, subprocess, shutil, threading
from pathlib import Path


class Provider:
    def __init__(self, base, root, modern=False):
        cli = shutil.which("codex")
        assert cli and (base / "home").is_dir() == False
        self.seq = 0
        self.env = {
            k: v
            for k, v in os.environ.items()
            if k in ("HOME", "USER", "LANG", "LOGNAME", "PATH", "TMPDIR", "SHELL")
        }
        self.env["CODEX_HOME"] = str(base / "home")
        language = "en" if os.getenv("ORCA_TEST_ENGLISH") == "1" else "zh-CN"
        subprocess.run(
            [
                "/usr/bin/python3",
                "-I",
                str(Path(__file__).resolve().parents[1] / "install-plugin.py"),
                "--test",
                str(base),
                "--language",
                language,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            env=self.env,
        )
        plugin = base / "local-plugin/plugins/orca-duo"
        manifest = json.loads((plugin / ".codex-plugin/plugin.json").read_text())
        server = json.loads((plugin / ".mcp.json").read_text())["mcpServers"]["orca"]
        assert manifest["interface"]["displayName"] == (
            "Gemini for Codex" if language == "en" else "Gemini 协作"
        )
        assert server["env"]["ORCA_LANGUAGE"] == language
        assert server["env"]["DUO_DATA"] == str(base / "data")
        self.cli = cli
        self.set_rendering(True)
        flags = []
        if modern:
            flags.extend(["--enable", "mcp_2026_07_28"])
        self.p = subprocess.Popen(
            [cli, *flags, "app-server", "--stdio"],
            env=self.env,
            cwd=root,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
        self.call(
            "initialize",
            {
                "clientInfo": {
                    "name": "orca_qa",
                    "title": "Orca Test",
                    "version": "3.7.0",
                },
                "capabilities": {"experimentalApi": True},
            },
        )
        self.p.stdin.write(b'{"method":"initialized","params":{}}\n')
        self.p.stdin.flush()
        self.t = self.call(
            "thread/start",
            dict(
                ephemeral=True,
                cwd=str(root),
                sandbox="read-only",
                approvalPolicy="never",
            ),
        )["thread"]["id"]
        self.server = "orca"
        z = self.call(
            "mcpServerStatus/list",
            dict(threadId=self.t, serverName=self.server, detail="full"),
        )
        status = next(s for s in z["data"] if s["name"] == self.server)
        if status["toolsError"]:
            raise RuntimeError(status["toolsError"][:240])
        assert status["pluginId"] == "orca-duo@orca-local"
        tool = status["tools"]["gemini"]
        assert tool["title"] == ("Gemini" if language == "en" else "Gemini 协作")
        assert tool["_meta"]["openai/ui"]["entrypoints"] == [{"type": "thread"}]
        assert tool["_meta"]["openai/ui"]["preferredModelDisplayMode"] == "fullscreen"
        marker = status["tools"]["open_orcaduo"]["_meta"]
        assert marker["openai/ui"]["entrypoints"] == [
            dict(type="file", extensions=[".orcaduo"])
        ]
        assert marker["ui"]["visibility"] == ["app"]
        self.uri = tool["_meta"]["ui"]["resourceUri"]
        assert marker["ui"]["resourceUri"] == self.uri

    def set_rendering(self, enabled):
        """Only the disposable CLI home is touched. Never change global experiment flags."""
        assert (
            Path(self.env["CODEX_HOME"]).resolve() != (Path.home() / ".codex").resolve()
        )

        def cli(*args):
            return subprocess.check_output(
                [self.cli, "features", *args],
                env=self.env,
                timeout=12,
                text=True,
                stderr=subprocess.DEVNULL,
            )

        cli("enable" if enabled else "disable", "enable_mcp_apps")
        current = next(
            line.split()[-1]
            for line in cli("list").splitlines()
            if line.split()[:1] == ["enable_mcp_apps"]
        )
        assert current == str(enabled).lower(), current
        return current

    def call(self, method, params):
        self.seq += 1
        msg = dict(method=method, params=params, id=self.seq)
        self.p.stdin.write((json.dumps(msg, ensure_ascii=False) + "\n").encode())
        self.p.stdin.flush()
        timeout = threading.Timer(24, self.p.kill)
        timeout.start()
        try:
            for raw in self.p.stdout:
                v = json.loads(raw)
                if v.get("id") == self.seq:
                    if "error" in v:
                        raise ValueError(v["error"]["message"][:140])
                    return v["result"]
            raise RuntimeError("Codex App Server disconnected")
        finally:
            timeout.cancel()

    def doc(self):
        x = self.call(
            "mcpServer/resource/read",
            dict(threadId=self.t, server=self.server, uri=self.uri),
        )
        content = x["contents"][0]
        assert content["mimeType"] == "text/html;profile=mcp-app"
        assert content["_meta"]["openai/ui"]["preferredDisplayMode"] == "fullscreen"
        return content["text"]

    def invoke(self, r):
        return self.call(
            "mcpServer/tool/call",
            dict(
                threadId=self.t,
                server=self.server,
                tool=r["name"],
                arguments=r["arguments"],
            ),
        )

    def check_scope(self, root):
        """Two working directories, a single real server, no actual chats or models."""
        sibling = (root.parent / "project1").resolve()
        assert sibling.is_dir() and sibling != root.resolve()
        new = self.call(
            "thread/start",
            dict(
                ephemeral=True,
                cwd=str(sibling),
                sandbox="read-only",
                approvalPolicy="never",
            ),
        )["thread"]["id"]

        def lookup(tid, name, args):
            return self.call(
                "mcpServer/tool/call",
                dict(threadId=tid, server=self.server, tool=name, arguments=args),
            )

        original = lookup(self.t, "gemini", {})["_meta"]["orca"]
        other = lookup(new, "gemini", {})["_meta"]["orca"]
        assert other["room"] != original["room"]
        for tid, valid, invalid, expected in [
            (self.t, original, other, root),
            (new, other, original, sibling),
        ]:

            def read(handle):
                return lookup(
                    tid,
                    "panel_read",
                    dict(handle=handle["handle"], op="state", args={}),
                )

            assert read(invalid).get("isError"), "cross-thread auth leak"
            own = read(valid)["_meta"]["orca"]["value"]
            assert own["room"]["thread"] == tid
            assert Path(own["project"]["root"]).resolve() == expected
            assert (
                own["native"]["stage"] == "connected" and not own["native"]["visible"]
            )
        return True

    def close(self):
        self.p.stdin.close()
        try:
            self.p.wait(timeout=2)
        except subprocess.TimeoutExpired:
            self.p.terminate()
            self.p.wait(timeout=5)
