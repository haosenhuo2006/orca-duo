"""Local project direction, one current step per Codex thread, immutable turn membership."""

import hashlib
import time
import duo
from . import sources

ASIDE = "aside"
LIMITS = dict(
    goal=160, milestone=420, title=100, criterion=200, checkpoint=420, result=420
)


def clean(q, k, old="", required=False):
    v = q.get(k, old)
    if not isinstance(v, str):
        raise ValueError("进度只接受文字。")
    v = v.strip()
    if required and not v:
        raise ValueError("请说明本步任务、验收条件或实际结果。")
    if v:
        sources.validate_text(v, LIMITS[k])
    return v


def project(c, rid):
    row = c.execute("SELECT project FROM rooms WHERE id=?", (rid,)).fetchone()
    if not row:
        raise ValueError("未关联当前对话。")
    return row[0]


def step(row):
    if not row:
        return None
    item = dict(row)
    item["share"] = bool(item["share"])
    item.pop("room", None)
    return item


def read(c, rid, details=False):
    pid = project(c, rid)
    row = c.execute(
        "SELECT * FROM project_direction WHERE project=?", (pid,)
    ).fetchone()
    goal, milestone, version = (
        (row["goal"], row["milestone"], row["revision"]) if row else ("", "", "")
    )
    latest = step(
        c.execute(
            "SELECT * FROM work_steps WHERE room=? ORDER BY number DESC LIMIT 1", (rid,)
        ).fetchone()
    )
    active = latest if latest and not latest["closed"] else None
    rev = latest["revision"] if latest else ""
    revision = (
        hashlib.sha256((rid + "/" + version + "/" + rev).encode()).hexdigest()[:24]
        if (version or rev)
        else ""
    )
    scope = active["id"] if active else ("after-" + latest["id"] if latest else "")
    # A handoff can be explicit from another step or the aside. Ordinary aside
    # exchanges stay out of the inbox. No unreviewed text is copied into progress.
    counts = c.execute(
        """SELECT count(*), coalesce(sum(t.reviewed=0 OR t.handoff=1),0)
           FROM turns_v2 t LEFT JOIN turn_scope s ON s.turn=t.id
           WHERE t.room=? AND COALESCE(s.scope,'')=? AND t.state='done' AND t.kind='ask'""",
        (rid, scope),
    ).fetchone()
    jobs = c.execute(
        """SELECT t.state FROM turns_v2 t LEFT JOIN turn_scope s ON s.turn=t.id
          WHERE t.room=? AND COALESCE(s.scope,'')=? AND t.state IN ('pending','running','stopping')""",
        (rid, scope),
    ).fetchone()
    marked = [
        x[0]
        for x in c.execute(
            "SELECT id FROM turns_v2 WHERE room=? AND handoff=1 ORDER BY created DESC LIMIT 8",
            (rid,),
        )
    ]
    phase = (
        jobs[0]
        if jobs
        else (
            "review"
            if counts[1]
            else (
                "checked"
                if counts[0]
                else "working" if active else "complete" if latest else "idle"
            )
        )
    )
    out = dict(
        revision=revision,
        # A different thread may publish a milestone without changing this
        # question's context. Only step changes invalidate an in-flight draft.
        stepRev=rev,
        goal=goal,
        milestone=milestone,
        current=active,
        last=latest if not active else None,
        scope=scope,
        phase=phase,
        answers=counts[0],
        unreviewed=counts[1],
        marked=marked,
    )
    if details:
        out["history"] = [
            step(x)
            for x in c.execute(
                "SELECT * FROM work_steps WHERE room=? AND closed IS NOT NULL ORDER BY number DESC LIMIT 12",
                (rid,),
            )
        ]
        out["pending"] = [
            x[0]
            for x in c.execute(
                """SELECT t.id FROM turns_v2 t LEFT JOIN turn_scope s ON s.turn=t.id
                WHERE t.room=? AND t.kind='ask' AND t.state='done' AND (t.reviewed=0 OR t.handoff=1) AND COALESCE(s.scope,'')=?
                ORDER BY t.created DESC LIMIT 8""",
                (rid, scope),
            )
        ]
    return out


