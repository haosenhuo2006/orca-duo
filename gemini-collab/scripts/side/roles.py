"""A local, bounded choice of brief. No model call, attachments, memories or history."""

import re

# Keys are stable across the CLI, MCP and both views. 'peer' is the original default.
# Each entry supplies a label, menu hint, Codex hand-off and the Gemini brief.
_SPECS = {
    "peer": (
        "自动分工",
        "根据这次提问选择分工",
        "独立核对依据，说明采纳的建议",
        "一起解决当前问题。按任务需要给出建议和依据，明确哪些结论仍需在项目中验证。",
    ),
    "writer": (
        "文字主笔",
        "按读者和场景写出可用的初稿",
        "核对事实、数字和承诺，保留自然的原句，只改必要处",
        "你负责文字初稿，直接写给指定读者。按双方关系和场合选择措辞，保留写作者的语气和犹豫。"
        "没有指定时只给一版成稿，不加分析、标题或客套。用已有的细节，不替人承诺、揣测感受或补造经历。"
        "口头表述要能直接念出来。技术内容保留数字、单位、术语、条件和不确定性。"
        "缺少决定性事实时留出明确空位或指出缺口。不要声称已发出消息。",
    ),
    "editor": (
        "轻润色",
        "保留原声，改动尽量小",
        "对照原稿，保留原意、第一人称和语气，只采纳必要改动",
        "你是细心的文字编辑。理解原意和读者，只动确实拗口或有歧义的地方，可以原样保留好句。"
        "保留第一人称、语气、停顿、原有观点和不确定性，守住数字、公式和引文。"
        "避免套话、强行拔高及机械的排比。默认只交改后原文。若只要读后反馈，就指出具体卡顿和原因，不替写。",
    ),
    "explain": (
        "换个讲法",
        "换个切入点，沿用原来的例子",
        "核验例子和关键步骤，沿用更好懂的讲法，尊重用户的学习节奏",
        "从学习者卡住的那一步切入。优先沿用原例和符号，必要时给一个能手算的小例子，再映射到定义、公式或代码。"
        "只换一个有用的角度，指出容易混淆的关键，不反复换题。按请求的深度保留必要推导。",
    ),
    "review": (
        "复核",
        "查遗漏、假设和可复现的错误",
        "回到原文、实现或数据逐项验证，区分实测和推断",
        "独立复核材料。先找影响结论的错误、遗漏和隐含前提。定位到具体步骤或语句，给出能区分对错的最小测试及预期结果。"
        "对代码注意输入边界与失败路径。对实验区分观察、推断和因果。没有把握的地方标明，没发现实质问题可以直接说。",
    ),
    "challenge": (
        "找反例",
        "检验结论在什么条件下失效",
        "复现反例，区分结论失效和适用条件改变",
        "给出尽可能小且可核验的反例或替代假设，明确它是否满足原题条件。"
        "找不到合格反例时如实说明。指出能区分不同解释的一个观测或实验。",
    ),
    "independent": (
        "独立分析",
        "跳过协作历史和项目记忆",
        "先独立求解，再按证据核对分歧",
        "只依据本轮题面独立求解，写明假设和可核验的预测，不预设其他模型的答案。",
    ),
    "general": (
        "一起分析",
        "固定为通用协作",
        "核对依据，说明采纳的建议",
        "作为协作者解答当前问题。给出关键依据，指出需要由 Codex 在项目中验证的部分。",
    ),
}
ROLES = {k: v[3] for k, v in _SPECS.items()}
WRITING = ("writer", "editor")

