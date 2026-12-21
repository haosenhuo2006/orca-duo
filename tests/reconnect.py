"""Run a service restart/upgrade in a private project with all CLI calls disabled."""

from pathlib import Path
import os
import sqlite3
import subprocess
import sys
import tempfile
import time
from contextlib import closing

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parents[1] / "gemini-collab/scripts"
CHILD = """
from pathlib import Path
import os, sys
sys.dont_write_bytecode=True
sys.path.insert(0,sys.argv[1])
import duo
from side import agent,service
assert duo.ROOT==Path(os.environ["DUO_DATA"])
duo.AGY=duo.CODEX="/usr/bin/false"
agent.refresh=lambda:None
service.run()
"""


def run(root):
    data = root / "data"
    os.environ["DUO_DATA"] = str(data)
    sys.path.insert(0, str(HERE))
    import native, panel

    project = root / "例子"
    project.mkdir()
    assert panel.ACCESS == data / "sidecar.json"
    account = "00000000-0000-0000-0000-000000000001"
    # An optional trusted, previous scripts directory allows testing an actual upgrade.
    previous = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HERE
    original = None
    for scripts in (previous, HERE, HERE):
        p = subprocess.Popen(
            [sys.executable, "-I", "-c", CHILD, str(scripts)],
            cwd=root,
            stdin=subprocess.DEVNULL,
            env={"HOME": str(root), "DUO_DATA": str(data), "PATH": "/usr/bin:/bin"},
        )
        auth = None
        try:
            for _ in range(120):
                assert p.poll() is None
                auth = panel.connection()
                if auth:
                    break
                time.sleep(0.04)
            assert auth
            session = panel.post(
                auth,
                dict(
                    op="native",
                    thread=account,
                    root=str(project),
                    title="与主对话关联",
                    entry="panel",
                ),
            )
            room = session["room"]

            def send(op, **kwargs):
                return native.local(
                    auth["port"],
                    "/api",
                    session["key"],
                    dict(op=op, room=room, **kwargs),
                )

            if original is None:
                for text in ["选中内容 🌱", "第二段\n正文"]:
                    send("quote_update", action="add", text=text)
                send("draft_save", body="尚未发送的问题")
                send("draft_save", body="仅供单独聊", aside=True)
            state = send(
                "state",
                quoteRev="",
                progressUI=True,
                presence=dict(
                    visible=True, mounted=True, mode="fullscreen", host="codex"
                ),
            )
            assert state["native"]["visible"] and not state["posts"]
            draft = send("draft_read")
            aside = send("draft_read", aside=True)
            assert [item["text"] for item in state["quotes"]["items"]] == [
                "选中内容 🌱",
                "第二段\n正文",
            ]
            assert draft["body"] == "尚未发送的问题" and aside["body"] == "仅供单独聊"
            signature = room, state["quotes"], draft, aside
            if original is None:
                original = signature
            else:
                assert original == signature
            assert send(
                "state",
                known=state["version"],
                catalogKey=state["catalogKey"],
                quoteRev=state["quotes"]["revision"],
            )["same"]
        finally:
            try:
                if auth and p.poll() is None:
                    panel.post(auth, dict(op="shutdown"), timeout=4)
                assert p.wait(timeout=5) == 0
            finally:
                if p.poll() is None:
                    p.terminate()
                    p.wait(timeout=5)
        assert not panel.ACCESS.exists()
    with closing(
        sqlite3.connect((data / "duo.sqlite3").as_uri() + "?mode=ro", uri=True)
    ) as c:
        assert c.execute("PRAGMA quick_check").fetchone()[0] == "ok"
        assert c.execute("SELECT count(*) FROM turns_v2").fetchone()[0] == 0
    print(
        "Three real service starts, two quotes and both drafts retained exactly, no submissions PASS"
    )


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="orca-reconnect-") as base:
        run(Path(base).resolve())
