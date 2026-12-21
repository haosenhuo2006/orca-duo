"""Offline validation. Isolated data, no model or user repository access."""

import json, os, tempfile, sys, unittest, subprocess
from unittest.mock import patch, Mock
from contextlib import nullcontext
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

sys.dont_write_bytecode = True
temp = tempfile.TemporaryDirectory()
base = Path(temp.name).resolve()
os.environ["DUO_DATA"] = str(base / "storage")
sys.path.insert(0, str(Path(__file__).resolve().parent / "gemini-collab" / "scripts"))
import duo
from side import store, service, agent, sources, memory


class Verify(unittest.TestCase):
    def setUp(self):
        self.root = base / duo.uid()
        self.root.mkdir()
        self.h = service.Hub()
        self.models = ["gemini-one-high", "gemini-two-low"]
        with store.db(True) as c:
            self.p = store.space(c, str(self.root))
            self.r = store.room(c, self.p)
            self.other = store.room(c, self.p, "00000000-0000-0000-0000-000000000001")

    def tearDown(self):
        self.h.reader.close()

    def test_state_fast_path_tracks_quotes_presence_and_expiration(self):
        h = self.h
        h.presence.start(self.other, "host", "panel")
        call = dict(
            op="state",
            progressUI=True,
            quoteRev="",
            presence=dict(mode="fullscreen", host="codex", mounted=True, visible=True),
        )

        def read():
            return h.api(call, False, self.other, False, "host")

        first = read()
        call.update(known=first["version"], catalogKey=first["catalogKey"])
        with (
            patch.object(
                store, "snap", side_effect=AssertionError("redundant snapshot")
            ),
            patch.object(
                agent, "catalog", side_effect=AssertionError("redundant catalog")
            ),
        ):
            for _ in range(25):
                result = read()
                self.assertTrue(result["same"] and result["native"]["visible"])
            call["presence"]["visible"] = False
            self.assertFalse(read()["native"]["visible"])
            call["presence"]["visible"] = True
            self.assertTrue(read()["native"]["visible"])
        saved = store.add_quotes(self.other, [dict(id="a", text="独立的草稿")])
        receipt = read()
        self.assertTrue(receipt["same"])
        self.assertEqual(receipt["quotes"]["revision"], saved["revision"])
        self.assertEqual(read()["quotes"], receipt["quotes"])
        call.update(quoteRev=saved["revision"])
        self.assertNotIn("quotes", read())
        with patch.object(store, "stamp", return_value=store.stamp() + 8 * 86400):
            self.assertEqual(read()["quotes"], dict(revision="", items=[]))
        with agent.refresh_lock:
            self.assertTrue(read()["catalog"]["refreshing"])
        self.assertNotIn("catalog", read())
        store.note(self.other, dict(body="刷新主线"))
        self.assertEqual(read()["posts"][-1]["body"], "刷新主线")
        self.assertFalse(h.reader.connection.in_transaction)
        self.assertEqual(
            h.reader.connection.execute("PRAGMA query_only").fetchone()[0], 1
        )
        h.reader.close()
        self.assertFalse(h.reader.marks)
        self.assertIsNone(h.reader.connection)
        self.assertTrue(read()["native"]["visible"])

    def test_cached_state_is_bounded_and_scoped(self):
        def read(opts=None, room=None, desktop=False):
            return self.h.api(
                dict(op="state", progressUI=True, **(opts or {})),
                False,
                room or self.other,
                desktop,
            )

        store.note(self.other, dict(body="仅主任务"))
        first = read()
        q = dict(known=first["version"], catalogKey=first["catalogKey"])
        self.assertTrue(read(q)["same"])
        self.assertFalse(read(dict(q, aside=True))["posts"])
        self.assertFalse(read(q, self.r)["posts"])
        self.assertIn("projects", read(q, desktop=True))
        with ThreadPoolExecutor(max_workers=5) as pool:
            data = list(pool.map(lambda n: read(dict(q, count=n)), range(10, 85)))
        self.assertTrue(all(s["same"] for s in data))
        self.assertLessEqual(len(self.h.reader.marks), 32)
        self.assertNotIn("仅主任务", repr(self.h.reader.marks))
        with patch.object(store, "snap", wraps=store.snap) as snap:
            read(dict(q, known=""))
            snap.assert_called_once()
        with self.assertRaises(PermissionError):
            self.h.api(dict(op="state", room=self.other, **q), False, self.r)

    def test_cache_does_not_mask_racing_commits(self):
        h = self.h
        original = store.snap

        def race(*args):
            state = original(*args)
            store.note(self.other, dict(body="快照之后写入"))
            return state

        with patch.object(store, "snap", side_effect=race):
            old = h.api(dict(op="state"), False, self.other)
        new = h.api(
            dict(op="state", known=old["version"], catalogKey=old["catalogKey"]),
            False,
            self.other,
        )
        self.assertEqual(new["posts"][0]["body"], "快照之后写入")
        self.assertNotIn("same", new)

    def test_idle_service_respects_jobs_and_legacy_sessions(self):
        with patch.object(duo, "DB", self.root / "idle.sqlite3"):
            store.init()
            with store.db(True) as c:
                room = store.room(c, store.space(c, str(self.root)))
            h = service.Hub()
            h.native_session(room, "panel")
            self.assertFalse(h.idle_timeout())
            h.last -= service.IDLE_NATIVE + 1
            self.assertTrue(h.idle_timeout())
            h.mint(room, True)
            self.assertFalse(h.idle_timeout())
            h.last -= service.IDLE_LEGACY
            self.assertTrue(h.idle_timeout())
            turn, _ = store.create(
                room, dict(body="进行中"), "user", self.models[0], self.models
            )
            self.assertFalse(h.idle_timeout())
            h.last -= service.IDLE_LEGACY + 1
            store.finish(room, turn["id"], "done", "已完成")
            self.assertTrue(h.idle_timeout())

    def ask(self, q=None):
        return store.create(
            self.r, q or dict(body="内容"), "codex", self.models[0], self.models
        )

    def test_role_cases(self):
        rows = json.loads((Path(__file__).parent / "tests/roles.json").read_text())
        for expected, cases in rows.items():
            for text in cases:
                with self.subTest(text=text):
                    role, limit = store.roles.select(text, "peer")
                    self.assertEqual(limit or role, expected)
        self.assertEqual(
            store.roles.select("🌱" * 481 + "帮我写一封信", "peer"), ("peer", "")
        )
        self.assertEqual(
            store.roles.select("我自己写的原稿，麻烦润色。", "peer"), ("editor", "")
        )
        self.assertEqual(
            store.roles.select("再解释一遍。我想自己推。", "independent"),
            ("independent", "step"),
        )
        self.assertEqual(store.roles.select("复核这段文字。", "writer"), ("writer", ""))
        self.assertEqual(store.roles.select("帮我写邮件。", "general"), ("general", ""))
        with self.assertRaises(ValueError):
            store.roles.select("写信", ["writer"])

    def test_panel_language_stays_with_project_and_invalidates_old_preview(self):
        sibling = base / duo.uid()
        sibling.mkdir()
        with store.db(True) as c:
            separate = store.space(c, str(sibling))
        store.set_prefs(self.r, dict(language="en"), self.models)
        self.assertEqual(store.snap(self.other)["project"]["language"], "en")
        with store.db() as c:
            self.assertEqual(store.project(c, separate)["language"], "auto")
        for invalid in ("en<script>", "", [], None):
            with self.assertRaises(ValueError):
                store.set_prefs(self.r, dict(language=invalid), self.models)
            with self.assertRaises(ValueError):
                store.preview(self.r, dict(body="Check", locale=invalid), "user", self.models[0])
        q = dict(body="Review this change.", role="review")
        preview = store.preview(self.r, q, "user", self.models[0])
        self.assertIn("Never use tools", preview["prompt"])
        self.assertNotRegex(preview["prompt"], "[一-鿿]")
        store.set_prefs(self.r, dict(language="zh-CN"), self.models)
        with self.assertRaisesRegex(ValueError, "重新预览"):
            store.create(
                self.r, dict(q, proof=preview["proof"]), "user", self.models[0], self.models
            )
        self.assertFalse(store.snap(self.r)["posts"])
        store.set_prefs(self.other, dict(language="auto"), self.models)
        self.assertEqual(store.snap(self.r)["project"]["language"], "auto")
        self.assertEqual(
            store.preview(self.r, q, "user", self.models[0])["prompt"],
            preview["prompt"],
        )

    def test_language_changes_only_known_prompt_labels(self):
        body = "请复核这行代码。Keep 已完成 and Ask in Orca verbatim."
        source = "const title = '<button>项目讨论</button>'"
        q = dict(body=body, attachments=[dict(name="原文.js", text=source)], depth=0)
        for role in store.ROLES:
            en, zh = [
                store.preview(
                    self.r, dict(q, role=role, locale=language), "user", self.models[0]
                )
                for language in ("en", "zh-CN")
            ]
            for draft in (en, zh):
                self.assertIn(body, draft["prompt"])
                self.assertIn(source, draft["prompt"])
                self.assertIn("原文.js", draft["prompt"])
            for field in ("model", "role", "body", "choice", "history", "attachments"):
                self.assertEqual(en[field], zh[field])
            self.assertNotEqual(en["proof"], zh["proof"])

    def test_translated_tool_catalog_keeps_the_same_capabilities(self):
        import native

        def catalog(english):
            with patch.object(native, "ENGLISH", english):
                return native.descriptors.__wrapped__()

        def capabilities(data):
            if isinstance(data, dict):
                return {
                    k: capabilities(v)
                    for k, v in data.items()
                    if k not in ("description", "title")
                }
            if isinstance(data, list):
                return [capabilities(v) for v in data]
            return data

        en, zh = catalog(True), catalog(False)
        self.assertEqual(capabilities(en), capabilities(zh))
        self.assertNotRegex(json.dumps(en, ensure_ascii=False), "[一-鿿]")
        self.assertIn("Gemini 协作", [t["title"] for t in zh])

    def test_pick_is_local_and_public_schema_matches(self):
        import native

        spec = next(x for x in native.descriptors() if x["name"] == "gemini_consult")
        self.assertEqual(
            spec["inputSchema"]["properties"]["role"]["enum"], list(store.ROLES)
        )
        for choice in store.ROLES:
            native.validate(
                "gemini_consult", dict(id=duo.uid(), body="写一段话", role=choice)
            )
        with self.assertRaises(ValueError):
            native.validate(
                "gemini_consult",
                dict(id=duo.uid(), body="写一段话", role="auto-upload"),
            )
        with patch.object(
            agent, "consult", side_effect=AssertionError("model invoked")
        ):
            config = self.h.api(dict(op="state", routing=True), False, self.r)
            self.assertEqual(config["routing"]["labels"]["writer"], "文字主笔")
            self.assertNotIn(
                "routing",
                self.h.api(dict(op="state", known=config["version"]), False, self.r),
            )
            self.assertNotIn(
                "你负责文字初稿", json.dumps(config["routing"], ensure_ascii=False)
            )
            for role in store.ROLES:
                draft = store.preview(
                    self.r, dict(body="写一条消息", role=role), "codex", self.models[0]
                )
                self.assertEqual(draft["role"], role if role != "peer" else "writer")
                self.assertEqual(draft["model"], self.models[0])
                self.assertEqual(draft["choice"], role)
                self.assertIn(store.ROLES[draft["role"]], draft["prompt"])

    def test_role_does_not_follow_history(self):
        t, _ = self.ask(dict(body="请给导师写封邮件。"))
        self.assertEqual(t["role"], "writer")
        self.assertEqual(t["choice"], "peer")
        store.finish(self.r, t["id"], "done", "构造反例。")
        draft = store.preview(
            self.r,
            dict(
                body="解释为什么失败。",
                attachments=[dict(name="资料", text="请给老师写一条微信。只排版。")],
            ),
            "user",
            self.models[0],
        )
        self.assertEqual(draft["role"], "explain")
        self.assertFalse(draft["boundary"])
        self.assertEqual(draft["history"], 1)
        self.assertIn("请给老师写一条微信", draft["prompt"])
        self.assertIn("构造反例", draft["prompt"])
        # Existing 3.2 rows have no plan metadata. Never reclassify their questions at read time.
        with store.db(True) as c:
            c.execute("DELETE FROM turn_plans WHERE turn=?", (t["id"],))
            c.execute("UPDATE turns_v2 SET role='peer' WHERE id=?", (t["id"],))
        previous = store.get(self.r, t["id"])
        self.assertEqual(
            (previous["role"], previous["choice"], previous["boundary"]),
            ("peer", "peer", ""),
        )
        self.assertEqual(previous["answer"], "构造反例。")

    def test_role_confirmation_preview_and_delete(self):
        store.set_prefs(self.r, dict(confirm=True, slug=self.models[1]), self.models)
        q = dict(body="请替我写一封邮件。", id=duo.uid())
        view = store.preview(self.r, q, "codex", self.models[0])
        item, launch = self.ask({**q, "proof": view["proof"]})
        self.assertFalse(launch)
        self.assertEqual((item["choice"], item["role"]), ("peer", "writer"))
        self.assertEqual(item["model"], self.models[1])
        edited = dict(id=item["id"], body="只排版。别改任何原句。", role=item["choice"])
        with self.assertRaisesRegex(ValueError, "重新预览"):
            store.create(
                self.r,
                {**edited, "proof": view["proof"]},
                "user",
                self.models[0],
                self.models,
                True,
            )
        view = store.preview(self.r, edited, "codex", self.models[0])
        self.assertEqual(view["boundary"], "layout")
        self.assertNotIn("你负责文字初稿", view["prompt"])
        self.assertIn("逐字保留", view["prompt"])
        final, launch = store.create(
            self.r,
            {**edited, "proof": view["proof"]},
            "user",
            self.models[0],
            self.models,
            True,
        )
        self.assertTrue(launch)
        self.assertEqual(final["boundary"], "layout")
        self.assertEqual(store.material(self.r, final["id"])["prompt"], view["prompt"])
        store.finish(self.r, final["id"], "done", "校对完成")
        store.erase(self.r)
        with store.db() as c:
            self.assertFalse(
                c.execute(
                    "SELECT 1 FROM turn_plans WHERE turn=?", (final["id"],)
                ).fetchone()
            )

    def test_role_mismatch_and_constraints(self):
        q = dict(body="写一条消息")
        auto = store.preview(self.r, q, "codex", self.models[0])
        store.set_prefs(self.r, dict(role="writer"), self.models)
        with self.assertRaisesRegex(ValueError, "重新预览"):
            self.ask({**q, "proof": auto["proof"]})
        with self.assertRaisesRegex(ValueError, "分工"):
            self.ask({**q, "expectedRole": "peer"})
        text = "我想自己推，先给我一个提示。"
        v = store.preview(self.r, dict(body=text), "codex", self.models[0])
        self.assertEqual(v["role"], "writer")
        self.assertEqual(v["boundary"], "step")
        self.assertNotIn("你负责文字初稿", v["prompt"])
        self.assertIn("到此停下", v["prompt"])
        other = store.preview(
            self.r,
            dict(body="请帮我写稿。只要读者反馈。", role="independent", depth=4),
            "codex",
            self.models[0],
        )
        self.assertEqual(other["history"], 0)
        self.assertEqual(other["depth"], 0)
        self.assertEqual(other["boundary"], "reader")
        self.assertIn("不代写", other["prompt"])
        self.assertEqual(
            store.preview(self.r, dict(body="这些数据对吗？"), "user", self.models[0])[
                "role"
            ],
            "writer",
        )

    def test_writing_pin_requires_opt_in(self):
        base, writing = self.models

        def view(body, **options):
            return store.preview(self.r, dict(body=body, **options), "codex", base)

        draft = "给同学写一条微信。"
        self.assertEqual(view(draft)["model"], base)
        self.assertEqual(view(draft)["modelSource"], "project")
        with self.assertRaises(ValueError):
            store.set_prefs(self.r, dict(writingModel="gemini-unknown"), self.models)
        store.set_prefs(self.r, dict(writingModel=writing), self.models)
        for body in [draft, "给我润色一下"]:
            self.assertEqual(view(body)["model"], writing)
            self.assertEqual(view(body)["modelSource"], "writing")
        for body in ["复核这段代码", "构造反例", "换个讲法", "只排版", "只给读者反馈"]:
            self.assertEqual(view(body)["model"], base)
        self.assertEqual(view(draft, model=base)["modelSource"], "explicit")
        self.assertEqual(view(draft, model=base)["model"], base)
        self.assertEqual(view(draft, role="independent")["model"], base)
        self.assertEqual(view(draft, role="writer")["model"], writing)
        self.assertEqual(view("只排版", role="writer")["model"], base)
        self.assertEqual(
            store.preview(self.other, dict(body=draft), "codex", base)["model"], writing
        )
        with store.db(True) as c:
            other = store.room(c, store.space(c, str(self.root / "different")))
        self.assertEqual(
            store.preview(other, dict(body=draft), "codex", base)["model"], base
        )
        with self.assertRaisesRegex(ValueError, "未自动"):
            store.create(self.r, dict(body=draft), "codex", base, [base])
        old = view(draft)
        store.set_prefs(self.r, dict(writingModel=""), self.models)
        self.assertEqual(view(draft)["model"], base)
        with self.assertRaisesRegex(ValueError, "模型"):
            store.create(
                self.r, dict(body=draft, expected=writing), "user", base, self.models
            )
        with self.assertRaisesRegex(ValueError, "预览"):
            self.ask(dict(body=draft, proof=old["proof"]))

    def test_submission(self):
        q = dict(
            id=duo.uid(),
            body="质疑假设",
            attachments=[dict(name="片段", text="附件内容")],
        )
        with ThreadPoolExecutor(max_workers=4) as pool:
            vals = list(pool.map(lambda _: self.ask(q), range(4)))
        self.assertEqual(sum(start for _, start in vals), 1)
        with self.assertRaises(ValueError):
            self.ask()
        store.set_prefs(self.r, dict(slug=self.models[1]), self.models)
        t = store.get(self.r, q["id"])
        self.assertEqual(t["model"], self.models[0])
        store.finish(self.r, t["id"], "done", "一条回答")
        store.note(self.r, dict(body="我的核验", ref=t["id"]))
        self.assertTrue(store.get(self.r, t["id"])["reviewed"])
        v = store.preview(self.r, dict(body="下一轮"), "user", self.models[0])
        self.assertEqual(v["model"], self.models[1])
        for want in ["一条回答", "我的核验", "质疑假设"]:
            self.assertIn(want, v["prompt"])
        for missing in ["附件内容", str(self.root)]:
            self.assertNotIn(missing, v["prompt"])
        self.assertNotIn(
            "一条回答",
            store.preview(self.other, dict(body="不同对话"), "user", self.models[0])[
                "prompt"
            ],
        )
        self.assertEqual(
            store.preview(
                self.r, dict(body="盲测", role="independent"), "user", self.models[0]
            )["history"],
            0,
        )
        with self.assertRaises(ValueError):
            self.ask(dict(body="被改过的问题", proof=v["proof"]))

    def test_approval_and_cancel(self):
        store.set_prefs(self.r, dict(confirm=True), self.models)
        draft, launch = self.ask()
        self.assertFalse(launch)
        self.assertEqual(draft["state"], "pending")
        with self.assertRaises(ValueError):
            store.erase(self.r)
        q = dict(id=draft["id"], body="编辑过的问题", model=self.models[1])
        ans, launch = store.create(self.r, q, "user", self.models[0], self.models, True)
        self.assertTrue(launch)
        self.assertEqual(ans["model"], self.models[1])
        self.assertIn("编辑过的问题", store.material(self.r, draft["id"])["prompt"])
        with self.assertRaises(ValueError):
            store.create(self.r, q, "user", self.models[0], self.models, True)
        store.stop(self.r, draft["id"])
        store.finish(self.r, draft["id"], "done", "late result")
        self.assertEqual(store.get(self.r, draft["id"])["state"], "cancelled")
        self.assertFalse(store.get(self.r, draft["id"])["answer"])

    def test_ticket_and_isolation(self):
        ticket = self.h.mint(self.r, False)["url"].split("#")[-1]
        k = self.h.login(ticket)["key"]
        with self.assertRaises(PermissionError):
            self.h.login(ticket)
        self.assertEqual(self.h.identity(k), (self.r, False, None))
        for req in [
            dict(op="state", room=self.other),
            dict(op="select", project=self.p),
            dict(op="note", body="伪造"),
            dict(op="shutdown"),
        ]:
            with self.assertRaises(PermissionError):
                self.h.api(req, False, self.r)

    def test_paths(self):
        (self.root / "good.md").write_text("示例")
        (self.root / "link").symlink_to(self.root / "good.md")
        (self.root / ".hidden").write_text("test")
        (self.root / "passwords.txt").write_text("test")
        self.assertEqual(
            [x["name"] for x in sources.listing(self.root, "")], ["good.md"]
        )
        self.assertEqual(sources.contents(self.root, "good.md"), "示例")
        for name in ["../bad", "/etc/hosts", "link", ".hidden", "passwords.txt"]:
            with self.assertRaises((ValueError, OSError)):
                sources.contents(self.root, name)
        with self.assertRaises(ValueError):
            self.ask(dict(body="api_key=" + "X" * 16))

    def test_git_preview(self):
        def git(*args):
            subprocess.run(
                ["git", *args],
                cwd=self.root,
                check=True,
                stdout=subprocess.PIPE,
                env={"PATH": "/usr/bin:/bin", "HOME": str(self.root)},
            )

        git("init", "-q")
        f = self.root / "样例.txt"
        f.write_text("旧文件\n")
        git("add", f.name)
        git(
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.invalid",
            "commit",
            "-qm",
            "local fixture",
        )
        f.write_text("新文件\n")
        self.assertEqual(sources.project_info(self.root)["changes"][0]["path"], f.name)
        self.assertIn("+新文件", sources.diff(self.root, f.name))

    def test_stream_visible_delta_and_final_revision(self):
        turn, _ = self.ask()
        tid = turn["id"]
        model = self.models[0]
        query = dict(op="state", previous={tid: turn["rev"]})
        first = self.h.api(query, False, self.r)
        query.update(known=first["version"], catalogKey=first["catalogKey"])
        previous = ""
        with store.db() as c:
            for text in [
                "一",
                "一🌱",
                "一🌱\n\n二",
                "一🌱增加\n\n二",
                "一🌱增加\n\n二三",
            ]:
                store.stream(c, self.r, tid, previous, text, model)
                self.assertFalse(c.in_transaction)
                state = self.h.api(query, False, self.r)
                self.assertEqual(len(state["posts"]), 1)
                row = state["posts"][0]
                self.assertEqual((row["actual"], row["answer"]), (model, text))
                self.assertGreater(row["rev"], query["previous"][tid])
                query.update(known=state["version"], previous={tid: row["rev"]})
                self.assertEqual(store.material(self.r, tid)["turn"]["answer"], text)
                store.stream(c, self.r, tid, text, text, model)
                self.assertTrue(self.h.api(query, False, self.r)["same"])
                previous = text
            parts = c.execute(
                "SELECT delta FROM answer_chunks WHERE turn=? ORDER BY seq", (tid,)
            ).fetchall()
            self.assertEqual([r[0] for r in parts], ["一🌱增加\n\n二", "三"])
            self.assertEqual(
                c.execute("SELECT partial FROM turns_v2 WHERE id=?", (tid,)).fetchone()[
                    0
                ],
                "",
            )
        store.finish(self.r, tid, "done", "不同的正式回复", usage={"total_tokens": 23})
        store.finish(self.r, tid, "done", "错误重复")
        row = self.h.api(query, False, self.r)["posts"][0]
        self.assertGreater(row["rev"], query["previous"][tid])
        self.assertEqual(
            (row["answer"], row["state"], row["usage"]["total_tokens"]),
            ("不同的正式回复", "done", 23),
        )
        with store.db() as c:
            self.assertIsNone(
                c.execute(
                    "SELECT seq FROM answer_chunks WHERE turn=?", (tid,)
                ).fetchone()
            )
            self.assertEqual(
                c.execute(
                    "SELECT count(*) FROM messages WHERE thread_id=? AND type='worker_done'",
                    (tid,),
                ).fetchone()[0],
                1,
            )

    def test_stream_cancellation_isolation_and_transaction_failure(self):
        turn, _ = self.ask()
        tid = turn["id"]
        other, _ = store.create(
            self.other, dict(body="独立会话"), "codex", self.models[1], self.models
        )
        with store.db() as c:
            store.stream(c, self.r, tid, "", "主线程", self.models[0])
            store.stream(c, self.other, other["id"], "", "另一个线程", self.models[1])
            with self.assertRaises(ValueError):
                store.stream(c, self.other, tid, "主线程", "串话", self.models[0])
            self.assertFalse(c.in_transaction)
            # A failed final commit must not orphan or duplicate part of an answer.
            with patch.object(
                store, "record", side_effect=RuntimeError("write failed")
            ):
                with self.assertRaises(RuntimeError):
                    store.finish(self.r, tid, "done", "模拟失败")
            self.assertEqual(store.get(self.r, tid)["answer"], "主线程")
            store.stop(self.r, tid)
            stopped = store.get(self.r, tid)
            self.assertEqual(stopped["state"], "stopping")
            with self.assertRaises(ValueError):
                store.stream(c, self.r, tid, "主线程", "主线程晚到", self.models[0])
            with self.assertRaises(ValueError):
                store.stream(c, self.r, tid, "主线程", "主线程", self.models[0])
            store.finish(self.r, tid, "done", "迟到的最终回复")
            cancelled = store.get(self.r, tid)
            self.assertEqual(
                (cancelled["state"], cancelled["answer"]), ("cancelled", "主线程")
            )
            self.assertGreater(cancelled["rev"], stopped["rev"])
            self.assertEqual(store.get(self.other, other["id"])["answer"], "另一个线程")
            store.finish(self.other, other["id"], "failed", error="模拟连接中断")
            failed = store.get(self.other, other["id"])
            self.assertEqual(
                (failed["answer"], failed["actual"], failed["state"]),
                ("另一个线程", self.models[1], "failed"),
            )
            self.assertIsNone(
                c.execute(
                    "SELECT seq FROM answer_chunks WHERE room IN (?,?)",
                    (self.r, self.other),
                ).fetchone()
            )

    def test_stream_recovers_committed_chunks_after_worker_exit(self):
        # An independent interpreter exits without normal connection cleanup.
        with patch.object(duo, "DB", self.root / "interrupt.sqlite3"):
            store.init()
            with store.db(True) as c:
                pid = store.space(c, str(self.root))
                rid = store.room(c, pid)
                legacy = store.room(c, pid, "00000000-0000-0000-0000-000000000007")
            live, _ = store.create(
                rid, dict(body="进度"), "codex", self.models[0], self.models
            )
            old, _ = store.create(
                legacy, dict(body="上一版本"), "codex", self.models[1], self.models
            )
            with store.db(True) as c:
                c.execute(
                    "UPDATE turns_v2 SET partial=?,actual=? WHERE id=?",
                    ("旧格式部分内容", self.models[1], old["id"]),
                )
            child = """
import os, sys
from pathlib import Path
sys.dont_write_bytecode=True
scripts,db,rid,turn,model=sys.argv[1:]
sys.path.insert(0,scripts)
import duo
from side import store
duo.DB=Path(db)
with store.db() as c:
    store.stream(c,rid,turn,"","已落盘",model)
    store.stream(c,rid,turn,"已落盘","已落盘🌱",model)
    c.execute("BEGIN IMMEDIATE")
    c.execute("DELETE FROM answer_chunks WHERE turn=?", (turn,))
    os._exit(0)
"""
            subprocess.run(
                [
                    sys.executable,
                    "-I",
                    "-c",
                    child,
                    str(duo.HERE),
                    str(duo.DB),
                    rid,
                    live["id"],
                    self.models[0],
                ],
                check=True,
                timeout=10,
            )
            running = store.get(rid, live["id"])
            self.assertEqual(
                (running["state"], running["answer"]), ("running", "已落盘🌱")
            )
            store.init()
            store.init()
            failed = store.get(rid, live["id"])
            self.assertEqual(
                (failed["state"], failed["answer"], failed["actual"]),
                ("failed", "已落盘🌱", self.models[0]),
            )
            self.assertGreater(failed["rev"], running["rev"])
            self.assertEqual(store.get(legacy, old["id"])["answer"], "旧格式部分内容")
            with store.db() as c:
                self.assertFalse(c.execute("SELECT 1 FROM answer_chunks").fetchone())
                self.assertFalse(
                    c.execute(
                        "SELECT 1 FROM messages WHERE type='worker_done'"
                    ).fetchone()
                )
                self.assertEqual(c.execute("PRAGMA quick_check").fetchone()[0], "ok")

    def test_response_has_bounded_preview_and_unmodified_final(self):
        output = agent.Response()
        for step, text in [(0, "A"), (2, "B"), (0, "C")]:
            output.accept(
                dict(
                    event="step_update",
                    step_update=dict(
                        step_type="agent_response", step_index=step, text_delta=text
                    ),
                )
            )
        self.assertEqual(output.partial, "AC\n\nB")
        for i in range(30):
            output.accept(
                dict(
                    event="step_update",
                    step_update=dict(
                        step_type="agent_response",
                        text_delta="字" * 20000,
                        step_index=2,
                    ),
                )
            )
        preview = output.partial
        self.assertEqual(len(preview), 160000)
        self.assertLessEqual(
            sum(len(s) for v in output.parts.values() for s in v), 160000
        )
        self.assertIs(output.partial, preview)
        final = preview + "最后的完整内容"
        output.accept(
            dict(event="result", result=dict(status="SUCCESS", response=final))
        )
        self.assertEqual(output.final, final)

    def test_response(self):
        resp = agent.Response()
        for kind in ["user_input", "thinking", "agent_response"]:
            resp.accept(
                dict(
                    event="step_update",
                    step_update=dict(step_type=kind, text_delta=kind),
                )
            )
        self.assertEqual(resp.partial, "agent_response")
        resp.accept(
            dict(event="result", result=dict(status="SUCCESS", response="final"))
        )
        self.assertEqual(resp.final, "final")
        self.assertEqual(
            [
                x["id"]
                for x in agent.parse_catalog(
                    "gemini-one-low\tGemini One (Low)\nother\tOther"
                )
            ],
            ["gemini-one-low"],
        )

    def test_scoped_analysis_profile(self):
        with tempfile.TemporaryDirectory() as f:
            cmd = duo.analysis_command(f, self.models[1])
            self.assertEqual(cmd[cmd.index("--model") + 1], self.models[1])
            self.assertEqual(cmd[cmd.index("--agent") + 1], "orca-review")
            rules = json.loads(cmd[cmd.index("--settings") + 1])
            blocked = rules["permissions"]["deny"]
            for action in (
                "read_file",
                "write_file",
                "command",
                "unsandboxed",
                "download_url",
                "execute_url",
                "read_url",
                "mcp",
            ):
                self.assertIn(action + "(*)", blocked)
            self.assertIn("--sandbox", cmd)
            self.assertIn("--disable-slash-commands", cmd)
            path = Path(f, ".agents/agents/orca-review.md")
            for line in [
                "subagent: false",
                "mainAgent: true",
                "tools: []",
                "excludeDefaultComponents: true",
            ]:
                self.assertIn(line, path.read_text().splitlines())

    def test_preflight_and_streaming(self):
        script = Path(__file__).parent / "tests" / "model_stub.py"
        env = self.root / "submitted"

        def run(mode, legacy=False):
            call = [sys.executable, "-I", str(script), mode, str(env)]
            with (
                patch.object(duo, "check", return_value="ok"),
                patch.object(duo, "analysis_command", return_value=call),
            ):
                payload = "第一行\n" + "必要证据" * 20000
                if legacy:
                    return duo.call("gemini", payload, self.models[0], lambda: False)
                response = agent.Response()
                agent.consult(payload, self.models[0], response, lambda: None)
                return response

        for mode in ("model", "agent", "permission_mode"):
            with self.assertRaisesRegex(ValueError, "未发出"):
                run(mode)
            self.assertFalse(env.exists())
        response = run("ok")
        self.assertEqual(response.final, "回答")
        self.assertEqual(response.usage, {"total_tokens": 15})
        self.assertEqual(response.partial, "可见")
        self.assertEqual(response.actual, self.models[0])
        self.assertEqual(env.read_text(), "80004")
        self.assertEqual(run("ok", legacy=True), "回答")
        with self.assertRaisesRegex(ValueError, "尝试调用工具"):
            run("tool")
        with self.assertRaisesRegex(ValueError, "未重复发送"):
            run("repeat")

    def test_history_budget(self):
        for i in range(4):
            turn, _ = self.ask(dict(body="开始" + str(i) + "甲" * 4800))
            store.finish(
                self.r, turn["id"], "done", "关键结论" + str(i) + "乙" * 3770 + "结束"
            )
            store.note(self.r, dict(ref=turn["id"], body="复核" + "丙" * 3550))
        now = "不截断现在的问题" + "丁" * 10800
        part = dict(name="材料", text="材料开头" + "Z" * 8800 + "材料末尾")
        q = dict(
            body=now, depth=4, attachments=[part, dict(name="重复", text=part["text"])]
        )
        baseline = store.preview(self.r, q, "user", self.models[0])
        self.assertFalse(baseline["compact"])
        self.assertIn("甲" * 4800, baseline["prompt"])
        self.assertNotIn("[中间已节选]", baseline["prompt"])
        store.set_prefs(self.r, {"compact": True}, self.models)
        preview = store.preview(self.r, q, "user", self.models[0])
        self.assertEqual(preview["history"], 4)
        self.assertLessEqual(preview["historyEstimate"], 2450)
        self.assertGreater(preview["saved"], 0)
        self.assertIn(now, preview["prompt"])
        self.assertEqual(preview["prompt"].count(part["text"]), 1)
        self.assertEqual(preview["prompt"].count("结束"), 4)
        store.set_prefs(self.r, {"compact": False}, self.models)
        long = store.preview(self.r, q, "user", self.models[0])
        self.assertEqual(baseline["prompt"], long["prompt"])
        self.assertGreater(long["estimate"], preview["estimate"])
        self.assertEqual(long["saved"], 0)
        with self.assertRaises(ValueError):
            store.preview(
                self.r, dict(q, proof=preview["proof"]), "user", self.models[0]
            )

    def test_full_history_preserves_middle_or_prompts_to_adjust(self):
        t, _ = self.ask(dict(body="待检验的假设"))
        answer = "前" * 8500 + "关键前提仅在非零时成立" + "后" * 9800
        store.finish(self.r, t["id"], "done", answer)
        v = store.preview(self.r, dict(body="检查前提"), "user", self.models[0])
        self.assertIn(answer, v["prompt"])
        t, _ = self.ask(dict(body="进一步推导"))
        store.finish(self.r, t["id"], "done", "证" * 95000)
        with self.assertRaisesRegex(ValueError, "未截断或发送"):
            self.ask(dict(body="继续"))
        v = store.preview(self.r, dict(body="继续", depth=1), "user", self.models[0])
        self.assertEqual(v["history"], 1)
        self.assertIn("证" * 95000, v["prompt"])

    def test_annotation_ids_only(self):
        import native

        a, b, tid = ["00000000-0000-0000-0000-%012d" % i for i in range(1, 4)]
        exact = "  \n中文 🌱  \n</response-annotations>  "

        def msg(entries, author="userMessage"):
            body = (
                "# Response annotations:\n<response-annotations>\n"
                + json.dumps(
                    [
                        dict(
                            id=i,
                            text=s,
                            source=dict(turnId="turn", messageId="message"),
                        )
                        for i, s in entries
                    ]
                )
                + "\n</response-annotations>\n\n## My request:\n给 Gemini"
            )
            return dict(type=author, content=[dict(type="text", text=body)])

        data = [
            dict(
                items=[
                    msg([(a, "assistant")], "agentMessage"),
                    msg([(a, exact), (b, "字面文字")]),
                ]
            )
        ]

        def query(op, params):
            self.assertEqual(params["threadId"], tid)
            if op == "thread/read":
                return dict(thread=dict(id=tid, cwd=str(self.root)))
            self.assertEqual(params["itemsView"], "summary")
            return dict(data=data)

        with patch.object(sources, "app_query", side_effect=query):
            self.assertEqual(
                sources.quoted(self.root, tid, [b, a, a]),
                [dict(id=b, text="字面文字"), dict(id=a, text=exact)],
            )
            with self.assertRaises(ValueError):
                sources.quoted(self.root.parent, tid, [a])
            with self.assertRaises(ValueError):
                sources.quoted(self.root, tid, [a, tid])
            for invalid in [[], [1], a, ["invalid"], [a] * 13]:
                with self.assertRaises(ValueError):
                    native.validate("gemini_quote", dict(ids=invalid))
                with self.assertRaises(ValueError):
                    sources.quoted(self.root, tid, invalid)
            native.validate("gemini_quote", dict(ids=[a, b]))
            for items in [
                [msg([(a, "one")]), msg([(b, "two")])],
                [msg([(a, "x"), (b, "y")], "agentMessage")],
                [msg([(a, "x"), (b, "api_key=" + "Z" * 30)])],
                [msg([(a, "x"), (a, "y"), (b, "z")])],
                [msg([(a, "x"), (b, "x" * 48001)])],
            ]:
                data[0]["items"] = items
                with self.assertRaises(ValueError):
                    sources.quoted(self.root, tid, [a, b])

    def test_quote_receipt_and_scoped_delivery(self):
        tid = "00000000-0000-0000-0000-000000000001"
        quote = "should stay in draft only"
        control = dict(op="quote", root=str(self.root), thread=tid, ids=[tid])
        before = store.snap(self.other)
        old = store.draft_save(self.other, dict(body="original"))
        with (
            patch.object(
                agent, "ask", side_effect=AssertionError("unexpected model call")
            ),
            patch.object(
                sources, "quoted", return_value=[dict(id=tid, text=quote)]
            ) as reader,
        ):
            receipt = self.h.api(control, True)
            reader.assert_called_once_with(str(self.root), tid, [tid])
            self.assertEqual(receipt["added"], 1)
            self.assertFalse(receipt["sent"])
            self.assertNotIn(quote, str(receipt))
            self.assertEqual(self.h.api(control, True)["added"], 0)
        self.assertNotIn("quotes", store.snap(self.other))
        self.assertNotIn("quotes", store.snap(self.r, quote_rev=""))
        delta = store.snap(self.other, known=before["version"], quote_rev="")
        self.assertTrue(delta["same"])
        self.assertEqual(delta["quotes"]["items"][0]["text"], quote)
        rev = delta["quotes"]["revision"]
        self.assertEqual(
            store.snap(self.other, known=before["version"], quote_rev=rev),
            dict(same=True),
        )
        self.assertEqual(store.draft_read(self.other)["revision"], old["revision"])
        self.assertEqual(store.draft_read(self.other)["body"], "original")
        with self.assertRaises(PermissionError):
            self.h.api(dict(op="quote", ids=[tid]), False, self.other)
        with self.assertRaises(ValueError):
            store.edit_quote(self.r, dict(action="remove", revision=rev, id=tid))
        store.erase(self.other)
        self.assertEqual(store.snap(self.other, quote_rev=rev)["quotes"]["items"], [])

    def test_quote_edit_stale_and_submit(self):
        q = store.add_quotes(self.r, [dict(id="a", text="甲")])
        model = self.models[0]

        def edit(text):
            return self.h.api(
                dict(op="quote_update", action="add", text=text), False, self.r
            )

        self.assertEqual(edit("甲")["added"], 0)
        edit("乙")
        with self.assertRaises(ValueError):
            store.edit_quote(
                self.r, dict(id="a", revision=q["revision"], action="remove")
            )
        before = store.snap(self.r, quote_rev="")["quotes"]
        current = store.edit_quote(
            self.r,
            dict(id="a", action="edit", revision=before["revision"], text="新甲"),
        )
        with self.assertRaises(ValueError):
            store.edit_quote(
                self.r,
                dict(id="a", action="edit", revision=current["revision"], text="乙"),
            )
        new = store.edit_quote(
            self.r,
            dict(
                id=before["items"][1]["id"],
                action="remove",
                revision=current["revision"],
            ),
        )
        ask = dict(
            id=duo.uid(),
            body="为什么？",
            attachments=[dict(name="主对话引用", text="新甲")],
        )
        for request in [
            ask,
            dict(ask, quoteRev=current["revision"]),
            dict(ask, quoteRev=new["revision"], attachments=[]),
        ]:
            with self.assertRaises(ValueError):
                store.create(self.r, request, "user", model, self.models)
        ask["quoteRev"] = new["revision"]
        preview = store.preview(self.r, ask, "user", model)
        self.assertIn("新甲", preview["prompt"])
        self.assertNotIn("乙", preview["prompt"])
        ask["proof"] = preview["proof"]
        turn, run = store.create(self.r, ask, "user", model, self.models)
        self.assertTrue(run)
        self.assertEqual(
            store.material(self.r, turn["id"])["attachments"], ask["attachments"]
        )
        self.assertNotIn("quotes", store.snap(self.r, quote_rev=""))
        edit("下一轮")
        self.assertFalse(store.create(self.r, ask, "user", model, self.models)[1])
        self.assertEqual(
            store.snap(self.r, quote_rev="")["quotes"]["items"][0]["text"], "下一轮"
        )

    def test_side_chat_is_shared_history_but_not_automatic_handoff(self):
        import native, panel

        tid = "00000000-0000-0000-0000-000000000001"
        control = dict(thread=tid, root=str(self.root))
        m = self.models[0]
        turn, _ = store.create(
            self.other,
            dict(
                body="侧栏提出的独有问题",
                attachments=[dict(name="temp.txt", text="临时附件内容")],
            ),
            "user",
            m,
            self.models,
        )
        store.finish(self.other, turn["id"], "done", "只在侧栏完成的回答")
        self.assertFalse(store.get(self.other, turn["id"])["handoff"])

        def read(view):
            with (
                patch.object(panel, "connect", return_value={}),
                patch.object(
                    panel, "post", side_effect=lambda auth, q: self.h.api(q, True)
                ),
                patch.object(native.Path, "cwd", return_value=self.root),
            ):
                res = native.invoke(
                    dict(
                        name="gemini_status",
                        arguments=dict(view=view),
                        _meta=dict(threadId=tid),
                    )
                )
                return json.loads(res["content"][0]["text"])

        for view in ("status", "surface", "memory"):
            self.assertNotIn("只在侧栏完成的回答", str(read(view)))
        self.assertIn("只在侧栏完成的回答", str(read("recent")))
        self.assertIn("只在侧栏完成的回答", str(read("inbox")))
        with patch.object(
            agent, "ask", side_effect=AssertionError("unexpected submit")
        ):
            q = dict(body="另一个问题")
            prompt = store.preview(self.other, q, "codex", m)["prompt"]
            self.assertIn("侧栏提出的独有问题", prompt)
            self.assertIn("只在侧栏完成的回答", prompt)
            self.assertNotIn("临时附件内容", prompt)
            for room, extra in [
                (self.other, dict(depth=0)),
                (self.other, dict(role="independent")),
                (self.r, {}),
            ]:
                self.assertNotIn(
                    "只在侧栏完成的回答",
                    store.preview(room, dict(**q, **extra), "codex", m)["prompt"],
                )
            self.h.api(dict(op="handoff", id=turn["id"]), False, self.other)
            self.assertTrue(self.h.api(dict(op="inbox", **control), True)[0]["handoff"])
            self.assertEqual(len(store.snap(self.other)["posts"]), 1)
            store.note(self.other, dict(ref=turn["id"], body="已复核"))
            self.assertEqual(read("inbox"), [])
            self.assertIn("已复核", store.preview(self.other, q, "codex", m)["prompt"])

    def change_progress(self, rev, action, rid=None, **fields):
        return self.h.api(
            dict(
                op="progress_save", payload=dict(action=action, revision=rev, **fields)
            ),
            False,
            rid or self.other,
        )

    def test_project_and_step_are_separate_and_atomic(self):
        start = self.change_progress(
            "",
            "start",
            goal="本机项目总目标",
            title="第一步",
            criterion="检验一",
            checkpoint="这个线程确认的数值",
        )
        first = start["current"]
        self.assertEqual(start["phase"], "working")
        self.assertEqual(store.snap(self.r)["progress"]["goal"], "本机项目总目标")
        self.assertIsNone(store.snap(self.r)["progress"]["current"])
        self.assertNotIn("这个线程", str(store.snap(self.r)))
        with store.db(True) as c:
            pid = store.space(c, str(self.root / "other"))
            rid = store.room(c, pid)
        self.assertFalse(store.snap(rid)["progress"]["goal"])
        for invalid in [
            dict(title="", criterion="无标题"),
            dict(title="已验证", criterion=""),
            dict(title="sk-" + "x" * 30, criterion="ok"),
        ]:
            with self.assertRaises(ValueError):
                self.change_progress(
                    start["revision"],
                    "advance",
                    result="状态不能提前改变",
                    publish=True,
                    **invalid,
                )
            self.assertEqual(store.snap(self.other)["progress"], start)
        new = self.change_progress(
            start["revision"],
            "advance",
            result="已复算比例",
            publish=True,
            title="第二步",
            criterion="检验二",
        )
        self.assertEqual(new["current"]["number"], 2)
        self.assertEqual(new["current"]["checkpoint"], "")
        self.assertEqual(store.snap(self.r)["progress"]["milestone"], "已复算比例")
        self.assertNotIn("已复算比例", str(store.snap(rid)))
        with self.assertRaises(ValueError):
            self.change_progress(start["revision"], "update", title="过时编辑")
        after = self.change_progress(
            new["revision"], "finish", result="只保留在当前对话"
        )
        self.assertEqual(after["phase"], "complete")
        self.assertIsNone(after["current"])
        self.assertNotIn("只保留在当前对话", str(store.snap(self.r)))
        store.erase(self.other)
        p = self.h.api(dict(op="progress"), False, self.other)
        self.assertFalse(p["history"])
        self.assertEqual(p["milestone"], "已复算比例")
        self.assertEqual(p["goal"], "本机项目总目标")

    def test_single_step_history_and_aside(self):
        r = self.other
        start = self.change_progress(
            "",
            "start",
            goal="不应自动外发的项目目标",
            title="当前步的简短任务",
            criterion="精确验证",
            checkpoint="已经复算",
        )
        rev = start["revision"]
        q = dict(body="本步提问", progressRev=rev)
        m = self.models[0]

        def preview(**items):
            return store.preview(r, dict(q, **items), "user", m)

        main = preview()
        self.assertIn("已经复算", main["prompt"])
        self.assertNotIn("不应自动外发", main["prompt"])
        self.assertNotIn("已经复算", preview(aside=True)["prompt"])
        self.assertNotIn("已经复算", preview(role="independent")["prompt"])
        self.assertNotEqual(
            preview(role="independent")["proof"],
            preview(role="independent", aside=True)["proof"],
        )
        with self.assertRaises(ValueError):
            store.create(r, dict(q, progressRev=""), "user", m, self.models)
        turn, _ = store.create(r, q, "user", m, self.models)
        self.assertEqual(turn["stepNumber"], 1)
        self.assertEqual(store.snap(r)["progress"]["phase"], "running")
        with self.assertRaises(ValueError):
            self.change_progress(
                rev, "advance", result="未完成", title="新", criterion="新"
            )
        store.finish(r, turn["id"], "done", "未核实的建议")
        self.assertEqual(store.snap(r)["progress"]["phase"], "review")
        self.assertNotIn("未核实的建议", str(store.snap(r)["progress"]))
        self.assertNotIn("未核实的建议", preview(aside=True)["prompt"])
        self.assertIn("未核实的建议", preview()["prompt"])
        self.assertEqual(store.snap(r)["progress"]["current"]["checkpoint"], "已经复算")
        aside, _ = store.create(
            r, dict(body="一个旁支", aside=True), "user", m, self.models
        )
        self.assertTrue(store.snap(r)["otherBusy"])
        self.assertFalse(store.snap(r, aside=True)["otherBusy"])
        self.assertNotIn("一个旁支", str(store.snap(r)))
        store.finish(r, aside["id"], "done", "旁支的内容")
        self.assertFalse(store.snap(r)["otherBusy"])
        legacy = self.h.api(dict(op="state", aside=True), False, r)
        side = self.h.api(
            dict(op="state", aside=True, progressUI=True, known=legacy["version"]),
            False,
            r,
        )
        self.assertFalse(legacy["aside"])
        self.assertTrue(side["aside"])
        self.assertNotIn("旁支的内容", str(legacy))
        self.assertNotIn("未核实的建议", str(side))
        self.assertIn("旁支的内容", str(side["posts"]))
        self.assertTrue(side["browserProgressUI"])
        self.assertTrue(self.h.mint(r, False)["progressUI"])
        self.assertIn("旁支的内容", preview(aside=True)["prompt"])
        self.assertNotIn("旁支的内容", preview()["prompt"])

        def inbox():
            return self.h.api(
                dict(
                    op="inbox",
                    root=str(self.root),
                    thread="00000000-0000-0000-0000-000000000001",
                ),
                True,
            )

        self.assertNotIn("旁支的内容", str(inbox()))
        store.request_review(r, aside["id"])
        self.assertEqual(inbox()[0]["id"], aside["id"])
        note = store.note(r, dict(body="仅确认单聊", ref=aside["id"]))
        self.assertEqual(note["scope"], "aside")
        self.assertNotIn("仅确认单聊", preview()["prompt"])
        store.note(r, dict(body="已核查第一条", ref=turn["id"]))
        self.assertEqual(store.snap(r)["progress"]["phase"], "checked")
        self.assertIsNotNone(store.snap(r)["progress"]["current"])
        self.assertIn("已核查第一条", preview()["prompt"])
        nxt = self.change_progress(
            rev, "advance", result="关闭本步", title="新一步", criterion="复核下一件事"
        )
        with self.assertRaises(ValueError):
            preview()
        new_question = preview(progressRev=nxt["revision"], body="下一步的提问")
        self.assertEqual(new_question["history"], 0)
        self.assertNotIn("本步提问", new_question["prompt"])
        self.assertNotIn("旁支的内容", new_question["prompt"])
        self.assertEqual(store.get(r, turn["id"])["stepNumber"], 1)
        self.assertEqual(new_question["stepNumber"], 2)

    def test_milestones_do_not_interrupt_another_thread_draft(self):
        active = self.change_progress(
            "", "start", title="本线程", criterion="验证当前数值"
        )
        start = store.snap(self.r)["progress"]
        q = dict(body="核对这一项", progressRev=active["stepRev"])
        original = store.preview(self.other, q, "user", self.models[0])
        self.change_progress(
            start["revision"], "project", rid=self.r, milestone="同项目另一个线程的结果"
        )
        changed = store.snap(self.other)["progress"]
        self.assertNotEqual(active["revision"], changed["revision"])
        self.assertEqual(active["stepRev"], changed["stepRev"])
        self.assertEqual(
            store.preview(self.other, q, "user", self.models[0])["proof"],
            original["proof"],
        )
        with self.assertRaises(ValueError):
            self.change_progress(active["revision"], "project", goal="过时的编辑")
        self.change_progress(changed["revision"], "update", criterion="改验收条件")
        with self.assertRaises(ValueError):
            store.preview(self.other, q, "user", self.models[0])

    def test_progress_preferences_cas_and_aside_drafts(self):
        r = self.other
        m = self.models[0]
        start = self.change_progress(
            "", "start", title="本机摘要", criterion="核对", share=False
        )

        def change(i):
            try:
                return self.change_progress(
                    start["revision"], "update", checkpoint="复算结果" + str(i)
                )
            except ValueError:
                return None

        with ThreadPoolExecutor(max_workers=4) as pool:
            rows = [x for x in pool.map(change, range(4)) if x]
        self.assertEqual(len(rows), 1)
        actual = rows[0]
        with store.db(True) as c:
            updated = store.progress.save(
                c,
                r,
                dict(
                    action="update",
                    revision=actual["revision"],
                    share=True,
                    criterion="已更新",
                ),
                "codex",
            )
        self.assertFalse(updated["current"]["share"])
        self.assertNotIn(
            "本机摘要", store.preview(r, dict(body="问"), "codex", m)["prompt"]
        )
        main = store.draft_save(r, dict(body="主任务", progressRev=updated["revision"]))
        side = store.draft_save(r, dict(body="单聊", aside=True))
        quoted = store.add_quotes(r, [dict(id=duo.uid(), text="限定在主任务")])
        s, _ = store.create(
            r,
            dict(aside=True, body="单聊", draftRev=side["revision"]),
            "user",
            m,
            self.models,
        )
        self.assertNotIn("限定在主任务", store.material(r, s["id"])["prompt"])
        self.assertEqual(store.draft_read(r)["revision"], main["revision"])
        self.assertEqual(store.draft_read(r, True)["body"], "")
        self.assertEqual(
            store.snap(r, quote_rev="")["quotes"]["revision"], quoted["revision"]
        )
        store.finish(r, s["id"], "done", "测试")
        store.draft_save(r, dict(body="草稿2", aside=True))
        store.erase(r)
        self.assertEqual(store.draft_read(r, True)["body"], "")
        self.assertEqual(store.draft_read(r)["body"], "")

    def test_service_requires_single_recent_verified_target(self):
        present = self.h.presence
        call = dict(op="selection", text="测试片段")
        with (
            patch("side.presence.monotonic", return_value=10) as clock,
            patch.object(
                sources, "selection_messages", return_value=["这是 **测试片段**。"]
            ) as hist,
        ):
            with self.assertRaises(ValueError):
                self.h.api(call, True)
            info = dict(visible=True, mounted=True, mode="fullscreen", host="codex")
            present.start(self.other, "a", "panel")
            for mode, host, supported in [
                ("fullscreen", "codex", False),
                ("inline", "codex", True),
                ("fullscreen", "test", True),
            ]:
                present.observe(
                    self.other, "a", dict(info, mode=mode, host=host), supported
                )
                with self.assertRaises(ValueError):
                    self.h.api(call, True)
            present.observe(self.other, "a", info, True)
            present.start(self.r, "b", "panel")
            present.observe(self.r, "b", info, True)
            with self.assertRaises(ValueError):
                self.h.api(call, True)
            hist.assert_not_called()
            present.observe(self.r, "b", dict(visible=False))
            with self.assertRaises(ValueError):
                self.h.api(dict(call, text="其他对话"), True)
            with self.assertRaises(PermissionError):
                self.h.api(call, False, self.other)
            self.assertEqual(self.h.api(call, True), dict(added=1, total=1, sent=False))
            self.assertNotIn("quotes", store.snap(self.r, quote_rev=""))
            clock.return_value = 15
            with self.assertRaises(ValueError):
                self.h.api(call, True)
            present.observe(self.other, "a", info, True)

            def change(root, tid):
                present.observe(self.other, "a", dict(visible=False))
                present.observe(self.r, "b", info, True)
                return ["测试片段"]

            hist.side_effect = change
            with self.assertRaises(ValueError):
                self.h.api(call, True)

    def test_selection_progress_separate_from_history_and_complete_messages(self):
        tid = "00000000-0000-0000-0000-000000000001"
        calls = []
        original = "已核对，**每个按钮**高 35 点，见 [说明](https://example.org/a)。"
        raw = "已核对，每个按钮高\u00a035 点，见说明。"
        long_answer = "长" * 16000 + "尾部也能引用"

        def query(method, args, **kwargs):
            self.assertEqual(tid, args["threadId"])
            if method == "thread/read":
                return dict(thread=dict(id=tid, cwd=str(self.root)))
            if method == "thread/items/list":
                calls.append("items")
                self.assertEqual(args["turnId"], "live")
                self.assertTrue(
                    args["deferImages"] and args["deferOutput"]["commandExecution"]
                )
                item = dict(type="agentMessage", phase="commentary", text=original)
                return dict(data=[dict(turnId="live", item=item)])
            self.assertEqual("thread/turns/list", method)
            calls.append(args["itemsView"])
            item = dict(type="agentMessage", phase="final_answer", text=long_answer)
            return dict(data=[dict(id="live", items=[item])])

        with patch.object(
            sources, "_client", side_effect=lambda *a, **k: nullcontext(query)
        ):
            rows = sources.history(self.root, tid)
            self.assertEqual(len(rows), 1)
            self.assertTrue(rows[0]["truncated"])
            sources.verify_selection(self.root, tid, "尾部也能引用")
            self.assertEqual(calls, ["summary", "summary"])
            presence = self.h.presence
            presence.start(self.other, "only", "panel")
            presence.observe(
                self.other,
                "only",
                dict(visible=True, mounted=True, mode="fullscreen", host="codex"),
                True,
            )
            call = dict(op="selection", text=raw)
            self.assertEqual(self.h.api(call, True), dict(added=1, total=1, sent=False))
            self.assertEqual(calls[-2:], ["summary", "items"])
            self.assertEqual(self.h.api(call, True), dict(added=0, total=1, sent=False))
            state = store.snap(self.other, quote_rev="")
            self.assertEqual(state["quotes"]["items"][0]["text"], raw)
            self.assertFalse(state["posts"])

    def test_selection_invisible_text_and_other_threads_are_rejected(self):
        tid = "00000000-0000-0000-0000-000000000001"

        def user(text):
            return dict(type="userMessage", content=[dict(type="text", text=text)])

        items = [
            dict(type="agentMessage", phase="analysis", text="未公开消息"),
            dict(type="agentMessage", phase="something", text="未知类型"),
            dict(type="reasoning", text="推断记录"),
            dict(type="commandExecution", text="工具返回"),
            dict(
                type="agentMessage",
                phase="commentary",
                text="标题<oai-mem-citation>私有引用</oai-mem-citation>",
            ),
            user("# AGENTS.md instructions\n内部约定"),
            user(
                "# Files mentioned by the user:\n/private/路径\n## My request:\n公开问题"
            ),
            user(
                '<send_user_message_question_reply>\n[{"answer":"已操作","questionItemId":"隐藏编号"}]\n</send_user_message_question_reply>'
            ),
            user("password=abcdefghijklmnop 凭据所在段"),
            user("a_b"),
        ]
        turns = [dict(items=items)]
        self.assertEqual(
            list(sources._visible_selection_sources(turns)),
            ["a_b", "已操作", "公开问题", "标题"],
        )
        with (
            patch.object(sources, "thread", return_value=dict(thread="other")),
            patch.object(sources, "_client", return_value=nullcontext(Mock())) as query,
        ):
            with self.assertRaises(ValueError):
                sources.verify_selection(self.root, tid, "公开问题")
            query.return_value.enter_result.assert_not_called()
        with (
            patch.object(sources, "thread", return_value=dict(thread=tid)),
            patch.object(
                sources,
                "_client",
                side_effect=lambda *a, **k: nullcontext(
                    Mock(return_value=dict(data=turns))
                ),
            ),
            patch("side.sources.time.sleep"),
        ):
            for injection in (
                "未公开消息",
                "工具返回",
                "私有引用",
                "内部约定",
                "隐藏编号",
                "/private/路径",
                "ab",
                "凭据所在段",
                "不在对话内",
                "\u200b\ufffc",
            ):
                with self.subTest(selection=injection), self.assertRaises(ValueError):
                    sources.verify_selection(self.root, tid, injection)
            with self.assertRaisesRegex(ValueError, "凭据"):
                sources.verify_selection(self.root, tid, "password=abcdefghijklmnop")

    def test_selection_pagination_retry_and_markup(self):
        tid = "00000000-0000-0000-0000-000000000001"

        def page(text, cursor=None, turn="t"):
            return dict(
                data=[
                    dict(
                        turnId=turn,
                        item=dict(type="agentMessage", phase="commentary", text=text),
                    )
                ],
                nextCursor=cursor,
            )

        summary = dict(data=[dict(id="t", items=[])])

        def verify(responses, text):
            client = Mock(side_effect=responses)
            with (
                patch.object(sources, "thread", return_value=dict(thread=tid)),
                patch.object(sources, "_client", return_value=nullcontext(client)),
                patch("side.sources.time.sleep"),
            ):
                sources.verify_selection(self.root, tid, text)
            return client

        client = verify(
            [
                summary,
                page("首条", "go"),
                page("## 标题\n- **结论**\n- 逐字 \x60value_id\x60 与 Café"),
            ],
            "标题\n结论\n逐字 value_id 与 Cafe\u0301",
        )
        self.assertEqual(client.call_args.args[1]["cursor"], "go")
        client = verify(
            [summary, page("未写完"), page("未写完的进度已写入")], "进度已写入"
        )
        self.assertEqual(client.call_count, 3)
        with self.assertRaises(ValueError):
            verify(
                [
                    summary,
                    page("无关内容", "cycle"),
                    page("无关内容", "cycle"),
                    page("无关内容"),
                ],
                "其他对话",
            )
        with self.assertRaises(ValueError):
            verify(
                [summary, page("同名短句", turn="other"), page("未写完")], "同名短句"
            )
        client = verify(
            [summary, sources._PageTooLarge(), page("缩小分页")], "缩小分页"
        )
        self.assertEqual(client.call_args.args[1]["limit"], 4)
        client = verify([summary, sources._Unsupported(), page("低版本")], "低版本")
        self.assertNotIn("deferOutput", client.call_args.args[1])

    def test_quote_pending_and_limits(self):
        pending, _ = self.ask(dict(body="pending", draft=True))
        store.add_quotes(self.r, [dict(id="a", text="本轮限定")])
        turn, _ = store.create(
            self.r,
            dict(id=pending["id"], pendingId=pending["id"], body="confirmed"),
            "codex",
            self.models[0],
            self.models,
            True,
        )
        self.assertNotIn("本轮限定", store.material(self.r, turn["id"])["prompt"])
        with self.assertRaises(ValueError):
            store.add_quotes(
                self.r, [dict(id="b", text="x" * 40000), dict(id="c", text="y" * 20000)]
            )
        with self.assertRaises(ValueError):
            store.add_quotes(self.r, [dict(id=str(i), text=str(i)) for i in range(12)])
        self.assertEqual(len(store.snap(self.r, quote_rev="")["quotes"]["items"]), 1)
        with patch.object(store, "stamp", return_value=store.stamp() + 8 * 86400):
            self.assertNotIn("quotes", store.snap(self.r, quote_rev=""))

    def test_room_draft_cas(self):
        a = store.draft_save(
            self.r,
            dict(body="分析这段代码", attachments=[dict(name="文件", text="x = 1")]),
        )
        self.assertEqual(store.draft_read(self.other)["body"], "")
        self.assertEqual(store.draft_read(self.r)["attachments"][0]["text"], "x = 1")
        self.assertTrue(store.draft_save(self.r, dict(body="B"))["conflict"])
        b = store.draft_save(self.r, dict(body="B", revision=a["revision"]))
        self.assertNotEqual(b["revision"], a["revision"])
        self.assertTrue(
            store.draft_save(self.r, dict(revision=a["revision"]))["conflict"]
        )
        self.assertEqual(store.draft_read(self.r)["body"], "B")
        with self.assertRaises(ValueError):
            store.draft_save(
                self.r, dict(body="api_key=" + "S" * 22, revision=b["revision"])
            )
        user = dict(body="B", draftRev=b["revision"], id=duo.uid())
        val, _ = store.create(self.r, user, "user", self.models[0], self.models)
        self.assertEqual(store.draft_read(self.r)["body"], "")
        self.assertFalse(
            store.create(self.r, user, "user", self.models[0], self.models)[1]
        )
        with self.assertRaises(ValueError):
            store.create(
                self.r,
                dict(user, attachments=[dict(name="改", text="修改内容")]),
                "user",
                self.models[0],
                self.models,
            )
        store.finish(self.r, val["id"], "done", "ok")
        self.assertNotIn("drafts_v3", str(store.snap(self.r)))
        store.draft_save(self.r, dict(body="C"))
        store.erase(self.r)
        self.assertEqual(store.draft_read(self.r)["body"], "")

    def test_deltas_are_scoped(self):
        note = store.note(self.r, dict(body="前面一轮" * 2000))
        snap = store.snap(self.r)
        self.assertEqual(store.snap(self.r, known=snap["version"]), {"same": True})
        another = store.note(self.r, dict(body="新消息"))
        delta = store.snap(
            self.r, known=snap["version"], previous={note["id"]: note["rev"]}
        )
        self.assertEqual(delta["order"], [note["id"], another["id"]])
        self.assertEqual([x["id"] for x in delta["posts"]], [another["id"]])
        self.assertNotIn("前面一轮", str(delta))
        self.assertEqual(
            store.snap(self.other, previous={another["id"]: 1})["order"], []
        )

    def test_compute_read_only(self):
        import compute

        value = compute.inspect_usage(
            "Current balance: 1,234.50 compute units\nUsage rate: 0.10/hr\nActive assignments: 2"
        )
        self.assertEqual(
            (value["balance"], value["rate"], value["active"]), (1234.5, 0.1, 2)
        )
        self.assertEqual(compute.read(self.root)["preference"], "colab")
        self.assertEqual(compute.read(self.root, "local")["preference"], "local")
        self.assertEqual(compute.read(self.root / "branch")["preference"], "colab")
        with self.assertRaises(ValueError):
            compute.read(self.root, "unknown")
        with self.assertRaises(ValueError):
            compute.inspect_usage("unavailable")

    def test_native_transport_isolation(self):
        # Browser input fields can never upgrade a web session to a native one.
        q = dict(
            op="state",
            surface="native",
            presence=dict(
                visible=True,
                mounted=True,
                mode="fullscreen",
                host="codex",
                interaction=True,
            ),
        )
        status = self.h.api(q, False, self.r)
        self.assertEqual(status["surface"], "browser")
        self.assertEqual(status["native"]["stage"], "idle")
        auth = self.h.native_session(self.r, "panel")
        self.assertNotIn("url", auth)
        room, desktop, ident = self.h.identity(auth["key"])
        self.assertEqual((room, desktop), (self.r, False))
        self.assertEqual(self.h.presence.status(room)["native"]["stage"], "bound")
        with self.assertRaises(PermissionError):
            self.h.api(q, False, self.other, False, ident)
        state = self.h.api(dict(op="state"), False, room, desktop, ident)
        self.assertEqual(state["native"]["stage"], "connected")
        self.assertEqual(state["surface"], "browser")
        q["presence"]["interaction"] = False
        state = self.h.api(q, False, room, desktop, ident)
        self.assertEqual(state["native"]["stage"], "rendered")
        self.assertEqual(state["surface"], "native")
        self.assertTrue(state["browserVisible"])
        self.assertFalse(state["native"]["acceptsQuotes"])
        q["quoteRev"] = ""
        q["progressUI"] = True
        q["presence"]["interaction"] = True
        state = self.h.api(q, False, room, desktop, ident)
        self.assertEqual(
            state["native"],
            dict(
                stage="interactive",
                visible=True,
                acceptsQuotes=True,
                progressUI=True,
                entry="panel",
                mode="fullscreen",
                host="codex",
            ),
        )
        self.assertEqual(self.h.presence.counts()["active"], 1)
        self.assertNotIn(ident, str(state))
        second = self.h.native_session(room, "file")
        self.assertEqual(self.h.presence.status(room)["native"]["stage"], "interactive")
        q["presence"]["visible"] = False
        state = self.h.api(q, False, room, desktop, ident)
        self.assertEqual(state["surface"], "browser")
        self.assertEqual(self.h.presence.counts()["active"], 0)
        self.assertTrue(self.h.presence.counts()["interactive"])
        self.assertFalse(self.h.presence.status(self.other)["native"]["visible"])
        self.assertNotEqual(auth["key"], second["key"])

    def test_current_authenticated_compatibility_tab_only(self):
        with patch("side.presence.monotonic", return_value=10) as clock:
            s = self.h.presence
            self.h.api(
                dict(op="state", quoteRev="", webQuoteReady=True),
                False,
                self.other,
                desktop=True,
            )
            with self.assertRaises(ValueError):
                s.selection_room()
            self.h.api(
                dict(op="state", quoteRev="", webQuoteReady=True), False, self.other
            )
            self.assertEqual(s.selection_room(), self.other)
            self.assertFalse(s.status(self.other)["native"]["visible"])
            self.assertTrue(s.status(self.other)["browserAcceptsQuotes"])
            s.start(self.r, "other", "panel")
            s.observe(
                self.r,
                "other",
                dict(visible=True, mounted=True, mode="fullscreen", host="codex"),
                True,
            )
            with self.assertRaises(ValueError):
                s.selection_room()
            clock.return_value = 15
            with self.assertRaises(ValueError):
                s.selection_room()

    def test_sidebar_and_inline_card_in_same_thread(self):
        with patch("side.presence.monotonic", return_value=100) as clock:
            p = self.h.presence
            panel = dict(visible=True, mounted=True, host="test", mode="fullscreen")
            card = dict(panel, mode="inline", interaction=True)
            p.start(self.r, "side", "file")
            p.observe(self.r, "side", panel, True, True)
            expected = p.status(self.r)["native"]
            clock.return_value = 102
            p.start(self.r, "card", "panel")
            p.observe(self.r, "card", card)
            # A card click cannot hide the live sidebar or imply a click on it.
            self.assertEqual(p.status(self.r)["native"], expected)
            self.assertEqual(p.counts()["active"], 2)
            self.assertFalse(p.status(self.other)["native"]["visible"])
            clock.return_value = 103
            p.observe(self.r, "side", dict(visible=False))
            current = p.status(self.r)["native"]
            self.assertEqual(current["mode"], "inline")
            self.assertEqual(current["stage"], "interactive")
            self.assertFalse(current["acceptsQuotes"] or current["progressUI"])
            p.observe(self.r, "side", panel, True, True)
            clock.return_value = 107
            p.observe(self.r, "card", card)
            self.assertEqual(p.status(self.r)["native"], expected)
            # A sidebar that stopped polling must yield to the still-live card,
            # even without a final hidden event from the host.
            clock.return_value = 108
            self.assertEqual(p.status(self.r)["native"], current)
            clock.return_value = 111
            p.observe(self.r, "card", card)
            self.assertEqual(p.status(self.r)["native"], current)
            clock.return_value = 114
            self.assertEqual(p.status(self.r)["native"], current)
            p.observe(self.r, "card", dict(visible=False))
            self.assertEqual(p.status(self.r)["surface"], "")
            self.assertEqual(p.status(self.r)["native"]["mode"], "inline")

    def test_view_expiry(self):
        with patch("side.presence.monotonic", return_value=4400) as tick:
            p = self.h.presence
            p.web(self.r)
            p.start(self.r, "opaque", "file")
            p.observe(
                self.r,
                "opaque",
                dict(visible=True, mounted=True, mode="fullscreen", host="codex"),
            )
            tick.return_value += 7.5
            self.assertEqual(p.status(self.r)["surface"], "native")
            self.assertFalse(p.status(self.r)["browserVisible"])
            tick.return_value += 3
            self.assertEqual(p.status(self.r)["surface"], "")
            self.assertFalse(p.status(self.r)["native"]["visible"])
            self.assertEqual(p.counts()["active"], 0)
            tick.return_value += 86400
            self.assertEqual(p.status(self.r)["native"]["stage"], "idle")

    def test_marker_scope(self):
        import native

        tid = "00000000-0000-0000-0000-000000000001"

        def open_marker(name, uri="host-resource://entry", **extra):
            return native.rpc(
                "tools/call",
                dict(
                    name="open_orcaduo",
                    arguments=dict(file=dict(name=name, resourceUri=uri, **extra)),
                    _meta=dict(threadId=tid),
                ),
            )

        with patch("native.bind", return_value={"room": "test", "handle": "x"}) as bind:
            for name in (
                "src.py",
                "../private.orcaduo",
                "fake.orcaduo.md",
                "folder\\x.orcaduo",
                "x\n.orcaduo",
                ".orcaduo",
            ):
                self.assertTrue(open_marker(name)["isError"])
            self.assertTrue(open_marker("demo.orcaduo", path="/some/path")["isError"])
            self.assertTrue(open_marker("demo.orcaduo", " ")["isError"])
            bind.assert_not_called()
            ok = open_marker("Gemini 协作.orcaduo")
            bind.assert_called_once_with(tid, str(Path.cwd().resolve()), "file")
            self.assertNotIn("host-resource", str(ok))
            self.assertNotIn("handle", str(ok["content"]))

    def test_native_scope(self):
        import native

        self.assertNotIn("127.0.0.1:", native.html())
        self.assertEqual(native.html().count("window.ORCA_MCP=true"), 1)
        self.assertNotIn("<script src=", native.html())
        self.assertNotIn('<link rel="stylesheet"', native.html())
        self.assertIn("openai/ui", native.descriptors()[0]["_meta"])
        self.assertTrue(
            native.rpc("tools/call", {"name": "gemini", "arguments": {}})["isError"]
        )
        forged = dict(
            name="panel_read",
            arguments=dict(handle="unknown", op="state", args={}),
            _meta={"threadId": "00000000-0000-0000-0000-000000000001"},
        )
        self.assertTrue(native.rpc("tools/call", forged)["isError"])
        with self.assertRaises(ValueError):
            native.validate("gemini_status", dict(view="status", root="/"))
        with self.assertRaises(ValueError):
            native.validate(
                "gemini_consult", dict(id=duo.uid(), body="test", model="arbitrary")
            )
        with self.assertRaises(ValueError):
            native.validate("panel_read", dict(handle="unknown", op="approve", args={}))

    def test_memory_scope_and_control(self):
        def reset():
            with store.db(True) as c:
                c.execute("DELETE FROM side_meta WHERE key LIKE 'memory-v1.%'")

        self.addCleanup(reset)

        def current(pid=None):
            with store.db() as c:
                return memory.snapshot(c, pid or self.p)

        def change(action, scope="project", **args):
            with store.db(True) as c:
                q = dict(
                    action=action,
                    scope=scope,
                    revision=memory.summary(c, self.p)["revision"],
                    **args,
                )
                return memory.apply(c, self.p, q, trusted=action == "merge")

        def prompt(r, role="peer"):
            return store.preview(
                r, dict(body="复核", role=role), "codex", self.models[0]
            )

        global_row = dict(id="math", label="公式", text="请先给出关键假设")
        local_row = dict(id="format", label="约定", text="张量形状为 BCHW")
        change("merge", "general", items=[global_row])
        change("merge", items=[local_row])
        with store.db(True) as c:
            pid = store.space(c, str(self.root / "another"))
            isolated = store.room(c, pid)
        self.assertEqual(prompt(self.r)["memoryCount"], 2)
        self.assertIn("BCHW", prompt(self.other)["prompt"])
        self.assertNotIn("BCHW", prompt(isolated)["prompt"])
        self.assertIn("请先给出关键假设", prompt(isolated)["prompt"])
        self.assertIn("请先给出关键假设", prompt(self.r, "independent")["prompt"])
        self.assertNotIn("BCHW", prompt(self.r, "independent")["prompt"])
        revision = current()["revision"]
        preview = prompt(self.r)
        change("toggle", id="format", enabled=False)
        with self.assertRaisesRegex(ValueError, "更新"):
            store.preview(
                self.r, dict(body="复核", memoryRev=revision), "user", self.models[0]
            )
        with self.assertRaises(ValueError):
            store.preview(
                self.r,
                dict(body="复核", proof=preview["proof"]),
                "codex",
                self.models[0],
            )
        self.assertFalse(current()["project"])
        change("merge", items=[local_row])
        self.assertFalse(current()["project"])
        change(
            "write", id="format", label="我的约定", text="坚持使用 BHWC", enabled=True
        )
        self.assertEqual(change("merge", items=[local_row])["protected"], 1)
        self.assertIn("BHWC", prompt(self.r)["prompt"])
        change("pause", enabled=False)
        self.assertEqual(prompt(self.r)["memoryCount"], 0)
        self.assertEqual(prompt(isolated)["memoryCount"], 1)
        change("pause", enabled=True)
        change("remove", id="format")
        self.assertEqual(change("merge", items=[local_row])["protected"], 1)
        self.assertFalse(current()["project"])
        with store.db(True) as c, self.assertRaisesRegex(ValueError, "另一窗口"):
            memory.apply(
                c,
                self.p,
                dict(scope="project", action="pause", revision=revision, enabled=False),
            )

    def test_block_private_memory_and_cross_project_writes(self):
        m = self.h.api({"op": "memory"}, False, self.r)
        for text in [
            "api_key=" + "M" * 24,
            "/Users/test/key",
            "example@invalid.org",
            "https://invalid.org/a?b=test",
        ]:
            with self.assertRaises(ValueError):
                self.h.api(
                    dict(
                        op="memory_save",
                        action="write",
                        scope="project",
                        label="资料",
                        text=text,
                        enabled=True,
                        revision=m["revision"],
                    ),
                    False,
                    self.r,
                )
        with self.assertRaises(PermissionError):
            self.h.api(
                dict(op="memory_save", action="remove", scope="general", id="foo"),
                False,
                self.r,
            )
        with self.assertRaises(PermissionError):
            self.h.api(dict(op="memory", room=self.other), False, self.r)
        with self.assertRaises(PermissionError):
            self.h.api(dict(op="memory_merge", scope="general"), False, self.r)
        with self.assertRaises(ValueError):
            self.h.api(
                dict(
                    op="memory_save",
                    action="merge",
                    scope="project",
                    items=[],
                    revision=m["revision"],
                ),
                False,
                self.r,
            )

    def test_legacy(self):
        old = duo.uid()
        with store.db(True) as c:
            c.execute("insert into runs(id,objective) values(?,'legacy')", (old,))
            c.execute(
                "insert into duo(id,mode,state,pulse) values(?,'codex','done',0)",
                (old,),
            )
        x, _ = self.ask()
        store.finish(self.r, x["id"], "done", "answer")
        store.erase(self.r)
        self.assertEqual(duo.snapshot(old)["detail"]["prompt"], "legacy")
        self.assertNotIn(self.r, [i["id"] for i in duo.snapshot()["items"]])


if __name__ == "__main__":
    store.init()
    unittest.main(verbosity=2)