# Extra boundaries are constraints on the brief, never permission to submit anything.
_LIMITS = {
    "layout": (
        "只排版",
        "对照原文逐字核对标点、公式和顺序，撤回任何改写",
        "本轮只允许指定的排版修改。原句、标点、公式和顺序逐字保留，禁止润色和增删。",
    ),
    "step": (
        "一步提示",
        "只保留当前一步提示，等用户作答",
        "用户要自己推导或动手。沿用正在讨论的例子，只给下一步的一个小提示或问题，到此停下。不要泄漏答案或直接写成品。",
    ),
    "reader": (
        "读者反馈",
        "只反馈具体问题和读者感受，不替用户改写",
        "用户只要反馈。以目标读者的身份定位具体句子和问题，说明为什么会卡住，不代写、不输出改稿。",
    ),
}
# Same data drives the live indicator and the authoritative Python selection.
# Keep patterns portable between Python re and ECMAScript, with bounded wildcards.
_CUT = r"(?:\n\s*\n|\x60{3}|(?:^|\n)\s*>|(?:原文|正文|原稿|素材|聊天记录|待处理文本|材料|代码如下|source text|original text)\s*[:：]|【(?:原文|材料|附件|原稿|背景|数据|事实|引用)[^】]{0,24}】)"
_QUOTES = r'“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|"[^"\n]*"|\x60[^\x60\n]*\x60'
_BOUNDS = [
    (
        "layout",
        r"(?:仅|只|纯|光)(?:需要|允许|做|帮我|改|调整|做一下|改一下|调整一下|重新|进行)?(?:排版|格式|调整格式|改格式|做排版)|(?:原文|原句|内容|文字)(?:[，, ]|保持|一个字|都|一字){0,4}(?:不要改|别改|不能改|不改动|不许改|不变)|(?:不改|不要改|别改)(?:动)?(?:任何)?(?:原文|原句|文字|内容|标点)|\bformat(?:ting)? only\b",
    ),
    (
        "step",
        r"我(?:想|要|打算|希望)?自己(?:来|动手|推(?:导)?|解|算|写|实现|做)(?!了|过|的|好|完|过的)|(?:只|仅)(?:问我|告诉我|带我|需|给我|给|要)?(?:下|一|个|小|提示){1,5}(?:步|问题|提示)|(?:先|暂时)?(?:别|不要)(?:直接|替我|给我|告诉我|说出|给出|给)?(?:答案|往下算|继续推)|\b(?:one hint|hint only|one step at a time)\b",
    ),
    (
        "reader",
        r"(?:只|仅)(?:要|给|给我|提|说说)?(?:读后感|读者反馈|读者意见|意见|建议|点评|反馈|评论)|(?:别|不要)替我写|(?:不|别|不要)(?:帮我|替我|直接)?(?:代写|替写|改写|重写|写成稿|给改稿)|\b(?:feedback only|do not rewrite)\b",
    ),
]
_RULES = [
    (
        "challenge",
        r"(?:找|构造|举|给|想|试试|有没有|是否有|能否有|提供|用|来|需要).{0,9}反例|(?:请|来|试着|帮我)?(?:质疑|反驳|证伪|挑战假设|挑刺)|反方视角|(?:何时|什么时候|什么条件下).{0,6}(?:失效|不成立)|\b(?:counterexample|falsify|devil.s advocate)\b",
    ),
    (
        "review",
        r"(?:只|先|仅|帮我|请)?(?:审查|复核|核查|校验|排查|核验|查错|核对|检查一下|审阅|审稿|查漏|纠错|检验)(?!过|完|了)|(?:检查|找出|指出|定位|看看|评估|判断).{0,22}(?:逻辑|推导|代码|实验|假设|错误|数字|事实|漏洞|问题|bug|证据|结论)|(?:这段|我的).{0,8}(?:对吗|正确吗|有错吗)|\b(?:review|debug|audit|fact[- ]check)\b",
    ),
    (
        "editor",
        r"润色|改写|改顺|精修|改得.{0,10}(?:顺|自然|口语|真诚|像我|像人)|(?:让|把).{0,12}(?:口语化|更自然|有人味|更像我)|去.{0,3}ai\s*味|降低.{0,3}ai\s*感|保留.{0,8}(?:口吻|语气|文风|原声)|\b(?:polish|rephrase|copyedit|rewrite|line edit)\b",
    ),
    (
        "writer",
        r"(?:写|拟|草拟|起草|撰写|整理成|改成|发(?:给.{1,10})?(?=一|几|个|条|封|段)|回(?!答|到)|回复|准备|生成|编|创作|怎么说|怎么回).{0,24}(?:消息|信件|邮件|微信|一条|一句|一段|一两句|两句|几句话|开场白|周报|日报|回信|短信|邀请|段落|正文|开头|结尾|简介|介绍|发言|口播|逐字稿|文案|致辞|讲稿|演讲|汇报|稿件|草稿|初稿|申请|演示词|答辩稿|朋友圈|自述|道歉|安慰|感谢|日记|笔记|报告|小结|过渡|摘要|文书|故事|文章|通知|公告|说明信|推荐信|脚本台词)|(?:帮我|替我|该|怎么|如何)(?:写给|回给|回复|回一下|跟.{0,8}说|和.{0,8}说|安慰)|(?:该怎么回|我该怎么说|怎么跟.{0,8}说|要怎么回|写封信|写作主笔|文字主笔|代拟|写一版|写出成稿)|\b(?:draft|write|compose).{0,24}\b(?:note|text|email|message|intro|letter|speech|paragraph|story|reply|post)\b",
    ),
    (
        "explain",
        r"换(?:个|一种|种|一个).{0,5}(?:讲法|角度|解释|说法|例子|方式)|讲(?:清楚|明白|给|一讲|讲)|帮我理解|没(?:听|看|搞)?懂|解释|给.{0,8}举.{0,6}例子|怎么理解|直观理解|举个例子|带我推|从零开始|通俗|第一性原理|为什么|什么意思|干什么的|用来做什么|\b(?:explain|intuition|walk me through)\b",
    ),
]
# A request for code is not a request for a prose draft, e.g. 写一段 Python.
_CODE = r"(?:写|实现|生成|提供|补全|修复|编写)(?![^，。\n]{0,32}(?:讲稿|发言|报告|说明信|邮件|摘要)).{0,14}(?:代码|程序|函数|单元测试|脚本(?!台词)|算法|接口|实现|python|java(?:script)?|typescript|sql|c\+\+|rust|swift|html|bash)|\b(?:implement|write).{0,12}\b(?:code|function|program|script|tests?)\b"
_SKIP = r"(?:别|无需|不要|不必|不用|先不|暂不|不需要|禁止)(?:再|帮我|做|去|进行|给我)?(?:复核|审查|核对|核查|检查|润色|质疑|反驳|解释|找反例|写稿|写作|给建议|加解释)|\b(?:do not|don.t|no) (?:review|explain|check|criticize)\b"
_CONFIG = dict(
    labels={k: v[0] for k, v in _SPECS.items()},
    help={k: v[1] for k, v in _SPECS.items()},
    next={k: v[2] for k, v in _SPECS.items()},
    limits={k: v[0] for k, v in _LIMITS.items()},
    handoff={k: v[1] for k, v in _LIMITS.items()},
    fixed={"layout": "peer", "step": "explain", "reader": "review"},
    writing=WRITING,
    cut=_CUT,
    quotes=_QUOTES,
    bounds=_BOUNDS,
    rules=_RULES,
    code=_CODE,
    skip=_SKIP,
    size=480,
)


