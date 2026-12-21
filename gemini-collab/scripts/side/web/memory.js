/* The panel only edits the shared, user-visible profile. No Codex private record access. */
'use strict'
let sharedProfile = null,
  memoryScope = 'general',
  memoryBusy = false,
  memoryRoom = ''
function memoryTitle(project = data?.project, independent = false) {
  const counts = project?.memory
  if (!counts) return tr('选择与 Gemini 共用的习惯')
  if (!counts.enabled) return tr('此项目已暂停共享')
  const labels = []
  if (counts.general) labels.push(units(counts.general, ' 条通用偏好', 'preference'))
  if (!independent && counts.project)
    labels.push(units(counts.project, ' 条项目记忆', 'project note'))
  return labels.join(' · ') || tr('没有启用的条目')
}
function switchUI(action, label, id, active) {
  return (
    '<button class="memoryToggle ' +
    (active ? 'on' : '') +
    '" type="button" role="switch" aria-checked="' +
    active +
    '" aria-label="' +
    esc(label) +
    '" data-action="' +
    action +
    '" data-id="' +
    esc(id) +
    '"><span class="switch"></span></button>'
  )
}
async function showMemory(scope = 'general') {
  memoryScope = scope
  memoryRoom = room
  const epoch = openModal('memory', tr('记忆与偏好'), hint(tr('正在读取…')))
  try {
    const m = await api('memory')
    if (epoch !== modalEpoch || room !== memoryRoom) return
    sharedProfile = m
    memoryList()
  } catch (e) {
    showError(epoch, e)
  }
}
function memoryList(scroll = 0) {
  const m = sharedProfile
  if (!m || memoryRoom !== room) return
  const tabs = [
    ['general', tr('通用偏好')],
    ['project', tr('项目记忆')],
  ]
    .map(
      ([scope, label]) =>
        '<button data-action="memoryTab" aria-pressed="' +
        (memoryScope === scope) +
        '" data-id="' +
        scope +
        '">' +
        label +
        '</button>',
    )
    .join('')
  const personal = memoryScope === 'general'
  const entries = m[memoryScope]
  const list = entries
    .map(
      (i) =>
        '<div class="memoryRow"><button class="memoryEntry" data-action="memoryEdit" data-id="' +
        esc(i.id) +
        '" title="' +
        tr('编辑') +
        esc(i.label) +
        '"><strong>' +
        esc(i.label) +
        '</strong><span>' +
        esc(i.text) +
        '</span></button>' +
        switchUI('memoryToggle', tr('共享') + i.label, i.id, i.enabled) +
        '</div>',
    )
    .join('')
  const summary = personal
    ? tr('通用偏好在各项目之间共用。关闭某一条后，后续提问不再自动附上。')
    : tr('仅用于这个项目。独立分析会跳过项目记忆和协作历史。')
  openModal(
    'memory',
    tr('记忆与偏好'),
    '<div class="memoryBar"><div class="grow"><strong>' +
      tr('在此项目共享') +
      '</strong><span class="clip">' +
      esc(data.project.name) +
      '</span></div>' +
      switchUI('memoryPause', tr('在此项目共享'), '', m.enabled) +
      '</div>' +
      '<div class="memoryTabs" role="group" aria-label="' +
      tr('记忆范围') +
      '">' +
      tabs +
      '</div>' +
      hint(m.enabled ? summary : tr('已暂停。这个项目的后续提问不会自动附上通用偏好或项目记忆。')) +
      (list ||
        '<div class="memoryEmpty">' +
          ico(personal ? 'UserRound' : 'NotebookPen') +
          '<strong>' +
          (personal ? tr('还没有通用偏好') : tr('还没有项目记忆')) +
          '</strong>' +
          hint(
            personal
              ? tr('例如，先给结论，再说明依据。')
              : tr('可以把常用前提、已确认的约定留在这个项目。'),
          ) +
          '</div>') +
      hint(tr('开启的内容会随问题发送给 Gemini。历史回答可能保留引文。可在发送前预览全文。')),
    btn('memoryAdd', personal ? tr('添加偏好') : tr('添加记忆'), 'Plus', 'outline') +
      btn('dismiss', tr('完成'), '', 'primary'),
  )
  $('sheetBody').scrollTop = scroll
}
function editMemory(id = '', suggestion = '') {
  const item = sharedProfile[memoryScope].find((i) => i.id === id)
  const personal = memoryScope === 'general'
  const label = personal ? tr('通用偏好') : tr('项目记忆')
  const prefix = item ? tr('编辑') : tr('添加')
  const origin =
    item?.origin === 'codex' ? tr('由 Codex 整理。手动编辑后，再次同步会保留你的文字。') : ''
  openModal(
    'memoryEdit',
    prefix + label,
    hint((personal ? tr('适用于所有项目。') : tr('仅适用于当前项目。')) + origin) +
      '<input id="memoryLabel" class="field" aria-label="' +
      tr('名称') +
      '" placeholder="' +
      tr('名称') +
      '" maxlength="36">' +
      '<textarea id="memoryText" class="field" placeholder="' +
      tr('写下希望下次沿用的内容…') +
      '" aria-label="' +
      tr('内容') +
      '" rows="6" maxlength="1500"></textarea>' +
      '<label class="memoryCheck"><input type="checkbox" id="memoryActive">' +
      tr(' 随提问发给 Gemini') +
      '</label>' +
      hint(
        tr('只保存确认过的文字。请勿加入密钥、个人身份信息或未经授权的材料。') +
          (!sharedProfile.enabled ? tr(' 当前项目已暂停共享。') : ''),
      ),
    (item ? btn('memoryRemove', tr('删除'), 'Trash2', 'danger', tr('删除该条记忆'), item.id) : '') +
      btn('memoryWrite', tr('保存'), '', 'primary', tr('保存这条记忆'), item?.id || ''),
    () => memoryList(),
  )
  $('memoryLabel').value = item?.label || ''
  const box = $('memoryText')
  box.value = item?.text || suggestion
  if (suggestion.length > 1500) box.removeAttribute('maxlength')
  $('memoryActive').checked = item ? item.enabled : !suggestion
  if (suggestion) {
    $('memoryLabel').placeholder = tr('为这条结论命名')
    if (suggestion.length > 1500) toast(tr('请选择必要的结论，最多 1500 字。'))
  }
  ;(item ? box : $('memoryLabel')).focus()
}
async function saveMemory(change) {
  if (memoryBusy || !sharedProfile || memoryRoom !== room) return
  const epoch = modalEpoch,
    scroll = formMode === 'memory' ? $('sheetBody').scrollTop : 0
  memoryBusy = true
  try {
    const m = await api(change.action === 'remove' ? 'memory_remove' : 'memory_save', {
      scope: memoryScope,
      revision: sharedProfile.revision,
      ...change,
    })
    if (room !== memoryRoom) return
    if (epoch === modalEpoch) {
      sharedProfile = m
      data.project.memory = {
        enabled: m.enabled,
        revision: m.revision,
        general: m.general.filter((i) => i.enabled).length,
        project: m.project.filter((i) => i.enabled).length,
      }
      memoryList(scroll)
    }
    sync().catch(fail)
  } finally {
    memoryBusy = false
  }
}
async function memoryAction(action, id) {
  if (memoryBusy) return
  switch (action) {
    case 'memory':
      return showMemory()
    case 'memoryTab':
      memoryScope = id
      return memoryList()
    case 'memoryAdd':
      return editMemory()
    case 'memoryEdit':
      return editMemory(id)
    case 'memoryToggle': {
      const i = sharedProfile[memoryScope].find((x) => x.id === id)
      return saveMemory({ action: 'toggle', id, enabled: !i.enabled })
    }
    case 'memoryPause':
      return saveMemory({ action: 'pause', scope: 'project', enabled: !sharedProfile.enabled })
    case 'memoryWrite':
      return saveMemory({
        action: 'write',
        id,
        label: $('memoryLabel').value.trim(),
        text: $('memoryText').value.trim(),
        enabled: $('memoryActive').checked,
      })
    case 'memoryRemove': {
      const i = sharedProfile[memoryScope].find((x) => x.id === id)
      return openModal(
        'memoryConfirm',
        tr('删除「') + i.label + tr('」？'),
        hint(
          (memoryScope === 'general'
            ? tr('这会移除其他项目共用的这条偏好。')
            : tr('这会移除本项目的这条记忆。')) +
            tr('重新同步时不会自动恢复。原有协作记录和 Codex 的记忆不受影响。'),
        ),
        btn('memoryEdit', tr('取消'), '', 'outline', tr('取消'), id) +
          btn('memoryDelete', tr('删除'), '', 'primary danger', tr('确认删除'), id),
        () => editMemory(id),
      )
    }
    case 'memoryDelete':
      return saveMemory({ action: 'remove', id })
    case 'memoryCapture': {
      const note = data.posts.find((x) => x.id === id)
      if (!note || note.kind !== 'note' || !note.ref) return
      const key = room,
        m = await api('memory')
      if (key !== room) return
      memoryRoom = key
      sharedProfile = m
      memoryScope = 'project'
      editMemory('', note.body)
    }
  }
}
