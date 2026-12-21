"""Exercise Cocoa Services using only an isolated pasteboard, test room and fake history."""

import json, os, subprocess, sys, tempfile, threading
from pathlib import Path

sys.dont_write_bytecode = True
repo = Path(__file__).resolve().parents[1]
scripts = repo / "gemini-collab/scripts"
sys.path.insert(0, str(scripts))
with tempfile.TemporaryDirectory(prefix="orca-selection-test-") as root:
    os.environ["DUO_DATA"] = str(Path(root) / "data")
    from side import store, service, sources
    import duo

    duo.CODEX = duo.AGY = "/usr/bin/false"
    exe = Path(root) / "selection"
    subprocess.run(
        [
            "swiftc",
            repo / "quote-service/SelectionProvider.swift",
            repo / "tests/selection/main.swift",
            "-o",
            exe,
        ],
        check=True,
    )
    store.init()
    chosen = "测试引用 🌿\n  这行保留缩进"
    sources.selection_messages = lambda root, tid: ["**测试引用** 🌿\n这行保留缩进。"]
    with store.db(True) as c:
        pid = store.space(c, root)
        room = store.room(c, pid, "00000000-0000-0000-0000-000000000001")
    with service.Server(("127.0.0.1", 0), service.Handler) as server:
        h = server.hub = service.Hub()
        h.port = server.server_port
        service.ACCESS.write_text(json.dumps(dict(port=h.port, key=h.key)))
        t = threading.Thread(target=server.serve_forever, daemon=True)
        t.start()
        try:
            sess = h.native_session(room, "panel")
            _, _, ident = h.identity(sess["key"])
            h.api(
                dict(
                    op="state",
                    quoteRev="",
                    presence=dict(
                        visible=True, mounted=True, mode="fullscreen", host="codex"
                    ),
                ),
                False,
                room,
                False,
                ident,
            )
            subprocess.run([exe, scripts / "panel.py"], check=True, timeout=14)
            state = store.snap(room, quote_rev="")
            assert (
                len(state["quotes"]["items"]) == 1
                and state["quotes"]["items"][0]["text"] == chosen
            )
            assert not state["posts"]
            print("Service callback → stdin → local draft and no submitted turn PASS")
        finally:
            server.shutdown()
            t.join(3)
