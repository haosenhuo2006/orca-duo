'use strict'
// The service sends the same small, static rule set it applies at submission.
// Keep keystrokes on the device. No remote classification or extra model requests.
let routing = null
let roleScope = 'project'
function setupRouting(raw) {
  const pair = ([key, pattern]) => [key, new RegExp(pattern, 'iu')]
  routing = {
    ...raw,
    cut: new RegExp(raw.cut, 'iu'),
    quotes: new RegExp(raw.quotes, 'giu'),
    skip: new RegExp(raw.skip, 'giu'),
    code: new RegExp(raw.code, 'iu'),
    bounds: raw.bounds.map(pair),
    rules: raw.rules.map(pair),
  }
}
let lastPlan = null
function rolePlan(text, choice) {
  const prefix = text.trimStart().slice(0, routing.size * 2)
  if (lastPlan?.choice === choice && lastPlan.prefix === prefix) return lastPlan.result
  let head = Array.from(prefix).slice(0, routing.size).join('')
  head = head.split(routing.cut, 1)[0].replace(routing.quotes, ' ')
  head = head.replace(routing.skip, ' ')
  if (head.includes('润色')) head = head.replace(/(?:不要|不用|别)重写/gu, ' ')
  const boundary = routing.bounds.find(([, rx]) => rx.test(head))?.[0] || ''
  let role = choice
  if (choice === 'peer') {
    if (boundary) role = routing.fixed[boundary]
    else {
      let best = Infinity
      for (const [key, rx] of routing.rules) {
        if (key === 'writer' && routing.code.test(head)) continue
        const pos = head.search(rx)
        if (pos < 0 || pos >= best || (key === 'explain' && best !== Infinity)) continue
        best = pos
        role = key
      }
    }
  }
  const result = { choice, role, boundary }
  lastPlan = { prefix, choice, result }
  return result
}
function roleName(t) {
  return (
    tr(routing.limits[t?.boundary]) ||
    (t?.role === 'peer' ? tr('一起分析') : tr(routing.labels[t?.role])) ||
    tr('协作')
  )
}
function nextAction(t) {
  return tr(routing.handoff[t?.boundary] || routing.next[t?.role] || routing.next.peer)
}
function relayText(id) {
  const turn = data.posts.find((t) => t.id === id)
  if (document.documentElement.lang === 'en')
    return (
      'Please verify Gemini reply ' +
      id +
      '. ' +
      nextAction(turn).replace(/^./, (c) => c.toUpperCase()) +
      '. Report back in the Gemini panel.'
    )
  return '请核验本对话的 Gemini 回复 ' + id + '。' + nextAction(turn) + '，把结论同步到协作面板。'
}
function showRole() {
  if (!data || !routing) return
  const choice = manualRole || data.project.role
  const plan = rolePlan($('text').value, choice)
  const auto = choice === 'peer'
  const label =
    plan.boundary || (auto && plan.role !== 'peer') ? roleName(plan) : tr(routing.labels[choice])
  const el = $('roleButton')
  const picked = auto && label !== tr(routing.labels.peer)
  const signature = [label, picked].join('/')
  if (el.dataset.plan !== signature) {
    el.innerHTML =
      (picked ? ico('Sparkles') : '') + '<span>' + esc(label) + '</span>' + ico('ChevronDown')
    el.dataset.plan = signature
  }
  setButtonHint(
    el,
    (manualRole ? tr('仅本轮 · ') : '') +
      tr(routing.labels[choice]) +
      (label === tr(routing.labels[choice]) ? '' : ' · ' + label) +
      tr('。Codex 会') +
      nextAction(plan) +
      tr('。'),
  )
}
function writingModelSheet() {
  const id = data.project.writingModel
  let html =
    hint(tr('仅用于本项目的文字主笔和轻润色。其他分工仍用项目模型。选择立即保存，不发送提问。')) +
    pick(
      'pinWriting',
      'ArrowRightLeft',
      tr('跟随项目模型'),
      shortModel(projectModel()) || tr('未选择'),
      '',
      !id,
    )
  if (id && !catalog.models.some((m) => m.id === id))
    html += hint(tr('原选型号 ') + id + tr(' 目前不可用，已暂停使用此型号发起提问。'))
  for (const family of new Set(catalog.models.map((m) => m.family))) {
    const items = catalog.models
      .filter((m) => m.family === family)
      .sort((a, b) => Object.keys(levels).indexOf(a.effort) - Object.keys(levels).indexOf(b.effort))
    const name = items[0].name
    html +=
      title(name) +
      '<div class="pinLevels" role="group" aria-label="' +
      esc(name) +
      '">' +
      items
        .map(
          (m) =>
            '<button data-action="pinWriting" data-id="' +
            esc(m.id) +
            '" title="' +
            esc(m.id) +
            '" aria-pressed="' +
            (m.id === id) +
            '">' +
            esc(levels[m.effort] || m.effort || tr('默认')) +
            '</button>',
        )
        .join('') +
      '</div>'
  }
  openModal('writingModel', tr('写作专用型号'), html, btn('dismiss', tr('完成'), '', 'primary'))
}
async function pinWriting(id) {
  if (formMode !== 'writingModel' || approving) return
  const epoch = modalEpoch
  const buttons = Array.from($('sheetBody').querySelectorAll('[data-action=pinWriting]'))
  buttons.forEach((el) => (el.disabled = true))
  try {
    await prefs({ writingModel: id })
    if (epoch !== modalEpoch) return
    $('sheet').close()
    toast(id ? tr('写作时使用 ') + shortModel(id) : tr('写作跟随项目模型'))
  } finally {
    buttons.forEach((el) => (el.disabled = false))
  }
}
function roleMenu(refresh = false) {
  if (!routing) return
  if (!refresh) roleScope = approving || manualRole || $('text').value.trim() ? 'turn' : 'project'
  const once = roleScope === 'turn'
  const choice = (once && manualRole) || data.project.role
  const plan = rolePlan($('text').value, 'peer')
  const pick = plan.role !== 'peer' || plan.boundary
  const icons = {
    peer: 'Sparkles',
    writer: 'SquarePen',
    editor: 'Pencil',
    explain: 'BookOpen',
    review: 'SearchCheck',
    challenge: 'GitFork',
    independent: 'Layers',
    general: 'MessagesSquare',
  }
  let content = approving
    ? menuTitle(tr('仅调整这次提问'))
    : '<div class="levelRow" role="group" aria-label="' +
      tr('分工生效范围') +
      '">' +
      menuOption('roleScope', tr('仅本轮'), '', 'turn', once) +
      menuOption('roleScope', tr('此项目'), '', 'project', !once) +
      '</div>'
  for (const [id, label] of Object.entries(routing.labels)) {
    if (id === 'writer' || id === 'review') content += menuDivider
    const detail = id === 'peer' && pick ? tr('本轮 · ') + roleName(plan) : tr(routing.help[id])
    content += menuOption('setRole', tr(label), icons[id], id, id === choice, '', detail)
  }
  showMenu('roleMenu', $('roleButton'), content, refresh)
  const sel = refresh
    ? '[data-action=roleScope][aria-checked=true]'
    : '[data-action=setRole][aria-checked=true]'
  if (menuMode === 'roleMenu') $('popup').querySelector(sel)?.focus()
}
async function setRole(value) {
  if (approving || roleScope === 'turn') {
    manualRole = value
  } else {
    const current = room
    await prefs({ role: value })
    if (room !== current) return
    manualRole = ''
  }
  drawModel()
  compose()
  saveSoon()
}
