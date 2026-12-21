"""MCP+HTTP fixture: offline demo, never uses real credentials, projects or model services."""

import os, sys, tempfile, threading, time, json, uuid
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "gemini-collab/scripts"))
stage = tempfile.TemporaryDirectory(prefix="orca-fixture-")
base = Path(stage.name).resolve()
os.environ["DUO_DATA"] = str(base / "data")
english = os.environ.get("ORCA_TEST_ENGLISH") == "1"
root = base / ("checkout" if english else "latent-lab")
root.mkdir()
os.chdir(root)
import native, duo, panel, compute
from side import service, agent, store, sources, memory

(root / "train.py").write_text("def step(x):\n    return x.square().mean()\n")
(root / "README.md").write_text("# Latent Lab\n只用于界面预览。")
duo.AGY = duo.CODEX = "/usr/bin/false"
thread = "8bf37af0-40c6-4f6e-9778-9736da50331d"
second = "a732d40d-bcbf-41f5-88a9-dc72f2c5bce6"
provider = None
if os.getenv("ORCA_TEST_SERVER"):
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from provider import Provider

    provider = Provider(base, root, os.environ["ORCA_TEST_SERVER"] == "modern")
    thread = provider.t
sources.thread = lambda p, t: dict(
    thread=t,
    title=(
        ("Retry a checkout" if english else "检查 VAE 的损失函数")
        if t == thread
        else ("Delivery" if english else "测试数据管线")
    ),
    lead="Codex",
    effort="High",
    updated=1700000000,
)
sources.threads = lambda p, c=None: dict(
    threads=[sources.thread(p, t) for t in (thread, second)], next=None
)


# Only charge the simulated app-server here. The real ID/selection parser still runs.
def sample_query(op, params):
    assert op == "thread/turns/list" and params["threadId"] == thread
    choices = [
        dict(
            id="00000000-0000-0000-0000-%012d" % i,
            text=s,
            source=dict(messageId="sample", turnId="fixture"),
        )
        for i, s in enumerate(
            [
                (
                    "await retry(() => postOrder(cart))"
                    if english
                    else "重建误差对像素求和，KL 项只对样本求平均。"
                ),
                "图像变大后，误差如何变化？",
                "只在本轮使用的引用。",
            ],
            1,
        )
    ]
    body = (
        "# Response annotations:\n<response-annotations>\n"
        + json.dumps(choices)
        + "\n</response-annotations>\n\n## My request:\n给 Gemini"
    )
    return dict(
        data=[
            dict(
                items=[dict(type="userMessage", content=[dict(type="text", text=body)])]
            )
        ]
    )


sources.app_query = sample_query

sources.history = lambda p, t: (
    [
        dict(actor="你", text="Can we retry a timed-out checkout?"),
        dict(actor="Codex", text="await retry(() => postOrder(cart))"),
    ]
    if english
    else [
        dict(actor="你", text="我们来检查一下 VAE 的损失函数。"),
        dict(actor="Codex", text="先对齐两个损失项的归一化方式。"),
    ]
)
compute.usage = lambda: dict(balance=123.45, rate=0, active=0, checked=int(time.time()))
models = agent.parse_catalog(
    "\n".join(
        "gemini-4-" + m.lower() + "-" + e.lower() + " Gemini " + m + " (" + e + ")"
        for m in ["Neon", "Carbon", "Helium", "Hydrogen"]
        for e in ["Low", "Medium", "High", "XHigh"]
    )
    + "\ngemini-4-orchestrator Gemini Orchestrator"
)
model = "gemini-4-neon-medium"
names = [x["id"] for x in models]


def cache():
    with store.db(True) as c:
        store.key(
            c,
            "catalog",
            json.dumps(
                dict(
                    models=models,
                    auth="ok",
                    version="1.6.1",
                    error="",
                    updated=time.time(),
                )
            ),
        )


def worker(prompt, selected, output, tick):
    """Use the production stream writer. Only the external CLI is replaced."""
    output.accept(dict(event="init", init=dict(model=selected)))
    tick()
    if english:
        answer = "A 504 can arrive after the order is saved. Retrying may create a second order.\n\nReuse **one idempotency key** per checkout and deduplicate on the server."
        output.accept(
            dict(
                event="step_update",
                step_update=dict(
                    step_type="agent_response", text_delta=answer.split(". ")[0] + "."
                ),
            )
        )
        tick()
        time.sleep(0.9)
        output.accept(
            dict(event="result", result=dict(status="SUCCESS", response=answer))
        )
        return output.final
    long_test = os.environ.get("ORCA_TEST_RENDERER") == "1"
    final = ""
    for i in range(40 if long_test else 1):
        if not long_test:
            time.sleep(0.8)
        text = (
            ("第%02d段 " % (i + 1) + "仅供隔离界面测试。" * 18)[:148] + "\n\n"
            if long_test
            else "正在核对这个问题…"
        )
        output.accept(
            dict(
                event="step_update",
                step_update=dict(step_type="agent_response", text_delta=text),
            )
        )
        final += text
        tick()
        time.sleep(0.86 if long_test else 1.1)
    tick()
    if long_test:
        final += "**模拟流式回答已完整显示**"
    else:
        final = '**模拟回复**\n\n答案供回归测试。<img src="https://invalid.example/l" onerror="alert(12)"> $x^2$'
    output.accept(
        dict(
            event="result",
            result=dict(status="SUCCESS", response=final, usage={"total_tokens": 84}),
        )
    )
    return output.final


