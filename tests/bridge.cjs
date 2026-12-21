/* Integration test against the official MCP Apps browser SDK. The real desktop window is separate. */
const path = require('node:path')
const assert = require('node:assert/strict')
module.exports = async function bridgeTest(ctx, { rpc, hook, checkPresence }) {
  if (process.env.ORCA_TEST_SERVER) {
    assert.equal(await rpc({ test: 'scope' }), true)
    console.log('Two ephemeral projects: room & handle isolation PASS')
  }
  const page = await ctx.newPage()
  hook(page)
  const { buildSync } = require('esbuild')
  const sdk = buildSync({
    stdin: {
      contents:
        'export {AppBridge,PostMessageTransport} from "@modelcontextprotocol/ext-apps/app-bridge"',
      resolveDir: __dirname,
    },
    nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
    bundle: true,
    write: false,
    globalName: 'McpAppsSdk',
    platform: 'browser',
    format: 'iife',
    target: 'chrome120',
  }).outputFiles[0].text
  await page.route('http://127.0.0.1:47861/spec-test', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><style>body{margin:0}iframe{inset:0;width:100%;height:100%;border:0;position:absolute}</style>',
    }),
  )
  await page.goto('http://127.0.0.1:47861/spec-test')
  await page.addScriptTag({ content: sdk })
  const calls = []
  await page.exposeFunction('rpcBridge', async ({ name, arguments: args }) => {
    calls.push([name, args.op])
    return rpc({ name, arguments: args })
  })
  const html = await rpc({ test: 'doc' })
  const result = await rpc({ name: 'gemini', arguments: {} })
  assert.ok(result._meta?.orca?.handle)
  await page.evaluate(
    async ({ html, result }) => {
      const { AppBridge, PostMessageTransport } = McpAppsSdk
      const f = document.createElement('iframe')
      f.setAttribute('sandbox', 'allow-scripts allow-forms')
      document.body.appendChild(f)
      const app = new AppBridge(
        null,
        { name: 'test-shell', version: '2.2.0' },
        { serverTools: {}, message: { text: {} } },
        {
          hostContext: {
            displayMode: 'fullscreen',
            theme: 'dark',
            availableDisplayModes: ['fullscreen', 'inline'],
          },
        },
      )
      app.oncalltool = window.rpcBridge
      app.oninitialized = async () => {
        await app.sendToolInput({ arguments: {} })
        await app.sendToolResult(result)
      }
      window.sdkTest = app
      await app.connect(new PostMessageTransport(f.contentWindow, f.contentWindow))
      f.srcdoc = html
    },
    { html, result },
  )
  const p = page.frameLocator('iframe')
  await p.locator('#shell:not([hidden])').waitFor()
  const init = await page.evaluate(() => ({
    version: window.sdkTest.getAppVersion(),
    modes: window.sdkTest.getAppCapabilities().availableDisplayModes,
  }))
  assert.equal(init.version.name, 'orca-duo')
  assert.deepEqual(init.modes, ['fullscreen', 'inline'])
  await checkPresence('rendered', 'fullscreen', 'panel')
  await p.locator('#model').click()
  await p.locator('#popup [data-action=modelInfo]').click()
  await p.locator('#sheet').getByText('原生插件 · 会话侧栏 · 已关联当前对话').waitFor()
  await checkPresence('interactive', 'fullscreen', 'panel')
  await page.evaluate(() =>
    window.sdkTest.setHostContext({ theme: 'light', displayMode: 'fullscreen' }),
  )
  await p.locator('html[data-theme=light]').waitFor({ state: 'attached' })
  await page.evaluate(() => window.sdkTest.teardownResource({}))
  assert.ok(calls.some(([name, op]) => name === 'panel_read' && op === 'state'))
  assert.ok(!calls.some(([name]) => name === 'panel_submit'))
  await page.close()
  console.log(
    'Official AppBridge · init, tool input/result, state, model menu, host theme & teardown PASS',
    init,
  )
}
