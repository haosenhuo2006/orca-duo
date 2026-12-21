'use strict'
const $ = (id) => document.getElementById(id)
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const ico = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' +
  (icons[k] || icons.Info) +
  '</svg>'
const btn = (action, text, i = '', cls = '', title = '', id = '') =>
  '<button data-action="' +
  action +
  '" data-id="' +
  esc(id) +
  '" class="' +
  cls +
  '" title="' +
  esc(title || text) +
  '">' +
  (i ? ico(i) : '') +
  esc(text) +
  '</button>'
const pick = (action, i, title, desc = '', id = '', selected = false) =>
  '<button data-action="' +
  action +
  '" data-id="' +
  esc(id) +
  '" class="pick ' +
  (selected ? 'selected' : '') +
  '">' +
  ico(i) +
  '<span class="grow"><strong>' +
  esc(title) +
  '</strong>' +
  (desc ? '<small>' + esc(desc) + '</small>' : '') +
  '</span>' +
  ico(selected ? 'Check' : 'ChevronRight') +
  '</button>'
const tag = (txt, type = 'neutral') => '<span class="tag ' + type + '">' + esc(txt) + '</span>'
const title = (s) => '<div class="section">' + esc(s) + '</div>'
const hint = (s) => '<p class="hint">' + esc(s) + '</p>'
const raw = (s) => '<pre class="raw">' + esc(s) + '</pre>'
const logo = (actor) =>
  '<div class="avatar">' +
  (actor === 'user'
    ? ico('UserRound')
    : '<img alt="" class="' +
      actor +
      '" src="' +
      (actor === 'codex' ? 'codex.svg' : 'gemini.png') +
      '">') +
  '</div>'
const nowId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) =>
    x.toString(16).padStart(2, '0'),
  ).join('')
function time(t, full = false) {
  const d = new Date(t * 1000)
  const opts =
    full || d.toDateString() !== new Date().toDateString()
      ? { month: 'numeric', day: 'numeric' }
      : {}
  return d.toLocaleString('zh-CN', { ...opts, hour: '2-digit', minute: '2-digit', hour12: false })
}
const levels = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  xhigh: 'XHigh',
  max: 'Max',
  none: 'None',
  '': '默认',
}
const active = (s) => ['pending', 'running', 'stopping'].includes(s)
const shortModel = (m) =>
  catalog.models.find((x) => x.id === m)?.label?.replace(/^Gemini /, '') || m
const keyScope = new URL(location.href).searchParams.get('view')
const cacheKey = 'duo.window.' + keyScope
let session = null,
  room = '',
  desktop = false,
  follow = true,
  stopped = false
let data = null,
  catalog = { models: [] },
  version = '',
  count = 35,
  sourceInfo = null,
  history = [],
  dir = '',
  storeKey = '',
  catalogKey = '',
  inFlight = false,
  waiting = false,
  offset = 0,
  pressing = false,
  formMode = '',
  modalEpoch = 0
let previewProof = '',
  files = [],
  approving = '',
  approvalModel = '',
  manualRole = '',
  manualDepth = null,
  editDraft = null,
  drafts = new Map(),
  requested = '',
  timer = 0,
  search = '',
  scrollNow = false
let hideContext = false,
  offlineFailures = 0,
  frameResize = 0
