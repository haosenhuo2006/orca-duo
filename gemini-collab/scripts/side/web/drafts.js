'use strict'
/* A local draft belongs to the browser's current project + thread. Writes use compare-and-swap. */
let draftState = null
const draftKey = () => room + (asideMode ? '#aside' : '')
function draftObject() {
  return {
    text: $('text').value,
    files: [...files],
    role: manualRole,
    depth: manualDepth,
    progressRev: draftProgress,
  }
}
function loadLocal(d) {
  draftProgress = d?.progressRev ?? null
  $('text').value = d?.text || ''
  files = d?.files || []
  manualRole = d?.role || ''
  manualDepth = d?.depth ?? null
}
function draftBadge() {
  const el = $('draftState'),
    s = draftState
  el.hidden = !s?.warning
  el.textContent = s?.warning || ''
  el.title = s?.conflict ? tr('查看草稿冲突') : tr('草稿仅保存在本机')
}
function useStored(s, d) {
  s.rev = d.revision || ''
  s.token = d.id || nowId()
  s.dirty = false
  s.conflict = false
  s.warning = ''
  if (!approving)
    loadLocal({
      text: d.body,
      files: d.attachments,
      role: d.role,
      depth: d.depth,
      progressRev: d.progressRev ?? '',
    })
  draftBadge()
}
async function loadDraft() {
  const state = {
    room,
    aside: asideMode,
    rev: '',
    pending: null,
    timer: 0,
    dirty: false,
    token: nowId(),
    seq: 0,
  }
  draftState = state
  draftBadge()
  const old = drafts.get(draftKey())
  if (old) {
    loadLocal(old.data)
    state.token = old.token || state.token
    state.rev = old.rev || ''
  }
  const start = $('text').value
  try {
    const d = await api('draft_read', { aside: asideMode })
    if (state !== draftState || state.room !== room) return
    if (state.dirty || start !== $('text').value || old?.unsaved) {
      if (d.revision === state.rev) {
        saveSoon()
        return
      }
      state.conflict = true
      state.warning = tr('草稿冲突')
      draftBadge()
      return
    }
    if (d.body || d.attachments.length || old) useStored(state, d)
    if (d.body || d.attachments.length) toast(tr('已恢复本机草稿'))
  } catch {
    if (state === draftState) {
      state.warning = tr('草稿未同步')
      draftBadge()
    }
  }
}
function saveSoon() {
  const s = draftState
  if (approving || !s || s.room !== room) return
  if (!s.aside && draftProgress === null) draftProgress = data?.progress?.stepRev ?? ''
  s.seq++
  s.dirty = true
  clearTimeout(s.timer)
  if (!s.conflict) s.timer = setTimeout(() => flushDraft(s), 1050)
}
async function flushDraft(s = draftState) {
  if (!s || s !== draftState || s.room !== room || approving || s.conflict) return
  clearTimeout(s.timer)
  if (s.pending) await s.pending
  if (s !== draftState || s.room !== room || approving || !s.dirty || s.conflict) return
  const q = {
    aside: s.aside,
    progressRev: draftProgress ?? '',
    revision: s.rev,
    id: s.token,
    body: $('text').value,
    attachments: [...files],
  }
  if (manualRole) q.role = manualRole
  if (manualDepth !== null) q.depth = manualDepth
  const seq = s.seq
  s.pending = api('draft_save', q)
    .then((r) => {
      if (r.conflict) {
        s.conflict = true
        s.warning = tr('草稿冲突')
      } else {
        s.rev = r.revision
        if (seq === s.seq) s.dirty = false
        s.warning = ''
      }
    })
    .catch(() => {
      s.warning = tr('草稿未保存')
    })
    .finally(() => {
      s.pending = null
      if (draftState === s) draftBadge()
    })
  await s.pending
}
function sentDraft() {
  const s = draftState
  if (!s) return
  if (!s.conflict) s.rev = ''
  s.token = nowId()
  s.dirty = false
  s.warning = ''
  s.conflict = false
  clearTimeout(s.timer)
  drafts.delete(draftKey())
  draftProgress = null
  draftBadge()
}
async function resolveDraft(action = '') {
  const state = draftState
  if (!state || !state.conflict) {
    await flushDraft()
    if (state?.warning) toast(tr('暂未保存，请检查连接以及草稿中是否含敏感信息。'))
    return
  }
  const d = await api('draft_read', { aside: asideMode })
  if (draftState !== state) return
  if (action === 'restore') {
    useStored(state, d)
    drawModel()
    compose()
    $('sheet').close()
    return
  }
  if (action === 'keep') {
    state.rev = d.revision
    state.conflict = false
    await flushDraft()
    $('sheet').close()
    return
  }
  openModal(
    'draftConflict',
    tr('两个窗口的草稿不同'),
    hint(tr('为免覆盖其他窗口，已暂停自动保存。下面是本机上一次保存的内容。')) +
      raw(d.body || tr('没有文字')) +
      hint(d.attachments.length + tr(' 份材料')),
    btn('restoreOther', tr('使用已保存的草稿'), '', 'outline') +
      btn('keepHere', tr('保留当前输入'), '', 'primary'),
  )
}
window.addEventListener('pagehide', () => flushDraft())
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushDraft()
})
document.addEventListener('focusout', (e) => {
  if (e.target?.id === 'text' && e.relatedTarget?.id !== 'send') flushDraft()
})
function approxTokens(text) {
  let ascii = 0,
    marks = 0
  for (const ch of text) {
    if (ch.codePointAt(0) <= 127) {
      ascii++
      if (!/[A-Za-z0-9\s]/.test(ch)) marks++
    }
  }
  return Math.max(1, Math.round(0.273 * ascii + 1.09 * ([...text].length - ascii) + 0.29 * marks))
}
function metric(n) {
  return Number(n || 0).toLocaleString(document.documentElement.lang)
}
function tokenLine(n, saved, history, materials) {
  const ratio = n / (n + (saved || 0))
  const part = [
    history ? tr('历史约 ') + metric(history) : '',
    materials ? tr('附件约 ') + metric(materials) : '',
  ].filter(Boolean)
  return (
    '<div class="budget"><strong>' +
    tr('约 ') +
    metric(n) +
    ' tokens</strong>' +
    (saved ? '<span>' + tr('已精简约 ') + metric(saved) + '</span>' : '') +
    '</div>' +
    (saved ? '<progress max="100" value="' + Math.round(ratio * 100) + '"></progress>' : '') +
    hint(
      (part.length
        ? part.join(' · ') + (document.documentElement.lang === 'en' ? '. ' : '。')
        : '') + tr('仅估算上面选择的文本，不含 CLI 运行开销和模型回复。'),
    )
  )
}
