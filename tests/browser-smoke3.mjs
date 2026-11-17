/**
 * 浏览器冒烟测试 3：主区域布局（侧边栏可见可点、浮层对齐侧边栏右缘）
 * + 常用标签（存为常用 / 拖到日期 / 点击加到今天 / 删除）。
 * 前置：3081 测试实例 + 9222 CDP Chrome。
 * 运行：node tests/browser-smoke3.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:3081'
// 新版 DSH 的浏览器会话令牌（从实例启动输出获取）：设置 DSH_TEST_TOKEN 后自动拼进 URL
const TOKEN = process.env.DSH_TEST_TOKEN ?? ''
const HOME = TOKEN ? `${BASE}/?token=${encodeURIComponent(TOKEN)}` : `${BASE}/`
const CDP_BASE = 'http://127.0.0.1:9222'

function fail(message) {
  throw new Error(`FAIL: ${message}`)
}

async function snapshotState() {
  const res = await fetch(`${BASE}/api/taskplanner/state`)
  if (!res.ok) throw new Error(`快照失败 HTTP ${res.status}`)
  return res.json()
}

async function restoreState(data) {
  await fetch(`${BASE}/api/taskplanner/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function newTab() {
  const tab = await (await fetch(`${CDP_BASE}/json/new?url=about:blank`, { method: 'PUT' })).json()
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', reject)
  })
  let nextId = 0
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id !== undefined) {
      const waiter = pending.get(message.id)
      if (waiter) {
        pending.delete(message.id)
        message.error ? waiter.reject(new Error(message.error.message)) : waiter.resolve(message.result)
      }
    }
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async (expression, awaitPromise = true) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true })
    if (result.exceptionDetails) fail(`页面脚本异常: ${result.exceptionDetails.text}`)
    return result.result.value
  }
  return { ws, send, evaluate, close: () => ws.close() }
}

const SET_INPUT = (selector, value) => `(() => {
  const input = document.querySelector(${JSON.stringify(selector)})
  if (!input) return false
  Object.getOwnPropertyDescriptor((input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype), 'value').set.call(input, ${JSON.stringify(value)})
  input.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})()`

async function apiData() {
  const res = await fetch(`${BASE}/api/taskplanner/state`)
  if (!res.ok) fail(`读取 API 失败 HTTP ${res.status}`)
  return res.json()
}

async function main() {
  const stateBefore = await snapshotState() // 数据安全：只读快照，结束时由 wrapper 还原
  const presetsBefore = stateBefore.tagPresets.length
  const todayKeyNow = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') })()
  const meetingTagsBefore = stateBefore.tags.filter((t) => t.date === todayKeyNow && t.text === '冒烟会议').length

  const ct = await newTab()
  await ct.send('Page.enable')
  await ct.send('Network.enable')
  await ct.send('Network.setCacheDisabled', { cacheDisabled: true })
  await ct.send('Runtime.enable')
  await ct.send('Page.navigate', { url: HOME })
  await sleep(6000)
  if (!(await ct.evaluate(`!!document.querySelector('.tp-mini-cal')`))) fail('按钮未出现')
  // 新版 DSH 首次启动的「预览版说明」弹窗会让应用根节点 inert（焦点不可用），先关掉
  await ct.evaluate(`(() => {
    const dlg = document.querySelector('[class*="_dialog_"]')
    const btn = dlg?.querySelector('button')
    if (btn) btn.click()
    return !!btn
  })()`)
  await sleep(300)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(500)

  // ---------- 1. 布局：浮层对齐侧边栏右缘，侧边栏可见可点 ----------
  const layout = await ct.evaluate(`(() => {
    const overlay = document.querySelector('[data-shell-overlay]')
    const frame = overlay.parentElement
    const sidebarCol = frame.querySelector('[class*="sidebarCol"]')
    const sidebarRect = sidebarCol ? sidebarCol.getBoundingClientRect() : { width: 0, x: 0, y: 0, height: 0 }
    const drawer = !!frame.querySelector('[data-sidebar-mask]')
    const overlayRect = document.querySelector('.tp-overlay').getBoundingClientRect()
    const hit = drawer ? null : document.elementFromPoint(sidebarRect.x + sidebarRect.width / 2, sidebarRect.y + sidebarRect.height / 2)
    return {
      sidebarWidth: Math.round(sidebarRect.width),
      overlayLeft: Math.round(overlayRect.left),
      drawer,
      expectedLeft: drawer ? 0 : Math.round(sidebarRect.width),
      sidebarHit: drawer ? true : (hit ? hit.closest('.tp-panel') === null : false),
    }
  })()`)
  if (layout.sidebarWidth < 56) fail(`侧边栏宽度异常: ${layout.sidebarWidth}`)
  if (Math.abs(layout.overlayLeft - layout.expectedLeft) > 2) fail(`浮层左缘 ${layout.overlayLeft} 未对齐期望 ${layout.expectedLeft}（drawer=${layout.drawer}）`)
  if (!layout.sidebarHit) fail('侧边栏被面板覆盖（elementFromPoint 命中面板）')
  console.log(`OK 布局：浮层左缘=${layout.overlayLeft}，侧边栏宽=${layout.sidebarWidth}，侧边栏未被遮挡`)

  // 缩略图：占满页脚容器整行、不溢出（防回归：曾收缩到 120px 且窄轨溢出）
  const thumb = await ct.evaluate(`(() => {
    const cal = document.querySelector('.tp-mini-cal')
    // 新版 shell：缩略图所在容器是侧边栏底部的 footerActions，按它判断占满
    const container = cal.parentElement?.parentElement ?? cal.parentElement
    return {
      calW: Math.round(cal.getBoundingClientRect().width),
      scrollW: cal.scrollWidth,
      clientW: cal.clientWidth,
      containerW: Math.round(container.getBoundingClientRect().width),
    }
  })()`)
  if (thumb.scrollW > thumb.clientW) fail(`缩略图溢出容器: scroll=${thumb.scrollW} client=${thumb.clientW}`)
  if (thumb.calW < thumb.containerW - 2) fail(`缩略图未占满宽度: cal=${thumb.calW} container=${thumb.containerW}`)
  console.log(`OK 缩略图占满容器（宽 ${thumb.calW}px = 容器 ${thumb.containerW}px）无溢出`)

  // 侧边栏按钮仍可点（此时面板开着，再点 toggle 应关闭）
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(400)
  if (await ct.evaluate(`!!document.querySelector('.tp-overlay')`)) fail('面板开着时点击侧边栏 toggle 未关闭面板')
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(400)
  console.log('OK 面板开着时侧边栏 toggle 仍可交互')

  // ---------- 2. 常用标签 ----------
  await ct.evaluate(`true`) // 单页布局：月历始终可见，无需切页签
  await sleep(400)
  if (presetsBefore === 0) {
    const hint = await ct.evaluate(`document.querySelector('.tp-presets-hint')?.textContent ?? null`)
    if (!hint) fail('空常用标签时未显示提示')
    console.log('OK 常用标签空态提示存在')
  } else {
    console.log(`SKIP 用户已有 ${presetsBefore} 个常用标签，跳过空态断言`)
  }

  // 建一个标签并「存为常用」
  await ct.evaluate(`(() => { const cell = document.querySelector('.tp-cal-cell[data-today]'); cell.querySelector('.tp-cal-plus').click(); return true })()`)
  await sleep(300)
  await ct.evaluate(SET_INPUT('.tp-tagedit-input', '冒烟会议'))
  await sleep(100)
  await ct.evaluate(`(() => {
    const btn = [...document.querySelectorAll('.tp-tagedit-actions .tp-btn')].find(b => b.textContent.includes('存为常用'))
    btn.click()
    return true
  })()`)
  await sleep(500)
  const presetChip = await ct.evaluate(`(() => {
    const chip = [...document.querySelectorAll('.tp-preset-chip')].find(c => c.querySelector('.tp-preset-text').textContent === '冒烟会议')
    return chip ? { id: chip.dataset.presetId, text: chip.querySelector('.tp-preset-text').textContent } : null
  })()`)
  if (!presetChip || presetChip.text !== '冒烟会议') fail(`常用标签未出现: ${JSON.stringify(presetChip)}`)
  console.log('OK 存为常用生效')

  // 拖常用标签到次日格
  await ct.evaluate(`(() => {
    const cells = [...document.querySelectorAll('.tp-cal-cell')]
    const today = cells.findIndex(c => c.dataset.today !== undefined)
    const target = cells[today + 1]
    const presetId = [...document.querySelectorAll('.tp-preset-chip')].find(c => c.querySelector('.tp-preset-text').textContent === '冒烟会议').dataset.presetId
    const dt = new DataTransfer()
    dt.setData('text/plain', 'preset:' + presetId)
    const dragEvent = (type) => new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true })
    target.dispatchEvent(dragEvent('dragenter'))
    target.dispatchEvent(dragEvent('dragover'))
    target.dispatchEvent(dragEvent('drop'))
    return true
  })()`)
  await sleep(800)
  let data = await apiData()
  const draggedTag = data.tags.find((t) => t.text === '冒烟会议' && t.id !== undefined)
  if (!draggedTag) fail('拖拽常用标签后未创建标签')
  const tomorrow = new Date(Date.now() + 86400000)
  const tomorrowKey = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
  if (draggedTag.date !== tomorrowKey) fail(`常用标签落点日期不对: ${draggedTag.date}，预期 ${tomorrowKey}`)
  console.log(`OK 常用标签拖到 ${tomorrowKey} 创建标签`)

  // 点击常用标签 → 添加到今天
  await ct.evaluate(`[...document.querySelectorAll('.tp-preset-chip')].find(c => c.querySelector('.tp-preset-text').textContent === '冒烟会议').click(); true`)
  await sleep(800)
  data = await apiData()
  
  const todayTags = data.tags.filter((t) => t.date === todayKeyNow && t.text === '冒烟会议')
  if (todayTags.length !== meetingTagsBefore + 1) fail(`点击常用标签应给今天加 1 个标签，实际 ${todayTags.length - meetingTagsBefore}`)
  console.log('OK 点击常用标签添加到今天')

  // 删除常用标签
  await ct.evaluate(`(() => { const chip = [...document.querySelectorAll('.tp-preset-chip')].find(c => c.querySelector('.tp-preset-text').textContent === '冒烟会议'); chip.querySelector('.tp-preset-del').click(); return true })()`)
  await sleep(600)
  data = await apiData()
  if (data.tagPresets.some((p) => p.text === '冒烟会议')) fail('删除后标记常用标签仍存在')
  console.log('OK 删除标记常用标签生效')

  // 收尾：关闭页面等待兜底落盘后，由 wrapper 还原用户数据快照
  ct.close()
  await sleep(1500)
  console.log('ALL PASS')
}

const original = await snapshotState()
try {
  await main()
} catch (error) {
  await restoreState(original).catch(() => {})
  console.error(error.stack ?? String(error))
  process.exit(1)
}
await restoreState(original).catch(() => {})
console.log('已还原用户数据快照')
process.exit(0)
