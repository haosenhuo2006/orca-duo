/* Only embedded into the installed MCP App resource. No external frames, fetches or scripts. */
'use strict'
const hostApp = (() => {
  if (!window.ORCA_MCP || window.parent === window) return null
  const pending = new Map()
  const reads = new Set([
    'state',
    'preview',
    'show',
    'material',
    'project',
    'history',
    'files',
    'file',
    'diff',
    'compute',
    'draft_read',
    'progress',
    'memory',
  ])
  let renewing = null
  let mounted = false,
    interacted = false,
    host = 'other',
    ended = false
  function presence() {
    const visible =
      mounted &&
      !ended &&
      !document.hidden &&
      document.getElementById('shell')?.getClientRects().length > 0 &&
      innerWidth > 0 &&
      innerHeight > 0
    return {
      visible,
      mounted,
      mode: context.displayMode || 'unknown',
      host,
      interaction: interacted,
    }
  }
  function observe(sync) {
    // Confirm a nonempty paint, not merely the first state request or iframe creation.
    function refresh() {
      if (ended || document.hidden) return
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (ended || document.hidden) return
          mounted = true
          sync().catch(() => {})
        }),
      )
    }
    function activate(event) {
      if (
        interacted ||
        !presence().visible ||
        !event.target.closest?.('button,select,[role="menuitem"]')
      )
        return
      interacted = true
      document.removeEventListener('click', activate, true)
      refresh()
    }
    document.addEventListener('click', activate, true)
    document.addEventListener('visibilitychange', refresh)
    refresh()
  }
  function label() {
    return context.displayMode === 'inline'
      ? tr('会话内嵌卡片')
      : context.displayMode === 'fullscreen'
        ? tr('会话侧栏')
        : tr('会话面板')
  }
  async function expand() {
    if (context.displayMode !== 'inline') return
    const response = await call('ui/request-display-mode', { mode: 'fullscreen' }, 9000)
    if (response.mode !== 'fullscreen') throw Error(tr('宿主暂时无法展开面板。'))
    appearance({ displayMode: response.mode })
  }
  let index = 0,
    connected = false,
    caps = {},
    origin = '',
    receive,
    instance,
    context = {}
  let resultReady = new Promise((resolve) => (receive = resolve))
  function post(msg) {
    window.parent.postMessage(
      { jsonrpc: '2.0', ...msg },
      origin && origin !== 'null' ? origin : '*',
    )
  }
  function call(method, params, timeout = 40000) {
    return new Promise((resolve, reject) => {
      const id = ++index
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(Error(tr('Codex 未响应此操作，请检查面板连接。')))
      }, timeout)
      pending.set(id, { resolve, reject, timer })
      post({ id, method, params })
    })
  }
  function appearance(next) {
    context = { ...context, ...next }
    if (typeof next.locale === 'string' && next.locale !== hostLocale) {
      hostLocale = next.locale
      refreshLanguage()
    }
    const root = document.documentElement
    if (['light', 'dark'].includes(context.theme)) root.dataset.theme = context.theme
    for (const [name, value] of Object.entries(context.styles?.variables || {})) {
      if (
        /^--(?:color-|font-|border-radius-|shadow-)[\w-]+$/.test(name) &&
        typeof value === 'string' &&
        value.length < 200 &&
        !/url\(|[;{}]/i.test(value)
      )
        root.style.setProperty(name, value)
    }
    root.dataset.display = context.displayMode || 'fullscreen'
    const expand = document.getElementById('expandPanel')
    if (expand)
      expand.hidden =
        context.displayMode !== 'inline' ||
        (Array.isArray(context.availableDisplayModes) &&
          !context.availableDisplayModes.includes('fullscreen'))
  }
  function accept(result) {
    const auth = result?._meta?.orca
    if (auth?.handle && auth?.room && !instance) {
      instance = auth
      receive(auth)
    }
    if (result?.isError && !instance)
      receive({ error: result.content?.[0]?.text || tr('无法关联对话。') })
  }
  window.addEventListener('message', (event) => {
    if (
      event.source !== window.parent ||
      !event.data ||
      event.data.jsonrpc !== '2.0' ||
      (origin && event.origin !== origin)
    )
      return
    const msg = event.data
    const item = pending.get(msg.id)
    if (item && !msg.method) {
      if (!origin) origin = event.origin
      clearTimeout(item.timer)
      pending.delete(msg.id)
      if (msg.error) item.reject(Error(msg.error.message || tr('Codex 暂未提供此功能。')))
      else item.resolve(msg.result || {})
    } else if (msg.method === 'ui/notifications/tool-result') accept(msg.params)
    else if (msg.method === 'ui/notifications/host-context-changed') appearance(msg.params || {})
    else if (msg.method === 'ui/resource-teardown') {
      ended = true
      window.dispatchEvent(new Event('orca-teardown'))
      post({ id: msg.id, result: {} })
    } else if (msg.method === 'ping') post({ id: msg.id, result: {} })
  })
  async function boot() {
    const init = await call(
      'ui/initialize',
      {
        appInfo: { name: 'orca-duo', version: '3.7.0' },
        appCapabilities: { availableDisplayModes: ['fullscreen', 'inline'] },
        protocolVersion: '2026-01-26',
      },
      16000,
    )
    if (!init.hostInfo || !init.protocolVersion)
      throw Error(tr('未能确认宿主协议，请从 Codex 对话重新打开。'))
    const agent = String(init.hostInfo.name || '').toLowerCase()
    host = agent.includes('codex')
      ? 'codex'
      : agent.includes('chatgpt')
        ? 'chatgpt'
        : agent === 'test-shell'
          ? 'test'
          : 'other'
    caps = init.hostCapabilities || {}
    appearance(init.hostContext || {})
    connected = true
    post({ method: 'ui/notifications/initialized', params: {} })
    const a = await Promise.race([
      resultReady,
      new Promise((resolve) => setTimeout(resolve, 12000)),
    ])
    if (!a || a.error)
      throw Error(a?.error || tr('暂未收到当前对话，请在 Codex 内重新打开 Gemini 协作。'))
    return a
  }
  async function renew() {
    if (renewing) return renewing
    renewing = (async () => {
      const r = await call('tools/call', { name: 'gemini', arguments: {} }, 20000)
      const next = r._meta?.orca
      if (!next || next.room !== instance.room || !next.handle)
        throw Error(tr('当前对话已改变，请重新打开协作面板。'))
      instance = next
    })().finally(() => {
      renewing = null
    })
    return renewing
  }
  async function api(op, args, again = true) {
    if (!instance) throw Error(tr('请重新关联当前对话。'))
    if (op === 'state') args = { ...args, presence: presence() }
    const name = reads.has(op)
      ? 'panel_read'
      : op === 'clear' || op === 'memory_remove'
        ? 'panel_clear'
        : ['ask', 'approve'].includes(op)
          ? 'panel_submit'
          : ['compute_refresh', 'models'].includes(op)
            ? 'panel_refresh'
            : 'panel_action'
    const result = await call('tools/call', {
      name,
      arguments: { op, args, handle: instance.handle },
    })
    if (result.isError) {
      const msg = result.content?.[0]?.text || tr('操作未完成。')
      if (op === 'state' && again && /连接已过期|面板服务不可用/.test(msg)) {
        await renew()
        return api(op, args, false)
      }
      throw Error(msg)
    }
    const data = result._meta?.orca
    if (!data || !Object.hasOwn(data, 'value'))
      throw Error(tr('Codex 未返回面板数据，请从主对话重新打开。'))
    return data.value
  }
  function canDraft() {
    return connected && !!caps.experimental?.['openai/message']
  }
  function canSend() {
    return connected && (canDraft() || !!caps.message?.text)
  }
  async function relay(text, send = false) {
    if (!(send ? canSend() : canDraft())) throw Error(tr('此版本暂不支持直接回传。'))
    const params = { role: 'user', content: [{ type: 'text', text }] }
    if (canDraft()) params._meta = { 'openai/message': { target: 'active', send } }
    const response = await call('ui/message', params, 16000)
    if (response.isError) throw Error(tr('主对话未接收这条消息。'))
  }
  return { api, boot, relay, canSend, canDraft, observe, label, expand }
})()
