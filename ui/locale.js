'use strict'
// Only application strings belong here. User data, including quotes, stays verbatim.
const english = Object.freeze({
  '返回项目协作　⌘ 1': 'Back to project　⌘ 1',
  新建任务: 'New task',
  搜索任务: 'Search tasks',
  任务记录: 'Tasks',
  筛选: 'Filter',
  全部: 'All',
  进行中: 'In progress',
  已完成: 'Complete',
  未完成: 'Incomplete',
  已停止: 'Stopped',
  本机连接: 'Connections',
  检查登录状态: 'Check sign-in',
  协作台: 'Workspace',
  新建协作任务: 'New task',
  '写下问题、粘贴代码，或添加一份要核对的文本…':
    'Ask a question, paste code or attach a passage to review…',
  任务内容: 'Task',
  把文件文本添加到输入框: 'Insert text from a file',
  添加文本: 'Add text',
  开始协作: 'Start',
  '仅提交输入框中的材料。任务保存在本机，模型调用使用各自账号额度。':
    'Only the text above is submitted. Tasks are stored locally. Each model uses its own account quota.',
  从示例开始: 'Try an example',
  '删除这条本地任务？': 'Delete this local task?',
  '面板和 Skill 将无法再读取此记录。服务商的对话记录不受影响。':
    'The panel and skill will lose access to this task. Provider records stay intact.',
  取消: 'Cancel',
  删除记录: 'Delete',
  '总字数超出限制，请选取片段。': 'Text limit exceeded. Select a shorter passage.',
  已复制: 'Copied',
  '请先登录对应账号，然后刷新本机连接。':
    'Sign in to the required account and refresh connections.',
  '原草稿已暂存，可用 ⌘ ⇧ D 恢复。': 'Draft parked. Press ⌘ ⇧ D to restore it.',
  '材料超过 48000 字，请手动选取片段。': 'Select a passage of up to 48,000 characters.',
  '（仅供核对）\n': ' (for review only)\n',
  '追问：\n\n原问题：': 'Follow-up\n\nOriginal question\n',
  分配任务: 'Assign task',
  '运行日志 · ': 'Run log · ',
  带上回答继续讨论: 'Continue with these answers',
  '等待模型返回完整答复…': 'Waiting for the full reply…',
  复制结果: 'Copy result',
  ' 已完成': ' complete',
  来自面板: 'From panel',
  '来自 Codex Skill': 'From Codex skill',
  删除本地记录: 'Delete local record',
  复制全部: 'Copy all',
  编辑重跑: 'Edit & retry',
  停止任务: 'Stop task',
  停止中: 'Stopping',
  ' 本地工作区': ' Local workspace',
  任务详情: 'Task details',
  暂无任务: 'No tasks yet',
  没有匹配的任务: 'No matching tasks',
  '型号列表暂不可用，发起任务时会重新获取。':
    'Couldn’t load models. The list will refresh when you start a task.',
  '请在终端完成 Google 登录，然后刷新连接。': 'Finish Google sign-in in Terminal, then refresh.',
  '登录 ↗': 'Sign in ↗',
  ' 次调用': ' calls',
  'Gemini · 自动选择': 'Gemini · Auto',
  '选择 Gemini 模型': 'Choose Gemini model',
  'Codex 汇总': 'Codex summary',
  并排查看: 'Compare',
  互评: 'Cross-review',
  独立分析: 'Independent analysis',
  回答: 'Answer',
  任务: 'Task',
  '请找出以下论证中缺失的前提，给出可检验的反例，并区分论文结论和你的推断。\n\n':
    'Identify missing assumptions in this argument and give a testable counterexample. Separate the authors’ conclusions from your own inferences.\n\n',
  论文质疑: 'Challenge a paper',
  '独立检查下面的代码是否存在张量维度或梯度传播错误，给出最小复现和修正方案。\n\n':
    'Check the code below for tensor shape and gradient flow errors. Give a minimal reproduction and fix.\n\n',
  代码审查: 'Code review',
  '希望验证 VAE 的 KL 权重是否影响重建质量。请设计最小对照实验，写清控制变量、评价指标和可能的混杂因素。':
    'Does the KL weight in a VAE affect reconstruction quality? Design a minimal controlled experiment. Specify controls, metrics and possible confounders.',
  实验设计: 'Experiment design',
  待检查: 'Check status',
  待登录: 'Sign in',
  未安装: 'Not installed',
  已登录: 'Signed in',
  未执行: 'Skipped',
  运行中: 'Running',
  等待调度: 'Queued',
  等待前置步骤: 'Waiting for dependencies',
  '单独发给 Antigravity CLI。': 'Send only to Antigravity CLI.',
  '单独发给新的 Codex CLI 会话。': 'Start a separate Codex CLI session.',
  '双方先独立回答，再互评，最后由 Codex 汇总。':
    'The agents review each other’s answers before Codex summarizes.',
  交叉质疑: 'Cross-review',
  '两份独立回答，互不查看。': 'Two independent answers, side by side.',
  并排对比: 'Compare',
  '双方独立回答，再由 Codex 核对并汇总。':
    'Both agents answer independently. Codex checks and combines their findings.',
  联合分析: 'Joint analysis',
  '任务内容需为 1 至 48000 字。': 'Enter between 1 and 48,000 characters.',
  '请选择 Gemini 型号。': 'Choose a Gemini model.',
  综合结论: 'Summary',
  独立回答: 'Independent answer',
  任务中断: 'Task interrupted',
  '进程已退出。请检查已有结果再决定是否重新运行。':
    'Process exited. Check existing results before restarting.',
  '请先停止正在运行的任务。': 'Stop the running task first.',
  '结论不能为空。': 'Enter a conclusion.',
  '只能向完成的任务附加结论。': 'Only completed tasks can receive conclusions.',
  '当前对话 · 核验结论': 'Verified in Codex',
  '来自 Codex 对话的结论': 'Conclusion from Codex',
  已附加核验结论: 'Verification added',
  '未收到完整答复，请检查登录状态和网络。': 'Incomplete reply. Check your sign-in and connection.',
  '请先选择可用的 Gemini 型号。': 'Choose an available Gemini model first.',
  '单次调用超过 620 秒，已停止。': 'Request stopped after 620 seconds.',
  '前置步骤未完成，未调用模型。': 'A dependency didn’t finish. Model skipped.',
  未知操作: 'Unknown action',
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

document.documentElement.lang = /^zh(?:[-_]|$)/i.test(navigator.language) ? 'zh-CN' : 'en'
for (const bind of shellLabels) bind()

function clockLabel(value) {
  return new Date(value.replace(' ', 'T') + 'Z').toLocaleTimeString(document.documentElement.lang, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

function eventLabel(subject) {
  if (document.documentElement.lang !== 'en') return subject
  const match = /^(?:(codex|gemini) · )?(独立分析|交叉质疑|综合结论|独立回答)(未完成|完成)?$/i.exec(
    subject,
  )
  if (!match) return tr(subject)
  const [, agent, task, status] = match
  const prefix = agent ? (agent.toLowerCase() === 'codex' ? 'Codex' : 'Gemini') + ' · ' : ''
  const suffix = status ? (status === '完成' ? ' complete' : ' incomplete') : ''
  return prefix + tr(task) + suffix
}