def save(c, rid, q, actor):
    action = q.get("action")
    if action not in ("project", "start", "update", "finish", "advance"):
        raise ValueError("不支持的进度操作。")
    old = read(c, rid)
    if q.get("revision") != old["revision"]:
        raise ValueError("项目进度已更新。为避免覆盖，请重新查看。")
    current = old["current"]
    now = time.time()
    if not isinstance(q.get("publish", False), bool) or not isinstance(
        q.get("share", True), bool
    ):
        raise ValueError("请核对分享设置。")
    publish = q.get("publish", False)
    if publish and action not in ("finish", "advance"):
        raise ValueError("只有明确完成的结果才能同步到项目。")
    if action != "project":
        if old["phase"] in ("pending", "running", "stopping"):
            raise ValueError("本步还有请求在处理，请先完成或取消。")
        if action == "start" and current:
            raise ValueError("当前步骤还未结束，可编辑本步或完成并继续。")
        if action != "start" and not current:
            raise ValueError("请先设定当前步骤。")
    if action in ("finish", "advance"):
        result = clean(q, "result", required=True)
        c.execute(
            """UPDATE work_steps SET result=?,closed=?,updated=?,revision=?,author=? WHERE id=? AND room=?""",
            (result, now, now, duo.uid(), actor, current["id"], rid),
        )
    if action in ("start", "advance", "update"):
        prev = current if action == "update" else {}
        inherited = (current or old["last"] or {}).get("share", True)
        # Sharing is a user setting; an assistant cannot turn it back on.
        share = q.get("share", inherited) if actor == "user" else inherited
        fields = (
            clean(q, "title", prev.get("title", ""), True),
            clean(q, "criterion", prev.get("criterion", ""), True),
            clean(q, "checkpoint", prev.get("checkpoint", "")),
            int(share),
            actor,
            now,
            duo.uid(),
        )
        if action == "update":
            c.execute(
                """UPDATE work_steps SET title=?,criterion=?,checkpoint=?,share=?,author=?,updated=?,revision=?
                         WHERE room=? AND id=?""",
                (*fields, rid, current["id"]),
            )
        else:
            number = (current or old["last"] or {}).get("number", 0) + 1
            c.execute(
                """INSERT INTO work_steps(title,criterion,checkpoint,share,author,updated,revision,id,room,number)
                       VALUES(?,?,?,?,?,?,?,?,?,?)""",
                (*fields, duo.uid(), rid, number),
            )
    if action == "project" or publish or "goal" in q:
        goal = clean(q, "goal", old["goal"])
        milestone = (
            result
            if publish
            else (
                clean(q, "milestone", old["milestone"])
                if action == "project"
                else old["milestone"]
            )
        )
        if goal != old["goal"] or milestone != old["milestone"]:
            c.execute(
                "INSERT OR REPLACE INTO project_direction(project,goal,milestone,revision,updated) VALUES(?,?,?,?,?)",
                (project(c, rid), goal, milestone, duo.uid(), now),
            )
    c.execute("UPDATE rooms SET touched=? WHERE id=?", (now, rid))
    return read(c, rid)


def describe(work, english=False):
    current = work["current"]
    if not current or not current["share"]:
        return ""
    if english:
        lines = [
            "[Current step, for reference]",
            "Task · " + current["title"],
            "Acceptance criteria · " + current["criterion"],
        ]
        if current["checkpoint"]:
            lines.append("Verified · " + current["checkpoint"])
        return "\n".join(lines)
    lines = [
        "【本步背景，仅供参考】",
        "正在做 · " + current["title"],
        "验收条件 · " + current["criterion"],
    ]
    if current["checkpoint"]:
        lines.append("已确认 · " + current["checkpoint"])
    return "\n".join(lines)


def assign(c, rid, turn, scope):
    if scope:
        c.execute("INSERT INTO turn_scope(turn,scope) VALUES(?,?)", (turn, scope))


def forget(c, rid):
    c.execute(
        "DELETE FROM turn_scope WHERE turn IN (SELECT id FROM turns_v2 WHERE room=?)",
        (rid,),
    )
    c.execute("DELETE FROM work_steps WHERE room=?", (rid,))
