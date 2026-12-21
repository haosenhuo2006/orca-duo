"""Offline idle and streaming performance checks. --http uses loopback only."""

import argparse
import json
import os
from pathlib import Path
import statistics
import sys
import tempfile
import threading
import time
from unittest.mock import patch

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "gemini-collab/scripts"))


def check_stream(room, poll, query, wal_size):
    """Every poll must see fresh output without repeatedly storing the prompt."""
    from side import agent, store

    model = "gemini-fixture-0"
    trial = dict(
        body="复核合成数据",
        depth=0,
        attachments=[dict(name="例子.md", text="文" * 18000)],
    )
    turn, launched = store.create(room, trial, "codex", model, [model])
    assert launched
    turn_id = turn["id"]
    saved = store.material(room, turn_id)["prompt"]
    samples = []

    def respond(prompt, selected, output, tick):
        assert prompt == saved and selected == model
        output.accept(dict(event="init", init=dict(model=selected)))
        tick()
        text = ""
        for index in range(120):
            delta = str(index % 10) + "答" * 49
            text += delta
            output.accept(
                dict(
                    event="step_update",
                    step_update=dict(step_type="agent_response", text_delta=delta),
                )
            )
            tick()
            samples.append(wal_size())
            if (index + 1) % 3 == 0:
                reply = poll()
                post = reply["posts"][-1]
                assert post["id"] == turn_id and post["answer"] == text
                assert post["state"] == "running" and post["actual"] == model
                query.update(known=reply["version"], previous={turn_id: post["rev"]})
        with store.db() as c:
            summary = c.execute(
                "SELECT count(*),sum(length(delta)) FROM answer_chunks WHERE turn=?",
                (turn_id,),
            ).fetchone()
            assert tuple(summary) == (120, len(text))
        output.accept(
            dict(event="result", result=dict(status="SUCCESS", response=text + "完成"))
        )
        return output.final

    start = time.process_time()
    with patch.object(agent, "consult", side_effect=respond):
        agent.run(room, turn_id)
    post = poll()["posts"][-1]
    assert post["state"] == "done" and post["answer"].endswith("完成")
    assert len(post["answer"]) == 6002
    assert store.material(room, turn_id)["prompt"] == saved
    with store.db() as c:
        assert not c.execute("SELECT 1 FROM answer_chunks").fetchone()
    print(
        json.dumps(
            dict(
                stream_updates=len(samples),
                reads=40,
                preview_chars_written=6000,
                wal_peak_bytes=max(samples),
                cpu_ms=round((time.process_time() - start) * 1000, 2),
                partial_cleanup="pass",
                prompt_preserved=True,
            )
        )
    )


def main(root, count, http):
    os.environ["DUO_DATA"] = str(Path(root) / "test-data")
    import duo
    import native
    from side import agent, service, store

    assert duo.ROOT == Path(os.environ["DUO_DATA"])
    duo.CODEX = duo.AGY = "/usr/bin/false"
    store.init()
    with store.db(True) as c:
        room = store.room(
            c, store.space(c, root), "00000000-0000-0000-0000-000000000001"
        )
        models = [dict(id="gemini-fixture-" + str(i)) for i in range(17)]
        store.key(c, "catalog", json.dumps(dict(updated=1, models=models)))
    for i in range(4):
        store.note(room, dict(body=f"本地示例 {i}"))
    hub = service.Hub()
    session = hub.native_session(room, "panel")
    key = session["key"]
    _, _, ident = hub.identity(key)
    q = dict(
        op="state",
        progressUI=True,
        quoteRev="",
        count=35,
        previous={},
        presence=dict(visible=True, mounted=True, mode="fullscreen", host="codex"),
    )
    if http:
        server = service.Server(("127.0.0.1", 0), service.Handler)
        server.hub = hub
        hub.port = server.server_port
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()

    def poll():
        if http:
            return native.local(hub.port, "/api", key, q)
        return hub.api(q, False, room, False, ident)

    def wal_size():
        path = Path(str(duo.DB) + "-wal")
        return path.stat().st_size if path.is_file() else 0

    try:
        first = poll()
        q.update(known=first["version"], catalogKey=first["catalogKey"])
        for _ in range(5):
            assert poll().get("same")
        samples = []
        with (
            patch.object(store, "snap", side_effect=AssertionError("extra snapshot")),
            patch.object(agent, "catalog", side_effect=AssertionError("extra catalog")),
        ):
            start_bytes = wal_size()
            start_cpu = time.process_time()
            for _ in range(count):
                start = time.perf_counter_ns()
                reply = poll()
                samples.append((time.perf_counter_ns() - start) / 1e6)
                assert reply.get("same") and reply["native"]["acceptsQuotes"]
                assert (
                    reply["native"]["visible"]
                    and not {"quotes", "posts", "catalog"} & reply.keys()
                )
            cpu_ms = (time.process_time() - start_cpu) * 1000
            assert wal_size() == start_bytes
        # Both the independent draft and timeline must update on the next poll.
        revision = store.add_quotes(room, [dict(id="fresh", text="本机引用")])[
            "revision"
        ]
        reply = poll()
        assert reply["same"] and reply["quotes"]["revision"] == revision
        q.update(quoteRev=revision)
        store.note(room, dict(body="更新后"))
        result = poll()
        assert result["posts"][-1]["body"] == "更新后" and "quotes" not in result
        assert not hub.reader.connection.in_transaction
        assert len(hub.reader.marks) == 1
        print(
            json.dumps(
                dict(
                    transport="loopback" if http else "in-process",
                    polls=count,
                    cpu_ms=round(cpu_ms, 2),
                    median_ms=round(statistics.median(samples), 4),
                    p95_ms=round(sorted(samples)[int(count * 0.95)], 4),
                    idle_wal_growth=0,
                    idle_snapshots=0,
                    invalidation="pass",
                )
            )
        )
        check_stream(room, poll, q, wal_size)
    finally:
        if http:
            server.shutdown()
            worker.join(3)
            server.server_close()
        else:
            hub.reader.close()
    assert hub.reader.connection is None and not hub.reader.marks


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--http", action="store_true")
    parser.add_argument("--count", type=int, default=1000)
    args = parser.parse_args()
    if not __debug__ or args.count < 1:
        parser.error("Enable assertions and provide a positive count")
    with tempfile.TemporaryDirectory(prefix="orca-idle-test-") as tmp:
        main(tmp, args.count, args.http)