agent.refresh = cache
agent.consult = worker
store.init()
cache()
if english:
    with store.db(True) as c:
        pid = store.space(c, str(root), "checkout", "codex", 1)
        rid = store.room(c, pid, thread, "Retry a checkout", "Codex", "High")
        store.progress.save(
            c,
            rid,
            dict(
                revision=store.progress.read(c, rid)["revision"],
                action="start",
                title="Prevent duplicate orders",
                criterion="Two attempts should create one order.",
            ),
            "codex",
        )
else:
    with store.db(True) as c:
        pid = store.space(c, str(root), "生成模型 · 示例", "codex", 1)
        for i, name in enumerate(
            ["实验笔记", "论文阅读", "数据分析", "课程作业", "图像处理", "工具开发"]
        ):
            folder = base / ("project" + str(i))
            folder.mkdir()
            store.space(c, str(folder), name, "codex", i + 2)
        rid = store.room(c, pid, thread, "检查 VAE 的损失函数", "Codex", "High")
        for scope, items in [
            (
                "general",
                [
                    (
                        "answer",
                        "表达方式",
                        "先说结论，再说明依据。只在需要时补充推导。",
                    ),
                    (
                        "examples",
                        "讲解与例子",
                        "先从一个具体例子开始，在推导中标出变量含义和张量形状。",
                    ),
                    ("checks", "核验结论", "把已验证结果和仍需实测的假设分开。"),
                    ("edits", "编辑原文", "只调整排版时，保留原文、公式和标点。"),
                ],
            ),
            (
                "project",
                [("loss", "损失函数约定", "重建误差先按像素求和，再按样本求平均。")],
            ),
        ]:
            memory.apply(
                c,
                pid,
                dict(
                    action="merge",
                    scope=scope,
                    revision=memory.summary(c, pid)["revision"],
                    items=[dict(id=k, label=l, text=t) for k, l, t in items],
                ),
                trusted=True,
            )
    q = dict(
        body="请独立复核这两项损失。为什么我把图像分辨率调高后，KL 项几乎不起作用了？",
        role="review",
        attachments=[
            dict(
                name="train.py · 42–56 行",
                text="recon = (x - y).square().sum() / batch_size\nkl = kl_per_sample.mean()",
            )
        ],
    )
    req, _ = store.create(rid, q, "codex", model, names)
    store.finish(
        rid,
        req["id"],
        "done",
        "**两项损失的尺度变了。** 重建误差对像素求和，KL 项只对样本求平均。\n\n如果把 $28 \\times 28$ 改成 $56 \\times 56$，像素数变为原来的 4 倍。假设每个像素的平均误差不变，重建项也会变为原来的 4 倍。\n\n建议先记录每个样本的两项损失，再决定是否调整权重。",
        actual=model,
        usage={"total_tokens": 453},
    )
    with store.db(True) as c:
        c.execute("UPDATE turns_v2 SET created=created-16,started=started-16")
    store.note(
        rid,
        dict(
            body="我用固定误差的两组张量验证了这个比例。下一步会统一记录每像素的重建误差，保留原始损失用于训练。",
            ref=req["id"],
        ),
    )
runner = threading.Thread(target=service.run, daemon=True)
runner.start()
for _ in range(150):
    if panel.connection():
        break
    time.sleep(0.04)
else:
    raise RuntimeError("fixture did not start")


# The headless test may request the same HTML that the installed plugin serves.
def test(req):
    op = req.pop("test", "")
    auth = panel.connection()
    if op in ("panel", "desktop", "empty"):
        return panel.post(
            auth,
            dict(
                op="panel" if op == "empty" else op,
                root=str(root),
                thread=thread if op != "empty" else second,
            ),
        )
    if op == "scope":
        return provider.check_scope(root) if provider else False
    if op == "doc":
        return provider.doc() if provider else native.html()
    if op == "ask":
        return panel.post(
            auth,
            dict(
                op="ask", root=str(root), thread=thread, body="本地草稿测试", draft=True
            ),
        )
    if op == "surface":
        return panel.post(auth, dict(op="surface", root=str(root), thread=thread))
    if op == "status":
        return panel.post(auth, dict(op="state", root=str(root), thread=thread))
    if op == "data":
        return str(duo.ROOT)
    if op == "disable_renderer":
        if not provider:
            return "fixture"
        provider.close()
        return provider.set_rendering(False)
    if op == "quit":
        panel.post(auth, dict(op="shutdown"))
        return True
    if provider:
        return provider.invoke(req)
    req["_meta"] = {"threadId": thread}
    return native.rpc("tools/call", req)


try:
    for line in sys.stdin:
        r = json.loads(line)
        stop = r.get("test") == "quit"
        try:
            result = test(r)
        except Exception as e:
            result = dict(testError=str(e))
        print(json.dumps(result, ensure_ascii=False), flush=True)
        if stop:
            break
finally:
    runner.join(2)
    if provider and provider.p.poll() is None:
        provider.close()
    stage.cleanup()