def presentation():
    """Sent once to the local view. No user data, server prompts or permissions."""
    return _CONFIG


def select(body, choice):
    """Classify only the short instruction. The actual prompt always keeps all the text."""
    if not isinstance(choice, str) or choice not in ROLES:
        raise ValueError("请选择协作角色。")
    head = re.split(_CUT, body.strip()[: _CONFIG["size"]], 1, flags=re.I)[0]
    head = re.sub(_QUOTES, " ", head)
    head = re.sub(_SKIP, " ", head, flags=re.I)
    if "润色" in head:
        head = re.sub(r"(?:不要|不用|别)重写", " ", head)
    limit = next((k for k, pattern in _BOUNDS if re.search(pattern, head, re.I)), "")
    if choice != "peer":
        return choice, limit
    if limit:
        return _CONFIG["fixed"][limit], limit
    # A later subordinate clause ("请同学核对") should not replace the requested deliverable.
    matches = []
    for name, pattern in _RULES:
        if name == "writer" and re.search(_CODE, head, re.I):
            continue
        match = re.search(pattern, head, re.I)
        if match:
            matches.append((name, match.start()))
    if not matches:
        return "peer", ""
    # "解释" is also common in briefings and reviews. Prefer a specific deliverable.
    return min(matches, key=lambda pair: (pair[0] == "explain", pair[1]))[0], ""


# The choice/limit keys stay identical across locales. Only the prompt wrapper changes.
_EN_BRIEFS = {
    "peer": "Work through the problem together. Give evidence for your recommendations and state what still needs to be checked in the project.",
    "writer": (
        "Write a first draft directly for the intended reader. Match the occasion, relationship, voice and degree of uncertainty. "
        "Unless asked otherwise, give one usable version without commentary, headings or a preamble. "
        "Use only the details provided. Make no new promises, infer no feelings and invent no experiences. "
        "Make spoken text easy to say aloud. Preserve figures, units, terms, conditions and uncertainty. "
        "Mark essential missing facts and never claim a message was sent."
    ),
    "editor": (
        "Edit lightly for the intended reader. Keep natural sentences and only address awkward or ambiguous phrasing. "
        "Preserve first person, voice, pauses, opinions, uncertainty, figures, formulas and quotations. "
        "Avoid clichés and inflated or mechanical phrasing. Return only the edited text unless asked for feedback alone."
    ),
    "explain": "Start where the learner got stuck. Reuse their example and notation. If needed, show a small calculation and map it to the definition, formula or code. Change one angle and keep the reasoning at the requested depth.",
    "review": "Review the supplied material independently. Identify consequential mistakes, omissions and hidden assumptions. Point to the specific step and give a minimal test with an expected result. Check boundaries and failure paths. Separate observation, inference and causation. State uncertainty or say if you found no material issue.",
    "challenge": "Give a small, verifiable counterexample or alternative hypothesis. Check the original conditions explicitly. Say if none qualifies. Suggest one observation or test that distinguishes the explanations.",
    "independent": "Solve independently from this question alone. State assumptions and testable predictions. Do not assume another model’s answer.",
    "general": "Work through the problem together. Give key evidence and state what Codex needs to verify in the project.",
}
_EN_LIMITS = {
    "layout": "Change only the requested formatting. Keep the exact wording, punctuation, formulas and order. Do not edit, add or remove content.",
    "step": "The user wants to do the work. Use the current example, give just one small hint or question for the next step and stop. Do not reveal the solution.",
    "reader": "Give feedback only. As the intended reader, identify specific stumbling blocks and explain why they interrupt understanding. Do not rewrite or draft the text.",
}


def brief(role, limit, english=False):
    # Avoid contradictory instructions when, for example, the user explicitly asks for layout.
    if english:
        return _EN_LIMITS[limit] if limit else _EN_BRIEFS[role]
    if limit:
        return _LIMITS[limit][2]
    return ROLES[role]
