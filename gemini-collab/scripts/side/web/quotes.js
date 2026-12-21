'use strict'
// The question is edited locally. Only the quote list can arrive from the main chat.
const blankQuotes = () => ({ revision: '', items: [] })
let quoteState = blankQuotes(),
  quoteBusy = false
const quoteHint = () =>
  tr(
    '在主对话选中文字，点「引用」后发「给 Gemini」，或把选中文字拖到这里。Mac 的「服务」菜单也可选「引用到 Gemini」。引用只加入草稿。',
  )

function quoteFiles() {
  if (approving || asideMode) return []
  return quoteState.items.map(({ text }) => ({ name: tr('主对话引用'), text }))
}
function drawQuotes() {
  const list = $('quoteList')
  list.hidden = !!approving || asideMode
  if (
    list.dataset.revision === quoteState.revision &&
    list.dataset.lang === document.documentElement.lang
  )
    return
  list.dataset.lang = document.documentElement.lang
  list.dataset.revision = quoteState.revision
  list.innerHTML = quoteState.items
    .map(
      ({ id, text }, i) =>
        '<div class="quoteRow"><button class="quoteBody" data-action="editQuote" data-id="' +
        esc(id) +
        '" title="' +
        tr('查看或编辑引用') +
        '">' +
        '<span class="quoteOrigin">' +
        tr('主对话') +
        (quoteState.items.length > 1 ? ' · ' + (i + 1) : '') +
        '</span>' +
        '<span class="clip" dir="auto">' +
        esc(text.trim().slice(0, 360).replace(/\s+/g, ' ')) +
        '</span></button>' +
        btn('removeQuote', '', 'X', 'quoteRemove', tr('移除第 ') + (i + 1) + tr(' 段引用'), id) +
        '</div>',
    )
    .join('')
  list.scrollTop = list.scrollHeight
}
function acceptQuotes(next, original) {
  if (!next || original !== quoteState || next.revision === original.revision) return false
  quoteState = next
  if (!approving && !asideMode && formMode === 'preview' && previewProof && $('sheet').open) {
    $('sheetFooter').innerHTML =
      btn('dismiss', tr('关闭'), '', 'outline') + btn('preview', tr('重新预览'), 'Eye', 'primary')
    toast(tr('引用已变化，请重新预览后再发送'))
  } else if (asideMode && next.items.length > original.items.length) {
    toast(tr('引用已放入协作草稿，切回本步即可查看'))
  } else if (approving && next.items.length > original.items.length) {
    toast(tr('已放入你的草稿，当前待确认问题保持原样'))
  }
  return true
}
async function updateQuote(change) {
  if (quoteBusy || pressing || approving || !data || data.room.id !== room) return false
  const key = room,
    previous = quoteState
  quoteBusy = true
  compose()
  try {
    const next = await api('quote_update', change)
    if (key !== room) return false
    if (next.added === 0) toast(tr('草稿中已有这段引用'))
    acceptQuotes(next, previous)
    return true
  } finally {
    quoteBusy = false
    compose()
    sync().catch(fail)
  }
}
function openQuote(id) {
  const item = quoteState.items.find((x) => x.id === id)
  if (!item || approving) return
  editFile(tr('主对话引用'), item.text, 0, false, null, { id, revision: quoteState.revision })
}
function bindQuoteDrop() {
  let internal = false,
    leaveTimer
  const zone = $('quoteDrop')
  function hide() {
    clearTimeout(leaveTimer)
    zone.hidden = true
  }
  function accepts(e) {
    const types = Array.from(e.dataTransfer?.types || [])
    return (
      !internal &&
      !pressing &&
      !approving &&
      !quoteBusy &&
      !stopped &&
      data?.room.id === room &&
      !$('sheet').open &&
      !types.includes('Files') &&
      types.includes('text/plain')
    )
  }
  document.addEventListener('dragstart', () => {
    internal = true
  })
  document.addEventListener('dragend', () => {
    internal = false
    hide()
  })
  document.addEventListener('dragover', (e) => {
    if (!accepts(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    zone.hidden = false
    clearTimeout(leaveTimer)
    leaveTimer = setTimeout(hide, 650)
  })
  document.addEventListener('dragleave', (e) => {
    if (!e.relatedTarget) hide()
  })
  window.addEventListener('blur', hide)
  document.addEventListener('drop', async (e) => {
    hide()
    if (!accepts(e)) return
    e.preventDefault()
    const text = e.dataTransfer.getData('text/plain')
    if (!text.trim()) return
    closeMenu()
    if (asideMode) {
      attach(tr('选中文字'), text)
      $('text').focus()
      return
    }
    if (await updateQuote({ action: 'add', text })) $('text').focus()
  })
}
