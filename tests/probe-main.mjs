/** 主实例只读探针：验证插件在更新后的 dsh 上正常渲染。不修改任何数据。 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:3080'
// 新版 DSH 的浏览器会话令牌（从实例启动输出获取）：设置 DSH_TEST_TOKEN 后自动拼进 URL
const TOKEN = process.env.DSH_TEST_TOKEN ?? ''
const HOME = TOKEN ? `${BASE}/?token=${encodeURIComponent(TOKEN)}` : `${BASE}/`
const CDP_BASE = 'http://127.0.0.1:9222'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const fail = (m) => { console.error('FAIL: ' + m); process.exit(1) }

async function main() {
  const tab = await (await fetch(`${CDP_BASE}/json/new?url=about:blank`, { method: 'PUT' })).json()
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
  let id = 0
  const pending = new Map()
  const events = []
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    if (m.id !== undefined) { const w = pending.get(m.id); if (w) { pending.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result) } }
    else events.push(m)
  })
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id; const t = setTimeout(() => { pending.delete(i); rej(new Error('CDP timeout ' + method)) }, 15000)
    pending.set(i, { resolve: (v) => { clearTimeout(t); res(v) }, reject: (e) => { clearTimeout(t); rej(e) } })
    ws.send(JSON.stringify({ id: i, method, params }))
  })
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) fail(`页面异常: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`)
    return r.result.value
  }

  await send('Page.enable')
  await send('Network.enable')
  await send('Network.setCacheDisabled', { cacheDisabled: true })
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.navigate', { url: HOME })
  await sleep(7000)

  const state = await ev(`({
    title: document.title,
    thumb: !!document.querySelector('.tp-mini-cal'),
    railCells: document.querySelectorAll('.tp-mini-cell, .tp-mini-rail-cell').length,
  })`)
  console.log('页面标题:', state.title)
  if (!state.thumb) fail('缩略图未出现')
  console.log(`OK 缩略图已出现（窄轨 ${state.railCells} 格）`)

  await ev(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(600)
  const panel = await ev(`({
    open: !!document.querySelector('.tp-overlay'),
    cells: document.querySelectorAll('.tp-cal-cell').length,
    daily: !!document.querySelector('[data-board="daily"]'),
    weekly: !!document.querySelector('[data-board="weekly"]'),
    projGrid: !!document.querySelector('.tp-proj-grid'),
    loading: !!document.querySelector('.tp-center'),
    presets: document.querySelectorAll('.tp-preset-chip').length,
  })`)
  if (!panel.open) fail('面板未打开')
  if (panel.loading) fail('面板停留在加载/错误状态')
  if (panel.cells !== 42 || !panel.daily || !panel.weekly || !panel.projGrid) fail(`板块渲染异常: ${JSON.stringify(panel)}`)
  console.log(`OK 面板打开：月历 ${panel.cells} 格 + 日/周/项目区，常用标签 ${panel.presets} 个（数据已从 host 载入）`)

  // 数据一致性：面板里常用标签数量与 API 一致
  const api = await (await fetch(`${BASE}/api/taskplanner/state`)).json()
  if (panel.presets !== api.tagPresets.length) fail(`面板 presets ${panel.presets} 与 API ${api.tagPresets.length} 不一致`)
  console.log('OK 面板数据与 API 一致')

  // 缩略图日期格点击跳转（点击月外格后缩略图会跳到该日期所在月，故先记录目标）
  await ev(`document.querySelector('.tp-mini-cal').click(); true`) // 关
  await sleep(400)
  const clickDate = await ev(`(() => {
    const c = document.querySelector('.tp-mini-cell[data-date], .tp-mini-rail-cell[data-date]')
    if (!c) return null
    const date = c.dataset.date
    c.click()
    return date
  })()`)
  await sleep(500)
  const jump = await ev(`({
    open: !!document.querySelector('.tp-overlay'),
    selected: document.querySelector('.tp-cal-cell[data-selected]')?.dataset.date ?? null,
  })`)
  if (!jump.open || jump.selected !== clickDate) fail(`缩略图跳转异常: 点击 ${clickDate}，选中 ${jump.selected}`)
  console.log(`OK 缩略图点格跳转选中 ${clickDate}`)
  await ev(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(300)

  const errors = events.filter((e) => e.method === 'Log.entryAdded' && ['error', 'warning'].includes(e.params.entry.level) && e.params.entry.source !== 'network').map((e) => e.params.entry.text)
  if (errors.length > 0) {
    console.log('页面日志 error/warning:')
    for (const e of errors.slice(0, 8)) console.log('  -', e)
  } else {
    console.log('OK 无控制台错误')
  }
  ws.close()
  console.log('ALL PASS')
  process.exit(0)
}
main().catch((e) => fail(e.stack ?? String(e)))
