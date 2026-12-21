// Exercise the packaged resource in a sandboxed, storage-free native iframe.
const assert = require('node:assert/strict')
const verifyCheckout = require('./checkout.cjs')
module.exports = async (
  ctx,
  { rpc, hook, shot, render, checkPresence, handovers, quoteIntoDraft },
) => {
  const page = await ctx.newPage()
  hook(page)
  const frame = await render(page, 'native', 'light')
  const loc = (selector) => frame.locator(selector)
  const click = (selector) => loc(selector).click()
  const lang = () => loc('html').getAttribute('lang')
  const dismiss = async () => {
    await page.keyboard.press('Escape')
    await loc('#sheet').waitFor({ state: 'hidden' })
  }
  const menu = async (action) => {
    await click('[data-action=more]')
    await click('#popup [data-action=' + action + ']')
  }
  const chooseLanguage = async (id) => {
    await menu('language')
    await click('[data-action=setLanguage][data-id="' + id + '"]')
    await loc('#sheet').waitFor({ state: 'hidden' })
  }
  const audit = async (name) => {
    const issues = await loc('body').evaluate((body) => {
      const visible = (el) => el.getClientRects().length && !el.closest('[hidden]')
      const els = [
        ...body.querySelectorAll('button, textarea, input, [aria-label], [data-tip]'),
      ].filter(visible)
      const labels = els.flatMap((el) => [
        el.title,
        el.getAttribute('data-tip'),
        el.placeholder,
        el.getAttribute('aria-label'),
      ])
      return [body.innerText, ...labels]
        .filter((s) => s && /[\u3400-\u9fff]/.test(s))
        .map((s) => s.match(/.{0,14}[\u3400-\u9fff].{0,22}/)?.[0])
    })
    assert.deepEqual(issues, [], name + ': ' + JSON.stringify(issues))
  }
  const layout = async (width, height = 710) => {
    await page.setViewportSize({ width, height })
    await loc('#shell').evaluate(
      (el, width) =>
        new Promise((resolve) => {
          const stable = () =>
            innerWidth === width
              ? requestAnimationFrame(() => resolve())
              : requestAnimationFrame(stable)
          stable()
        }),
      width,
    )
    const clipped = await loc('body').evaluate((el) =>
      Array.from(
        el.querySelectorAll(
          'main, #editor, .head, .actions, .rail, footer, .post, .postbody, .workStatus, #workBar, #roleButton, #popup, #sheet, #sheetBody, #sheetFooter, .levelRow, .quoteRow, #status',
        ),
      )
        .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2)
        .map((n) => [n.className || n.id, n.scrollWidth, n.clientWidth]),
    )
    assert.deepEqual(clipped, [], width + 'px ' + JSON.stringify(clipped))
  }
  await checkPresence('rendered', 'fullscreen', 'panel')
  assert.equal(await lang(), 'en')
  await audit('initial')
  await shot(page, 'en-empty')
  // The host locale overrides navigator.language, until explicitly overridden.
  const changeHost = async (locale) => {
    await page.evaluate(
      (locale) =>
        document.querySelector('iframe').contentWindow.postMessage(
          {
            jsonrpc: '2.0',
            method: 'ui/notifications/host-context-changed',
            params: { locale },
          },
          '*',
        ),
      locale,
    )
  }
  await changeHost('zh-CN')
  await loc('html[lang=zh-CN]').waitFor()
  const literal = '原文 · Ask about 已完成'
  await loc('#text').fill(literal)
  await quoteIntoDraft([1])
  await loc('.quoteBody').waitFor()
  await chooseLanguage('en')
  await loc('html[lang=en]').waitFor()
  assert.equal(await loc('#text').inputValue(), literal)
  assert.match(await loc('.quoteBody').innerText(), /postOrder/)
  assert.equal((await rpc({ test: 'status' })).posts.length, 0)
  await changeHost('zh-Hans')
  assert.equal(await lang(), 'en')
  await loc('#text').fill('Review this retry. Could it create two orders?')
  await loc('#roleButton').filter({ hasText: 'Review' }).waitFor()
  await audit('localized quote and role')
  await shot(page, 'en-quote')
  for (const action of ['settings', 'memory', 'compute', 'help', 'modelInfo', 'history']) {
    await menu(action)
    await loc('#sheet').waitFor()
    await loc('#sheetBody')
      .filter({ hasNotText: /Loading|Checking Google/ })
      .waitFor()
    await audit(action)

    await dismiss()
  }
  await click('#workTitle')
  await loc('[data-action=workForm]').first().waitFor()
  await audit('step')
  await click('[data-action=workForm][data-id=update]')
  await audit('edit step')
  await dismiss()
  await click('#roleButton')
  await loc('#popup [data-id=review]').waitFor()
  await audit('roles')
  await page.keyboard.press('Escape')
  await loc('#popup').waitFor({ state: 'hidden' })
  await click('#model')
  await loc('#popup [data-id=gemini-4-carbon]').waitFor()
  await audit('models')
  await shot(page, 'en-models')
  await click('[data-id="gemini-4-carbon"]')
  await click('[data-id="gemini-4-carbon-high"]')
  await loc('#model').filter({ hasText: 'High' }).waitFor()
  await click('#preview')
  await loc('#sheetBody pre')
    .last()
    .filter({ hasText: /postOrder/ })
    .waitFor()
  await audit('prompt')
  const preview = await loc('#sheetBody pre').last().innerText()
  assert.match(preview, /\[Current step/)
  await dismiss()
  await click('#send')
  await loc('.post.gem [data-action=handoff]').waitFor({ timeout: 9000 })
  await audit('response')
  await shot(page, 'en-answer')
  await click('[data-action=handoff]')
  await loc('.relay.sage').waitFor()
  assert.equal(handovers.length, 1)
  assert.equal(handovers[0]._meta['openai/message'].send, false)
  assert.match(handovers[0].content[0].text, /verify Gemini reply/)
  assert.doesNotMatch(handovers[0].content[0].text, /postOrder|[\u3400-\u9fff]/)
  const turn = (await rpc({ test: 'status' })).posts.at(-1)
  assert.equal(turn.model, 'gemini-4-carbon-high')
  const material = await loc('#shell').evaluate((_, id) => api('material', { id }), turn.id)
  assert.equal(material.prompt, preview)
  const { before, after } = await verifyCheckout()
  const body =
    'Reproduced with a lost response. With one key per checkout, ' +
    after.attempts +
    ' attempts created ' +
    after.orders +
    ' order instead of ' +
    before.orders +
    '.'
  const result = await rpc({ name: 'codex_review', arguments: { ref: turn.id, body } })
  assert(!result.isError)
  await loc('.resolved').waitFor()
  await audit('verified')
  await loc('#toast').waitFor({ state: 'hidden', timeout: 6000 })
  await loc('#hintbox').waitFor({ state: 'hidden' })
  await shot(page, 'en-verified')

  await chooseLanguage('zh-CN')
  await loc('.resolved').filter({ hasText: '已核验' }).waitFor()
  assert((await loc('#messages').innerText()).includes(body))
  const other = await ctx.newPage()
  hook(other)
  const tab = await render(other, 'panel', 'dark')
  assert.equal(await tab.locator('html').getAttribute('lang'), 'zh-CN')
  await chooseLanguage('auto')
  await tab.locator('html[lang=en]').waitFor()
  await changeHost('en-US')
  await loc('html[lang=en]').waitFor()
  await audit('restored')
  for (const width of [280, 320, 375, 430, 780]) await layout(width)
  await layout(320)
  await loc('#model').press('Enter')
  await loc('#popup [data-action=setFamily]').first().waitFor()
  await layout(320)
  await page.keyboard.press('Escape')
  await loc('button[data-action=more]').press('Enter')
  await click('#popup [data-action=settings]')
  await layout(320)
  await dismiss()
  await page.close()
  await other.close()
  console.log(
    'English PASS · host, override, same-project tab, live locale, intact draft, quote, model, preview, handoff, verification, narrow widths',
  )
}
