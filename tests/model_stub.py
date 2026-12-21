"""Local NDJSON test double. Reads synthetic stdin, writes only the received count."""

import json
from pathlib import Path
import sys


def send(event, **fields):
    print(json.dumps({"event": event, event: fields}), flush=True)


mode, output = sys.argv[1:]
hello = dict(
    model="gemini-one-high", agent="orca-review", permission_mode="request-review"
)
if mode in hello:
    hello[mode] = "unexpected"
send("init", **hello)
line = sys.stdin.buffer.readline()
if not line:
    sys.exit(0)
body = json.loads(line)["message"]["content"]
Path(output).write_text(str(len(body)))
if mode == "repeat":
    send("init", **hello)
if mode == "tool":
    send("step_update", step_type="tool", state="ACTIVE")
send("step_update", step_type="thinking", text_delta="internal")
send("step_update", step_type="agent_response", text_delta="可见")
send("result", status="SUCCESS", response="回答", usage={"total_tokens": 15})
