'use strict'
// Only application strings belong here. User data, including quotes, stays verbatim.
const english = Object.freeze({
  'Gemini 协作': 'Gemini',
  '正在连接本机协作面板…': 'Connecting to the local panel…',
  收起项目: 'Hide projects',
  '跟随 Codex': 'Follow Codex',
  搜索项目: 'Search projects',
  项目: 'Projects',
  独立任务: 'Standalone tasks',
  展开项目列表: 'Show projects',
  当前项目: 'Current project',
  '回到 Codex 对话': 'Return to Codex',
  在对话侧栏展开: 'Open in sidebar',
  查找协作消息: 'Find in chat',
  项目上下文: 'Project context',
  更多选项: 'More',
  单独聊: 'Side chat',
  搜索协作消息: 'Search messages',
  关闭查找: 'Close search',
  协作消息: 'Messages',
  加载更多: 'Load more',
  回到最新: 'Jump to latest',
  本轮主对话引用: 'Quotes from Codex',
  '给 Gemini 的消息': 'Message Gemini',
  '询问 Gemini…': 'Ask Gemini…',
  添加文件和上下文: 'Add files and context',
  协作方式: 'Collaboration',
  '选择 Gemini 模型与推理强度': 'Choose a Gemini model and reasoning effort',
  预览实际发送内容: 'Preview request',
  '发送给 Gemini (↵)': 'Send to Gemini (↵)',
  '切换 Codex 提问的发送方式': 'Toggle approval for Codex requests',
  引用此前的协作记录: 'Include previous turns',
  项目算力偏好: 'Compute preference',
  'Colab 优先': 'Colab first',
  模型与登录状态: 'Model and account status',
  松开以引用到草稿: 'Drop to quote in your draft',
  返回: 'Back',
  '关闭 (Esc)': 'Close (Esc)',
  语言: 'Language',
  跟随系统: 'Automatic',
  '跟随 Codex 或浏览器的语言': 'Use the Codex or browser language',
  '仅更改这个项目的面板语言。已有消息、草稿和记忆保留原文。':
    'Applies to this project’s panel. Messages, drafts and memories keep their original text.',
  自动分工: 'Auto',
  文字主笔: 'Draft',
  轻润色: 'Edit',
  换个讲法: 'Explain',
  复核: 'Review',
  找反例: 'Challenge',
  独立分析: 'Independent',
  一起分析: 'Discuss',
  根据这次提问选择分工: 'Choose a role for each request',
  按读者和场景写出可用的初稿: 'Write a first draft for your audience',
  '保留原声，改动尽量小': 'Keep your voice and edit lightly',
  '换个切入点，沿用原来的例子': 'Try a new angle with the same example',
  '查遗漏、假设和可复现的错误': 'Find omissions, risks and reproducible bugs',
  检验结论在什么条件下失效: 'Look for counterexamples',
  跳过协作历史和项目记忆: 'Skip history and project memory',
  固定为通用协作: 'Think through the problem together',
  '独立核对依据，说明采纳的建议': 'check the evidence and explain what to use',
  '核对事实、数字和承诺，保留自然的原句，只改必要处':
    'check facts, figures and commitments, keeping the original voice',
  '对照原稿，保留原意、第一人称和语气，只采纳必要改动':
    'compare edits with the original and preserve meaning and tone',
  '核验例子和关键步骤，沿用更好懂的讲法，尊重用户的学习节奏':
    'verify the example and key steps at your pace',
  '回到原文、实现或数据逐项验证，区分实测和推断':
    'check the evidence and separate findings from assumptions',
  '复现反例，区分结论失效和适用条件改变':
    'test the counterexample against the original assumptions',
  '先独立求解，再按证据核对分歧': 'solve independently and check discrepancies',
  '核对依据，说明采纳的建议': 'check the evidence and explain what to use',
  只排版: 'Format only',
  一步提示: 'One hint',
  读者反馈: 'Feedback',
  '对照原文逐字核对标点、公式和顺序，撤回任何改写':
    'check the original wording, punctuation, formulas and order',
  '只保留当前一步提示，等用户作答': 'give one hint and wait for your answer',
  '只反馈具体问题和读者感受，不替用户改写': 'give feedback without rewriting',
  '只能添加文本文件。': 'Only text files are supported.',
  '请选择不含凭据的文本文件。': 'Choose a text file without credentials.',
  '文件超过 250 KB，请只选取必要的文本。': 'Select a passage from files larger than 250 KB.',
  清空本次记录: 'Clear conversation',
  保留: 'Keep',
  '将删除本对话的步骤、协作记录、单独聊和两份草稿，无法撤销。项目目标、已同步的里程碑、Codex 主对话和 Google 的记录保留。':
    'Permanently delete steps, messages, side chat and both drafts for this thread. Project goals, shared milestones, the Codex thread and Google records will stay intact.',
  '清空当前协作？': 'Clear this conversation?',
  '没有可预览的差异。': 'No changes to preview.',
  '已跟踪文件展示相对 HEAD 的差异。新文件展示原文。':
    'Tracked files show changes against HEAD. New files show full text.',
  'Git 修改': 'Git changes',
  项目说明: 'Project instructions',
  ' · 对话摘录': ' · Thread excerpt',
  项目摘要: 'Project brief',
  文本片段: 'Text snippet',
  '已保存到当前项目，不会自动提交': 'Saved locally for this project',
  已复制: 'Copied',
  完成: 'Done',
  再次放入草稿: 'Add to draft again',
  复制指令: 'Copy request',
  '先查看主对话的草稿，也可以直接说「核验 Gemini 待办」。':
    'Check your Codex draft first. You can also ask Codex to verify pending Gemini replies.',
  已标记待核验: 'Flagged for review',
  我的问题: 'My question',
  'Codex 消息': 'Codex message',
  'Gemini 回复': 'Gemini reply',
  已复制消息: 'Message copied',
  已复制原始回答: 'Reply copied',
  '独立分析不带历史，请先切换角色。':
    'Switch roles to include history. Independent analysis skips it.',
  'Codex 可按你的要求直接提问': 'Codex can send directly when asked',
  'Codex 的问题将先由你确认': 'You’ll review requests from Codex first',
  '正在刷新账号与型号列表…': 'Refreshing account and models…',
  知道了: 'Got it',
  '普通输入和已选择的材料作为草稿保存在本机，发送后从草稿移除，过期草稿在下次清理时删除。未确认的编辑不会发出。协作记录与项目摘要保存在本机。Gemini 仅收到实际发送的内容。项目列表按本机 Codex 项目同步。若有新项目，可在主对话说「同步 Orca 的项目列表」。':
    'Draft text and attachments stay on this device until sent or cleared after expiry. Edits require confirmation. History and the project brief are stored locally. Gemini sees only the submitted prompt. To refresh your project list, ask Codex to sync Orca projects.',
  '在「记忆与偏好」管理通用习惯和项目约定。已核验的 Codex 结论可以手动存入当前项目。独立分析只沿用已开启的通用偏好。':
    'Manage preferences and project notes under Memory & preferences. Save verified Codex findings there. Independent analysis uses only enabled general preferences.',
  记录与隐私: 'History & privacy',
  '可在模型菜单指定写作专用型号，只对文字主笔和轻润色生效。未指定时跟随项目。按项目保存 Gemini 型号、推理档位和发送方式。运行中切换仅影响下一轮。选「先确认」可编辑主对话发来的草稿。每次发送独立调用一次 CLI，使用当前 Google 登录额度。':
    'Select a writing model for Draft and Edit, or use the project model. Model, effort and approval settings are per project. Changes during a request apply next turn. “Ask first” lets you edit Codex drafts. Each request runs the CLI with your Google account quota.',
  切换模型: 'Switch models',
  '在此输入问题按回车发送，Shift + 回车换行。草稿确认用 ⌘ + 回车。使用 + 选择项目材料，眼睛查看发给 Gemini 的完整提问。点击「交给 Codex」后在主对话确认核对请求。':
    'Enter sends. Shift + Enter adds a line. Press ⌘ + Enter to approve a draft. Use + to attach context and the eye to preview it. Choose “Hand off to Codex” and confirm in the main thread.',
  手动参与: 'Ask directly',
  引用主对话: 'Quote from Codex',
  '点顶部步骤，查看项目目标、验收条件和已确认的进展。新一步只带本步的历史。打开摘要开关后，普通提问会附上这一步的任务、验收条件和已确认进展。单独聊使用自己的草稿和历史，不附步骤摘要和项目记忆。':
    'Open the step at the top to see the goal, acceptance criteria and progress. Each step has its own history. You can include step details in questions. Side chat keeps a separate draft and history and skips step details and project memory.',
  协作进度: 'Progress',
  '输入时在本机判断，只看开头的要求。点左下角可改为仅本轮或项目默认。按你选择的型号和确认方式发送。独立分析跳过项目记忆与历史。':
    'Auto uses the start of your question to choose a role locally. Override it for one turn or the whole project. Your model and approval settings still apply. Independent analysis skips project memory and history.',
  '写消息和讲稿时由 Gemini 主笔，改原稿时轻润色，讲解时换个切入点，复核时找可验证的问题。Codex 负责核实事实和执行验证，保留合适的原句。':
    'Gemini drafts text, edits lightly, explains difficult points or reviews your work. Codex checks the facts and tests proposed changes.',
  '告诉 Codex「请 Gemini 审查这一段」。主对话整理问题并核验答复。这里显示实际传递的消息，不读取内部推理。':
    'Tell Codex “Ask Gemini to review this paragraph.” Codex prepares the question and checks the reply. The panel shows the messages exchanged.',
  由主对话分工: 'Start in Codex',
  '已选 ': 'Selected ',
  '本轮型号不变，下轮使用 ': 'Next turn · ',
  回到原对话: 'Return to thread',
  '不自动发送主对话消息，不启动第二个 Codex。':
    'You control when to send. No second Codex session is started.',
  '在当前 Codex 对话中粘贴发送，也可直接说「查看 Gemini 待核对」。':
    'Paste it into the current Codex thread, or ask Codex to check pending Gemini replies.',
  '请复制以下指令。': 'Copy this request.',
  '已复制以下指令。': 'Request copied.',
  '已在本机标记待核对。': 'Flagged for review on this device.',
  交给主对话核对: 'Ask Codex to verify',
  '发送给 Codex': 'Send to Codex',
  取消: 'Cancel',
  '将以下核对请求发送到当前主对话。': 'Send this review request in the current Codex thread.',
  '交给 Codex': 'Hand off to Codex',
  '没有收到主对话的回执，请先确认是否已添加。为避免重复，没有自动重试。':
    'No confirmation from Codex. Check your draft before trying again.',
  检查主对话: 'Check your Codex thread',
  '已放入主对话输入框，确认后发送': 'Draft added. Review it in Codex.',
  '已发送至当前 Codex 对话': 'Sent to the current Codex thread',
  '修改 · ': 'Changes · ',
  '正在读取本机文件。': 'Reading local file…',
  读取预览: 'File preview',
  '没有匹配的文件。': 'No matching files.',
  筛选当前目录: 'Filter this folder',
  '读取目录中…': 'Loading folder…',
  浏览项目文件: 'Browse project files',
  '在 Codex 新建项目对话': 'Start a project thread in Codex',
  查看更多: 'Show more',
  '暂无匹配对话。从项目的 Codex 主对话调用 Skill 后会自动关联。':
    'No matching threads. Use the skill in your project’s Codex thread to link it.',
  独立的项目暂存区: 'Standalone project workspace',
  'Codex 对话 · ': 'Codex thread · ',
  项目讨论: 'Project chat',
  '按项目目录匹配。仅在点选「对话摘录」时读取消息。':
    'Matched by project folder. Messages load only when you open the thread picker.',
  '正在查找本机项目对话…': 'Looking for local threads…',
  '关联 Codex 对话': 'Link a Codex thread',
  '尚无可选消息。': 'No messages available.',
  ' 字': ' characters',
  ' · 已截取': ' · Excerpt',
  '最近 10 轮': 'Last 10 turns',
  '正在读取本机可见的消息…': 'Loading visible messages…',
  '选取 Codex 对话': 'Choose a Codex thread',
  选择对话: 'Choose thread',
  '此项目还未关联 Codex 对话。可选择已有对话，或打开一个新项目对话并从那里使用 $gemini-collab。':
    'No Codex thread is linked. Choose an existing thread or start one in this project and use $gemini-collab.',
  关联主对话: 'Link Codex thread',
  ' 字，共 ': ' of ',
  加入本轮: 'Add to question',
  保存变更: 'Save changes',
  本轮附加: 'Attach',
  只保存: 'Save only',
  可编辑材料内容: 'Editable attachment',
  '可以编辑或选中一段，仅加入选中的文字。':
    'Edit the text or select a passage to attach just that part.',
  材料名称: 'Attachment name',
  '保存到本机的当前项目。只有点「本轮附加」才会加入提问。':
    'Stored locally for this project. Choose “Attach” to include it in this question.',
  '可修改文字，或只保留选中部分。主对话原文不变。':
    'Edit the text or choose a passage. The original Codex message stays intact.',
  选取本轮材料: 'Select text to attach',
  本地项目摘要: 'Local project brief',
  主对话引用: 'Codex quote',
  '每轮最多 12 份材料，合计 60000 字。': 'Attach up to 12 items and 60,000 characters in total.',
  '当前提问已经有这份内容了。': 'This text is already attached.',
  '单份材料最多 48000 字，请选择部分内容。': 'Select up to 48,000 characters per attachment.',
  '请提供非空的名称和材料。': 'Enter a name and some text.',
  '当前问题和本次材料始终保留。超长时会提示调整，发送前可点眼睛查看。':
    'Your current question and attachments stay intact. Preview the request before sending. You’ll see a warning if it’s too long.',
  '默认保留所选轮次的原文。需要缩短旧消息时再开启。':
    'Include the selected turns in full. Enable to shorten older messages.',
  '长对话最多带入约 2400 个历史 tokens，保留每段开头和结尾。':
    'Keep the start and end of each passage, up to about 2,400 history tokens.',
  精简历史: 'Shorten history',
  适合独立求解或双盲复核: 'Useful for an independent review',
  '保留提问、回答和核验原文': 'Include full questions, replies and checks',
  长消息按段节选: 'Use excerpts for long messages',
  不引用协作历史: 'No history',
  ' 轮': '',
  '最近 ': 'Last ',
  '仅引用本次协作中已完成的提问、Gemini 回复和对应核验。旧附件、其他对话和项目文件不会自动加入。旧回答里已引用的内容可能保留。':
    'Include completed questions, Gemini replies and related checks from this chat. Previous attachments, other threads and project files stay out. Old replies may contain quotes.',
  引用协作上下文: 'Conversation history',
  选择本机文本文件: 'Choose a local text file',
  粘贴文本片段: 'Paste text',
  常用背景与研究目标: 'Background and goals',
  '查看 Git 修改': 'View Git changes',
  '用户问题与 Codex 的最终答复': 'Your questions and final replies from Codex',
  选取主对话消息: 'Choose a Codex message',
  '先预览、再选取。不会自动转发整个项目或主对话。':
    'Preview before attaching. Your full project and thread stay local.',
  添加本轮材料: 'Add context',
  ' · 记录保存在本机': ' · Stored locally',
  右栏兼容页签: 'Compatibility tab',
  本机桌面: 'Desktop',
  'Codex 原生插件': 'Codex plugin',
  清空本次协作记录: 'Clear conversation',
  '使用原有的对比、互评与独立会话': 'Compare answers, cross-review or start a separate session',
  '查看协作方式、数据范围与快捷键': 'Roles, data sharing and keyboard shortcuts',
  '如何让 Codex 继续处理': 'How to work with Codex',
  本地项目与可用材料: 'Local project and files',
  当前对话: 'Current thread',
  项目算力: 'Project compute',
  'Gemini 型号和 CLI 版本': 'Gemini model and CLI version',
  记忆与偏好: 'Memory & preferences',
  不带入之前的协作: 'Skip previous turns',
  ' 轮已完成的协作': ' completed turns',
  '默认带入最近 ': 'Include the last ',
  对话上下文: 'Conversation history',
  'Codex 可在你委托协作时直接提问': 'Let Codex send directly when you ask for a second opinion',
  '每次先检查问题、附件和型号': 'Check the question, attachments and model before sending',
  'Codex 发送前先由我确认': 'Review requests from Codex',
  '当前项目 · ': 'Project · ',
  协作设置: 'Settings',
  模型与版本: 'Models & versions',
  'Codex 的模型与权限由主对话管理。这里的更改只作用于本项目的 Gemini。':
    'The main thread controls Codex models and permissions. These settings affect Gemini in this project only.',
  主对话: 'Codex thread',
  '保留当前选择，不会自动换型': 'Keep my current selection',
  重新获取型号: 'Refresh models',
  正在更新: 'Refreshing…',
  ' 更新': ' updated',
  ' 个可用组合 · ': ' choices · ',
  需要检查登录: 'Check sign-in',
  已登录: 'Signed in',
  未知: 'Unknown',
  本机连接: 'Local connection',
  '兼容页签 · 已关联当前对话': 'Compatibility tab · Current thread linked',
  '本机桌面 · 跟随所选对话': 'Desktop · Following the selected thread',
  ' · 已关联当前对话': ' · Current thread linked',
  '原生插件 · ': 'Native plugin · ',
  面板连接: 'Panel connection',
  '版本和推理强度来自该账号的 agy models。只有目录中提供的组合可以选择。':
    'Models and reasoning levels come from this account’s agy models list.',
  跟随项目模型: 'Use project model',
  写作专用型号: 'Writing model',
  未选择: 'Not set',
  '当前提问 · ': 'Current request · ',
  '发给 Gemini': 'Asked Gemini',
  确认发送: 'Confirm & send',
  关闭: 'Close',
  'Google 将收到上面的文本。Antigravity 还会加载本轮的只读分析配置。':
    'Google will receive this text. Antigravity also loads a read-only analysis profile.',
  '传给 Antigravity 的完整提问': 'Full prompt for Antigravity',
  未发送的草稿: 'Unsent draft',
  '包含 CLI 运行开销。这里显示返回的 token 数，实际额度消耗以账号记录为准。':
    'Token counts include CLI overhead. Check your account for actual quota use.',
  '输出 ': 'Output · ',
  '输入 ': 'Input · ',
  '总计 ': 'Total · ',
  'Antigravity 用量回执': 'Antigravity usage',
  '交给 Codex 后，会': 'Codex will ',
  ' · 未附本步摘要': ' · Step excluded',
  ' · 已附本步摘要': ' · Step included',
  ' 步': '',
  '第 ': 'Step ',
  '单独聊 · 不带本步摘要或项目记忆，历史只来自单独聊。':
    'Side chat uses its own history and skips step details and project memory.',
  ' 条共享记忆': ' shared memories',
  ' 份材料': ' attachments',
  ' 轮协作记录': ' turns',
  '带入 ': 'History · ',
  选择的型号: 'Selected model',
  '已收到 CLI 型号回执': 'Model confirmed by CLI',
  '自动 · ': 'Auto · ',
  '请求时选择的型号为 ': 'Requested model · ',
  '使用你为此项目选定的写作专用型号。': 'Using this project’s writing model.',
  'Gemini 型号': 'Gemini model',
  发送前预览: 'Preview request',
  本轮请求: 'Request details',
  草稿内容: 'Draft',
  '暂时不可用。': 'Temporarily unavailable.',
  '请先处理当前草稿，再编辑上一条提问。':
    'Finish the current draft before editing a previous request.',
  '这条请求已处理。': 'This request was already handled.',
  ' 份材料，可预览发送全文': ' items · Preview the full request',
  '确认后发给 Gemini · ⌘ ↵': 'Approve and send to Gemini · ⌘ ↵',
  切换模型会在下一轮生效: 'Model changes apply to the next turn',
  '就引用的内容询问 Gemini…': 'Ask about this quote…',
  '单独询问 Gemini…': 'Ask Gemini in side chat…',
  '可以先写下一个问题…': 'Draft your next question…',
  '预览提问、材料和记忆 · ': 'Preview question, attachments and memory · ',
  '确认并发送 (⌘ ↵)': 'Approve and send (⌘ ↵)',
  查看接回方式: 'Details',
  已标记给主对话: 'Flagged for Codex',
  待核对: 'Needs review',
  查看单独聊: 'Open side chat',
  回到协作: 'Back to step',
  有待处理的请求: ' has a pending request',
  单独聊中: 'Side chat',
  协作中: 'The main chat',
  取消本次草稿: 'Discard this request',
  取消请求: 'Cancel',
  编辑待确认问题: 'Edit the request before sending',
  检查并编辑: 'Review & edit',
  撤销编辑: 'Undo edits',
  待确认: 'Awaiting approval',
  停止本轮调用: 'Stop this request',
  停止: 'Stop',
  生成中: 'Generating',
  停止中: 'Stopping',
  '本轮 ': 'This turn · ',
  '正在确认 Codex 的提问，更改只影响本轮草稿。':
    'Reviewing a request from Codex. Edits apply to this draft only.',
  移除附加材料: 'Remove attachment',
  ' 步 · ': ' · ',
  查看代码改动: 'Review changes',
  选择项目文件: 'Choose a project file',
  '可以从项目中选择材料，或关联一条已有对话。': 'Choose project files or link an existing thread.',
  '在主对话中说「请 Gemini 复核」，或在这里直接提问。':
    'Ask here, or tell Codex what you’d like Gemini to review.',
  从这个项目开始: 'Start with this project',
  '让 Gemini 参与这次讨论': 'Ask Gemini for a second opinion',
  '这里有单独的草稿和历史。提问不带入当前步骤和项目记忆。需要接回主对话时，点「交给 Codex」。':
    'Keep a separate draft and history here. Questions skip the current step and project memory. Use “Hand off to Codex” to bring a reply back.',
  '没有符合的协作记录。': 'No matching messages.',
  ' 条': ' results',
  未完成的片段: 'Partial reply',
  未完成: 'Incomplete',
  '本次请求已取消。': 'Request canceled.',
  交回原对话核验: 'Ask Codex to verify this reply',
  放入当前主对话的草稿: 'Add a review request to the current Codex draft',
  待核验: 'Needs review',
  查看本轮实际用量: 'View token usage',
  在下一问引用: 'Quote in next question',
  '复制 Gemini 原文': 'Copy Gemini’s reply',
  '正在停止…': 'Stopping…',
  '等待 Gemini 返回内容…': 'Waiting for Gemini…',
  ' · 确认后才会发给 Google。可以调整分工、型号或材料。':
    ' · Review the role, model and attachments before sending to Google.',
  '草稿已取消，没有发送给 Gemini。': 'Draft canceled. Nothing was sent to Gemini.',
  使用本轮材料重新起草: 'Reuse question and attachments',
  复制问题: 'Copy question',
  '查看问题、上下文和材料': 'View the question, context and attachments',
  手动提问: 'Asked manually',
  已确认: 'Confirmed',
  ' 秒': 's',
  记到本项目: 'Save to project memory',
  '附加到 Gemini 问题': 'Attach to a Gemini question',
  '复制 Codex 消息': 'Copy Codex message',
  进展: 'Progress',
  已核验: 'Verified',
  你: 'You',
  '正在读取项目…': 'Loading project…',
  '协作步骤已变化，请重新预览': 'The step changed. Preview your request again.',
  核对当前步骤: 'Check current step',
  '面板版本已更新，请重新打开。': 'The panel has been updated. Reopen it to continue.',
  '提问会附上所选材料、指定的协作历史和已开启的记忆。点眼睛可预览全文。':
    'Gemini receives selected material, history and enabled memories. Click the eye to preview the full request.',
  'UTF-8，每个文件上限 250 KB': 'UTF-8, up to 250 KB per file',
  从本机添加文本: 'Add a local text file',
  '保存常用背景，按需附加': 'Save background notes to attach when needed',
  当前无可选差异: 'No changes to preview',
  ' 个文件': ' files',
  '可预览 ': 'Preview ',
  项目说明与约定: 'Project instructions',
  '浏览目录，选择文本片段': 'Choose a file or a passage',
  项目文件: 'Project files',
  '先关联一条 Codex 对话': 'Link a Codex thread first',
  只读取你选定对话的可见消息: 'Read visible messages from the selected thread',
  'Codex 对话摘录': 'Codex messages',
  '选择发给 Gemini 的材料': 'Share with Gemini',
  '本机目录暂时不可用。': 'Local folder unavailable.',
  本机项目: 'Local project',
  '在 Codex 中打开项目以关联对话': 'Open the project in Codex to link a thread',
  未绑定: 'Not linked',
  已关联: 'Linked',
  项目详情: 'Project details',
  本机目录: 'Local folder',
  ' 同步': ' sync',
  ' 个 Codex 项目 · ': ' Codex projects · ',
  '没有匹配的项目。': 'No matching projects.',
  刷新: 'Refresh',
  '已选型号当前不可用。请重新选择，不会自动替换。':
    'The selected model is unavailable. Choose another model to continue.',
  查看当前主对话的可选材料: 'Browse messages in the current thread',
  '选择本项目的 Codex 对话': 'Choose a Codex thread in this project',
  '只引用本窗口中的协作记录，不含主对话与旧附件':
    'Only include this conversation’s history. Excludes the Codex thread and earlier attachments.',
  无历史: 'No history',
  '近 ': 'Last ',
  检查连接: 'Check connection',
  等待登录: 'Sign in required',
  'Antigravity 已登录': 'Signed in to Antigravity',
  'Codex 兼容页签': 'Compatibility tab',
  'Codex 插件已连接': 'Codex plugin connected',
  '，点按切换': '. Click to switch.',
  '按你的要求直接发给 Gemini': 'send it directly',
  由你确认后发送: 'review the request before sending',
  'Codex 分工时': 'When you ask Codex to involve Gemini, ',
  直接发送: 'Send directly',
  发送前确认: 'Ask first',
  请选择: 'Choose a model',
  ' · Gemini 模型与推理强度 · ': ' · Gemini model and reasoning effort · ',
  型号不可用: 'Model unavailable',
  选择模型: 'Choose model',
  此项目: 'Project',
  写作专用: 'Writing',
  仅本轮: 'This turn',
  收起项目上下文: 'Hide project context',
  展开项目上下文: 'Show project context',
  '连接暂时中断，正在重连。不会自动重发提问。': 'Reconnecting… Your question won’t be sent again.',
  '当前标签没有有效的本机连接。': 'This tab has no active local connection.',
  '复制失败，请选中文字手动复制。': 'Couldn’t copy. Select the text and copy it manually.',
  '操作未完成。': 'Couldn’t complete this action.',
  '在主对话里说「打开本项目的 Gemini 面板」。桌面版可用 ⌘ R 重新连接。':
    'Ask Codex to open the Gemini panel for this project. On desktop, press ⌘ R to reconnect.',
  '重新连接 Gemini 协作': 'Reconnect to Gemini',
  默认: 'Default',
  '仅估算上面选择的文本，不含 CLI 运行开销和模型回复。':
    'Estimate for the selected text only. CLI overhead and the reply are excluded.',
  '已精简约 ': 'Saved ≈ ',
  '约 ': '≈ ',
  '附件约 ': 'Attachments ≈ ',
  '历史约 ': 'History ≈ ',
  保留当前输入: 'Keep my edits',
  使用已保存的草稿: 'Use saved draft',
  没有文字: 'No text',
  '为免覆盖其他窗口，已暂停自动保存。下面是本机上一次保存的内容。':
    'Autosave paused to protect your edits. Here’s the last saved draft on this device.',
  两个窗口的草稿不同: 'Two windows have different drafts',
  '暂未保存，请检查连接以及草稿中是否含敏感信息。':
    'Check your connection and look for sensitive data in the draft.',
  草稿未保存: 'Draft not saved',
  草稿冲突: 'Draft conflict',
  草稿未同步: 'Draft out of sync',
  已恢复本机草稿: 'Local draft restored',
  草稿仅保存在本机: 'Draft stored locally',
  查看草稿冲突: 'Review draft conflict',
  '主对话未接收这条消息。': 'Codex didn’t accept the message.',
  '此版本暂不支持直接回传。': 'Direct handoff is unavailable in this version.',
  'Codex 未返回面板数据，请从主对话重新打开。':
    'No panel data from Codex. Reopen from the main thread.',
  '请重新关联当前对话。': 'Relink this thread to continue.',
  '当前对话已改变，请重新打开协作面板。': 'The active thread changed. Reopen the Gemini panel.',
  '暂未收到当前对话，请在 Codex 内重新打开 Gemini 协作。':
    'No active thread received. Reopen Gemini in Codex.',
  '未能确认宿主协议，请从 Codex 对话重新打开。':
    'Couldn’t confirm the host protocol. Reopen from Codex.',
  'Codex 暂未提供此功能。': 'This feature is unavailable in Codex.',
  '无法关联对话。': 'Couldn’t link this thread.',
  'Codex 未响应此操作，请检查面板连接。': 'Codex didn’t respond. Check your panel connection.',
  '宿主暂时无法展开面板。': 'This host can’t expand the panel.',
  会话面板: 'Panel',
  会话侧栏: 'Sidebar',
  会话内嵌卡片: 'Inline card',
  确认删除: 'Delete',
  删除: 'Delete',
  '重新同步时不会自动恢复。原有协作记录和 Codex 的记忆不受影响。':
    'Sync won’t restore it. Previous chats and Codex memory stay intact.',
  '这会移除本项目的这条记忆。': 'This removes the memory from this project.',
  '这会移除其他项目共用的这条偏好。': 'This removes the shared preference from all projects.',
  '删除「': 'Delete “',
  '请选择必要的结论，最多 1500 字。': 'Select up to 1,500 characters for this finding.',
  为这条结论命名: 'Give this finding a name',
  保存这条记忆: 'Save memory',
  保存: 'Save',
  删除该条记忆: 'Delete memory',
  ' 当前项目已暂停共享。': ' Sharing is paused in this project.',
  '只保存确认过的文字。请勿加入密钥、个人身份信息或未经授权的材料。':
    'Save only verified information. Keep secrets, personal details and restricted material out.',
  ' 随提问发给 Gemini': 'Include in Gemini requests',
  '写下希望下次沿用的内容…': 'Write something to remember…',
  内容: 'Content',
  名称: 'Name',
  '仅适用于当前项目。': 'Applies to this project only.',
  '适用于所有项目。': 'Applies to all projects.',
  '由 Codex 整理。手动编辑后，再次同步会保留你的文字。':
    'Added by Codex. Manual edits are preserved when you sync.',
  添加: 'Add',
  编辑: 'Edit',
  项目记忆: 'Project memory',
  通用偏好: 'Preferences',
  添加记忆: 'Add memory',
  添加偏好: 'Add preference',
  '开启的内容会随问题发送给 Gemini。历史回答可能保留引文。可在发送前预览全文。':
    'Enabled items go to Gemini with your question. Past replies may contain quotes. Preview before sending.',
  '可以把常用前提、已确认的约定留在这个项目。':
    'Save shared assumptions and decisions for this project.',
  '例如，先给结论，再说明依据。': 'Try “Give the conclusion first, then the evidence.”',
  还没有项目记忆: 'No project memory yet',
  还没有通用偏好: 'No preferences yet',
  '已暂停。这个项目的后续提问不会自动附上通用偏好或项目记忆。':
    'Sharing paused. Future questions in this project will skip preferences and project memory.',
  记忆范围: 'Memory scope',
  在此项目共享: 'Share in this project',
  '仅用于这个项目。独立分析会跳过项目记忆和协作历史。':
    'For this project only. Independent analysis skips project memory and chat history.',
  '通用偏好在各项目之间共用。关闭某一条后，后续提问不再自动附上。':
    'Preferences apply across projects. Turn one off to exclude it from future questions.',
  共享: 'Share ',
  '正在读取…': 'Loading…',
  没有启用的条目: 'Nothing enabled',
  ' 条项目记忆': ' project notes',
  ' 条通用偏好': ' preferences',
  此项目已暂停共享: 'Sharing paused for this project',
  '选择与 Gemini 共用的习惯': 'Choose what Gemini remembers',
  '偏好供 Codex 安排项目计算。切换或刷新不会启动实例、上传项目或改变聊天模型。调试和小测试可留在本机。':
    'Codex uses this preference to plan compute. Switching or refreshing won’t start a runtime, upload files or change chat models. Small tests and debugging can run locally.',
  刷新状态: 'Refresh status',
  '未检测到 Colab CLI。': 'Colab CLI not found.',
  '上次查询于 ': 'Last checked ',
  '单元 / 小时': 'Units / hour',
  运行实例: 'Active runtimes',
  剩余计算单元: 'Units left',
  每次启动重任务前由你决定: 'Decide before each intensive job',
  '优先在这台 Mac 运行，按需使用云端': 'Run on this Mac first and use the cloud when needed',
  '训练、长实验和批量推理优先使用云端 GPU':
    'Use a cloud GPU for training, long experiments and batch inference',
  '正在读取本地偏好…': 'Loading local preferences…',
  '正在查询 Google Colab…': 'Checking Google Colab…',
  算力: 'Compute',
  粘贴文本: 'Paste text',
  本机文件: 'Local file',
  主对话摘录: 'Codex messages',
  使用帮助: 'Help',
  算力偏好: 'Compute',
  刷新列表: 'Refresh models',
  跟随项目: 'Project default',
  已指定: 'Custom',
  暂无模型可选: 'No models available',
  当前项目的模型: 'Project model',
  此项目的写作专用型号: 'Writing model for this project',
  仅更改本轮草稿: 'This draft only',
  '下一轮 · ': 'Next turn · ',
  推理强度: 'Reasoning effort',
  每次询问: 'Ask each time',
  本地优先: 'Local first',
  '步骤又有变化，请重新检查。': 'The step changed again. Please check it.',
  使用当前步骤: 'Use current step',
  '原草稿尚未发送。确认后保留输入和附件，并采用当前步骤。':
    'Your draft is unsent. Keep the text and attachments and use the current step?',
  步骤已更新: 'Step changed',
  'Gemini 的建议': 'Gemini’s suggestion',
  提问: 'Question',
  '读取所选回复…': 'Loading reply…',
  本步待核验: 'Needs review',
  '，核验后可继续查看。': '. Verify to see more.',
  '显示最近 ': 'Showing ',
  '查看 Gemini 的建议': 'View Gemini’s suggestion',
  '待核验的提问 ': 'Request to verify · ',
  接续主对话: 'Continue in Codex',
  '已复制短指令，粘贴到对应 Codex 主对话即可。':
    'Request copied. Paste it into the matching Codex thread.',
  '未收到回执。请先检查主对话草稿，避免重复添加。':
    'No confirmation. Check your Codex draft before adding it again.',
  '已填入主对话，确认后发送': 'Added to your Codex draft. Review before sending.',
  '请把下方指令粘贴到对应的 Codex 主对话。': 'Paste this request into the matching Codex thread.',
  '和标记待核验的回复，对照当前项目实况更新本步、验收条件与已确认进展。仅更新本机，不调用 Gemini。':
    ' and flagged Gemini replies against the project. Update the step, acceptance criteria and verified progress locally without calling Gemini.',
  ' 步）': ')',
  '（第 ': ' (step ',
  '请对齐本对话的 Gemini 协作进度。先读现有步骤':
    'Sync progress for this thread. Check the current step',
  确认完成: 'Finish step',
  '只跟进这一件事。可以随时编辑，点保存不会调用模型。':
    'Keep this step focused. Edit it anytime. Saving won’t call a model.',
  紧接着开始下一步: 'Start the next step',
  同时更新本项目的里程碑: 'Update the project milestone too',
  用一句话写下实际完成的结果和依据: 'Summarize the result and how you checked it',
  已确认结果: 'Verified result',
  '结束本步后，未采纳的回复仍可回看。':
    ' You can still view these replies after finishing this step.',
  '还有 ': '',
  验收条件: 'Acceptance criteria',
  其他对话也需要知道的已确认结论: 'A verified finding to share across threads',
  项目里程碑: 'Project milestone',
  最终希望做成什么: 'What should the project achieve?',
  项目目标: 'Project goal',
  '本机同一项目的其他对话可查看。不会自动附在 Gemini 提问里。':
    'Other threads in this project can see this locally. Gemini requests skip it by default.',
  开始新一步: 'Start a new step',
  编辑本步: 'Edit step',
  完成这一步: 'Finish step',
  项目方向: 'Project direction',
  '向 Gemini 提问时附上本步摘要': 'Include step details in Gemini requests',
  只写已核实的事实和必要依据: 'Record verified facts and supporting evidence',
  '已确认的进展（选填）': 'Verified progress (optional)',
  '带入下一步的背景（选填）': 'Background for the next step (optional)',
  '例如，同一组输入下，代码与手算一致': 'The code and manual calculation agree on the same inputs',
  下一步的验收条件: 'Next step criteria',
  '例如，核对重建误差的归一化': 'Check how reconstruction error is normalized',
  当前一步: 'Current step',
  '下一步（选填）': 'Next step (optional)',
  '暂时无法刷新步骤，请重新打开查看': 'Couldn’t refresh progress. Reopen to try again.',
  开始一步: 'Start a step',
  本对话最近完成: 'Recently completed in this thread',
  把短指令放入主对话草稿或复制到剪贴板: 'Add a request to your Codex draft or copy it',
  '请 Codex 对齐进度': 'Sync with Codex',
  '同一项目的其他对话也能查看，仅保留简短结论':
    'Share short updates with other threads in this project',
  项目目标与里程碑: 'Goal and milestone',
  '修改验收条件、进展和摘要开关': 'Edit criteria, progress and sharing',
  临时收起其他步骤: 'Hide other steps for now',
  恢复协作时间线: 'Show the full timeline',
  只看本步: 'Current step only',
  显示之前的步骤: 'Show previous steps',
  '只看这一阶段，建议需核实后再采用':
    'Check these suggestions against the current step before using them',
  '正在读取本机进度…': 'Loading progress…',
  '用一句话说明正在解决的问题，再写下怎么判断它做完了。':
    'Describe what you’re working on and how you’ll know it’s done.',
  '上一步 · ': 'Previous step · ',
  ' 单独聊和独立分析都不带摘要。': ' Side chat and independent analysis always skip step details.',
  '本步摘要仅本机可见。': 'Step details stay on this device.',
  '提问时附本步摘要，可在预览中检查。':
    'Questions include this step. Check the preview before sending.',
  正在做: 'Current task',
  '请先处理本页的草稿提示。': 'Resolve the draft warning first.',
  '步骤已更新 · 核对草稿': 'Step changed · Check draft',
  分开本次讨论的草稿与历史: 'Keep a separate draft and history',
  '回到主任务，恢复协作草稿': 'Return to the main task and restore its draft',
  '验收条件 · ': 'Acceptance criteria · ',
  '协作进度 · ': 'Progress · ',
  查看或更新项目进度: 'View or update progress',
  '单独的聊天和草稿，不带入项目记忆和当前步骤':
    'Separate chat and draft. Excludes project memory and the current step.',
  已完成: 'Complete',
  独立记录: 'Separate history',
  对齐项目进度: 'Set a step',
  回复已核验: 'Verified',
  分析中: 'Reviewing',
  进行中: 'In progress',
  选中文字: 'Selected text',
  草稿中已有这段引用: 'This quote is already in the draft',
  '已放入你的草稿，当前待确认问题保持原样':
    'Quote added to your draft. Your pending request is unchanged.',
  '引用已放入协作草稿，切回本步即可查看':
    'Quote added to your main draft. Switch back to the step to see it.',
  '引用已变化，请重新预览后再发送': 'The quote changed. Preview again before sending.',
  重新预览: 'Preview again',
  ' 段引用': '',
  '移除第 ': 'Remove quote ',
  查看或编辑引用: 'View or edit quote',
  '在主对话选中文字，点「引用」后发「给 Gemini」，或把选中文字拖到这里。Mac 的「服务」菜单也可选「引用到 Gemini」。引用只加入草稿。':
    'Drag text here from Codex, or select a passage, add it to the main chat and say “Give this to Gemini”. On Mac, use Services → Quote in Gemini. Quotes go to your draft.',
  '本轮 · ': 'This turn · ',
  分工生效范围: 'Role scope',
  仅调整这次提问: 'This request only',
  写作跟随项目模型: 'Writing uses the project model',
  '写作时使用 ': 'Writing model · ',
  ' 目前不可用，已暂停使用此型号发起提问。': ' is unavailable. Choose a model before sending.',
  '原选型号 ': 'Your previous selection ',
  '仅用于本项目的文字主笔和轻润色。其他分工仍用项目模型。选择立即保存，不发送提问。':
    'Use this model for Draft and Edit in this project. Other roles use the project model. Changes save immediately without sending a request.',
  '。Codex 会': '. Codex will ',
  '仅本轮 · ': 'This turn · ',
  '，把结论同步到协作面板。': ' and report the result in the Gemini panel.',
  '请核验本对话的 Gemini 回复 ': 'Please verify Gemini reply ',
  协作: 'Collaborate',
  '。': '.',
  '」？': '”?',
  '语言偏好无效。': 'Choose a supported language.',
  '检测到可能的凭据，请先删除或匿名化相关片段。':
    'Possible credential detected. Remove or redact it before continuing.',
  '请在终端运行 agy login 完成 Google 登录，再刷新。':
    'Run agy login in Terminal to sign in with Google, then refresh.',
  '型号列表暂时不可用。已保存的型号仍可尝试，失败时不会自动切换。':
    'Models unavailable. You can try the saved model. It won’t switch automatically.',
  '当前 Antigravity 无法加载只读配置。请检查 agy 版本。没有自动改用其他模式。':
    'Antigravity couldn’t load the read-only profile. Check the agy version. No other mode was used.',
  'Antigravity 登录已失效。请用 agy login 登录。': 'Antigravity sign-in expired. Run agy login.',
  '该型号暂时没有可用额度或已限流。请稍后重试，或手动切换型号。':
    'This model reached a rate or quota limit. Try again later or choose another model.',
  '该型号当前不可用，请刷新列表并手动选择。':
    'Model unavailable. Refresh the list and choose a model.',
  'Gemini 请求超时，未自动重发。': 'Gemini timed out. The request wasn’t resent.',
  '模型或工具权限不足，本次请求未完成。':
    'This request needs model or tool access that isn’t available.',
  'Antigravity 没有返回完整回答。请检查账号、型号和网络，再决定是否重试。':
    'Antigravity returned an incomplete reply. Check your account, model and connection before retrying.',
  'Gemini 尝试调用工具，已停止本轮。仅支持基于所选材料的分析。':
    'Gemini attempted to call a tool. This request was stopped. Only analysis of the selected text is allowed.',
  '请在终端用 agy login 登录 Antigravity，再刷新。':
    'Run agy login in Terminal to sign in to Antigravity, then refresh.',
  '本次调用超过 620 秒，已停止。': 'Request stopped after 620 seconds.',
  'Antigravity 未及时确认只读配置和型号，本轮问题未发出。':
    'Antigravity didn’t confirm the read-only profile and model in time. Your question wasn’t sent.',
  'Antigravity 在接收问题时退出，请先检查状态。':
    'Antigravity exited while receiving the question. Check the request status.',
  'Antigravity 返回的数据行过长，请分段处理。':
    'Antigravity sent a line that was too long. Try smaller sections.',
  'Antigravity 重置了本轮连接，未重复发送。':
    'Antigravity reset the connection. Your request wasn’t resent.',
  '未加载只读分析配置，本轮问题未发出。请检查 agy 版本。':
    'Read-only profile missing. Check your agy version. Your question wasn’t sent.',
  'CLI 返回的型号与选择不符，本轮问题未发出。请刷新模型列表。':
    'The CLI returned a different model. Refresh the list. Your question wasn’t sent.',
  'CLI 的权限模式与预期不符，本轮问题未发出。':
    'Unexpected CLI permission mode. Your question wasn’t sent.',
  'Antigravity 未确认接收问题。请先核查本次请求，避免重复提交。':
    'Antigravity didn’t confirm receipt. Check the request before resending.',
  '本机调用异常，未自动重试。请检查 CLI 与连接。':
    'Local request failed. Check the CLI and connection. No automatic retry was made.',
  '未获取到可用型号。': 'No models available.',
  '侧栏已切换或验证超时，未添加引用。':
    'The sidebar changed or verification timed out. The quote wasn’t added.',
  '还有请求在运行。': 'A request is still running.',
  '内容过长，请减少材料。': 'Request too long. Remove some material.',
  '此面板未授权或连接已过期，请在 Codex 中重新打开 Gemini 面板。':
    'Panel access expired or was denied. Reopen the Gemini panel in Codex.',
  '本机没有找到该目录或文件。': 'File or folder missing on this device.',
  '请求格式有误，请刷新后重试。': 'Invalid request. Refresh and try again.',
  '该请求正在处理，未重复发送。': 'Request already in progress. Nothing was resent.',
  '本机操作未完成，请刷新检查已有记录。':
    'Local action incomplete. Refresh to check existing records.',
  '请填写文字。': 'Enter some text.',
  '请先移除本机路径、账号、邮箱或带参数的链接。':
    'Remove local paths, account details, email addresses and links with query parameters.',
  '请选择通用偏好或当前项目。': 'Choose general preferences or this project.',
  '记忆格式无效。': 'Invalid memory format.',
  '请输入单行名称并确认是否启用。':
    'Use a single-line name and specify whether to share this item.',
  '这一组偏好已满，请合并相近的条目。': 'This group is full. Combine similar entries first.',
  '另一窗口已更新记忆。请保留你的文字，重新打开后核对。':
    'Another window updated memory. Keep your edits and reopen to check the changes.',
  '请提交 1 到 36 条已审核的偏好。': 'Submit between 1 and 36 reviewed preferences.',
  '请为每项偏好指定稳定、唯一的英文编号。': 'Give each preference a stable, unique ID in English.',
  '批量同步仅支持合并已确认的偏好。': 'Bulk sync only merges approved preferences.',
  '找不到这条记忆，请刷新。': 'Memory not found. Refresh to continue.',
  '记忆已改变，请刷新。': 'Memory changed. Refresh to continue.',
  '进度只接受文字。': 'Progress accepts text only.',
  '请说明本步任务、验收条件或实际结果。': 'Enter a task, acceptance criteria or result.',
  '未关联当前对话。': 'No thread linked.',
  '不支持的进度操作。': 'Unsupported progress action.',
  '项目进度已更新。为避免覆盖，请重新查看。':
    'Progress changed. Review the latest step before editing.',
  '请核对分享设置。': 'Check sharing settings.',
  '只有明确完成的结果才能同步到项目。': 'Only completed results can be shared with the project.',
  '本步还有请求在处理，请先完成或取消。':
    'Finish or cancel the pending request before closing this step.',
  '当前步骤还未结束，可编辑本步或完成并继续。':
    'A step is already active. Edit it or finish it before continuing.',
  '请先设定当前步骤。': 'Set a current step first.',
  '服务曾中断，未自动重发。': 'Service interrupted. Your request wasn’t resent.',
  '选择具体项目目录。': 'Choose a specific project folder.',
  '请提供本地项目清单。': 'Provide a list of local projects.',
  '无效对话 ID。': 'Invalid thread ID.',
  '未识别当前 Codex 对话，请在对应 Codex 对话里使用 Skill。':
    'Open the skill in the matching Codex thread.',
  '请先选择项目或对话。': 'Choose a project or thread first.',
  '项目未关联。': 'Project not linked.',
  '该项目已移出当前项目列表。': 'This project is no longer in your list.',
  '该版本不可用，请刷新模型列表。': 'This version is unavailable. Refresh the model list.',
  '写作型号暂不可用，请刷新列表。': 'Writing model unavailable. Refresh the list.',
  '请选择协作角色。': 'Choose a role.',
  '请选择可用的上下文范围。': 'Choose a valid history range.',
  '没有找到这条消息。': 'Message not found.',
  '没有找到请求。': 'Request not found.',
  '每轮最多引用 12 段，合计 60000 字。': 'Include up to 12 quotes and 60,000 characters in total.',
  '主对话引用已变化，请重新打开这段引用。': 'Quote changed. Reopen it before editing.',
  '草稿中已有这段引用。': 'This quote is already in the draft.',
  '不支持的引用操作。': 'Unsupported quote action.',
  '每次最多附加 12 份材料。': 'Attach up to 12 items per request.',
  '附件名可能涉及敏感材料。': 'The attachment name may contain sensitive information.',
  '附件合计最多 60000 字。': 'Attachments can total up to 60,000 characters.',
  '单独聊仅供侧栏手动提问。': 'Ask in side chat directly from the sidebar.',
  '此面板未加载当前步骤，请在新版 Gemini 协作面板提问。':
    'Reopen the updated Gemini panel to load the current step.',
  '协作步骤已更新，请先核对当前步骤。': 'The step changed. Review it before sending.',
  '记忆已在其他窗口更新，请检查后再发送。':
    'Memory changed in another window. Check it before sending.',
  '其他窗口已切换项目分工，请检查后再发送。':
    'Another window changed this project’s role. Check it before sending.',
  '请刷新协作配置。': 'Refresh collaboration settings.',
  '主对话的引用保留在协作草稿中。': 'Quotes from Codex stay in the main draft.',
  '主对话引用已变化，请核对侧栏中的引用后再发送。':
    'Quotes changed. Check them in the sidebar before sending.',
  '请先在面板选择 Gemini 型号。': 'Choose a Gemini model in the panel first.',
  '模型已在其他窗口切换，请确认新型号后发送。':
    'Another window changed the model. Confirm the new selection before sending.',
  '合计超过 112,000 字，未截断或发送。请减少引用轮数、手选关键段落或开启精简历史。':
    'Request exceeds 112,000 characters. Nothing was cut or sent. Choose fewer turns, select passages or shorten history.',
  '预览后分工、型号或上下文已变化，请重新预览。':
    'The role, model or context changed. Preview again before sending.',
  '无效消息编号。': 'Invalid message ID.',
  '该编号已用于另一条消息，未重复发送。': 'Another message uses this ID. Nothing was resent.',
  '该请求已经处理。': 'This request was already handled.',
  '本对话尚有请求在处理，请等待或停止它。': 'A request is in progress. Wait for it or stop it.',
  '所选型号不在账号列表内，未自动换用其他型号。':
    'The chosen model isn’t available on this account. No other model was used.',
  '该编号已用于另一条消息。': 'Another message uses this ID.',
  '只能核验已完成的 Gemini 回复。': 'Choose a completed Gemini reply to verify.',
  '请选择一条已完成的答复。': 'Choose a completed reply.',
  '先结束正在处理的请求。': 'Finish the active request first.',
  '已停止。': 'Stopped.',
  '读取 Codex 记录超时或连接已关闭。':
    'Reading the Codex thread timed out or the connection closed.',
  '本页内容过长，无法确认原文。': 'Too much text to confirm this quote.',
  '此版本的 Codex 不支持该读取方式。': 'Your version of Codex doesn’t support this read method.',
  'Codex 没有提供该对话的可读记录。': 'No readable messages in this Codex thread.',
  '不支持此请求。': 'Unsupported request.',
  '对话与项目目录不匹配。': 'Thread and project folder don’t match.',
  '请先关联 Codex 对话。': 'Link a Codex thread first.',
  '请使用本次主对话引用的编号，最多 12 段。': 'Use up to 12 quote IDs from the current message.',
  '未找到本次主对话引用。请重新引用，或直接把选中文字拖进协作面板。':
    'Quote not found. Select it again or drag the text into the sidebar.',
  '无法在当前侧栏对应的最近消息中确认原文，请直接拖入目标侧栏。':
    'Couldn’t match the text to a recent message. Drag it into the target sidebar.',
  '无效路径。': 'Invalid path.',
  '不允许访问此路径。': 'Access to this path is restricted.',
  '项目目录已改变，请重新关联。': 'Project folder changed. Link it again.',
  '不能把协作服务目录作为项目材料。':
    'The panel’s data folder can’t be attached as project material.',
  '请选择文件。': 'Choose a file.',
  '仅支持普通文本文件。': 'Only regular text files are supported.',
  '文件超过 250 KB，请手动选取片段。': 'File exceeds 250 KB. Select a passage instead.',
  '请选择 UTF-8 文本文件。': 'Choose a UTF-8 text file.',
  '当前目录没有可读的 Git 记录。': 'No readable Git history in this folder.',
  '请选择已修改的文件。': 'Choose a modified file.',
  '没有可用的 Git 差异。请用文件预览。': 'No Git diff available. Open the file preview.',
  '有多个 Gemini 侧栏，请把选中文字拖到目标面板。':
    'Multiple Gemini panels open. Drag your selection into the one you want.',
  '请在当前主对话打开新版 Gemini 侧栏，等面板显示后再引用。':
    'Open the updated Gemini sidebar in this thread and wait for it to load.',
  '仅供当前对话中打开的 Gemini 面板使用。': 'Open the Gemini panel from the current thread.',
  '面板操作未完成。': 'Panel action incomplete.',
  '缺少参数或无法识别工具。': 'Missing arguments or unknown tool.',
  '请检查工具参数。': 'Check tool arguments.',
  '请指定本条消息中 1 至 12 个引用编号。': 'Select 1 to 12 quotes from this message.',
  '参数内容或长度无效。': 'Invalid argument or length.',
  '需要在本机 Codex 对话中打开。也可以在主对话说「打开 Gemini 面板」。':
    'Open Gemini from a local Codex thread.',
  '请先在具体项目中打开协作。': 'Open the panel in a specific project.',
  '请选择 Gemini 协作启动文件。': 'Select a Gemini launch file.',
  '请先等待 Gemini 完整回答。': 'Wait for Gemini to finish answering.',
  '该回复已经核验过。': 'This reply was already verified.',
  '未知操作。': 'Unknown action.',
  '当前对话的连接已过期，请重新打开 Gemini 协作。':
    'Thread connection expired. Reopen the Gemini panel.',
  '面板请求不完整，请检查参数。': 'Incomplete panel request. Check the arguments.',
  '本机面板服务不可用，请重新打开 Gemini 协作。': 'Local panel service unavailable. Reopen Gemini.',
  '无法识别 Colab 的返回格式，请在终端检查 colab usage。':
    'Couldn’t read Colab usage. Run colab usage in Terminal.',
  '未找到 Google Colab CLI。': 'Google Colab CLI not found.',
  'Colab 暂未连接，请检查网络或在终端用 colab sessions 确认登录。':
    'Colab is disconnected. Check the network or run colab sessions to verify sign-in.',
  'Colab 暂时不可用，请检查网络或在终端用 colab sessions 确认登录。':
    'Colab unavailable. Check the network or run colab sessions to verify sign-in.',
  '请选择 Colab 优先、本地优先或每次询问。': 'Choose Colab first, Local first or Ask each time.',
})

