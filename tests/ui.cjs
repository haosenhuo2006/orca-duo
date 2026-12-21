/* Offline UI test. Run with Playwright available and ORCA_CHROME pointing to Chrome. */
const { chromium } = require('playwright'),
  { spawn } = require('node:child_process')
const path = require('node:path'),
  fs = require('node:fs'),
  assert = require('node:assert/strict')
const q = [],
  errors = [],
  requests = [],
  handovers = []
const output = process.env.ORCA_TEST_DIR
const proc = spawn('/usr/bin/python3', ['-I', path.join(__dirname, 'fixture.py')], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
require('node:readline')
  .createInterface({ input: proc.stdout })
  .on('line', (line) => {
    const reply = JSON.parse(line),
      [ok, fail] = q.shift()
    if (reply.testError) fail(Error(reply.testError))
    else ok(reply)
  })
proc.on('exit', (code) => {
  for (const [, fail] of q) fail(Error('fixture exit ' + code))
})
function rpc(msg) {
  return new Promise((ok, fail) => {
    q.push([ok, fail])
    proc.stdin.write(JSON.stringify(msg) + '\n')
  })
}
async function render(p, mode = 'native', theme = 'dark', source = 'panel') {
  await p.emulateMedia({ colorScheme: theme, reducedMotion: 'no-preference' })
  if (mode !== 'native') {
    const r = await rpc({ test: mode })
    await p.goto(r.url)
    await p.locator('#shell:not([hidden])').waitFor()
    return p
  }
  const doc = await rpc({ test: 'doc' })
  const open = await rpc(
    source === 'file'
      ? {
          name: 'open_orcaduo',
          arguments: {
            file: { name: 'Gemini 协作.orcaduo', resourceUri: 'host-resource://test-marker' },
          },
        }
      : { name: 'gemini', arguments: {} },
  )
  assert.ok(open._meta?.orca?.handle, 'missing app-only UI handle')
  assert.ok(!JSON.stringify(open.content).includes('handle'))
  await p.exposeFunction('hostTool', (x) => rpc(x))
  await p.exposeFunction('onMessage', (params) => handovers.push(params))
  await p.route('http://127.0.0.1:47861/host-test', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><style>body{margin:0}iframe{inset:0;width:100%;height:100%;border:0;position:absolute}</style>',
    }),
  )
  await p.goto('http://127.0.0.1:47861/host-test')
  await p.evaluate(
    ({ doc, open, theme, source }) => {
      const f = document.createElement('iframe')
      f.setAttribute('sandbox', 'allow-scripts allow-forms')
      f.srcdoc = doc
      window.changeTheme = (theme) =>
        f.contentWindow.postMessage(
          { jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { theme } },
          '*',
        )
      window.addEventListener('message', async (e) => {
        const { id, method, params } = e.data || {}
        if (e.source !== f.contentWindow) return
        let result = {}
        if (method === 'ui/initialize') {
          result = {
            protocolVersion: '2026-01-26',
            hostInfo: { name: 'test-shell', version: '1' },
            hostContext: {
              theme,
              displayMode: source === 'inline' ? 'inline' : 'fullscreen',
              availableDisplayModes: ['inline', 'fullscreen'],
            },
            hostCapabilities: {
              serverTools: {},
              message: { text: {} },
              experimental: { 'openai/message': {} },
            },
          }
        } else if (method === 'ui/notifications/initialized') {
          f.contentWindow.postMessage(
            { jsonrpc: '2.0', method: 'ui/notifications/tool-result', params: open },
            '*',
          )
          return
        } else if (method === 'ui/request-display-mode') {
          result = { mode: params.mode }
        } else if (method === 'tools/call') {
          result = await window.hostTool(params)
        } else if (method === 'ui/message') {
          await window.onMessage(params)
        } else return
        f.contentWindow.postMessage({ jsonrpc: '2.0', id, result }, '*')
      })
      document.body.append(f)
    },
    { doc, open, theme, source },
  )
  const frame = p.frameLocator('iframe')
  await frame.locator('#shell:not([hidden])').waitFor()
  return frame
}
async function checkPresence(stage, mode, entry) {
  let r
  for (let n = 0; n < 60; n++) {
    r = await rpc({ test: 'surface' })
    if (
      r.surface === 'native' &&
      r.native.stage === stage &&
      r.native.mode === mode &&
      r.native.entry === entry
    ) {
      assert.equal(r.native.host, 'test')
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 75))
  }
  throw Error('missing native stage: ' + stage + ' ' + JSON.stringify(r))
}
function hook(p) {
  p.setDefaultTimeout(5500)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (!/^(data:|about:|http:\/\/127\.0\.0\.1:)/.test(r.url())) requests.push(r.url().slice(0, 50))
  })
  p.on('console', (r) => {
    if (r.type() === 'error') console.warn('console', r.text().slice(0, 170))
  })
}
async function shot(p, name) {
  if (!output) return
  await p.mouse.move(1, 1)
  for (const frame of p.frames())
    await frame.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {})),
      )
    })
  await p.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' })
}
async function main() {
  const browser = await chromium.launch({
    executablePath:
      process.env.ORCA_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: true,
    args: [
      '--no-first-run',
      '--disable-background-networking',
      '--force-device-scale-factor=' + (process.env.ORCA_DENSITY || '1'),
    ],
  })
  try {
    const ctx = await browser.newContext({
      viewport: { width: 442, height: 824 },
      deviceScaleFactor: Number(process.env.ORCA_DENSITY || 1),
      locale: process.env.ORCA_TEST_ENGLISH ? 'en-US' : 'zh-CN',
    })
    if (process.env.ORCA_TEST_ENGLISH === '1') {
      await require('./english.cjs')(ctx, {
        rpc,
        hook,
        shot,
        render,
        checkPresence,
        handovers,
        quoteIntoDraft,
      })
      assert.deepEqual(errors, [])
      assert.deepEqual(requests, [])
      return
    }
    if (process.env.ORCA_TEST_APPBRIDGE) {
      await require('./bridge.cjs')(ctx, { rpc, hook, checkPresence })
      assert.deepEqual(errors, [])
      assert.deepEqual(requests, [])
      return
    }
    const p = await ctx.newPage()
    hook(p)
    const f = await render(p),
      loc = (s) => f.locator(s)
    await loc('.post.gem .katex').first().waitFor()
    await checkPresence('rendered', 'fullscreen', 'panel')
    assert.equal(await loc('#expandPanel').isVisible(), false)
    await loc('#bound').click()
    await loc('#sheet').getByText('原生插件 · 会话侧栏 · 已关联当前对话').waitFor()
    await checkPresence('interactive', 'fullscreen', 'panel')
    await loc('#sheet [data-action=dismiss]').last().click()
    console.log('post-paint and interaction signals PASS')
    console.log(
      'host and panel layout',
      await Promise.all(
        p
          .frames()
          .map((x) =>
            x.evaluate(() => [
              innerWidth,
              innerHeight,
              devicePixelRatio,
              document.documentElement.clientWidth,
              document.querySelector('iframe')?.getBoundingClientRect().width,
            ]),
          ),
      ),
    )
    if (process.env.ORCA_TEST_RENDERER === '1') {
      await require('./renderer.cjs')(ctx, p, loc, rpc)
      assert.deepEqual(errors, [])
      assert.deepEqual(requests, [])
      return
    }
    const tasks = require('./roles.json')
    const mismatches = await loc('#shell').evaluate((_, cases) => {
      const result = []
      for (const [expected, rows] of Object.entries(cases))
        for (const body of rows) {
          const plan = rolePlan(body, 'peer')
          if ((plan.boundary || plan.role) !== expected) result.push({ expected, body, plan })
        }
      return result
    }, tasks)
    assert.deepEqual(mismatches, [])
    console.log('role cases in client PASS', Object.values(tasks).flat().length)
    await shot(p, 'native')
    await quoteWorkflow(p, loc)
    await stepWorkflow(p, loc)
    await loc('[data-action=more]').click()
    await loc('#popup [data-action=memory]').click()
    await loc('#sheet .memoryEntry').first().waitFor()
    assert.equal(await loc('.memoryEntry').count(), 4)
    await shot(p, 'memory')
    await loc('[data-action=memoryTab][data-id=project]').click()
    assert.equal(await loc('.memoryEntry').count(), 1)
    await loc('[data-action=memoryAdd]').click()
    await loc('#memoryLabel').fill('维度约定')
    await loc('#memoryText').fill('测试专用约定 NHWC')
    await loc('[data-action=memoryWrite]').click()
    await loc('.memoryEntry').filter({ hasText: 'NHWC' }).waitFor()
    await loc('#sheet [data-action=dismiss]').last().click()
    await loc('#text').fill('检查资料')
    await loc('#preview').click()
    await loc('#sheetBody pre').filter({ hasText: '测试专用约定 NHWC' }).waitFor()
    await p.keyboard.press('Escape')
    await loc('#text').fill('')
    await loc('.post [data-action=memoryCapture]').last().click()
    assert.equal(await loc('#memoryActive').isChecked(), false)
    await loc('#back').click()
    await loc('.memoryEntry').filter({ hasText: 'NHWC' }).click()
    await loc('[data-action=memoryRemove]').click()
    await loc('[data-action=memoryDelete]').click()
    await loc('[data-action=memoryPause]').waitFor()
    assert.equal(await loc('.memoryEntry').count(), 1)
    await loc('[data-action=memoryPause]').click()
    await loc('[data-action=memoryPause][aria-checked=false]').waitFor()
    await loc('[data-action=memoryPause]').click()
    await loc('[data-action=memoryPause][aria-checked=true]').waitFor()
    await p.keyboard.press('Escape')
    console.log('shared preferences, project memory, preview, opt-in capture, deletion, pause PASS')
    await loc('#model').click()
    await loc('[data-action=setEffort]').first().waitFor()
    await shot(p, 'picker')
    assert.equal(await loc('[data-action=setEffort]').count(), 4)
    await loc('[data-id="gemini-4-carbon"]').click()
    await loc('[data-id="gemini-4-carbon-high"]').click()
    await loc('#model').filter({ hasText: 'High' }).waitFor()
    assert.equal((await rpc({ test: 'status' })).project.slug, 'gemini-4-carbon-high')
    await loc('#roleButton').click()
    await loc('[data-id=independent]').click()
    await loc('#roleButton').filter({ hasText: '独立分析' }).waitFor()
    assert(await loc('#depth').isDisabled())
    await loc('#roleButton').click()
    await loc('[data-id=peer]').click()
    await loc('#roleButton').filter({ hasText: '自动分工' }).waitFor()
    await loc('#text').fill('请给老师写一条组会进度消息，只说已完成的部分。')
    await loc('#roleButton').filter({ hasText: '文字主笔' }).waitFor()
    await loc('#roleButton').click()
    assert.equal(await loc('[data-action=setRole]').count(), 8)
    assert.equal(
      await loc('[data-action=roleScope][aria-checked=true]').getAttribute('data-id'),
      'turn',
    )
    await shot(p, 'roles')
    await p.keyboard.press('Escape')
    await loc('#model').click()
    await loc('#popup [data-action=writingModel]').click()
    await loc('#sheetBody [data-action=pinWriting][data-id="gemini-4-neon-medium"]').click()
    await loc('#model').filter({ hasText: 'Neon' }).waitFor()
    await loc('#preview').click()
    await loc('#sheetBody pre').first().filter({ hasText: 'gemini-4-neon-medium' }).waitFor()
    assert((await loc('#sheetBody').textContent()).includes('写作专用型号'))
    await p.keyboard.press('Escape')
    await loc('#text').fill('复核这个推导。')
    await loc('#model').filter({ hasText: 'Carbon' }).waitFor()
    await loc('#text').fill('帮我润色一下周报。')
    await loc('#model').filter({ hasText: 'Neon' }).waitFor()
    await loc('#model').click()
    await loc('#popup [data-action=setEffort][data-id="gemini-4-neon-high"]').click()
    await loc('#model').filter({ hasText: 'High' }).waitFor()
    const latest = (await rpc({ test: 'status' })).project
    assert.equal(latest.writingModel, 'gemini-4-neon-high')
    assert.equal(latest.slug, 'gemini-4-carbon-high')
    await loc('#model').click()
    await loc('#popup [data-action=writingModel]').click()
    await shot(p, 'writing')
    await loc('#sheetBody [data-action=pinWriting][data-id=""]').click()
    await loc('#model').filter({ hasText: 'Carbon' }).waitFor()
    assert.equal((await rpc({ test: 'status' })).project.writingModel, '')
    await loc('#text').fill('请给老师写一条组会进度消息，只说已完成的部分。')
    await loc('#roleButton').click()
    console.log('optional separate writing model, effort change and reset PASS')
    await loc('[data-action=roleScope][data-id=project]').click()
    await loc('[data-action=roleScope][data-id=turn]').click()
    await loc('[data-action=setRole][data-id=editor]').click()
    await loc('#roleButton').filter({ hasText: '轻润色' }).waitFor()
    assert.equal((await rpc({ test: 'status' })).project.role, 'peer')
    await loc('#preview').click()
    await loc('#sheetBody pre').filter({ hasText: '文字编辑' }).waitFor()
    assert((await loc('#sheetBody').textContent()).includes('保留原意'))
    await p.keyboard.press('Escape')
    await loc('#roleButton').click()
    await loc('[data-action=roleScope][data-id=project]').click()
    await loc('[data-action=setRole][data-id=peer]').click()
    await loc('#roleButton').filter({ hasText: '文字主笔' }).waitFor()
    await loc('#preview').click()
    await loc('#sheetBody pre').filter({ hasText: '文字初稿' }).waitFor()
    await p.keyboard.press('Escape')
    await loc('#text').fill('我想自己推导，先只给一个提示。')
    await loc('#roleButton').filter({ hasText: '一步提示' }).waitFor()
    await loc('#text').fill('只排版，原文别改。')
    await loc('#roleButton').filter({ hasText: '只排版' }).waitFor()
    await loc('#text').fill('')
    console.log('role prediction, per-turn/project selection, preview, learning & layout PASS')
    await loc('#depth').click()
    assert.equal(await loc('[data-action=chooseDepth]').count(), 4)
    await p.keyboard.press('Escape')
    await loc('#compute').click()
    await loc('[data-action=setCompute][data-id=local]').click()
    await loc('[data-action=setCompute].selected[data-id=local]').waitFor()
    await loc('[data-action=setCompute][data-id=colab]').click()
    await loc('[data-action=setCompute].selected[data-id=colab]').waitFor()
    await p.keyboard.press('Escape')
    await loc('#text').focus()
    await p.evaluate(() => window.changeTheme('light'))
    await loc('html[data-theme=light]').waitFor()
    await shot(p, 'light')
    await loc('[data-action=add]').click()
    await loc('#popup [data-action=files]').click()
    await loc('#listing [data-action=chooseFile]').first().click()
    await loc('#selection').waitFor()
    await loc('[data-action=attachSelection]').click()
    await loc('#text').fill('测试公式和上下文。')
    await loc('#preview').click()
    await loc('#sheetBody pre').last().waitFor()
    assert((await loc('#sheetBody').textContent()).includes('测试公式'))
    await p.keyboard.press('Escape')
    await loc('#text').fill('')
    await loc('[data-action=removefile]').click()
    await loc('#text').press('Escape')
    for (const width of [280, 320, 375, 430, 780]) {
      await p.setViewportSize({ width, height: 710 })
      const overflow = await loc('#shell').evaluate((el) =>
        Array.from(el.querySelectorAll('main,#editor,.head,.actions,.rail,footer,.post,.postbody'))
          .filter((n) => n.scrollWidth > n.clientWidth + 2)
          .map((n) => [n.className || n.id, n.scrollWidth, n.clientWidth]),
      )
      assert.deepEqual(overflow, [], width + ' overflow ' + JSON.stringify(overflow))
    }
    console.log(
      'host theme, models, effort, independent, preview, compute & 5 responsive sizes PASS',
    )
    await p.setViewportSize({ width: 442, height: 824 })
    const d = await ctx.newPage()
    hook(d)
    await d.setViewportSize({ width: 1250, height: 810 })
    await render(d, 'desktop', 'light')
    await d.locator('#context .pick').first().waitFor()
    await shot(d, 'desktop')
    assert.equal(await d.locator('#projects button').count(), 7)
    await d.locator('#threadLabel').click()
    await d.locator('#sheet [data-action=bind]').first().waitFor()
    await d.keyboard.press('Escape')
    await d.close()
    const b = await ctx.newPage()
    hook(b)
    await render(b, 'empty', 'light')
    await shot(b, 'empty')
    await render(b, 'panel', 'dark')
    await b.locator('.gem').first().waitFor()
    await shot(b, 'browser')
    await b.close()
    console.log('native, desktop, fallback, empty and thread selection PASS')
    if (!process.env.ORCA_QUICK) {
      // Keep action checks in a fresh host. Repeatedly resizing a sandboxed srcdoc frame
      // can leave Chromium sending pointer events to its parent even at the new coordinates.
      await p.close()
      for (const source of ['file', 'inline']) {
        const temp = await ctx.newPage()
        hook(temp)
        const ui = await render(temp, 'native', 'dark', source)
        await checkPresence(
          'rendered',
          source === 'inline' ? 'inline' : 'fullscreen',
          source === 'file' ? 'file' : 'panel',
        )
        if (source === 'inline') {
          await ui.locator('#expandPanel').click()
          await ui.locator('#expandPanel').waitFor({ state: 'hidden' })
          await checkPresence('interactive', 'fullscreen', 'panel')
        } else {
          await ui.locator('#model').click()
          await ui.locator('#popup [data-action=modelInfo]').waitFor()
          await checkPresence('interactive', 'fullscreen', 'file')
        }
        await temp.close()
      }
      console.log('dedicated file handler, inline expansion & authenticated status PASS')
      const activePage = await ctx.newPage()
      hook(activePage)
      const activeFrame = await render(activePage, 'native', 'light')
      await extended(activePage, activeFrame, (selector) => activeFrame.locator(selector), ctx)
      await activePage.close()
      const result = await rpc({ test: 'disable_renderer' })
      assert.equal(result, process.env.ORCA_TEST_SERVER ? 'false' : 'fixture')
      const fallback = await ctx.newPage()
      hook(fallback)
      await render(fallback, 'panel', 'light')
      assert.equal(await fallback.locator('#text').inputValue(), '第二个窗口的新草稿')
      await fallback.locator('.gem').filter({ hasText: '模拟回复' }).first().waitFor()
      assert.equal((await rpc({ test: 'status' })).project.slug, 'gemini-4-carbon-high')
      await fallback.locator('#text').fill('验证兼容页签')
      await fallback.locator('#text').press('Enter')
      await fallback.locator('#status .live').waitFor()
      await fallback.locator('#status .live').waitFor({ state: 'hidden' })
      const turn = (await rpc({ test: 'status' })).posts.at(-1)
      assert.equal(turn.state, 'done')
      assert.equal(turn.body, '验证兼容页签')
      await fallback.close()
      console.log(
        'fallback after host shutdown, shared draft, timeline, model and new submit PASS',
        result,
      )
    }
    assert.deepEqual(
      handovers.filter((x) => x._meta?.['openai/message']?.send !== false),
      [],
    )
    assert.deepEqual(requests, [])
    assert.deepEqual(errors, [])
    console.log('PASS · no external page requests or unhandled JS errors')
  } finally {
    await browser.close()
  }
}
async function stepCommand(args) {
  const reply = await rpc(
    args
      ? { name: 'gemini_progress', arguments: args }
      : { name: 'gemini_status', arguments: { view: 'progress' } },
  )
  assert(!reply.isError, JSON.stringify(reply))
  return JSON.parse(reply.content[0].text)
}
async function stepWorkflow(p, loc) {
  const fresh = await stepCommand()
  assert.equal(fresh.current, null)
  const title = '对齐两项损失的归一化'
  const base = await stepCommand({
    action: 'start',
    revision: fresh.revision,
    title,
    goal: '确认 VAE 的训练目标与评估口径',
    criterion: '固定同一批样本，逐项核对公式和代码。',
    checkpoint: '重建误差按像素求和，KL 项按样本求均值。',
  })
  await loc('#workTitle').filter({ hasText: title }).waitFor({ timeout: 9000 })
  await loc('#workTitle').hover()
  await loc('#hintbox').filter({ hasText: base.current.criterion }).waitFor()
  assert((await loc('#workTitle').getAttribute('aria-label')).includes('进行中'))
  assert(
    (await loc('#workTitle').getAttribute('aria-description')).includes(base.current.criterion),
  )
  await loc('#workTitle').click()
  await loc('[data-action=workForm][data-id=update]').waitFor()
  assert((await loc('#sheetBody').innerText()).includes(base.goal))
  await shot(p, 'work-sheet')
  await loc('[data-action=workFilter]').click()
  await loc('#messages .empty').waitFor()
  await loc('#workTitle').click()
  await loc('[data-action=workFilter]').click()
  await loc('#text').fill('这一步还缺什么验证？')
  await loc('#preview').click()
  await loc('#sheetBody pre').last().filter({ hasText: title }).waitFor()
  const content = await loc('#sheetBody pre').last().innerText()
  assert(!content.includes(base.goal) && content.includes(base.current.criterion))
  await p.keyboard.press('Escape')
  await loc('#text').focus()
  await loc('.stepStart').filter({ hasText: base.current.criterion }).waitFor()
  await shot(p, 'work')
  await loc('#sideMode').click()
  // The label changes while the draft is still loading. Disabled buttons do
  // not schedule hover tips, so interact only once the switch has finished.
  await loc('#sideMode:enabled').filter({ hasText: '回到协作' }).waitFor()
  await loc('#text:not([readonly])').waitFor()
  assert.equal(await loc('#workTitle').getAttribute('aria-description'), null)
  assert(!(await loc('#workTitle').getAttribute('aria-label')).includes(title))
  await p.mouse.move(1, 1)
  await loc('#sideMode').hover()
  await loc('#hintbox').filter({ hasText: '回到主任务' }).waitFor()
  assert.equal(
    await loc('#workBar').getByRole('button', { name: '回到协作', exact: true }).count(),
    1,
  )
  assert.equal(await loc('#text').inputValue(), '')
  assert.equal(await loc('.post').count(), 0)
  await shot(p, 'work-aside')
  await loc('#text').fill('单独聊的临时问题')
  await loc('#preview').click()
  await loc('#sheetBody pre').last().filter({ hasText: '单独聊的临时问题' }).waitFor()
  const side = await loc('#sheetBody pre').last().innerText()
  assert(!side.includes(title) && !side.includes('当前项目记忆'))
  await p.keyboard.press('Escape')
  await quoteIntoDraft([1])
  await loc('#quoteList .quoteRow').waitFor({ state: 'attached', timeout: 8000 })
  assert(!(await loc('#quoteList').isVisible()))
  await loc('#sideMode').click()
  await loc('#text:not([readonly])').waitFor()
  assert.equal(await loc('#text').inputValue(), '这一步还缺什么验证？')
  await loc('#quoteList .quoteRemove').click()
  await loc('#quoteList .quoteRow').waitFor({ state: 'detached' })
  await loc('#sideMode').click()
  await loc('#text:not([readonly])').waitFor()
  assert.equal(await loc('#text').inputValue(), '单独聊的临时问题')
  await loc('#text').fill('')
  await loc('#sideMode').click()
  await loc('#text:not([readonly])').waitFor()
  await loc('#workTitle').click()
  await loc('[data-action=workForm][data-id=update]').waitFor()
  const update = await stepCommand({
    action: 'update',
    revision: base.revision,
    criterion: '固定一组输入，逐项核对结果。',
  })
  await loc('.workDetails')
    .filter({ hasText: '固定一组输入，逐项核对结果。' })
    .waitFor({ timeout: 9000 })
  await p.keyboard.press('Escape')
  await loc('#stepChange').waitFor({ timeout: 9000 })
  assert(await loc('#send').isDisabled())
  await loc('#stepChange').click()
  await loc('[data-action=workAccept]').click()
  await loc('#send:enabled').waitFor()
  assert.equal(await loc('#text').inputValue(), '这一步还缺什么验证？')
  await loc('#text').fill('')
  await loc('#workTitle').click()
  await loc('[data-action=workForm][data-id=finish]').click()
  await loc('[data-work=result]').fill('已确认两个损失项的统计维度不同。')
  await loc('#publishStep').check()
  await loc('#workContinue summary').click()
  await loc('[data-work=title]').fill('验证改变分辨率时的尺度')
  await loc('[data-work=criterion]').fill('比较两种尺寸对应的实际损失')
  await loc('[data-action=workSave]').click()
  await loc('#sheet').waitFor({ state: 'hidden', timeout: 6000 })
  await loc('#workTitle').filter({ hasText: '验证改变分辨率时的尺度' }).waitFor()
  const next = await stepCommand()
  assert(next.revision !== update.revision)
  assert.equal(next.current.number, 2)
  assert.equal(next.history.length, 1)
  assert.equal(next.milestone, next.history[0].result)
  assert.equal(next.current.checkpoint, '')
  await loc('#workTitle').click()
  await loc('#sheet .workPast').waitFor()
  await shot(p, 'work-next')
  await p.keyboard.press('Escape')
  console.log(
    'Codex → current step, isolated aside drafts, selective prompt, stale draft, verified transition → project PASS',
  )
}
async function quoteIntoDraft(n) {
  const result = await rpc({
    name: 'gemini_quote',
    arguments: { ids: n.map((i) => '00000000-0000-0000-0000-' + String(i).padStart(12, '0')) },
  })
  assert(!result.isError, JSON.stringify(result))
  const receipt = JSON.parse(result.content[0].text)
  assert.equal(receipt.sent, false)
  assert.equal(receipt.native.acceptsQuotes, true)
  assert(!JSON.stringify(receipt).includes('图像变大'))
  return receipt
}
async function quoteWorkflow(p, loc) {
  const question = '换个角度解释这段话。'
  const before = await rpc({ test: 'status' })
  await loc('#text').fill(question)
  await loc('#text').evaluate((el) => el.setSelectionRange(2, 2))
  assert.equal((await quoteIntoDraft([1])).added, 1)
  await loc('#quoteList .quoteBody')
    .filter({ hasText: '重建误差对像素' })
    .waitFor({ timeout: 9000 })
  assert.equal(await loc('#text').inputValue(), question)
  assert.equal(await loc('#text').evaluate((el) => el.selectionStart), 2)
  assert.equal((await quoteIntoDraft([1])).added, 0)
  await shot(p, 'quote')
  await loc('#preview').click()
  await loc('#sheetBody pre').last().filter({ hasText: '主对话引用' }).waitFor()
  assert.equal((await quoteIntoDraft([2])).added, 1)
  await loc('#sheetFooter [data-action=preview]').waitFor({ timeout: 9000 })
  assert.equal(await loc('#sheetFooter [data-action=send]').count(), 0)
  await loc('#sheetFooter [data-action=preview]').click()
  await loc('#sheetBody pre').last().filter({ hasText: '图像变大' }).waitFor()
  await p.keyboard.press('Escape')
  await loc('#quoteList .quoteBody').last().click()
  await loc('#selection').fill('只保留这段文字。')
  await loc('#sheet [data-action=attachSelection]').click()
  await loc('#quoteList .quoteBody').filter({ hasText: '只保留这段文字' }).waitFor()
  await loc('#quoteList [data-action=removeQuote]').last().click()
  await loc('#quoteList .quoteRow:nth-child(2)').waitFor({ state: 'detached' })
  await loc('#editor').evaluate((el) => {
    const dt = new DataTransfer()
    dt.setData('text/plain', '可拖入的选中原文 <script> & \\alpha')
    dt.setData('text/html', '<b>不应该被解析</b>')
    for (const type of ['dragover', 'drop']) {
      const e = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt })
      el.dispatchEvent(e)
      if (!e.defaultPrevented) throw Error('drop disabled')
    }
  })
  await loc('#quoteList .quoteBody').filter({ hasText: '<script>' }).waitFor()
  assert.equal(await loc('#quoteList script').count(), 0)
  await loc('#preview').click()
  await loc('#sheetBody pre').last().filter({ hasText: '<script>' }).waitFor()
  assert(!(await loc('#sheetBody').innerText()).includes('不应该被解析'))
  await p.keyboard.press('Escape')
  for (const width of [280, 320, 375, 442]) {
    await p.setViewportSize({ width, height: 824 })
    assert(await loc('#quoteList').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
  }
  await shot(p, 'quote-pair')
  for (let i = 2; i > 0; i--) {
    await loc('#quoteList .quoteRemove').last().click()
    await loc('#quoteList .quoteRow:nth-child(' + i + ')').waitFor({ state: 'detached' })
  }
  assert.equal(await loc('#text').inputValue(), question)
  assert.equal((await rpc({ test: 'status' })).posts.length, before.posts.length)
  await loc('#text').fill('')
  console.log(
    'Quote via MCP, duplicate, caret, stale preview, edit, remove, drag, responsive, no send PASS',
  )
}
async function extended(p, f, loc, ctx) {
  await quoteIntoDraft([3])
  await loc('#quoteList .quoteBody').waitFor()
  await loc('#text').fill('输入法候选词')
  await loc('#text').evaluate((el) =>
    el.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }),
    ),
  )
  assert.equal(await loc('#text').inputValue(), '输入法候选词')
  await loc('#text').press('Shift+Enter')
  assert.equal(await loc('#text').inputValue(), '输入法候选词\n')
  await loc('#text').fill('写一条给同学的微信。仅供测试。')
  await loc('#text').press('Enter')
  await loc('#status .live').waitFor()
  await loc('#workTitle').filter({ hasText: '待核验' }).waitFor()
  await loc('#workTitle').click()
  await loc('[data-action=workPending]').click()
  await loc('#sheetBody').filter({ hasText: '仅供测试' }).waitFor()
  await loc('#sheetFooter [data-action=handoff]').click()
  await loc('.toolbar .sage').last().waitFor()
  assert.equal(handovers.length, 1)
  assert.equal(handovers[0]._meta['openai/message'].target, 'active')
  assert.equal(handovers[0]._meta['openai/message'].send, false)
  assert(!JSON.stringify(handovers).includes('模拟回复'))
  assert(!JSON.stringify(handovers).includes('仅供测试'))
  assert(JSON.stringify(handovers).includes('保留自然的原句'))
  assert((await loc('.post.gem .posthead').last().innerText()).includes('文字主笔'))
  assert.equal((await rpc({ test: 'status' })).project.role, 'peer')
  assert.equal(await loc('.rich img').count(), 0)
  const req = (await rpc({ test: 'status' })).posts.at(-1)
  assert.equal(req.state, 'done')
  assert.equal(req.attachments[0].name, '主对话引用')
  const beforeReview = await stepCommand()
  assert.deepEqual(beforeReview.marked, [req.id])
  const reviewed = await rpc({
    name: 'codex_review',
    arguments: { ref: req.id, body: '已按项目原稿核对。' },
  })
  assert(!reviewed.isError, JSON.stringify(reviewed))
  await loc('#workTitle').filter({ hasText: '已核验' }).waitFor()
  assert.equal((await stepCommand()).current.number, 2)
  await loc('#sideMode').click()
  await loc('#text:not([readonly])').waitFor()
  await loc('#text').fill('独立的模拟消息')
  await loc('#text').press('Enter')
  await loc('#status .live').waitFor()
  await loc('#sideMode').click()
  await loc('#status [data-action=workToggle]').waitFor()
  assert.equal(await loc('#messages').getByText('独立的模拟消息').count(), 0)
  await loc('#status').waitFor({ state: 'hidden' })
  await loc('#sideMode').click()
  await loc('#messages').getByText('独立的模拟消息').waitFor()
  assert.equal(
    await loc('#messages')
      .getByText(/仅供测试/)
      .count(),
    0,
  )
  await loc('#sideMode').click()
  await loc('#text:not([readonly])').waitFor()
  assert.equal((await stepCommand()).unreviewed, 0)
  assert.equal(await loc('#messages').getByText('独立的模拟消息').count(), 0)
  console.log('Step reply → review → verified in place, separate question and busy state PASS')
  const step = await stepCommand()
  const closedResult = '已核对本步，在当前对话保留结果。'
  await loc('#workTitle').click()
  await loc('.workDetails').filter({ hasText: step.current.criterion }).waitFor()
  const closed = await stepCommand({
    action: 'finish',
    revision: step.revision,
    result: closedResult,
    publish: false,
  })
  assert.equal(closed.phase, 'complete')
  assert.equal(closed.milestone, step.milestone)
  assert.equal(closed.last.id, step.current.id)
  await loc('.workDetails').filter({ hasText: closedResult }).waitFor({ timeout: 9000 })
  await p.keyboard.press('Escape')
  await loc('#workTitle').filter({ hasText: '已完成' }).waitFor()
  await loc('#sideMode').hover()
  await loc('#workTitle').hover()
  await loc('#hintbox').filter({ hasText: step.current.title }).waitFor()
  const accessible = await loc('#workTitle').getAttribute('aria-label')
  assert(accessible.includes(step.current.title) && accessible.includes('已完成'))
  assert.equal(await loc('#workTitle').getAttribute('aria-description'), null)
  console.log('Local finish, live detail, tooltip and stable accessible name PASS')
  assert.equal(await loc('#quoteList .quoteRow').count(), 0)
  await rpc({ test: 'ask' })
  await loc('[data-action=approveEdit]').waitFor()
  await loc('[data-action=approveEdit]').click()
  await loc('#approval').waitFor()
  assert.equal(await loc('#text').inputValue(), '本地草稿测试')
  await quoteIntoDraft([2])
  await loc('#quoteList .quoteRow').waitFor({ state: 'attached' })
  assert(!(await loc('#quoteList').isVisible()))
  await loc('#preview').click()
  await loc('#sheetBody pre').last().waitFor()
  assert(!(await loc('#sheetBody pre').last().innerText()).includes('图像变大后，误差如何变化'))
  await p.keyboard.press('Escape')
  await p.bringToFront()
  await loc('#model').click()
  await loc('#popup.modelMenu').waitFor()
  assert.equal(await loc('#popup [data-action=writingModel]').count(), 0)
  await loc('#popup [data-action=setFamily][data-id="gemini-4-neon"]').click()
  await loc('#popup [data-action=setEffort][data-id="gemini-4-neon-medium"]').click()
  await loc('#model').filter({ hasText: 'Neon' }).waitFor()
  assert.equal((await rpc({ test: 'status' })).project.slug, 'gemini-4-carbon-high')
  await loc('#text').press('Enter')
  assert.equal((await rpc({ test: 'status' })).posts.at(-1).state, 'pending')
  await loc('#status [data-action=stop]').click()
  await loc('#approval').waitFor({ state: 'hidden' })
  assert.equal((await rpc({ test: 'status' })).posts.at(-1).state, 'cancelled')
  await loc('#quoteList .quoteRemove').click()
  await loc('#quoteList .quoteRow').waitFor({ state: 'detached' })
  await loc('#text').fill('恢复草稿测试')
  await loc('#text').blur()
  await loc('#text').evaluate(async (el) => {
    await new Promise((r) => requestAnimationFrame(() => r()))
  })
  const temp = await ctx.newPage()
  hook(temp)
  await render(temp, 'panel', 'light')
  await temp.locator('#text').waitFor()
  assert.equal(await temp.locator('#text').inputValue(), '恢复草稿测试')
  await temp.locator('#text').fill('第二个窗口的新草稿')
  await temp.locator('#text').blur()
  await temp.reload()
  await temp.locator('#text').waitFor()
  assert.equal(await temp.locator('#text').inputValue(), '第二个窗口的新草稿')
  await loc('#text').fill('不同草稿')
  await loc('#text').blur()
  await loc('#draftState').filter({ hasText: '冲突' }).waitFor()
  await loc('#draftState').click()
  await loc('[data-action=restoreOther]').click()
  await loc('#sheet').waitFor({ state: 'hidden' })
  assert.equal(await loc('#text').inputValue(), '第二个窗口的新草稿')
  await temp.close()
  console.log('cross-window draft recovery, version conflict resolution PASS')
  console.log('IME protection, streaming, draft transfer, XSS, pending/edit/cancel PASS')
}
main()
  .catch((e) => {
    console.error(
      String(e).slice(0, 200),
      String(e)
        .slice(-1400)
        .replaceAll(/\b[A-Za-z0-9_-]{32,}\b/g, '…'),
      errors,
    )
    process.exitCode = 1
  })
  .finally(async () => {
    try {
      await rpc({ test: 'quit' })
    } finally {
      proc.stdin.end()
    }
  })
