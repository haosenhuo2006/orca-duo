"""Use an isolated Orca service with a temporary SQLite store and made-up messages."""
import json, os, subprocess as sp, sys, tempfile, threading
from pathlib import Path
from contextlib import nullcontext
sys.dont_write_bytecode = True
src = Path(__file__).resolve().parents[1]
installed = src.parent/"gemini-collab/scripts"
dest = Path(sys.argv[1]).resolve()
dest.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory(prefix="orca-selection-test-") as d:
    os.environ["DUO_DATA"] = str(Path(d)/"data")
    sys.path.insert(0,str(installed))
    import duo
    from side import store, service, sources
    assert duo.ROOT == Path(os.environ["DUO_DATA"])
    duo.CODEX=duo.AGY="/usr/bin/false"
    exe=Path(d)/"checks"
    sp.run(["/usr/bin/swiftc","-swift-version","5","-D","TEST","-target","arm64-apple-macosx13.0",
            *[str(src/"Sources"/(n+".swift")) for n in ("Model","Selection","Panel")],
            src/"Tests/main.swift","-o",exe],check=True,timeout=120)
    store.init()
    expected="原生侧栏 🌱\n  只进草稿"
    # Use the same selection path as the app, with a temporary turn source.
    # Older installations expose only the summary version.
    def transcript(method, params, **limits):
        if method == "thread/read":
            return dict(thread=dict(cwd=d, id=params["threadId"]))
        assert method in ("thread/turns/list","thread/items/list")
        interim = method == "thread/items/list" or params.get("itemsView") == "full"
        if hasattr(sources, "selection_messages") and not interim:
            return dict(data=[dict(id="fixture",items=[])])
        item = dict(type="agentMessage",phase="commentary" if interim else "final_answer",
                    text="**原生侧栏** 🌱\n只进草稿")
        if method == "thread/items/list":
            return dict(data=[dict(turnId="fixture",item=item)])
        return dict(data=[dict(items=[item])])
    sources.app_query = transcript
    if hasattr(sources, "_client"):
        sources._client = lambda *a,**k: nullcontext(transcript)
    with store.db(True) as c:
        pid=store.space(c,d)
        room=store.room(c,pid,"00000000-0000-0000-0000-000000000001")
    with service.Server(("127.0.0.1",0),service.Handler) as server:
        hub=server.hub=service.Hub()
        hub.port=server.server_port
        service.ACCESS.write_text(json.dumps(dict(port=hub.port,key=hub.key)))
        service.ACCESS.chmod(0o600)
        t=threading.Thread(target=server.serve_forever,daemon=True)
        t.start()
        try:
            key=hub.native_session(room,"panel")["key"]
            _,_,ident=hub.identity(key)
            hub.api(dict(op="state",quoteRev="",progressUI=True,
                presence=dict(visible=True,mounted=True,mode="fullscreen",host="codex")),
                False,room,False,ident)
            languages = ["-AppleLanguages", "(" + sys.argv[2] + ")"] if len(sys.argv) > 2 else []
            sp.run([exe,installed/"panel.py",dest,*languages],check=True,timeout=35)
            s=store.snap(room,quote_rev="")
            assert [item["text"] for item in s["quotes"]["items"]]==[expected]
            assert not s["posts"]
            print("Exactly one verified quote in a temporary draft, zero submitted messages PASS")
        finally:
            server.shutdown()
            t.join(3)
