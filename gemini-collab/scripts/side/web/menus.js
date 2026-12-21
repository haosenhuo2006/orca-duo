/* Project controls and host-style menus shared by the native tab and desktop. */
'use strict'
let menuMode = '',
  menuSource = null,
  menuRoom = '',
  computeInfo = null,
  tipTimer = 0
const computeLabel = { colab: 'Colab 优先', local: '本地优先', ask: '每次询问' }
const menuDivider = '<hr>'
const menuTitle = (text) => '<div class="menuTitle">' + esc(text) + '</div>'
function menuOption(action, label, icon = '', id = '', chosen = false, suffix = '', detail = '') {
  return (
    '<button role="' +
    (chosen !== null ? 'menuitemradio' : 'menuitem') +
    '" ' +
    (chosen !== null ? 'aria-checked="' + !!chosen + '"' : '') +
    ' data-action="' +
    action +
    '" data-id="' +
    esc(id) +
    '">' +
    (icon ? ico(icon) : '') +
    '<span class="grow"><span class="clip">' +
    esc(label) +
    '</span>' +
    (detail ? '<small>' + esc(detail) + '</small>' : '') +
    '</span>' +
    (suffix ? '<span class="key">' + esc(suffix) + '</span>' : '') +
    (chosen ? ico('Check') : '') +
    '</button>'
  )
}
function actionItem(action, label, icon, suffix = '') {
  return menuOption(action, label, icon, '', null, suffix)
}
function closeMenu(restore = false) {
  if (!menuMode) return
  const old = menuSource
  $('popup').hidden = true
  menuSource?.setAttribute('aria-expanded', 'false')
  menuMode = ''
  menuSource = null
  menuRoom = ''
  if (restore) old?.focus({ preventScroll: true })
}
function hideTip() {
  clearTimeout(tipTimer)
  $('hintbox').hidden = true
}
function placeMenu() {
  if (!menuMode || !menuSource?.isConnected) {
    closeMenu()
    return
  }
  const el = $('popup'),
    box = menuSource.getBoundingClientRect()
  const up = box.top > innerHeight / 2
  el.style.maxHeight = Math.max(110, (up ? box.top : innerHeight - box.bottom) - 17) + 'px'
  const w = el.offsetWidth,
    h = el.offsetHeight
  const start = box.left + box.width / 2 < innerWidth / 2 ? box.left : box.right - w
  el.style.left = Math.max(8, Math.min(innerWidth - 8 - w, start)) + 'px'
  el.style.top = Math.max(5, up ? box.top - 6 - h : box.bottom + 6) + 'px'
  el.style.transformOrigin =
    (box.left < innerWidth / 2 ? 'left ' : 'right ') + (up ? 'bottom' : 'top')
}
function showMenu(mode, src, markup, refresh = false) {
  if (menuMode === mode && !refresh) {
    closeMenu(true)
    return
  }
  if (!src) return
  hideTip()
  $('toast').hidden = true
  const el = $('popup')
  if (!refresh) closeMenu()
  menuMode = mode
  menuSource = src
  menuRoom = room
  src.setAttribute('aria-expanded', 'true')
  el.className = mode
  el.innerHTML = markup
  el.hidden = false
  placeMenu()
  if (!refresh)
    (el.querySelector('[aria-checked=true]') || el.querySelector('button'))?.focus({
      preventScroll: true,
    })
}
function modelMenu(refresh = false) {
  const m = catalog.models.find((x) => x.id === selectedModel())
  const families = new Map(catalog.models.map((x) => [x.family, x.name]))
  const choices = catalog.models
    .filter((x) => x.family === m?.family)
    .sort((a, b) => Object.keys(levels).indexOf(a.effort) - Object.keys(levels).indexOf(b.effort))
  const opts = [...families]
    .map(([k, v]) => menuOption('setFamily', v, '', k, k === m?.family))
    .join('')
  const bar =
    choices.length > 1
      ? menuDivider +
        menuTitle('推理强度') +
        '<div class="levelRow">' +
        choices
          .map((x) =>
            menuOption('setEffort', levels[x.effort] || x.effort, '', x.id, x.id === m.id),
          )
          .join('') +
        '</div>'
      : ''
  const busy = activeTurn()
  const caption =
    (busy?.state === 'running' ? '下一轮 · ' : '') +
    (approving ? '仅更改本轮草稿' : usesWritingModel() ? '此项目的写作专用型号' : '当前项目的模型')
  showMenu(
    'modelMenu',
    $('model'),
    menuTitle(caption) +
      (opts || menuTitle('暂无模型可选')) +
      bar +
      menuDivider +
      (approving
        ? ''
        : actionItem(
            'writingModel',
            '写作专用型号',
            'Pencil',
            data.project.writingModel ? '已指定' : '跟随项目',
          )) +
      actionItem(
        'modelInfo',
        '模型与版本',
        'Info',
        catalog.version?.match(/\d+\.\d+\.\d+/)?.[0] || '',
      ) +
      actionItem('refresh', '刷新列表', 'RefreshCw'),
    refresh,
  )
}
function moreMenu() {
  showMenu(
    'moreMenu',
    document.querySelector('[data-action=more]'),
    actionItem('project', '项目上下文', 'Folder') +
      actionItem('history', '主对话摘录', 'MessagesSquare') +
      actionItem('memory', '记忆与偏好', 'BrainCircuit') +
      actionItem('compute', '算力偏好', 'Cloud', computeLabel[computeInfo?.preference] || '') +
      menuDivider +
      actionItem('modelInfo', '模型与版本', 'SlidersHorizontal') +
      actionItem('settings', '协作设置', 'Settings2') +
      actionItem('help', '使用帮助', 'CircleHelp'),
  )
}
function materialMenu() {
  showMenu(
    'materialMenu',
    document.querySelector('footer [data-action=add]'),
    actionItem('history', '主对话摘录', 'MessagesSquare') +
      actionItem('files', '项目文件', 'FolderOpen') +
      (sourceInfo?.branch ? actionItem('changes', 'Git 修改', 'GitCompare') : '') +
      (sourceInfo?.docs?.length ? actionItem('docs', '项目说明', 'BookOpen') : '') +
      actionItem('brief', '项目摘要', 'NotebookPen') +
      actionItem('memory', '记忆与偏好', 'BrainCircuit') +
      menuDivider +
      actionItem('upload', '本机文件', 'Paperclip') +
      actionItem('paste', '粘贴文本', 'ClipboardPaste'),
  )
}
async function setFamily(id) {
  const m = catalog.models.find((x) => x.id === selectedModel())
  const list = catalog.models.filter((x) => x.family === id)
  const next =
    list.find((x) => x.effort === m?.effort) || list.find((x) => x.effort === 'medium') || list[0]
  if (next && next.id !== selectedModel()) await chooseModel(next.id, true)
  if (menuMode === 'modelMenu') {
    modelMenu(true)
    $('popup').querySelector('[aria-checked=true]')?.focus({ preventScroll: true })
  }
}
async function readCompute(op = 'compute', args = {}) {
  const rid = room
  const value = await api(op, args)
  if (room !== rid) return
  computeInfo = value
  $('compute').innerHTML =
    ico(
      value.preference === 'local'
        ? 'Monitor'
        : value.preference === 'ask'
          ? 'CircleHelp'
          : 'Cloud',
    ) + esc(computeLabel[value.preference] || '算力')
  return value
}
async function computeSheet(op = 'compute', preference = '') {
  const epoch = openModal(
    'compute',
    '项目算力',
    hint(op === 'compute_refresh' ? '正在查询 Google Colab…' : '正在读取本地偏好…'),
  )
  try {
    const value = await readCompute(op, preference ? { preference } : {})
    if (epoch !== modalEpoch || !value) return
    const v = value.usage
    const detail = {
      colab: '训练、长实验和批量推理优先使用云端 GPU',
      local: '优先在这台 Mac 运行，按需使用云端',
      ask: '每次启动重任务前由你决定',
    }
    $('sheetBody').innerHTML =
      title(data.project.name) +
      Object.entries(computeLabel)
        .map(([id, label]) =>
          pick(
            'setCompute',
            id === 'colab' ? 'Cloud' : id === 'local' ? 'Monitor' : 'CircleHelp',
            label,
            detail[id],
            id,
            id === value.preference,
          ),
        )
        .join('') +
      '<div class="ruler"></div>' +
      title('Google Colab') +
      (v
        ? '<div class="usage"><div><b>' +
          esc(v.balance) +
          '</b><small>剩余计算单元</small></div><div><b>' +
          esc(v.active) +
          '</b><small>运行实例</small></div><div><b>' +
          esc(v.rate) +
          '</b><small>单元 / 小时</small></div></div>' +
          hint('上次查询于 ' + time(v.checked, true))
        : '') +
      (!value.available
        ? hint('未检测到 Colab CLI。')
        : btn('computeRefresh', '刷新状态', 'RefreshCw', 'outline')) +
      hint(
        '偏好供 Codex 安排项目计算。切换或刷新不会启动实例、上传项目或改变聊天模型。调试和小测试可留在本机。',
      )
    $('sheetFooter').innerHTML = btn('dismiss', '完成', '', 'primary')
  } catch (e) {
    if (epoch !== modalEpoch) return
    showError(epoch, e)
    $('sheetFooter').innerHTML = btn('compute', '返回', '', 'outline')
  }
}
document.addEventListener(
  'pointerdown',
  (e) => {
    hideTip()
    if (menuMode && !$('popup').contains(e.target) && !menuSource?.contains(e.target)) closeMenu()
  },
  true,
)
document.addEventListener('pointerover', (e) => {
  const el = e.target.closest('button[title],button[data-tip]')
  if (!el || el.contains(e.relatedTarget)) return
  hideTip()
  if (el.title) {
    el.dataset.tip = el.title
    el.setAttribute('aria-label', el.title)
    el.removeAttribute('title')
  }
  if (!el.dataset.tip || $('sheet').open || menuMode || el.disabled) return
  tipTimer = setTimeout(() => {
    if (!el.isConnected || !el.matches(':hover') || $('sheet').open || menuMode) return
    const tip = $('hintbox'),
      r = el.getBoundingClientRect()
    tip.textContent = el.dataset.tip
    tip.hidden = false
    tip.style.left =
      Math.max(
        6,
        Math.min(innerWidth - 6 - tip.offsetWidth, r.left + r.width * 0.5 - tip.offsetWidth * 0.5),
      ) + 'px'
    tip.style.top =
      (r.top > tip.offsetHeight + 12 ? r.top - tip.offsetHeight - 6 : r.bottom + 6) + 'px'
  }, 520)
})
document.addEventListener('pointerout', (e) => {
  const el = e.target.closest('button')
  if (el && !el.contains(e.relatedTarget)) hideTip()
})
document.addEventListener('scroll', hideTip, true)
window.addEventListener('blur', hideTip)
window.addEventListener('resize', placeMenu)
document.addEventListener(
  'keydown',
  (e) => {
    if (!menuMode || e.isComposing) return
    if (e.key === 'Escape' || e.key === 'Tab') {
      closeMenu(e.key === 'Escape')
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        e.preventDefault()
      }
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const items = [...$('popup').querySelectorAll('button:not(:disabled)')]
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1
    const index =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : (items.indexOf(document.activeElement) + items.length + step) % items.length
    items[index]?.focus()
  },
  true,
)
