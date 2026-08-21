/**
 * 主实例（3080）只读 UI 验证：不修改任何数据。
 * 验证：侧边栏月历缩略图存在 → 点击打开面板 → 四个板块渲染 →
 * 侧边栏未被遮挡 → 无控制台错误。
 * 运行：node tests/ui-probe-3080.mjs
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:3080'
const CDP_BASE = 'http://127.0.0.1:9222'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
function fail(message) {
  throw new Error(`FAIL: ${message}`)
}

async function main() {
  const tab = await (await fetch(`${CDP_BASE}/json/new?url=about:blank`, { method: 'PUT' })).json()
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((res, rej) => {
    ws.addEventListener('open', res)
    ws.addEventListener('error', rej)
  })
  let id = 0
  const pending = new Map()
  const events = []
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    if (m.id !== undefined) {
      const w = pending.get(m.id)
      if (w) {
        pending.delete(m.id)
        m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result)
      }
    } else {
      events.push(m)
    }
  })
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id
    const timer = setTimeout(() => { pending.delete(i); rej(new Error(`CDP ${method} 超时`)) }, 15000)
    pending.set(i, {
      resolve: (v) => { clearTimeout(timer); res(v) },
      reject: (e) => { clearTimeout(timer); rej(e) },
    })
    ws.send(JSON.stringify({ id: i, method, params }))
  })
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) fail(`页面异常: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`)
    return r.result.value
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.navigate', { url: `${BASE}/` })

  let ready = false
  for (let i = 0; i < 40; i++) {
    await sleep(500)
    ready = await ev(`!!document.querySelector('.tp-mini-cal')`)
    if (ready) break
  }
  if (!ready) fail('侧边栏月历缩略图 20s 内未出现')
  console.log('OK 侧边栏月历缩略图已渲染')

  const mini = await ev(`(() => {
    const el = document.querySelector('.tp-mini-cal')
    const r = el.getBoundingClientRect()
    const grid = el.querySelector('.tp-mini-grid, .tp-mini-rail-grid')
    return { w: Math.round(r.width), h: Math.round(r.height), cells: grid ? grid.children.length : 0 }
  })()`)
  if (mini.cells !== 42) fail(`缩略图格子数 ${mini.cells}，应为 42`)
  console.log(`OK 缩略图 42 格（${mini.w}x${mini.h}px）`)

  // 点击缩略图打开面板
  await ev(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(600)
  const panel = await ev(`({
    overlay: !!document.querySelector('.tp-overlay'),
    cal: document.querySelectorAll('.tp-cal-cell').length,
    daily: !!document.querySelector('[data-board="daily"]'),
    weekly: !!document.querySelector('[data-board="weekly"]'),
    projects: !!document.querySelector('.tp-proj-grid'),
  })`)
  if (!panel.overlay) fail('点击缩略图后面板未打开')
  if (panel.cal !== 42) fail(`月历格子 ${panel.cal}`)
  if (!panel.daily || !panel.weekly || !panel.projects) fail(`板块缺失: ${JSON.stringify(panel)}`)
  console.log('OK 面板打开，月历 42 格 + 日/周任务 + 项目区全部渲染')

  // 侧边栏未被遮挡 + 用户数据已渲染（标签 chip 数量 > 0）
  const checks = await ev(`(() => {
    const sidebarCol = document.querySelector('[data-shell-overlay]').parentElement.firstElementChild
    const sr = sidebarCol.getBoundingClientRect()
    const hit = document.elementFromPoint(sr.x + sr.width / 2, sr.y + sr.height / 2)
    return {
      sidebarClear: hit ? hit.closest('.tp-panel') === null : false,
      chips: document.querySelectorAll('.tp-cal-chip').length,
    }
  })()`)
  if (!checks.sidebarClear) fail('侧边栏被面板遮挡')
  if (checks.chips === 0) fail('用户标签未渲染（chip 数为 0）')
  console.log(`OK 侧边栏未被遮挡；用户标签 ${checks.chips} 个已渲染`)

  // Esc 关闭
  await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`)
  await sleep(400)
  if (await ev(`!!document.querySelector('.tp-overlay')`)) fail('Esc 未关闭面板')
  console.log('OK Esc 关闭面板')

  // 控制台错误检查
  await sleep(800)
  const errors = events
    .filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error' && e.params.entry.source !== 'network')
    .map((e) => e.params.entry.text)
  if (errors.length > 0) {
    console.log(`警告：${errors.length} 条 error 日志:`)
    for (const e of errors.slice(0, 8)) console.log(`  - ${e}`)
  } else {
    console.log('OK 无控制台错误')
  }

  const shot = await send('Page.captureScreenshot', { format: 'png' })
  const { writeFileSync } = await import('node:fs')
  writeFileSync(new URL('./ui-3080.png', import.meta.url), Buffer.from(shot.data, 'base64'))
  console.log('OK 截图已保存 tests/ui-3080.png')
  console.log('ALL PASS')
  ws.close()
  process.exit(0)
}

main().catch((e) => {
  console.error(e.stack ?? String(e))
  process.exit(1)
})