// Capture the original shell exactly once, before any messages or drafts are rendered.
// The native iframe can have an opaque origin, so storage APIs are not required.
const shellLabels = []
function tr(label) {
  return document.documentElement.lang === 'en' && Object.hasOwn(english, label)
    ? english[label]
    : label
}
for (const el of document.querySelectorAll('title, body, body *:not(script):not(style)')) {
  for (const node of el.childNodes) {
    if (node.nodeType !== Node.TEXT_NODE) continue
    const source = node.data
    const label = source.trim()
    if (Object.hasOwn(english, label))
      shellLabels.push(() => {
        node.data = source.replace(label, () => tr(label))
      })
  }
  for (const name of ['aria-label', 'placeholder', 'title']) {
    const label = el.getAttribute(name)
    if (label && Object.hasOwn(english, label))
      shellLabels.push(() => {
        el.setAttribute(name, tr(label))
        if (name === 'title' && el.tagName === 'BUTTON') {
          delete el.dataset.tip
          el.setAttribute('aria-label', tr(label))
        }
      })
  }
}

let hostLocale = ''
function applyLanguage(choice) {
  const source = choice === 'auto' || !choice ? hostLocale || navigator.language : choice
  const lang = /^zh(?:[-_]|$)/i.test(source) ? 'zh-CN' : 'en'
  if (document.documentElement.lang === lang && document.documentElement.dataset.localized)
    return false
  document.documentElement.lang = lang
  document.documentElement.dataset.localized = 'true'
  for (const bind of shellLabels) bind()
  return true
}
function units(n, zh, one, many = one + 's') {
  return (
    Number(n).toLocaleString(document.documentElement.lang) +
    (document.documentElement.lang === 'en' ? ' ' + (n === 1 ? one : many) : zh)
  )
}
applyLanguage('auto')

function localError(message) {
  if (!message || document.documentElement.lang !== 'en') return message
  const limit = /^文本为空或超出 (\d+) 字，请选择必要片段。$/.exec(message)
  if (limit) return 'Enter between 1 and ' + Number(limit[1]).toLocaleString('en') + ' characters.'
  return tr(message)
}
