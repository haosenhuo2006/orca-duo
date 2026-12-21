"""Reproducible synthetic size checks. No external service or actual model tokens."""

from pathlib import Path
import json, os, sys, tempfile

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "gemini-collab/scripts"))
temp = tempfile.TemporaryDirectory(prefix="orca-size-")
os.environ["DUO_DATA"] = temp.name
from side import store


def size(x):
    return len(json.dumps(x, ensure_ascii=False, separators=(",", ":")).encode())


store.init()
m = "gemini-fixture"
with store.db(True) as c:
    pid = store.space(c, str(Path(temp.name).resolve() / "project"), "demo")
    rid = store.room(c, pid)
for i in range(8):
    turn, _ = store.create(
        rid, dict(body=("复核损失项是否按样本汇总。" * 30) + str(i)), "codex", m, [m]
    )
    store.finish(
        rid, turn["id"], "done", "对照逐样本均值与原始批次总和。" * 140 + str(i)
    )
    store.note(rid, dict(body="按两组固定输入复核，再记录差异。" * 8, ref=turn["id"]))
old = store.snap(rid)
store.note(rid, dict(body="已复核。"))
full = store.snap(rid)
delta = store.snap(rid, previous={t["id"]: t["rev"] for t in old["posts"]})
q = dict(
    body="本轮问题保持不变，继续复核。",
    depth=2,
    attachments=[dict(name="x.py", text="return batch.mean()")],
)
plain = store.preview(rid, q, "codex", m)
assert not plain["compact"] and plain["saved"] == 0
store.set_prefs(rid, dict(compact=True), [m])
compact = store.preview(rid, q, "codex", m)
print(
    json.dumps(
        dict(
            full_state_utf8_bytes=size(full),
            delta_state_utf8_bytes=size(delta),
            history_before_estimate=plain["historyEstimate"],
            history_after_estimate=compact["historyEstimate"],
            prompt_before_chars=len(plain["prompt"]),
            prompt_after_chars=len(compact["prompt"]),
            prompt_before_estimate=plain["estimate"],
            prompt_after_estimate=compact["estimate"],
            prompt_estimated_saving=compact["saved"],
        )
    )
)
assert size(delta) < size(full) * 0.1
assert compact["historyEstimate"] <= 2450
assert (
    compact["prompt"].endswith(q["body"])
    and q["attachments"][0]["text"] in compact["prompt"]
)
