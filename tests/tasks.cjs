// Exercise the optional macOS task window with a local, read-only WebKit bridge stub.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const assert = require('node:assert/strict')

async function test(browser, locale) {
  const en = locale === 'en-US'
  const lang = en ? 'en' : 'zh-CN'
  const page = await browser.newPage({
    locale,
    viewport: { width: 850, height: 640 },
    colorScheme: en ? 'light' : 'dark',
  })
  const errors = []
  page.setDefaultTimeout(5500)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (req) => {
    if (!req.url().startsWith('file:')) errors.push(req.url())
  })
  await page.addInitScript(() => {
    const created_at = '2026-11-03 04:02:58'
    const item = {
      id: 'sample',
      mode: 'review',
      title: 'Retry a checkout',
      model: 'gemini-sample-medium',
      created_at,
      source: 'panel',
      state: 'done',
    }
    const detail = {
      id: item.id,
      prompt: item.title,
      tasks: [
        { id: 'a', title: '独立分析', agent: 'codex', status: 'completed', result: 'Order saved.' },
        {
          id: 'b',
          title: '独立分析',
          agent: 'gemini',
          status: 'completed',
          result: 'Check the retry.',
        },
        { id: 'c', title: '综合结论', agent: 'codex', status: 'completed', result: 'One order.' },
      ],
      events: [
        { created_at, agent: 'coordinator', subject: 'gemini · 独立分析' },
        { created_at, agent: 'gemini', subject: '独立分析完成' },
        { created_at, agent: 'codex', subject: '综合结论完成' },
      ],
    }
    window.webkit = {
      messageHandlers: {
        duo: {
          postMessage: async ({ op, id }) => {
            if (op === 'health') return { value: { gemini: 'ok', codex: 'ok' } }
            if (op === 'models') return { value: [item.model] }
            if (op === 'snapshot') return { value: { items: [item], detail: id ? detail : null } }
            throw Error('Unexpected action ' + op)
          },
        },
      },
    }
  })
  await page.goto(pathToFileURL(path.resolve(__dirname, '../ui/index.html')).href)
  await page.locator('#history [data-run]').waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), lang)
  assert.match(await page.locator('#history').innerText(), /\d\d:\d\d/)
  const audit = async (name) => {
    if (process.env.ORCA_TEST_DIR && en)
      await page.screenshot({ path: path.join(process.env.ORCA_TEST_DIR, name + '.png') })
    const { labels, clipping } = await page.evaluate(() => {
      const nodes = [
        ...document.querySelectorAll(
          'button,select,textarea,input,.flow,.modes,.row,.node,.stage,#top,.agent,main',
        ),
      ].filter((n) => n.clientWidth)
      return {
        labels: [
          document.body.innerText,
          ...nodes.flatMap((n) => [n.title, n.placeholder, n.getAttribute('aria-label')]),
        ].join(' '),
        clipping: nodes
          .filter((n) => n.scrollWidth > n.clientWidth + 2)
          .map((n) => [n.id || n.className, n.scrollWidth, n.clientWidth]),
      }
    })
    if (en) assert.doesNotMatch(labels, /[一-鿿]/u)
    assert.deepEqual(clipping, [], name + ' ' + JSON.stringify(clipping))
    if (await page.locator('#workflow').isVisible()) {
      const widths = await page.locator('.flow .link').evaluateAll(links =>
        links.map(link => link.getBoundingClientRect().width),
      )
      assert(widths.length >= 2 && widths.every(width => width >= 24), name + ' ' + widths)
    }
  }
  for (const width of [850, 1001, 1161, 1260]) {
    await page.setViewportSize({ width, height: width === 850 ? 640 : 795 })
    for (const mode of ['review', 'compare', 'discuss', 'codex', 'gemini']) {
      await page.locator('[data-mode=' + mode + ']').click()
      await audit(mode + '-' + width)
    }
  }
  await page.setViewportSize({ width: 850, height: 640 })
  await page.locator('#history [data-run]').click()
  await page.locator('#detail details summary').click()
  await audit('detail')
  assert.equal(await page.locator('.result').last().innerText(), 'One order.')
  await page.locator('#remove').click()
  await audit('confirm')
  await page.locator('#keep').click()
  assert.deepEqual(errors, [])
  await page.close()
  console.log(lang, 'PASS · 5 task modes, history, event log, results, delete dialog')
}
async function main() {
  const browser = await chromium.launch({
    executablePath:
      process.env.ORCA_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--no-first-run', '--disable-background-networking'],
  })
  try {
    for (const locale of ['en-US', 'zh-CN']) await test(browser, locale)
  } finally {
    await browser.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