let small = matchMedia('(max-width:780px)')
document.querySelectorAll('[data-i]').forEach((x) => (x.outerHTML = ico(x.dataset.i)))
function toast(s) {
  if ($('sheet').open) {
    $('sheet').appendChild($('toast'))
  } else if ($('toast').parentNode !== document.body) document.body.appendChild($('toast'))
  $('toast').textContent = s
  $('toast').hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => ($('toast').hidden = true), 3400)
}
function disconnected(msg) {
  stopped = true
  $('shell').hidden = true
  $('startup').hidden = false
  $('startup').innerHTML =
    '<img src="duo.svg"><strong>重新连接 Gemini 协作</strong><span>' +
    esc(msg) +
    '</span>' +
    hint('在主对话里说「打开本项目的 Gemini 面板」。桌面版可用 ⌘ R 重新连接。')
  if ($('sheet').open) $('sheet').close()
}
async function post(route, credential, q) {
  const res = await fetch(route, {
    method: 'POST',
    cache: 'no-store',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/json', 'X-Duo-Key': credential },
    body: JSON.stringify(q),
  })
  const packet = await res.json()
  if (res.status === 403 && route === '/api' && packet.error?.includes('已过期'))
    throw Object.assign(Error(packet.error), { expired: true })
  if (!res.ok) throw Error(packet.error || '操作未完成。')
  return packet.data
}
async function api(op, args = {}) {
  if (hostApp) return hostApp.api(op, args)
  try {
    return await post('/api', session.key, { op, room, ...args })
  } catch (e) {
    if (e.expired) disconnected(e.message)
    throw e
  }
}
function fail(e) {
  toast(e.message || String(e))
}
window.addEventListener('unhandledrejection', (e) => fail(e.reason))
window.addEventListener('error', (e) => {
  if (e.message) toast(e.message)
})
function rich(text) {
  const formulas = []
  const token = 'DUOMATH' + nowId().toUpperCase()
  const prepared = text.replace(
    /```[\s\S]*?```|`[^`\n]+`|\\\[([\s\S]*?)\\\]|\\\(([\s\S]*?)\\\)|\$\$([\s\S]*?)\$\$|\$([^\s$][^$\n]*?)\$/g,
    (m, a, b, c, d) => {
      if (m.startsWith('`') || formulas.length >= 200) return m
      const display = a !== undefined || c !== undefined
      const src = a ?? b ?? c ?? d
      if (!src || src.length > 4000) return m
      formulas.push([src, display])
      return ' ' + token + (formulas.length - 1) + 'END '
    },
  )
  try {
    const box = document.createElement('div')
    const rendered = marked.parse(prepared, { breaks: true, gfm: true })
    box.appendChild(
      DOMPurify.sanitize(rendered, {
        RETURN_DOM_FRAGMENT: true,
        ALLOWED_TAGS: [
          'p',
          'br',
          'hr',
          'ul',
          'ol',
          'li',
          'em',
          'strong',
          'del',
          'pre',
          'code',
          'blockquote',
          'h1',
          'h2',
          'h3',
          'h4',
          'h5',
          'h6',
          'table',
          'thead',
          'tbody',
          'tr',
          'td',
          'th',
          'sup',
          'sub',
          'b',
          'i',
          's',
          'u',
        ],
        ALLOWED_ATTR: [],
        ALLOW_DATA_ATTR: false,
        ALLOW_ARIA_ATTR: false,
      }),
    )
    if (formulas.length) {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
      const nodes = []
      while (walker.nextNode())
        if (walker.currentNode.nodeValue.includes(token)) nodes.push(walker.currentNode)
      for (const n of nodes) {
        const parts = n.nodeValue.split(new RegExp(token + '(\\d+)END', 'g'))
        const frag = document.createDocumentFragment()
        parts.forEach((v, i) => {
          if (i % 2 === 0) frag.append(v)
          else {
            const [formula, displayMode] = formulas[Number(v)]
            const span = document.createElement('span')
            try {
              katex.render(formula, span, {
                displayMode,
                output: 'html',
                throwOnError: true,
                trust: false,
                maxExpand: 250,
                maxSize: 25,
                strict: 'ignore',
              })
            } catch {
              span.textContent = formula
            }
            frag.append(span)
          }
        })
        n.replaceWith(frag)
      }
    }
    return box.innerHTML
  } catch {
    return esc(text).replaceAll('\n', '<br>')
  }
}
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const a = document.createElement('textarea')
    ;($('sheet').open ? $('sheet') : document.body).append(a)
    a.value = text
    a.select()
    const ok = document.execCommand('copy')
    a.remove()
    if (!ok) throw Error('复制失败，请选中文字手动复制。')
  }
}
async function boot() {
  if (hostApp) {
    session = await hostApp.boot()
    document.body.classList.add('native')
  } else {
    const ticket = location.hash.slice(1)
    historyReplace()
    if (ticket) {
      session = await post('/session', ticket, {})
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(session))
      } catch {}
    } else session = JSON.parse(sessionStorage.getItem(cacheKey) || 'null')
    if (!session) throw Error('当前标签没有有效的本机连接。')
  }
  desktop = session.desktop
  room = session.room
  document.body.classList.add(desktop ? 'desktop' : 'embedded')
  if (small.matches) document.body.classList.add('navClosed')
  window.addEventListener('resize', size)
  size()
  await sync(true)
  $('startup').hidden = true
  $('shell').hidden = false
  bindQuoteDrop()
  hostApp?.observe(sync)
  jump()
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync()
  })
  window.addEventListener('focus', () => sync())
  small.addEventListener('change', () => {
    document.body.classList.toggle('navClosed', small.matches)
    size()
  })
  async function tick() {
    if (stopped) return
    if (!document.hidden) {
      try {
        await sync()
        offlineFailures = 0
      } catch (e) {
        offlineFailures++
        $('warn').hidden = false
        $('warn').textContent = '连接暂时中断，正在重连。不会自动重发提问。'
      }
    }
    setTimeout(
      tick,
      offlineFailures
        ? Math.min(24000, 1500 * Math.pow(2, Math.min(5, offlineFailures)))
        : activeTurn()
          ? hostApp
            ? 820
            : 390
          : 1800,
    )
  }
  setTimeout(tick, activeTurn() ? 450 : 1600)
}
function historyReplace() {
  window.history.replaceState(null, '', location.pathname + location.search)
}
function size() {
  const wide = desktop && innerWidth >= (document.body.classList.contains('navClosed') ? 900 : 1070)
  document.body.classList.toggle('wide', wide && !hideContext)
  $('projectButton').title = wide
    ? hideContext
      ? '展开项目上下文'
      : '收起项目上下文'
    : '项目上下文'
  $('projectButton').setAttribute('aria-pressed', String(!!(wide && !hideContext)))
  if (!frameResize)
    frameResize = requestAnimationFrame(() => {
      frameResize = 0
      resizeInput()
    })
}
function activeTurn() {
  return data?.posts.find((x) => active(x.state))
}
function jump(smooth = false) {
  requestAnimationFrame(() => {
    $('feed').scrollTo({
      top: $('feed').scrollHeight,
      behavior:
        smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'instant',
    })
    $('down').hidden = true
  })
}
function atEnd() {
  return $('feed').scrollHeight - $('feed').scrollTop - $('feed').clientHeight < 65
}
function usesWritingModel() {
  if (!data?.project.writingModel || !routing || approving) return false
  const plan = rolePlan($('text').value, manualRole || data.project.role)
  return !plan.boundary && routing.writing.includes(plan.role)
}
function projectModel() {
  return data?.project.slug || catalog.default || ''
}
function selectedModel() {
  if (approving && approvalModel) return approvalModel
  return usesWritingModel() ? data.project.writingModel : projectModel()
}
function modelScope() {
  return approving ? '仅本轮' : usesWritingModel() ? '写作专用' : '此项目'
}
function depth() {
  return (manualRole || data.project.role) === 'independent'
    ? 0
    : (manualDepth ?? data.project.depth)
}
function option(key, label) {
  return '<option value="' + esc(key) + '">' + esc(label) + '</option>'
}
function drawModelButton() {
  const id = selectedModel(),
    m = catalog.models.find((x) => x.id === id)
  const name = m?.name?.replace(/^Gemini(?: 4)?\s+/, '') || (!id ? '选择模型' : '型号不可用')
  const strength = m?.effort ? levels[m.effort] || m.effort : ''
  $('model').innerHTML =
    '<img src="gemini.png" alt=""><span class="clip">' +
    esc(name) +
    '</span>' +
    (strength ? '<span class="modelLevel">' + esc(strength) + '</span>' : '') +
    ico('ChevronDown')
  $('model').dataset.selection = modelScope() + '/' + id
  $('model').title = modelScope() + ' · Gemini 模型与推理强度 · ' + (id || '请选择')
  $('model').setAttribute('aria-label', $('model').title)
}
function drawModel() {
  drawModelButton()
  showRole()
  const confirm = data.project.confirm
  $('confirm').classList.toggle('on', !!confirm)
  $('confirm').innerHTML =
    ico(confirm ? 'ShieldCheck' : 'ArrowUpRight') + (confirm ? '发送前确认' : '直接发送')
  $('confirm').setAttribute('aria-pressed', String(!!confirm))
  $('confirm').title =
    'Codex 分工时' + (confirm ? '由你确认后发送' : '按你的要求直接发给 Gemini') + '，点按切换'
  $('bound').innerHTML = '<span class="dot ' + (catalog.auth === 'ok' ? '' : 'off') + '"></span>'
  $('bound').title =
    (hostApp ? 'Codex 插件已连接' : desktop ? '本机桌面' : 'Codex 兼容页签') +
    ' · ' +
    (catalog.auth === 'ok'
      ? 'Antigravity 已登录'
      : catalog.auth === 'login'
        ? '等待登录'
        : '检查连接')
  $('depth').innerHTML = ico('History') + (depth() ? '近 ' + depth() + ' 轮' : '无历史')
  $('depth').disabled = (manualRole || data.project.role) === 'independent'
  $('depth').title = '只引用本窗口中的协作记录，不含主对话与旧附件'
  $('projectLabel').innerHTML =
    ico('Folder') + '<span class="clip">' + esc(data.project.name) + '</span>'
  $('projectLabel').title = data.project.root
  $('threadLabel').innerHTML =
    '<span class="clip">' + esc(data.room.title) + '</span>' + ico('ChevronDown')
  $('threadLabel').title =
    data.room.title + ' · ' + (desktop ? '选择本项目的 Codex 对话' : '查看当前主对话的可选材料')
  $('return').hidden = !desktop || !data.room.thread
}
function drawWarning() {
  const msg =
    catalog.error ||
    (catalog.models.length && !catalog.models.some((x) => x.id === selectedModel())
      ? '已选型号当前不可用。请重新选择，不会自动替换。'
      : '')
  $('warn').hidden = !msg
  $('warn').innerHTML = esc(msg) + (msg ? btn('refresh', '刷新', 'RefreshCw', 'quiet') : '')
}
function drawNav() {
  if (!desktop) return
  $('follow').classList.toggle('on', follow)
  $('follow').setAttribute('aria-pressed', String(follow))
  const term = $('filter').value.trim().toLowerCase()
  const projects = data.projects.filter((x) => x.name.toLowerCase().includes(term))
  projects.sort((a, b) => Number(b.id === data.project.id) - Number(a.id === data.project.id))
  $('count').textContent = projects.length
  $('projects').innerHTML =
    projects
      .map(
        (p) =>
          '<button class="' +
          (p.id === data.project.id ? 'selected' : '') +
          '" data-action="switch" data-id="' +
          esc(p.id) +
          '" title="' +
          esc(p.root) +
          '">' +
          ico(p.id === data.project.id ? 'FolderOpen' : 'Folder') +
          '<span class="clip">' +
          esc(p.name) +
          '</span>' +
          (p.busy ? '<span class="busy"></span>' : '') +
          '</button>',
      )
      .join('') || hint('没有匹配的项目。')
  const n = data.projects.filter((x) => x.origin === 'codex').length
  $('synced').textContent =
    n + ' 个 Codex 项目 · ' + (data.synced ? time(Number(data.synced), true) + ' 同步' : '本机目录')
}
function contextHTML(full = false) {
  const r = data.room,
    p = data.project,
    info = sourceInfo
  const count = info?.changes?.length
  return (
    (full
      ? ''
      : '<div class="row"><h3 class="grow">项目上下文</h3>' +
        btn('project', '', 'Maximize2', 'icon', '项目详情') +
        '</div>') +
    title('主对话') +
    '<div class="pin"><div class="row"><img class="codex" src="codex.svg" alt=""> <strong class="clip">' +
    esc(r.thread ? 'Codex' : '项目讨论') +
    '</strong><div class="grow"></div>' +
    tag(r.thread ? '已关联' : '未绑定', r.thread ? '' : 'neutral') +
    '</div><div class="mono">' +
    esc([r.lead, r.effort].filter(Boolean).join(' · ') || '在 Codex 中打开项目以关联对话') +
    '</div></div>' +
    title('本机项目') +
    '<div class="wrap"><b>' +
    esc(p.name) +
    '</b></div><div class="mono wrap">' +
    esc(full ? p.root : p.root.split('/').at(-1)) +
    '</div>' +
    (info?.branch
      ? '<div class="row meta" style="margin-left:0">' +
        ico('GitBranch') +
        esc(info.branch) +
        '</div>'
      : '') +
    (info?.available === false ? hint('本机目录暂时不可用。') : '') +
    pick('memory', 'BrainCircuit', '记忆与偏好', memoryTitle(p)) +
    title('选择发给 Gemini 的材料') +
    pick(
      'history',
      'MessagesSquare',
      'Codex 对话摘录',
      r.thread ? '只读取你选定对话的可见消息' : '先关联一条 Codex 对话',
    ) +
    pick('files', 'FolderOpen', '项目文件', '浏览目录，选择文本片段') +
    (info?.docs?.length ? pick('docs', 'BookOpen', '项目说明与约定', info.docs.join(' · ')) : '') +
    (info?.branch
      ? pick(
          'changes',
          'GitCompare',
          'Git 修改',
          count ? '可预览 ' + count + ' 个文件' : '当前无可选差异',
        )
      : '') +
    pick(
      'brief',
      'NotebookPen',
      '项目摘要',
      p.brief ? p.brief.slice(0, 58) : '保存常用背景，按需附加',
    ) +
    (full ? pick('upload', 'Paperclip', '从本机添加文本', 'UTF-8，每个文件上限 250 KB') : '') +
    '<div class="info">' +
    ico('LockKeyhole') +
    hint('提问会附上所选材料、指定的协作历史和已开启的记忆。点眼睛可预览全文。') +
    '</div>'
  )
}
async function info() {
  const key = room
  const val = await api('project')
  if (room !== key) return
  sourceInfo = val
  $('context').innerHTML = contextHTML()
  if (formMode === 'project' && $('sheet').open) $('sheetBody').innerHTML = contextHTML(true)
}
async function sync(force = false) {
  if (inFlight || stopped) {
    if (force) waiting = true
    return
  }
  inFlight = true
  const key = room,
    requestedAside = asideMode
  try {
    const previous =
      !force && data?.room.id === room
        ? Object.fromEntries(data.posts.map((x) => [x.id, x.rev]))
        : {}
    const previousQuotes = quoteState
    const s = await api('state', {
      quoteRev: previousQuotes.revision,
      progressUI: true,
      aside: requestedAside,
      webQuoteReady: (!hostApp && !desktop && !document.hidden && !$('shell').hidden) || undefined,
      known: force ? '' : version,
      count,
      catalogKey,
      previous,
      routing: !routing,
    })
    if (room !== key || requestedAside !== asideMode) {
      waiting = true
      return
    }
    if (!routing && s.routing) setupRouting(s.routing)
    if (!routing) throw Error('面板版本已更新，请重新打开。')
    if (!s.same && s.order) {
      const all = new Map((data?.room.id === room ? data.posts : []).map((x) => [x.id, x]))
      for (const row of s.posts) all.set(row.id, row)
      s.posts = s.order.map((id) => all.get(id)).filter(Boolean)
    }
    if (room !== key) return
    const quoteChanged = !quoteBusy && acceptQuotes(s.quotes, previousQuotes)
    delete s.quotes
    const fresh = !!s.catalog
    if (fresh) {
      catalog = s.catalog
      catalogKey = s.catalogKey || ''
    }
    if (!s.same) {
      const newly = !data || data.room.id !== s.room.id
      const wasBottom = atEnd()
      if (
        desktop &&
        follow &&
        s.focus &&
        s.focus !== room &&
        s.focus !== requested &&
        !menuMode &&
        !$('sheet').open &&
        !$('text').value.trim() &&
        !files.length &&
        !quoteState.items.length &&
        !quoteBusy &&
        !approving
      ) {
        requested = s.focus
        changeRoom(s.focus, true)
        return
      }
      if (approving && !s.posts.some((x) => x.id === approving && x.state === 'pending'))
        restoreDraft()
      const changedWork = !newly && data.progress?.stepRev !== s.progress?.stepRev
      if (changedWork && !asideMode && !approving) {
        if (hasWorkDraft() && draftProgress === null) draftProgress = data.progress?.stepRev || ''
        if (formMode === 'preview' && previewProof && $('sheet').open) {
          $('sheetFooter').innerHTML = btn('dismiss', '核对当前步骤', '', 'primary')
          toast('协作步骤已变化，请重新预览')
        }
      }
      if (!s.progress?.current || newly) stepOnly = false
      data = s
      if (
        !newly &&
        formMode === 'progress' &&
        $('sheet').open &&
        workSignature(workPage) !== workSignature(s.progress)
      )
        progressSheet(true)
      version = s.version
      if (newly) {
        sourceInfo = null
        computeInfo = null
        $('compute').hidden = false
        info().catch(() => {})
        readCompute().catch(() => {
          if (room === key) $('compute').hidden = true
        })
        await loadDraft()
        if (room !== key) return
      }
      $('context').innerHTML = contextHTML()
      drawNav()
      drawMessages(newly || wasBottom || scrollNow)
      scrollNow = false
    }
    if (!s.same || fresh || quoteChanged) {
      drawModel()
      compose()
      if (fresh && menuMode === 'modelMenu') modelMenu(true)
    }
    if (
      desktop &&
      follow &&
      data?.focus &&
      data.focus !== room &&
      requested !== data.focus &&
      !menuMode &&
      !$('sheet').open &&
      !$('text').value.trim() &&
      !files.length &&
      !quoteState.items.length &&
      !quoteBusy &&
      !approving
    ) {
      requested = data.focus
      changeRoom(data.focus, true)
    }
    drawWarning()
  } finally {
    inFlight = false
    if (waiting || room !== key) {
      waiting = false
      sync(true).catch(fail)
    }
  }
}
async function prefs(q) {
  const key = room
  const p = await api('prefs', { prefs: q })
  if (key !== room) return
  data.project = p
  drawModel()
  compose()
  await sync(true)
}
function changeRoom(id, fromFollow = false) {
  if (!id) return
  closeMenu()
  if (!fromFollow) {
    follow = false
    requested = ''
  }
  if (id === room) {
    drawNav()
    return
  }
  const old = approving ? editDraft : draftObject()
  if (draftState) {
    const state = draftState,
      key = draftKey()
    const entry = {
      data: old || { text: '', files: [] },
      token: state.token,
      rev: state.rev,
      unsaved: state.dirty || state.conflict,
    }
    drafts.set(key, entry)
    flushDraft().finally(() => {
      if (drafts.get(key) === entry) {
        entry.rev = state.rev
        entry.unsaved = state.dirty || state.conflict
        if (!entry.unsaved) drafts.delete(key)
      }
    })
  }
  draftState = null
  asideMode = false
  stepOnly = false
  workPage = null
  $('workBar').hidden = true
  quoteState = blankQuotes()
  drawQuotes()
  room = id
  version = ''
  count = 35
  if ($('sheet').open) $('sheet').close()
  approving = ''
  approvalModel = ''
  manualDepth = null
  manualRole = ''
  editDraft = null
  loadLocal(null)
  draftBadge()
  search = ''
  $('search').value = ''
  $('searchbar').hidden = true
  $('messages').innerHTML = hint('正在读取项目…')
  $('context').innerHTML = ''
  $('send').disabled = true
  sourceInfo = null
  sync(true).catch(fail)
}
function heading(actor, t, label = '', subtitle = '') {
  return (
    '<div class="row posthead">' +
    logo(actor) +
    '<strong>' +
    { user: '你', codex: 'Codex', gemini: 'Gemini' }[actor] +
    '</strong>' +
    label +
    '<span class="muted clip">' +
    esc(subtitle) +
    '</span><span class="grow"></span><span class="time">' +
    time(t) +
    '</span></div>'
  )
}
function renderPost(t) {
  const actor = t.agent
  if (t.kind === 'note')
    return (
      '<article class="post">' +
      heading(
        'codex',
        t.created,
        t.ref ? '<span class="resolved">' + ico('Check') + '已核验</span>' : tag('进展', 'done'),
      ) +
      '<div class="postbody rich">' +
      rich(t.body) +
      '</div><div class="toolbar">' +
      btn('copy-body', '', 'Copy', 'icon', '复制 Codex 消息', t.id) +
      btn('quote-body', '', 'TextQuote', 'icon', '附加到 Gemini 问题', t.id) +
      (t.ref ? btn('memoryCapture', '', 'NotebookPen', 'icon', '记到本项目', t.id) : '') +
      '</div></article>'
    )
  const requested = t.state === 'pending'
  const attached = t.attachments
    .map((f) => '<span>' + ico('Paperclip') + esc(f.name) + '</span>')
    .join('')
  const m = shortModel(t.actual || t.model)
  const duration =
    t.finished && t.started ? Math.max(0, Math.round(t.finished - t.started)) + ' 秒' : ''
  const sendTo = actor === 'codex' ? (t.subject === '已由用户确认' ? '已确认' : '') : '手动提问'
  let html =
    '<article class="post question ' +
    (actor === 'user' ? 'mine' : '') +
    '">' +
    (actor === 'user' ? '' : heading(actor, t.created, '', sendTo || '发给 Gemini')) +
    '<div class="postbody">' +
    esc(t.body) +
    '</div>' +
    (attached ? '<div class="meta">' + attached + '</div>' : '') +
    '<div class="toolbar">' +
    btn('material', '', 'Eye', 'icon', '查看问题、上下文和材料', t.id) +
    btn('copy-body', '', 'Copy', 'icon', '复制问题', t.id) +
    (active(t.state) ? '' : btn('reuse', '', 'SquarePen', 'icon', '使用本轮材料重新起草', t.id)) +
    '</div></article>'
  if (!t.started && t.state === 'cancelled')
    return html + '<div class="hint">草稿已取消，没有发送给 Gemini。</div>'
  if (requested)
    return (
      html +
      '<div class="notice">' +
      esc(roleName(t)) +
      ' · 确认后才会发给 Google。可以调整分工、型号或材料。</div>'
    )
  html +=
    '<article class="post gem">' +
    heading(
      'gemini',
      t.finished || t.started || t.created,
      '',
      [t.role === 'peer' && !t.boundary ? '' : roleName(t), m, duration]
        .filter(Boolean)
        .join(' · '),
    )
  if (t.state === 'running' || t.state === 'stopping') {
    html += t.answer
      ? '<div class="postbody cursor">' + esc(t.answer) + '</div>'
      : '<div class="postbody row wait"><span class="live"></span>' +
        (t.state === 'running' ? '等待 Gemini 返回内容…' : '正在停止…') +
        '</div>'
  } else if (t.state === 'done') {
    html +=
      '<div class="postbody rich">' +
      rich(t.answer) +
      '</div><div class="toolbar">' +
      btn('copy', '', 'Copy', 'icon', '复制 Gemini 原文', t.id) +
      btn('quote', '', 'TextQuote', 'icon', '在下一问引用', t.id)
    if (t.usage?.total_tokens)
      html += btn(
        'material',
        metric(t.usage.total_tokens) + ' tokens',
        '',
        'usageButton',
        '查看本轮实际用量',
        t.id,
      )
    if (data.room.thread && (!t.reviewed || t.handoff))
      html += btn(
        'handoff',
        t.handoff ? '待核验' : '交给 Codex',
        'CornerDownRight',
        t.handoff ? 'relay sage' : 'relay',
        hostApp?.canDraft() ? '放入当前主对话的草稿' : '交回原对话核验',
        t.id,
      )
    html += '</div>'
  } else {
    html +=
      '<div class="postbody muted">' +
      esc(t.state === 'cancelled' ? '本次请求已取消。' : t.error || '未完成') +
      '</div>'
    if (t.answer)
      html +=
        '<details class="postbody"><summary>未完成的片段</summary>' + esc(t.answer) + '</details>'
  }
  return html + '</article>'
}
function drawMessages(toBottom = false) {
  const query = search.toLowerCase().trim()
  const posts = data.posts.filter(
    (t) =>
      (asideMode && !approving
        ? t.scope === 'aside'
        : t.scope !== 'aside' && (!stepOnly || t.scope === data.progress?.scope)) &&
      (!query ||
        [t.body, t.answer, t.model, ...t.attachments.map((x) => x.name)]
          .join('\n')
          .toLowerCase()
          .includes(query)),
  )
  $('matches').textContent = posts.length + ' 条'
  $('older').hidden = !data.more || count >= 500
  if (!posts.length) {
    $('messages').innerHTML = query
      ? hint('没有符合的协作记录。')
      : asideMode && !approving
        ? '<section class="empty"><h2>单独聊</h2><p>这里有单独的草稿和历史。提问不带入当前步骤和项目记忆。需要接回主对话时，点「交给 Codex」。</p></section>'
        : stepOnly || data.progress?.current
          ? '<section class="empty"><h2>' +
            esc(data.progress.current?.title) +
            '</h2><p>' +
            esc(data.progress.current?.criterion) +
            '</p></section>'
          : '<section class="empty"><div class="pair">' +
            logo('codex') +
            ico('ArrowRightLeft') +
            logo('gemini') +
            '</div><h2>' +
            (data.room.thread ? '让 Gemini 参与这次讨论' : '从这个项目开始') +
            '</h2><p>' +
            (data.room.thread
              ? '在主对话中说「请 Gemini 复核」，或在这里直接提问。'
              : '可以从项目中选择材料，或关联一条已有对话。') +
            '</p>' +
            (desktop && !data.room.thread
              ? pick('threads', 'MessagesSquare', '关联 Codex 对话')
              : pick('history', 'MessagesSquare', '引用主对话')) +
            pick('files', 'FolderOpen', '选择项目文件') +
            (sourceInfo?.branch ? pick('changes', 'GitCompare', '查看代码改动') : '') +
            '</section>'
  } else {
    const old = new Map(Array.from($('messages').children).map((x) => [x.dataset.key, x]))
    const seen = new Set(Array.from($('messages').children).map((x) => x.dataset.post))
    const nodes = posts.map((t, i) => {
      const marker =
        t.stepNumber && (!i || posts[i - 1].scope !== t.scope) ? '第 ' + t.stepNumber + ' 步' : ''
      const key = t.id + ':' + t.rev + '/' + marker
      let el = old.get(key)
      if (!el) {
        el = document.createElement('div')
        el.dataset.key = key
        el.dataset.post = t.id
        el.innerHTML =
          (marker ? '<div class="stepMarker">' + esc(marker) + '</div>' : '') + renderPost(t)
        if (!seen.has(t.id) && seen.size && !query) {
          el.className = 'arrive'
          el.onanimationend = () => el.classList.remove('arrive')
        }
        el.querySelectorAll('button[title]').forEach((b) => b.setAttribute('aria-label', b.title))
      }
      return el
    })
    const current = data.progress?.current
    if (!query && !asideMode && current && posts.at(-1).scope !== current.id) {
      const id = 'step/' + current.revision
      let line = old.get(id)
      if (!line) {
        line = document.createElement('div')
        line.dataset.key = id
        line.className = 'stepStart'
        line.innerHTML =
          '<div class="stepMarker">第 ' +
          current.number +
          ' 步 · ' +
          esc(current.title) +
          '</div><p>' +
          esc(current.criterion) +
          '</p>'
      }
      nodes.push(line)
    }
    if (
      $('messages').children.length !== nodes.length ||
      nodes.some((n, i) => n !== $('messages').children[i])
    )
      $('messages').replaceChildren(...nodes)
  }
  if (toBottom && !query) jump()
  else requestAnimationFrame(() => ($('down').hidden = atEnd()))
}
function resizeInput() {
  const a = $('text')
  a.style.height = 'auto'
  if (a.scrollHeight)
    a.style.height = Math.min(a.scrollHeight + 1, Math.max(80, innerHeight * 0.25), 190) + 'px'
}
function compose() {
  if (!data) return
  if (!hasWorkDraft() && !approving) draftProgress = null
  drawProgress()
  showRole()
  if ($('model').dataset.selection !== modelScope() + '/' + selectedModel()) {
    drawModelButton()
    drawWarning()
  }
  const t = activeTurn(),
    a = $('text')
  const busy = !!t && t.state !== 'pending'
  drawQuotes()
  $('chips').innerHTML = files
    .map(
      (x, i) =>
        '<div class="attachment"><button data-action="editfile" data-id="' +
        i +
        '">' +
        ico('Paperclip') +
        '<span class="clip">' +
        esc(x.name) +
        '</span></button>' +
        btn('removefile', '', 'X', '', '移除附加材料', i) +
        '</div>',
    )
    .join('')
  $('approval').hidden = !approving
  $('approval').textContent = approving ? '正在确认 Codex 的提问，更改只影响本轮草稿。' : ''
  $('status').hidden = !t && !data.otherBusy && !approvalWarning()
  if (busy) {
    $('status').innerHTML =
      '<span class="live"></span><span class="clip">本轮 ' +
      esc(shortModel(t.actual || t.model)) +
      ' · ' +
      (t.state === 'stopping' ? '停止中' : '生成中') +
      '</span>' +
      btn('stop', '停止', 'CircleStop', 'danger', '停止本轮调用', t.id)
  } else if (t) {
    $('status').innerHTML =
      tag('待确认', 'gold') +
      (approving
        ? btn('discard', '撤销编辑', 'X', 'quiet')
        : btn('approveEdit', '检查并编辑', 'SquarePen', 'outline', '编辑待确认问题', t.id)) +
      btn('stop', '取消请求', 'CircleStop', 'danger', '取消本次草稿', t.id)
  } else if (data.otherBusy) {
    $('status').innerHTML =
      '<span class="clip">' +
      (asideMode ? '协作中' : '单独聊中') +
      '有待处理的请求</span>' +
      btn('workToggle', asideMode ? '回到协作' : '查看单独聊', 'ArrowUpRight', 'quiet')
  } else if (approvalWarning()) {
    $('status').innerHTML =
      tag('待核对', '') +
      '<span class="clip">已标记给主对话</span>' +
      btn('handoff', '查看接回方式', 'ArrowUpRight', 'quiet', '', approvalWarning().id)
  } else $('status').innerHTML = ''
  $('send').disabled =
    pressing ||
    switchingScope ||
    !!data.otherBusy ||
    !!data.aside !== asideMode ||
    draftMismatch() ||
    quoteBusy ||
    (!approving && !!t) ||
    !a.value.trim() ||
    !catalog.models.some((x) => x.id === selectedModel()) ||
    data.room.id !== room
  $('send').title = approving ? '确认并发送 (⌘ ↵)' : '发送给 Gemini (↵)'
  $('send').innerHTML = ico(approving ? 'Check' : 'ArrowUp')
  $('preview').disabled =
    !a.value.trim() ||
    quoteBusy ||
    pressing ||
    switchingScope ||
    !!data.aside !== asideMode ||
    draftMismatch()
  $('text').readOnly = pressing || switchingScope
  $('preview').title =
    '预览提问、材料和记忆 · ' +
    memoryTitle(
      data.project,
      (asideMode && !approving) || (manualRole || data.project.role) === 'independent',
    )
  $('text').placeholder =
    t?.state === 'running'
      ? '可以先写下一个问题…'
      : asideMode && !approving
        ? '单独询问 Gemini…'
        : quoteState.items.length && !approving
          ? '就引用的内容询问 Gemini…'
          : '询问 Gemini…'
  $('footnote').textContent = busy
    ? '切换模型会在下一轮生效'
    : approving
      ? '确认后发给 Gemini · ⌘ ↵'
      : files.length
        ? '已选 ' + files.length + ' 份材料，可预览发送全文'
        : ''
  $('footnote').hidden = !$('footnote').textContent
  resizeInput()
}
function approvalWarning() {
  return data?.posts
    .slice()
    .reverse()
    .find((x) => x.handoff)
}
function draft() {
  const q = {
    body: $('text').value.trim(),
    attachments: [...quoteFiles(), ...files],
    quoteRev: approving || asideMode ? undefined : quoteState.revision,
    aside: !approving && asideMode,
    progressRev: data.progress?.stepRev || '',
    depth: depth(),
    role: manualRole || data.project.role,
    expectedRole: manualRole ? undefined : data.project.role,
    memoryRev: data.project.memory?.revision,
    expected: selectedModel(),
  }
  if (approving) {
    delete q.aside
    q.id = approving
    q.pendingId = approving
    q.model = selectedModel()
  }
  return q
}
function restoreDraft() {
  const d = editDraft
  approving = ''
  approvalModel = ''
  manualDepth = null
  manualRole = ''
  editDraft = null
  loadLocal(d)
  if (data) {
    if (asideMode) drawMessages(true)
    drawModel()
    compose()
  }
}
async function send() {
  if ($('send').disabled || pressing) return
  const originalRoom = room
  const q = draft(),
    original = $('text').value,
    wasApproval = !!approving
  if (formMode === 'preview' && previewProof) q.proof = previewProof
  q.id = approving || draftState?.token || nowId()
  pressing = true
  compose()
  try {
    if (!wasApproval) {
      await flushDraft()
      if (room !== originalRoom) return
      if (draftState && !draftState.conflict) q.draftRev = draftState.rev
    }
    try {
      await api(wasApproval ? 'approve' : 'ask', q)
    } catch (e) {
      if (room !== originalRoom) throw e
      const x = await api('show', { id: q.id }).catch(() => null)
      if (
        !x ||
        x.body !== q.body ||
        x.agent !== (wasApproval ? 'codex' : 'user') ||
        x.state === 'pending' ||
        x.state === 'cancelled'
      )
        throw e
    }
    if (originalRoom !== room) return
    if (approving) restoreDraft()
    else if (!wasApproval && original === $('text').value) {
      files = []
      if (quoteState.revision === q.quoteRev) quoteState = blankQuotes()
      $('text').value = ''
      manualDepth = null
      manualRole = ''
      sentDraft()
    }
    $('sheet').close()
    search = ''
    $('search').value = ''
    $('searchbar').hidden = true
    scrollNow = true
    await sync(true)
  } catch (e) {
    await sync(true)
    throw e
  } finally {
    pressing = false
    compose()
  }
}
async function reuse(id, isApproval = false) {
  const s = await api('material', { id })
  if (s.turn.room !== room) return
  if (isApproval) {
    if (s.turn.state !== 'pending') return toast('这条请求已处理。')
    if (!approving) {
      await flushDraft()
      editDraft = draftObject()
    }
    approving = id
    if (asideMode) drawMessages(true)
    approvalModel = s.turn.model
  } else if ($('text').value.trim() || files.length || approving) {
    return toast('请先处理当前草稿，再编辑上一条提问。')
  }
  $('text').value = s.turn.body
  files = s.attachments
  manualRole = s.turn.choice || s.turn.role
  manualDepth = s.turn.depth
  if (!isApproval) saveSoon()
  drawModel()
  compose()
  $('text').focus()
}
function openModal(form, label, content, footer = '', back = null) {
  closeMenu()
  hideTip()
  if (!$('sheet').open) $('sheet').showModal()
  formMode = form
  modalEpoch++
  $('toast').hidden = true
  $('sheetTitle').textContent = label
  $('back').hidden = !back
  $('back').onclick = back
  $('sheetBody').innerHTML = content
  $('sheetFooter').innerHTML = footer
  $('sheetBody').scrollTop = 0
  return modalEpoch
}
function showError(epoch, e) {
  if (epoch === modalEpoch) $('sheetBody').innerHTML = hint(e.message || '暂时不可用。')
}
function showPreview(x, sent) {
  previewProof = sent ? '' : x.proof
  const desc = sent ? x.turn : x
  const model = sent ? desc.actual || desc.model : x.model
  const pending = sent && !desc.started
  const header = sent ? (pending ? '草稿内容' : '本轮请求') : '发送前预览'
  let s = title('Gemini 型号') + raw(model)
  if (!sent && desc.modelSource === 'writing') s += hint('使用你为此项目选定的写作专用型号。')
  if (sent && desc.model !== model) s += hint('请求时选择的型号为 ' + desc.model)
  s += hint(
    [
      (desc.choice === 'peer' && desc.role !== 'peer' ? '自动 · ' : '') + roleName(desc),
      sent
        ? desc.actual
          ? '已收到 CLI 型号回执'
          : '选择的型号'
        : '带入 ' + x.history + ' 轮协作记录',
      x.attachments.length +
        ' 份材料' +
        (!sent && x.memoryCount ? ' · ' + x.memoryCount + ' 条共享记忆' : ''),
      x.prompt.length.toLocaleString() + ' 字',
    ].join(' · '),
  )
  if (desc.scope === 'aside') s += hint('单独聊 · 不带本步摘要或项目记忆，历史只来自单独聊。')
  else if (desc.stepNumber)
    s += hint(
      '第 ' +
        desc.stepNumber +
        ' 步' +
        (sent ? '' : desc.stepShared ? ' · 已附本步摘要' : ' · 未附本步摘要'),
    )
  s += hint('交给 Codex 后，会' + nextAction(desc) + '。')
  if (sent && desc.usage?.total_tokens) {
    const u = desc.usage
    s +=
      title('Antigravity 用量回执') +
      hint(
        [
          '总计 ' + metric(u.total_tokens) + ' tokens',
          u.input_tokens ? '输入 ' + metric(u.input_tokens) : '',
          u.output_tokens ? '输出 ' + metric(u.output_tokens) : '',
        ]
          .filter(Boolean)
          .join(' · '),
      ) +
      hint('包含 CLI 运行开销。这里显示返回的 token 数，实际额度消耗以账号记录为准。')
  } else
    s += tokenLine(
      x.estimate || approxTokens(x.prompt),
      x.saved || 0,
      x.historyEstimate,
      x.fileEstimate,
    )
  s += title(pending ? '未发送的草稿' : '传给 Antigravity 的完整提问') + raw(x.prompt)
  if (!sent) s += hint('Google 将收到上面的文本。Antigravity 还会加载本轮的只读分析配置。')
  openModal(
    'preview',
    header,
    s,
    btn('dismiss', '关闭', '', 'outline') +
      (sent || $('send').disabled
        ? ''
        : btn('send', approving ? '确认发送' : '发给 Gemini', 'ArrowUp', 'primary')),
  )
}
function modelSheet() {
  let s =
    title('当前提问 · ' + modelScope()) +
    raw(selectedModel() || '未选择') +
    (approving
      ? ''
      : pick(
          'writingModel',
          'Pencil',
          '写作专用型号',
          shortModel(data.project.writingModel) || '跟随项目模型',
        )) +
    hint('版本和推理强度来自该账号的 agy models。只有目录中提供的组合可以选择。') +
    title('面板连接') +
    hint(
      hostApp
        ? '原生插件 · ' + hostApp.label() + ' · 已关联当前对话'
        : desktop
          ? '本机桌面 · 跟随所选对话'
          : '兼容页签 · 已关联当前对话',
    ) +
    title('本机连接') +
    hint(
      'Antigravity CLI ' +
        (catalog.version || '未知') +
        ' · ' +
        (catalog.auth === 'ok' ? '已登录' : '需要检查登录') +
        '\n' +
        catalog.models.length +
        ' 个可用组合 · ' +
        (catalog.updated ? time(catalog.updated, true) + ' 更新' : '正在更新'),
    ) +
    pick('refresh', 'RefreshCw', '重新获取型号', '保留当前选择，不会自动换型')
  s +=
    title('主对话') +
    hint([data.room.title, data.room.lead, data.room.effort].filter(Boolean).join(' · ')) +
    hint('Codex 的模型与权限由主对话管理。这里的更改只作用于本项目的 Gemini。')
  openModal('models', '模型与版本', s, btn('dismiss', '完成', '', 'primary'))
}
function settings() {
  openModal(
    'settings',
    '协作设置',
    title('当前项目 · ' + data.project.name) +
      pick(
        'confirm',
        'ShieldCheck',
        'Codex 发送前先由我确认',
        data.project.confirm ? '每次先检查问题、附件和型号' : 'Codex 可在你委托协作时直接提问',
        '',
        !!data.project.confirm,
      ) +
      pick(
        'depth',
        'History',
        '对话上下文',
        depth() ? '默认带入最近 ' + depth() + ' 轮已完成的协作' : '不带入之前的协作',
      ) +
      pick('memory', 'BrainCircuit', '记忆与偏好', memoryTitle()) +
      pick('modelInfo', 'SlidersHorizontal', 'Gemini 型号和 CLI 版本', selectedModel()) +
      (computeInfo
        ? pick('compute', 'Cloud', '项目算力', computeLabel[computeInfo.preference])
        : '') +
      '<div class="ruler"></div>' +
      title('当前对话') +
      pick('project', 'FolderOpen', '本地项目与可用材料', data.project.root) +
      pick('help', 'CircleHelp', '如何让 Codex 继续处理', '查看协作方式、数据范围与快捷键') +
      (desktop
        ? pick('legacy', 'PanelsTopLeft', '独立任务', '使用原有的对比、互评与独立会话')
        : '') +
      '<div class="ruler"></div>' +
      btn('clear', '清空本次协作记录', 'Trash2', 'danger') +
      hint(
        'Orca Duo ' +
          data.versionApp +
          ' · ' +
          (hostApp ? 'Codex 原生插件' : desktop ? '本机桌面' : '右栏兼容页签') +
          ' · 记录保存在本机',
      ),
    btn('dismiss', '完成', '', 'primary'),
  )
}
function addSheet() {
  openModal(
    'add',
    '添加本轮材料',
    hint('先预览、再选取。不会自动转发整个项目或主对话。') +
      pick('history', 'MessagesSquare', '选取主对话消息', '用户问题与 Codex 的最终答复') +
      pick('files', 'FolderOpen', '浏览项目文件', data.project.name) +
      (sourceInfo?.branch
        ? pick('changes', 'GitCompare', '查看 Git 修改', sourceInfo.branch)
        : '') +
      pick('brief', 'NotebookPen', '项目摘要', '常用背景与研究目标') +
      pick('paste', 'ClipboardPaste', '粘贴文本片段') +
      pick('upload', 'Paperclip', '选择本机文本文件'),
  )
}
function depthSheet() {
  openModal(
    'depth',
    '引用协作上下文',
    hint(
      '仅引用本次协作中已完成的提问、Gemini 回复和对应核验。旧附件、其他对话和项目文件不会自动加入。旧回答里已引用的内容可能保留。',
    ) +
      [0, 1, 2, 4]
        .map((n) =>
          pick(
            'chooseDepth',
            n ? 'History' : 'CircleOff',
            n ? '最近 ' + n + ' 轮' : '不引用协作历史',
            n
              ? data.project.compact
                ? '长消息按段节选'
                : '保留提问、回答和核验原文'
              : '适合独立求解或双盲复核',
            n,
            depth() === n,
          ),
        )
        .join('') +
      '<div class="ruler"></div>' +
      pick(
        'compact',
        'Gauge',
        '精简历史',
        data.project.compact
          ? '长对话最多带入约 2400 个历史 tokens，保留每段开头和结尾。'
          : '默认保留所选轮次的原文。需要缩短旧消息时再开启。',
        '',
        !!data.project.compact,
      ) +
      hint('当前问题和本次材料始终保留。超长时会提示调整，发送前可点眼睛查看。'),
  )
}
function attach(name, text, index = -1) {
  if (!text.trim() || !name.trim()) throw Error('请提供非空的名称和材料。')
  if (text.length > 48000) throw Error('单份材料最多 48000 字，请选择部分内容。')
  const next = [...files]
  if (next.some((x, i) => i !== index && x.text === text)) throw Error('当前提问已经有这份内容了。')
  if (index < 0) next.push({ name, text })
  else next[index] = { name, text }
  if (next.length > 12 || next.reduce((s, x) => s + x.text.length, 0) > 60000)
    throw Error('每轮最多 12 份材料，合计 60000 字。')
  files = next
  compose()
  saveSoon()
}
let editing = null
function editFile(name, text, index = -1, isBrief = false, back = null, quote = null) {
  editing = { name, text, index, isBrief, quote }
  openModal(
    isBrief ? 'brief' : 'edit',
    quote ? '主对话引用' : isBrief ? '本地项目摘要' : '选取本轮材料',
    (quote
      ? hint('可修改文字，或只保留选中部分。主对话原文不变。')
      : isBrief
        ? hint('保存到本机的当前项目。只有点「本轮附加」才会加入提问。')
        : '<input class="field" id="attachmentName" maxlength="200" aria-label="材料名称" value="' +
          esc(name) +
          '" placeholder="材料名称">' +
          hint('可以编辑或选中一段，仅加入选中的文字。')) +
      '<textarea class="field mono" rows="13" id="selection" spellcheck="false" aria-label="可编辑材料内容"></textarea><div class="muted" id="size"></div>',
    (isBrief ? btn('saveBrief', '只保存', '', 'outline') : '') +
      btn(
        'attachSelection',
        isBrief ? '本轮附加' : index >= 0 ? '保存变更' : '加入本轮',
        quote ? 'Check' : 'Plus',
        'primary',
      ),
    back,
  )
  const x = $('selection')
  x.value = text
  function showSize() {
    const n = x.selectionEnd - x.selectionStart
    $('size').textContent = n
      ? '已选 ' + n + ' 字，共 ' + x.value.length + ' 字'
      : x.value.length.toLocaleString() + ' 字'
  }
  x.onselect = x.onkeyup = x.oninput = x.onmouseup = showSize
  showSize()
}
async function historySheet() {
  if (!data.room.thread) {
    openModal(
      'unbound',
      '关联主对话',
      hint(
        '此项目还未关联 Codex 对话。可选择已有对话，或打开一个新项目对话并从那里使用 $gemini-collab。',
      ),
      btn('threads', '选择对话', 'MessagesSquare', 'primary'),
    )
    return
  }
  const epoch = openModal(
    'history',
    '选取 Codex 对话',
    hint('正在读取本机可见的消息…'),
    '',
    addSheet,
  )
  try {
    const rows = await api('history')
    if (modalEpoch !== epoch) return
    history = rows
    $('sheetBody').innerHTML =
      hint(quoteHint) +
      title('最近 10 轮') +
      rows
        .map((x, i) =>
          pick(
            'chooseHistory',
            x.actor === '你' ? 'UserRound' : 'MessageSquare',
            x.actor + (x.truncated ? ' · 已截取' : '') + ' · ' + x.text.length + ' 字',
            x.text.slice(0, 135) + (x.text.length > 135 ? '…' : ''),
            i,
          ),
        )
        .join('') +
      (!rows.length ? hint('尚无可选消息。') : '')
  } catch (e) {
    showError(epoch, e)
  }
}
async function threadSheet(cursor = null) {
  if (!desktop) return historySheet()
  const epoch = openModal('threads', '关联 Codex 对话', hint('正在查找本机项目对话…'))
  try {
    const list = await api('threads', { project: data.project.id, cursor })
    if (epoch !== modalEpoch) return
    $('sheetBody').innerHTML =
      hint('按项目目录匹配。仅在点选「对话摘录」时读取消息。') +
      pick('bind', 'Folder', '项目讨论', '独立的项目暂存区', '', !data.room.thread) +
      list.threads
        .map((t) =>
          pick(
            'bind',
            'MessageSquareText',
            t.title,
            [t.lead, t.effort, time(t.updated, true)].filter(Boolean).join(' · '),
            t.thread,
            t.thread === data.room.thread,
          ),
        )
        .join('') +
      (list.threads.length
        ? ''
        : hint('暂无匹配对话。从项目的 Codex 主对话调用 Skill 后会自动关联。')) +
      (list.next ? btn('moreThreads', '查看更多', '', 'outline', '', list.next) : '')
    $('sheetFooter').innerHTML = btn('newChat', '在 Codex 新建项目对话', 'ArrowUpRight', 'outline')
  } catch (e) {
    showError(epoch, e)
  }
}
let directoryFiles = []
async function fileSheet(path = '') {
  dir = path
  const epoch = openModal('files', '浏览项目文件', hint('读取目录中…'), '', () =>
    path ? fileSheet(path.split('/').slice(0, -1).join('/')) : addSheet(),
  )
  try {
    const entries = await api('files', { path })
    if (epoch !== modalEpoch) return
    directoryFiles = entries
    $('sheetBody').innerHTML =
      hint(data.project.name + (path ? ' / ' + path : '')) +
      '<input id="fileFilter" type="search" class="field" placeholder="筛选当前目录" aria-label="筛选当前目录"><div id="listing"></div>'
    $('fileFilter').oninput = () => {
      $('listing').innerHTML =
        entries
          .map((v, i) =>
            v.name.toLowerCase().includes($('fileFilter').value.toLowerCase())
              ? pick('chooseFile', v.folder ? 'Folder' : 'FileText', v.name, '', i)
              : '',
          )
          .join('') || hint('没有匹配的文件。')
    }
    $('fileFilter').oninput()
  } catch (e) {
    showError(epoch, e)
  }
}
async function readFile(path, diff = false, back = null) {
  const epoch = openModal('read', '读取预览', hint('正在读取本机文件。'), '', back)
  try {
    const text = await api(diff ? 'diff' : 'file', { path })
    if (epoch !== modalEpoch) return
    editFile((diff ? '修改 · ' : '') + path, text, -1, false, back)
  } catch (e) {
    showError(epoch, e)
  }
}
async function switchProject(id, tid) {
  const target = await api('select', { project: id, thread: tid })
  $('sheet').close()
  changeRoom(target)
  if (small.matches) document.body.classList.add('navClosed')
  size()
}
function headerData() {
  const t = data.room
  return t.thread
    ? 'codex://threads/' + encodeURIComponent(t.thread)
    : 'codex://new?path=' + encodeURIComponent(data.project.root)
}
function openCodex(newChat = false) {
  if (!desktop) return
  const path = newChat ? 'codex://new?path=' + encodeURIComponent(data.project.root) : headerData()
  window.location.href = path
}
let handing = false
async function handoff(id, forceSend = false) {
  if (handing) return
  handing = true
  try {
    return await doHandoff(id, forceSend)
  } finally {
    handing = false
  }
}
async function doHandoff(id, forceSend) {
  const instruction = relayText(id)
  await api('handoff', { id })
  if (hostApp?.canSend() && (forceSend || hostApp.canDraft())) {
    try {
      await hostApp.relay(instruction, forceSend)
      $('sheet').close()
      toast(forceSend ? '已发送至当前 Codex 对话' : '已放入主对话输入框，确认后发送')
      await sync(true)
      return
    } catch (e) {
      openModal(
        'handoff',
        '检查主对话',
        hint('没有收到主对话的回执，请先确认是否已添加。为避免重复，没有自动重试。') +
          raw(instruction),
        btn('copyInstruction', '复制指令', 'Copy', 'outline') +
          btn('dismiss', '完成', '', 'primary'),
      )
      return
    }
  }
  if (hostApp?.canSend()) {
    openModal(
      'handoff',
      '交给 Codex',
      hint('将以下核对请求发送到当前主对话。') + raw(instruction),
      btn('dismiss', '取消', '', 'outline') +
        btn('sendHandoff', '发送给 Codex', 'ArrowUp', 'primary', '', id),
    )
    return
  }
  let copied = false
  try {
    await copy(instruction)
    copied = true
  } catch {}
  openModal(
    'handoff',
    '交给主对话核对',
    hint(
      '已在本机标记待核对。' +
        (copied ? '已复制以下指令。' : '请复制以下指令。') +
        '在当前 Codex 对话中粘贴发送，也可直接说「查看 Gemini 待核对」。',
    ) +
      raw(instruction) +
      hint('不自动发送主对话消息，不启动第二个 Codex。'),
    btn('copyInstruction', '复制指令', 'Copy', 'outline') +
      (desktop && data.room.thread
        ? btn('return', '回到原对话', 'ArrowUpRight', 'primary')
        : btn('dismiss', '完成', '', 'primary')),
  )
  await sync(true)
}
async function chooseModel(id, silent = false) {
  if (!id || !catalog.models.some((x) => x.id === id)) return
  const t = activeTurn()
  const scope = modelScope()
  try {
    if (approving) {
      approvalModel = id
      drawModel()
      drawWarning()
      compose()
    } else await prefs(usesWritingModel() ? { writingModel: id } : { slug: id })
    if (!silent)
      toast(
        t && t.state !== 'pending'
          ? '本轮型号不变，下轮使用 ' + shortModel(id)
          : '已选 ' + shortModel(id) + ' · ' + scope,
      )
  } catch (e) {
    drawModel()
    fail(e)
  }
}
function help() {
  openModal(
    'help',
    '协作方式',
    title('由主对话分工') +
      hint(
        '告诉 Codex「请 Gemini 审查这一段」。主对话整理问题并核验答复。这里显示实际传递的消息，不读取内部推理。',
      ) +
      title('自动分工') +
      hint(
        '写消息和讲稿时由 Gemini 主笔，改原稿时轻润色，讲解时换个切入点，复核时找可验证的问题。Codex 负责核实事实和执行验证，保留合适的原句。',
      ) +
      hint(
        '输入时在本机判断，只看开头的要求。点左下角可改为仅本轮或项目默认。按你选择的型号和确认方式发送。独立分析跳过项目记忆与历史。',
      ) +
      title('协作进度') +
      hint(
        '点顶部步骤，查看项目目标、验收条件和已确认的进展。新一步只带本步的历史。打开摘要开关后，普通提问会附上这一步的任务、验收条件和已确认进展。单独聊使用自己的草稿和历史，不附步骤摘要和项目记忆。',
      ) +
      title('引用主对话') +
      hint(quoteHint) +
      title('手动参与') +
      hint(
        '在此输入问题按回车发送，Shift + 回车换行。草稿确认用 ⌘ + 回车。使用 + 选择项目材料，眼睛查看发给 Gemini 的完整提问。点击「交给 Codex」后在主对话确认核对请求。',
      ) +
      title('切换模型') +
      hint(
        '可在模型菜单指定写作专用型号，只对文字主笔和轻润色生效。未指定时跟随项目。按项目保存 Gemini 型号、推理档位和发送方式。运行中切换仅影响下一轮。选「先确认」可编辑主对话发来的草稿。每次发送独立调用一次 CLI，使用当前 Google 登录额度。',
      ) +
      title('记录与隐私') +
      hint(
        '在「记忆与偏好」管理通用习惯和项目约定。已核验的 Codex 结论可以手动存入当前项目。独立分析只沿用已开启的通用偏好。',
      ) +
      hint(
        '普通输入和已选择的材料作为草稿保存在本机，发送后从草稿移除，过期草稿在下次清理时删除。未确认的编辑不会发出。协作记录与项目摘要保存在本机。Gemini 仅收到实际发送的内容。项目列表按本机 Codex 项目同步。若有新项目，可在主对话说「同步 Orca 的项目列表」。',
      ),
    btn('dismiss', '知道了', '', 'primary'),
  )
}
async function act(action, id) {
  if (pressing && !['copy', 'copy-body', 'search', 'dismiss'].includes(action)) return
  if (action.startsWith('work') || action === 'backProgress') return workClick(action, id)
  if (action.startsWith('memory')) return memoryAction(action, id)
  const t = data?.posts.find((t) => t.id === id)
  switch (action) {
    case 'draftConflict':
      return resolveDraft()
    case 'keepHere':
      return resolveDraft('keep')
    case 'restoreOther':
      return resolveDraft('restore')
    case 'compact':
      await prefs({ compact: !data.project.compact })
      depthSheet()
      return
    case 'nav':
      document.body.classList.toggle('navClosed')
      size()
      return
    case 'dismiss':
      $('sheet').close()
      return
    case 'follow':
      follow = !follow
      requested = ''
      drawNav()
      if (follow) await sync(true)
      return
    case 'legacy':
      if (desktop) location.href = '/legacy'
      return
    case 'switch':
      return switchProject(id, undefined)
    case 'threads':
      return threadSheet()
    case 'moreThreads':
      return threadSheet(id)
    case 'bind':
      return switchProject(data.project.id, id)
    case 'return':
      $('sheet').close()
      return openCodex()
    case 'newChat':
      return openCodex(true)
    case 'search': {
      $('searchbar').hidden = !$('searchbar').hidden
      if ($('searchbar').hidden) {
        search = ''
        $('search').value = ''
        drawMessages(true)
      } else {
        $('search').focus()
        drawMessages()
      }
      return
    }
    case 'older': {
      const prev = $('feed').scrollHeight,
        top = $('feed').scrollTop
      count += 35
      await sync()
      requestAnimationFrame(() => ($('feed').scrollTop = top + $('feed').scrollHeight - prev))
      return
    }
    case 'bottom':
      jump(true)
      return
    case 'settings':
      return settings()
    case 'help':
      return help()
    case 'writingModel':
      return writingModelSheet()
    case 'pinWriting':
      return pinWriting(id)
    case 'expandPanel':
      return hostApp?.expand()
    case 'modelInfo':
      return modelSheet()
    case 'refresh':
      await api('models')
      $('sheet').close()
      toast('正在刷新账号与型号列表…')
      return sync(true)
    case 'confirm':
      await prefs({ confirm: !data.project.confirm })
      if (formMode === 'settings') settings()
      toast(data.project.confirm ? 'Codex 的问题将先由你确认' : 'Codex 可按你的要求直接提问')
      return
    case 'depth':
      return depthSheet()
    case 'chooseDepth':
      if ((manualRole || data.project.role) === 'independent') {
        toast('独立分析不带历史，请先切换角色。')
        return
      }
      if (approving || manualDepth !== null) {
        manualDepth = Number(id)
        drawModel()
        compose()
        saveSoon()
      } else await prefs({ depth: Number(id) })
      $('sheet').close()
      return
    case 'context':
      if (desktop && innerWidth >= (document.body.classList.contains('navClosed') ? 900 : 1070)) {
        hideContext = !hideContext
        size()
        return
      }
      return act('project')
    case 'project':
      openModal('project', '项目上下文', contextHTML(true))
      return info()
    case 'send':
      return send()
    case 'add':
      return materialMenu()
    case 'more':
      return moreMenu()
    case 'modelMenu':
      return modelMenu()
    case 'roleMenu':
      return roleMenu()
    case 'setFamily':
      return setFamily(id)
    case 'setEffort':
      return chooseModel(id)
    case 'roleScope':
      roleScope = id
      return roleMenu(true)
    case 'setRole':
      return setRole(id)
    case 'compute':
      return computeSheet()
    case 'computeRefresh':
      return computeSheet('compute_refresh')
    case 'setCompute':
      return computeSheet('compute_pref', id)
    case 'approveEdit':
      return reuse(id, true)
    case 'discard':
      restoreDraft()
      return
    case 'preview':
      return showPreview(await api('preview', draft()), false)
    case 'material':
      return showPreview(await api('material', { id }), true)
    case 'stop':
      await api('stop', { id })
      return sync(true)
    case 'reuse':
      return reuse(id)
    case 'copy':
      await copy(t.answer)
      toast('已复制原始回答')
      return
    case 'copy-body':
      await copy((await api('show', { id })).body)
      toast('已复制消息')
      return
    case 'quote':
      return editFile('Gemini 回复', t.answer)
    case 'quote-body':
      return editFile(
        t.agent === 'codex' ? 'Codex 消息' : '我的问题',
        (await api('show', { id })).body,
      )
    case 'handoff':
      if (t?.handoff) {
        openModal(
          'handoff',
          '已标记待核验',
          hint('先查看主对话的草稿，也可以直接说「核验 Gemini 待办」。') + raw(relayText(id)),
          btn('copyInstruction', '复制指令', 'Copy', 'outline') +
            (hostApp?.canDraft()
              ? btn('repeatHandoff', '再次放入草稿', 'CornerDownRight', 'primary', '', id)
              : btn('dismiss', '完成', '', 'primary')),
        )
        return
      }
      return handoff(id)
    case 'repeatHandoff':
      return handoff(id)
    case 'sendHandoff':
      return handoff(id, true)
    case 'copyInstruction':
      await copy($('sheetBody').querySelector('pre').textContent)
      toast('已复制')
      return
    case 'brief':
      return editFile('项目摘要', data.project.brief, -1, true)
    case 'saveBrief':
      await prefs({ brief: $('selection').value })
      $('sheet').close()
      return toast('已保存到当前项目，不会自动提交')
    case 'paste':
      editFile('文本片段', '', -1, false, addSheet)
      $('selection').focus()
      return
    case 'editQuote':
      return openQuote(id)
    case 'removeQuote':
      return updateQuote({ action: 'remove', id, revision: quoteState.revision })
    case 'editfile': {
      const f = files[Number(id)]
      return editFile(f.name, f.text, Number(id))
    }
    case 'removefile':
      files.splice(Number(id), 1)
      compose()
      saveSoon()
      return
    case 'attachSelection': {
      const x = $('selection')
      const part =
        x.selectionEnd > x.selectionStart
          ? x.value.slice(x.selectionStart, x.selectionEnd)
          : x.value
      if (editing.quote) {
        const epoch = modalEpoch
        if (
          !(await updateQuote({ action: 'edit', ...editing.quote, text: part })) ||
          modalEpoch !== epoch
        )
          return
      } else attach(editing.isBrief ? '项目摘要' : $('attachmentName').value, part, editing.index)
      $('sheet').close()
      $('text').focus()
      return
    }
    case 'history':
      return historySheet()
    case 'chooseHistory': {
      const v = history[Number(id)]
      return editFile(v.actor + ' · 对话摘录', v.text, -1, false, historySheet)
    }
    case 'files':
      return fileSheet()
    case 'chooseFile': {
      const entry = directoryFiles[Number(id)],
        path = (dir ? dir + '/' : '') + entry.name,
        back = dir
      return entry.folder ? fileSheet(path) : readFile(path, false, () => fileSheet(back))
    }
    case 'docs':
      openModal(
        'docs',
        '项目说明',
        sourceInfo.docs.map((x) => pick('doc', 'FileText', x, '', x)).join(''),
        '',
        () => act('project'),
      )
      return
    case 'doc':
      return readFile(id, false, () => act('docs'))
    case 'changes':
      await info()
      openModal(
        'changes',
        'Git 修改',
        hint('已跟踪文件展示相对 HEAD 的差异。新文件展示原文。') +
          sourceInfo.changes.map((x, i) => pick('diff', 'FileDiff', x.path, x.status, i)).join('') +
          (sourceInfo.changes.length ? '' : hint('没有可预览的差异。')),
        '',
        addSheet,
      )
      return
    case 'diff': {
      const x = sourceInfo.changes[Number(id)]
      return readFile(x.path, x.status !== '??', () => act('changes'))
    }
    case 'upload':
      $('upload').click()
      return
    case 'clear':
      openModal(
        'clear',
        '清空当前协作？',
        hint(
          '将删除本对话的步骤、协作记录、单独聊和两份草稿，无法撤销。项目目标、已同步的里程碑、Codex 主对话和 Google 的记录保留。',
        ),
        btn('dismiss', '保留', '', 'outline') +
          btn('erase', '清空本次记录', 'Trash2', 'primary danger'),
      )
      return
    case 'erase':
      await flushDraft()
      await api('clear')
      sentDraft()
      drafts.delete(room)
      drafts.delete(room + '#aside')
      quoteState = blankQuotes()
      loadLocal(null)
      $('sheet').close()
      return sync(true)
  }
}
$('upload').onchange = async (e) => {
  const selected = Array.from(e.target.files)
  e.target.value = ''
  if (!selected.length) return
  const chosen = []
  for (const f of selected) {
    if (f.size > 256000) throw Error('文件超过 250 KB，请只选取必要的文本。')
    if (/(^\.|\.pem$|\.key$|\.p12$|\.env$|password|secret|credential)/i.test(f.name))
      throw Error('请选择不含凭据的文本文件。')
    const s = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
    if (s.includes('\0')) throw Error('只能添加文本文件。')
    chosen.push([f.name, s])
  }
  if (chosen.length === 1) return editFile(...chosen[0])
  for (const v of chosen) attach(...v)
  $('sheet').close()
}

