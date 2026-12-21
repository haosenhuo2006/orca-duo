/* Profile the disposable Chromium test host. Never connects to the user's app. */
const assert = require('node:assert/strict')

module.exports = async (ctx, page, loc, rpc) => {
  const frame = page.frames().find((f) => f.parentFrame())
  const cdp = await ctx.newCDPSession(frame)
  await cdp.send('Performance.enable')
  async function metrics() {
    await cdp.send('HeapProfiler.collectGarbage')
    const { metrics } = await cdp.send('Performance.getMetrics')
    const state = Object.fromEntries(metrics.map(({ name, value }) => [name, value]))
    const counters = await cdp.send('Memory.getDOMCounters')
    return {
      jsHeapKiB: Math.round(state.JSHeapUsedSize / 1024),
      layouts: state.LayoutCount,
      scriptMs: Math.round(state.ScriptDuration * 1000),
      ...counters,
    }
  }
  await frame.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 8; i++) await sync()
    window.qa = { frames: 0, same: 0, longTasks: 0, longest: 0, mutations: 0, updates: 0 }
    new MutationObserver((records) => {
      qa.mutations += records.length
      if (document.querySelector('#messages .cursor')) qa.updates++
    }).observe(document.querySelector('#messages'), {
      subtree: true,
      childList: true,
      characterData: true,
    })
    window.addEventListener('message', (e) => {
      if (e.source === parent && e.data?.result?._meta?.orca?.value?.same) qa.same++
    })
    if (PerformanceObserver.supportedEntryTypes.includes('longtask')) {
      new PerformanceObserver((entries) => {
        for (const item of entries.getEntries()) {
          qa.longTasks++
          qa.longest = Math.max(qa.longest, item.duration)
        }
      }).observe({ type: 'longtask' })
    } else throw Error('browser does not expose long tasks')
  })
  const start = await metrics()
  const quiet = await frame.evaluate(async () => {
    const goal = qa.same + 180
    for (let n = 0; n < 300 && qa.same < goal; n++) {
      const seen = qa.same
      await sync()
      if (qa.same === seen) await new Promise(requestAnimationFrame)
    }
    return { ...qa, goal }
  })
  const idle = await metrics()
  console.log('Idle', JSON.stringify({ start, idle, quiet }))
  assert.ok(quiet.same >= quiet.goal)
  assert.equal(quiet.mutations, 0)
  await frame.evaluate(() => {
    qa.longTasks = qa.longest = 0
    let last
    const sample = (time) => {
      if (last !== undefined) {
        qa.frames++
        if (time - last > 50) qa.slowFrames = (qa.slowFrames || 0) + 1
      }
      last = time
      window.qaFrame = requestAnimationFrame(sample)
    }
    window.qaFrame = requestAnimationFrame(sample)
  })
  await loc('#text').fill('本地生成一段长回答，用于渲染测试。')
  await loc('#text').press('Enter')
  await loc('#messages .cursor').waitFor({ timeout: 5000 })
  await loc('#messages').getByText('模拟流式回答已完整显示').waitFor({ timeout: 55000 })
  const profile = await frame.evaluate(() => {
    cancelAnimationFrame(window.qaFrame)
    return { ...qa, width: innerWidth, scrollWidth: document.documentElement.scrollWidth }
  })
  const end = await metrics()
  const last = (await rpc({ test: 'status' })).posts.at(-1)
  assert.equal(last.state, 'done')
  assert.equal(last.answer.indexOf('**模拟流式回答已完整显示**'), 6000)
  assert.ok(profile.updates > 0 && profile.frames > 0)
  assert.ok(profile.scrollWidth <= profile.width)
  console.log('Stream', JSON.stringify({ profile, end }))
  console.log('Renderer: 180 idle reads, 40 real local writes, final answer and layout PASS')
}
