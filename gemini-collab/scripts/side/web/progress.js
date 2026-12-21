'use strict'
// One working step per Codex thread. Project scope only contains explicit summaries.
let asideMode = false,
  switchingScope = false,
  draftProgress = null,
  stepOnly = false
let workPage = null,
  workAction = '',
  workSaving = false
const phaseName = {
  idle: '',
  working: '进行中',
  pending: '待确认',
  running: '分析中',
  stopping: '停止中',
  review: '待核验',
  checked: '回复已核验',
  complete: '已完成',
}
function hasWorkDraft() {
  return !!($('text').value.trim() || files.length || quoteState.items.length)
}
function draftMismatch() {
  return (
    !approving &&
    !asideMode &&
    draftProgress !== null &&
    hasWorkDraft() &&
    draftProgress !== (data?.progress?.stepRev || '')
  )
}
function drawProgress() {
  const work = data?.progress
  $('workBar').hidden = !work
  if (!work) return
  const current = work.current
  const away = asideMode && !approving
  const row = $('workTitle')
  const caption = away
    ? '单独聊'
    : current
      ? current.title
      : work.last
        ? work.last.title
        : work.goal || '对齐项目进度'
  const status = away ? '独立记录' : current ? phaseName[work.phase] : work.last ? '已完成' : ''
  const step = current || work.last
  const name = !away && step ? '第 ' + step.number + ' 步 · ' + caption : caption
  const label = name + (status ? ' · ' + status : '')
  const detail = away
    ? '单独的聊天和草稿，不带入项目记忆和当前步骤'
    : current
      ? name + ' · ' + current.criterion
      : work.last
        ? label
        : '查看或更新项目进度'
  const key = JSON.stringify([
    label,
    work.unreviewed,
    current?.number,
    current?.criterion,
    away,
    current?.share,
    stepOnly,
  ])
  if (row.dataset.state !== key) {
    row.dataset.state = key
    row.innerHTML =
      ico(
        away ? 'MessageCircle' : current ? 'CircleDot' : work.last ? 'CircleCheck' : 'ListChecks',
      ) +
      (current && !away ? '<span class="stepIndex">第 ' + current.number + ' 步</span>' : '') +
      '<span class="clip grow">' +
      esc(caption) +
      '</span>' +
      (current && !away && !current.share ? ico('EyeOff') : '') +
      (status
        ? '<span class="workStatus">' +
          esc(status) +
          (current && !away && work.phase === 'review' && work.unreviewed > 1
            ? ' ' + work.unreviewed
            : '') +
          '</span>'
        : '') +
      ico('ChevronDown')
    // Keep the accessible name stable when the pointer reveals the longer explanation.
    row.setAttribute('aria-label', '协作进度 · ' + label)
    row.dataset.tip = detail
    if (!away && current) row.setAttribute('aria-description', '验收条件 · ' + current.criterion)
    else row.removeAttribute('aria-description')
    $('sideMode').textContent = away ? '回到协作' : '单独聊'
    $('sideMode').setAttribute('aria-pressed', String(away))
    $('sideMode').dataset.tip = away ? '回到主任务，恢复协作草稿' : '分开本次讨论的草稿与历史'
    $('sideMode').setAttribute('aria-description', $('sideMode').dataset.tip)
  }
  $('sideMode').disabled = !!approving || switchingScope || pressing || quoteBusy
  $('workTitle').disabled = switchingScope
  $('stepChange').hidden = !draftMismatch()
  if (!$('stepChange').hidden) $('stepChange').textContent = '步骤已更新 · 核对草稿'
}
async function flipScope() {
  if (approving || pressing || quoteBusy || switchingScope) return
  const key = room
  switchingScope = true
  compose()
  try {
    await flushDraft()
    if (key !== room) return
    if (draftState?.warning) {
      toast('请先处理本页的草稿提示。')
      return
    }
    asideMode = !asideMode
    stepOnly = false
    draftState = null
    loadLocal(null)
    $('search').value = search = ''
    $('searchbar').hidden = true
    data.posts = []
    data.otherBusy = false
    data.more = false
    version = ''
    drawQuotes()
    drawMessages(true)
    await Promise.all([loadDraft(), sync(true)])
    if (key === room) {
      drawModel()
      $('text').focus()
    }
  } finally {
    switchingScope = false
    compose()
  }
}
function workSection(label, value) {
  return value
    ? '<section class="workBlock"><div>' + esc(label) + '</div><p>' + esc(value) + '</p></section>'
    : ''
}
function workDetails(p) {
  const a = p.current
  return (
    '<div class="workDetails">' +
    (p.goal || p.milestone
      ? workSection('项目目标', p.goal) + workSection('项目里程碑', p.milestone)
      : '') +
    (a
      ? '<div class="stepHead"><strong>第 ' +
        a.number +
        ' 步</strong>' +
        tag(phaseName[p.phase], 'neutral') +
        '</div>' +
        workSection('正在做', a.title) +
        workSection('验收条件', a.criterion) +
        workSection('已确认', a.checkpoint) +
        '<div class="workNote">' +
        ico(a.share ? 'Link2' : 'EyeOff') +
        '<span>' +
        (a.share ? '提问时附本步摘要，可在预览中检查。' : '本步摘要仅本机可见。') +
        ' 单独聊和独立分析都不带摘要。</span></div>'
      : p.last
        ? workSection('上一步 · ' + p.last.title, p.last.result)
        : hint('用一句话说明正在解决的问题，再写下怎么判断它做完了。')) +
    '</div>'
  )
}
let workRequest = 0
function workSignature(p) {
  return JSON.stringify([p?.revision, p?.phase, p?.unreviewed, p?.marked])
}
async function progressSheet(refresh = false) {
  const old = room
  // A click event from the back button is not a passive refresh.
  const live = refresh === true
  const request = ++workRequest
  const epoch = live ? modalEpoch : openModal('progress', '协作进度', hint('正在读取本机进度…'))
  try {
    const p = await api('progress')
    if (old !== room || epoch !== modalEpoch || request !== workRequest || !$('sheet').open) return
    const scroll = $('sheetBody').scrollTop
    const opened = live
      ? Array.from($('sheetBody').querySelectorAll('details[open]'), (el) => el.dataset.number)
      : []
    const focus =
      live && $('sheet').contains(document.activeElement) ? document.activeElement.dataset : null
    workPage = p
    const a = p.current
    const past = p.history.slice(a ? 0 : 1)
    $('sheetBody').innerHTML =
      workDetails(p) +
      (a && p.unreviewed
        ? pick(
            'workPending',
            'Inbox',
            p.unreviewed + ' 条回复待核验',
            '只看这一阶段，建议需核实后再采用',
          )
        : '') +
      (a && !asideMode
        ? pick(
            'workFilter',
            'ListFilter',
            stepOnly ? '显示之前的步骤' : '只看本步',
            stepOnly ? '恢复协作时间线' : '临时收起其他步骤',
          )
        : '') +
      (a
        ? pick('workForm', 'SquarePen', '编辑本步', '修改验收条件、进展和摘要开关', 'update')
        : '') +
      pick(
        'workForm',
        'Folder',
        '项目目标与里程碑',
        '同一项目的其他对话也能查看，仅保留简短结论',
        'project',
      ) +
      (data.room.thread
        ? pick(
            'workRelay',
            'ArrowUpRight',
            '请 Codex 对齐进度',
            '把短指令放入主对话草稿或复制到剪贴板',
          )
        : '') +
      (past.length
        ? title('本对话最近完成') +
          past
            .map(
              (x) =>
                '<details class="workPast" data-number="' +
                x.number +
                '"><summary>' +
                esc(x.number + ' · ' + x.title) +
                '</summary>' +
                workSection('验收条件', x.criterion) +
                workSection('已确认结果', x.result) +
                '</details>',
            )
            .join('')
        : '')
    $('sheetFooter').innerHTML =
      btn('dismiss', '关闭', '', 'outline') +
      btn(
        'workForm',
        a ? '完成这一步' : '开始一步',
        a ? 'Check' : 'Plus',
        'primary',
        '',
        a ? 'finish' : 'start',
      )
    if (live) {
      for (const el of $('sheetBody').querySelectorAll('details'))
        el.open = opened.includes(el.dataset.number)
      if (focus?.action)
        Array.from($('sheet').querySelectorAll('button'))
          .find((el) => el.dataset.action === focus.action && el.dataset.id === focus.id)
          ?.focus({ preventScroll: true })
      $('sheetBody').scrollTop = scroll
    }
  } catch (e) {
    if (old !== room || epoch !== modalEpoch || request !== workRequest) return
    if (live) return toast('暂时无法刷新步骤，请重新打开查看')
    showError(epoch, e)
  }
}
function workField(key, label, placeholder, cap, value = '', rows = 1) {
  return (
    '<label class="workField"><span>' +
    esc(label) +
    '</span><textarea class="field" rows="' +
    rows +
    '" data-work="' +
    esc(key) +
    '" aria-label="' +
    esc(label) +
    '" maxlength="' +
    cap +
    '" placeholder="' +
    esc(placeholder) +
    '">' +
    esc(value) +
    '</textarea></label>'
  )
}
function workCheck(id, label, checked) {
  return (
    '<label class="workCheck"><input id="' +
    id +
    '" type="checkbox" ' +
    (checked ? 'checked' : '') +
    '><span>' +
    esc(label) +
    '</span></label>'
  )
}
function workForm(action) {
  const p = workPage,
    a = p.current
  workAction = action
  const done = action === 'finish',
    update = action === 'update',
    project = action === 'project'
  const prev = update ? a : {},
    enabled = (a || p.last)?.share ?? true
  const fields =
    workField(
      'title',
      done ? '下一步（选填）' : '当前一步',
      '例如，核对重建误差的归一化',
      100,
      prev.title,
      2,
    ) +
    workField(
      'criterion',
      done ? '下一步的验收条件' : '验收条件',
      '例如，同一组输入下，代码与手算一致',
      200,
      prev.criterion,
      2,
    ) +
    workField(
      'checkpoint',
      done ? '带入下一步的背景（选填）' : '已确认的进展（选填）',
      '只写已核实的事实和必要依据',
      420,
      prev.checkpoint,
      2,
    ) +
    workCheck('stepShare', '向 Gemini 提问时附上本步摘要', enabled)
  openModal(
    'progressForm',
    project ? '项目方向' : done ? '完成这一步' : update ? '编辑本步' : '开始新一步',
    project
      ? hint('本机同一项目的其他对话可查看。不会自动附在 Gemini 提问里。') +
          workField('goal', '项目目标', '最终希望做成什么', 160, p.goal, 2) +
          workField(
            'milestone',
            '项目里程碑',
            '其他对话也需要知道的已确认结论',
            420,
            p.milestone,
            3,
          )
      : done
        ? workSection('验收条件', a.criterion) +
          (p.unreviewed
            ? hint('还有 ' + p.unreviewed + ' 条回复未核验。结束本步后，未采纳的回复仍可回看。')
            : '') +
          workField('result', '已确认结果', '用一句话写下实际完成的结果和依据', 420, '', 3) +
          workCheck('publishStep', '同时更新本项目的里程碑', false) +
          '<details id="workContinue"><summary>紧接着开始下一步</summary>' +
          fields +
          '</details>'
        : fields + hint('只跟进这一件事。可以随时编辑，点保存不会调用模型。'),
    btn('backProgress', '返回', '', 'outline') +
      btn('workSave', done ? '确认完成' : '保存', 'Check', 'primary'),
    progressSheet,
  )
  $('sheetBody').querySelector('textarea')?.focus()
}
async function saveWork() {
  if (workSaving || !workPage) return
  const payload = { action: workAction, revision: workPage.revision }
  const closed = workAction === 'finish'
  const next = closed && $('workContinue').open
  if (next) payload.action = 'advance'
  for (const el of $('sheetBody').querySelectorAll('[data-work]')) {
    if (!next && closed && el.dataset.work !== 'result') continue
    payload[el.dataset.work] = el.value.trim()
  }
  if (closed) payload.publish = $('publishStep').checked
  if ((!closed && workAction !== 'project') || next) payload.share = $('stepShare').checked
  const key = room,
    epoch = modalEpoch
  workSaving = true
  try {
    await api('progress_save', { payload })
    if (room !== key) return
    if (epoch === modalEpoch) $('sheet').close()
    await sync(true)
  } finally {
    workSaving = false
  }
}
async function workCommand() {
  const p = workPage
  const text =
    '请对齐本对话的 Gemini 协作进度。先读现有步骤' +
    (p.current ? '（第 ' + p.current.number + ' 步）' : '') +
    '和标记待核验的回复，对照当前项目实况更新本步、验收条件与已确认进展。仅更新本机，不调用 Gemini。'
  let prompt = '请把下方指令粘贴到对应的 Codex 主对话。'
  if (hostApp?.canDraft()) {
    try {
      await hostApp.relay(text, false)
      $('sheet').close()
      return toast('已填入主对话，确认后发送')
    } catch {
      prompt = '未收到回执。请先检查主对话草稿，避免重复添加。'
    }
  } else {
    try {
      await copy(text)
      prompt = '已复制短指令，粘贴到对应 Codex 主对话即可。'
    } catch {}
  }
  openModal(
    'workInstruction',
    '接续主对话',
    hint(prompt) + raw(text),
    btn('dismiss', '完成', '', 'primary'),
    progressSheet,
  )
}
async function workClick(action, id) {
  if (action === 'workToggle') return flipScope()
  if (action === 'workForm') return workForm(id)
  if (action === 'workSave') return saveWork()
  if (action === 'workRelay') return workCommand()
  if (action === 'workFilter') {
    stepOnly = !stepOnly
    $('sheet').close()
    drawMessages(true)
    compose()
    return
  }
  if (action === 'workPending' && workPage.pending.length > 1) {
    const rows = workPage.pending.map((key, i) => {
      const post = data.posts.find((x) => x.id === key)
      const caption = post?.body?.trim().slice(0, 62) || '待核验的提问 ' + (i + 1)
      return pick(
        'workReviewOne',
        'MessageCircle',
        caption,
        post?.answer?.trim().slice(0, 80) || '查看 Gemini 的建议',
        key,
      )
    })
    return openModal(
      'workPending',
      '本步待核验',
      (workPage.unreviewed > rows.length
        ? hint('显示最近 ' + rows.length + ' 条，核验后可继续查看。')
        : '') + rows.join(''),
      '',
      progressSheet,
    )
  }
  if (action === 'workPending' || action === 'workReviewOne') {
    const key = action === 'workPending' ? workPage.pending[0] : id
    if (!key) return progressSheet()
    const epoch = openModal('workReview', '本步待核验', hint('读取所选回复…'), '', progressSheet)
    const item = await api('show', { id: key })
    if (epoch !== modalEpoch) return
    $('sheetBody').innerHTML =
      workSection('提问', item.body) + workSection('Gemini 的建议', item.answer)
    $('sheetFooter').innerHTML = btn(
      'handoff',
      '交给 Codex',
      'ArrowUpRight',
      'primary',
      '',
      item.id,
    )
    return
  }
  if (action === 'workDraft') {
    openModal(
      'workDraft',
      '步骤已更新',
      workDetails(data.progress) + hint('原草稿尚未发送。确认后保留输入和附件，并采用当前步骤。'),
      btn('dismiss', '返回', '', 'outline') + btn('workAccept', '使用当前步骤', 'Check', 'primary'),
    )
    workPage = data.progress
    return
  }
  if (action === 'workAccept') {
    if (workPage.stepRev !== data.progress.stepRev) throw Error('步骤又有变化，请重新检查。')
    draftProgress = workPage.stepRev
    saveSoon()
    $('sheet').close()
    return compose()
  }
  return progressSheet()
}