$('filter').oninput = drawNav
$('feed').onscroll = () => ($('down').hidden = atEnd())
$('text').oninput = () => {
  compose()
  saveSoon()
}
$('sheet').onclose = () => {
  formMode = ''
  modalEpoch++
  $('toast').hidden = true
}
$('search').oninput = () => {
  search = $('search').value
  drawMessages()
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action]')
  if (!t || t.disabled || t.dataset.action === 'back') return
  if ($('popup').contains(t) && !['setFamily', 'roleScope'].includes(t.dataset.action))
    closeMenu(true)
  act(t.dataset.action, t.dataset.id).catch(fail)
})
document.addEventListener('keydown', (e) => {
  if (e.isComposing || e.repeat || e.keyCode === 229 || menuMode) return
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && !$('sheet').open) {
    e.preventDefault()
    if ($('searchbar').hidden) act('search')
    $('search').focus()
    $('search').select()
    return
  }
  if (
    e.key === 'Enter' &&
    e.target === $('text') &&
    !e.shiftKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !approving &&
    !$('sheet').open
  ) {
    e.preventDefault()
    if (!$('send').disabled) send().catch(fail)
    return
  }
  if (e.key === 'Escape' && !$('sheet').open && !$('searchbar').hidden) {
    act('search')
    return
  }
  if (
    (navigator.userAgent.includes('Mac') ? e.metaKey : e.ctrlKey) &&
    e.key === 'Enter' &&
    (!$('sheet').open ||
      (formMode === 'preview' && $('sheetFooter').querySelector('[data-action=send]')))
  ) {
    e.preventDefault()
    send().catch(fail)
  }
})
window.addEventListener('orca-teardown', () => {
  stopped = true
})
boot().catch((e) => disconnected(e.message))
