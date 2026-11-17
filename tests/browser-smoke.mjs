/**
 * 浏览器冒烟测试（手动运行，不进 vitest）：
 * 用无依赖 CDP 驱动 headless Chrome 访问测试实例，验证按钮、单页面板
 * （月历 + 日/周任务 + 项目卡片）、标签与 checklist 交互。
 * 前置：3081 测试实例 + 9222 CDP Chrome 已启动。
 *
 * 运行：node tests/browser-smoke.mjs [baseUrl]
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

async function main() {
  // 1. 新开一个 tab
  const tab = await (await fetch(`${CDP_BASE}/json/new?url=about:blank`, { method: 'PUT' })).json()
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', reject)
  })

  let nextId = 0
  const pending = new Map()
  const events = []
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id !== undefined) {
      const waiter = pending.get(message.id)
      if (waiter) {
        pending.delete(message.id)
        message.error ? waiter.reject(new Error(message.error.message)) : waiter.resolve(message.result)
      }
    } else {
      events.push(message)
    }
  })

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params }))
  })

  const evaluate = async (expression, awaitPromise = true) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true })
    if (result.exceptionDetails) {
      fail(`页面脚本异常: ${result.exceptionDetails.text} ${JSON.stringify(result.exceptionDetails.exception ?? {})}`)
    }
    return result.result.value
  }

  // React 受控输入：必须用原生 setter 写值再派发 input，直设 .value 不会触发 onChange。
  const SET_INPUT = (selector, value) => `(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    if (!input) return false
    Object.getOwnPropertyDescriptor((input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype), 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  await send('Page.enable')
  await send('Network.enable')
  await send('Network.setCacheDisabled', { cacheDisabled: true })
  await send('Runtime.enable')
  await send('Log.enable')

  // 数据安全：本测试不再重置数据；结束时还原快照（见文件末尾 wrapper）。

  // 2. 打开测试实例
  await send('Page.navigate', { url: HOME })
  await sleep(6000) // 等待 shell + client bundle 加载
  // 新版 DSH 首次启动的「预览版说明」弹窗会让应用根节点 inert（焦点不可用），先关掉
  await evaluate(`(() => {
    const dlg = document.querySelector('[class*="_dialog_"]')
    const btn = dlg?.querySelector('button')
    if (btn) btn.click()
    return !!btn
  })()`)
  await sleep(400)

  const ready = await evaluate(`({ ready: document.readyState, toggle: !!document.querySelector('.tp-mini-cal'), bodyLen: document.body.innerHTML.length })`)
  if (ready.ready !== 'complete') fail(`页面未加载完成: ${ready.ready}`)
  if (!ready.toggle) fail('侧边栏月历缩略图 .tp-mini-cal 未出现')
  console.log(`OK 页面加载完成，按钮已出现（body ${ready.bodyLen} 字符）`)

  // 3. 打开面板：所有板块同时可见
  await evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(500)
  const boards = await evaluate(`({
    overlay: !!document.querySelector('.tp-overlay'),
    cal: document.querySelectorAll('.tp-cal-cell').length,
    daily: !!document.querySelector('[data-board="daily"]'),
    weekly: !!document.querySelector('[data-board="weekly"]'),
    projects: !!document.querySelector('.tp-proj-grid'),
  })`)
  if (!boards.overlay) fail('点击按钮后面板未出现')
  if (boards.cal !== 42) fail(`月历格子应为 42，实际 ${boards.cal}`)
  if (!boards.daily || !boards.weekly || !boards.projects) fail(`板块缺失: ${JSON.stringify(boards)}`)
  console.log('OK 面板打开，月历 42 格 + 日任务 + 周任务 + 项目区全部可见')

  // 4. 布局：日任务在月历右侧
  const order = await evaluate(`(() => {
    const cal = document.querySelector('.tp-board-cal').getBoundingClientRect()
    const daily = document.querySelector('[data-board="daily"]').getBoundingClientRect()
    return { dailyRightOfCal: daily.left >= cal.right - 2, dailyWidth: Math.round(daily.width) }
  })()`)
  if (!order.dailyRightOfCal) fail('日任务板块不在月历右侧')
  console.log(`OK 日任务在月历右侧（宽度 ${order.dailyWidth}px）`)

  // 5. 月历：添加标签
  await evaluate(`(() => { const cell = document.querySelector('.tp-cal-cell[data-today]'); cell.querySelector('.tp-cal-plus').click(); return true })()`)
  await sleep(200)
  if (!(await evaluate(`!!document.querySelector('.tp-tagedit-input')`))) fail('标签编辑器未出现')
  await evaluate(SET_INPUT('.tp-tagedit-input', '浏览器冒烟测试'))
  await sleep(100)
  await evaluate(`document.querySelector('.tp-tagedit-actions .tp-btn[data-primary]').click(); true`)
  await sleep(600)
  const chip = await evaluate(`[...document.querySelectorAll('.tp-cal-chip')].some(c => c.textContent === '浏览器冒烟测试')`)
  if (!chip) fail('标签未保存（找不到标记文本的 chip）')
  console.log(`OK 标签已创建并显示: ${chip}`)

  // 6. 日任务：添加任务、勾选
  await evaluate(SET_INPUT('[data-board="daily"] .tp-check-input', '冒烟任务'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('[data-board="daily"] .tp-check-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(300)
  const row = await evaluate(`[...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].some(t => t.value === '冒烟任务')`)
  if (!row) fail('日任务未添加（找不到标记文本）')
  console.log(`OK 日任务已添加: ${row}`)

  await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const item = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '冒烟任务')
    item.querySelector('.tp-check-box').click()
    return true
  })()`)
  await sleep(600)
  const done = await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const item = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '冒烟任务')
    return item.dataset.done === 'true'
  })()`)
  if (!done) fail('勾选后任务未变为完成态')
  console.log('OK 勾选生效（done 状态同步到 DOM）')

  // 7. 保存持久化：等防抖后经 API 验证
  await sleep(1200)
  const apiData = await (await fetch(`${BASE}/api/taskplanner/state`)).json()
  const savedTag = apiData.tags.find((t) => t.text === '浏览器冒烟测试')
  const savedTask = Object.values(apiData.daily).flat().find((t) => t.text === '冒烟任务')
  if (!savedTag) fail('API 里没有已保存的标签')
  if (!savedTask || !savedTask.done) fail('API 里没有已保存且已勾选的任务')
  console.log('OK 变更已持久化到 host（API 可读到）')

  // 8. 子任务与缩进（markdown 键盘流：Enter 建行 → Tab 缩进）
  await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const item = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '冒烟任务')
    item.querySelector('.tp-check-text-input').focus()
    item.querySelector('.tp-check-text-input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    return true
  })()`)
  await sleep(400)
  const subtaskRow = await evaluate(`(() => {
    const input = document.activeElement
    if (!input || !input.classList.contains('tp-check-text-input') || input.value !== '') return false
    Object.getOwnPropertyDescriptor((input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype), 'value').set.call(input, '子任务A')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    return true
  })()`)
  if (!subtaskRow) fail('Enter 后未聚焦新的空行')
  await sleep(400)
  await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`)
  await sleep(300)
  const subtask = await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const parent = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '冒烟任务')
    return parent && [...parent.querySelectorAll('.tp-check-children .tp-check-text-input')].some(t => t.value === '子任务A')
  })()`)
  if (!subtask) fail('Tab 缩进未生成子任务')
  console.log('OK 子任务已添加（Enter + Tab）')

  await evaluate(SET_INPUT('[data-board="daily"] .tp-check-input', '缩进目标'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('[data-board="daily"] .tp-check-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(400)
  await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })); true`)
  await sleep(400)
  await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`)
  await sleep(300)
  const indented = await evaluate(`(() => {
    const input = [...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].find(t => t.value === '缩进目标')
    return input ? !!input.closest('.tp-check-children') : false
  })()`)
  if (!indented) fail('缩进未生效')
  console.log('OK 缩进生效（Tab）')

  // 9. 周任务顺延（语义：所查看的非当前周有未完成任务时可顺延到本周）
  await evaluate(`document.querySelector('[data-board="weekly"] .tp-icon-btn[title="上一周"]').click(); true`)
  await sleep(300)
  await evaluate(SET_INPUT('[data-board="weekly"] .tp-check-input', '上周旧任务'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('[data-board="weekly"] .tp-check-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(300)
  const rollVisible = await evaluate(`[...document.querySelectorAll('[data-board="weekly"] .tp-btn')].some(b => b.textContent.includes('顺延'))`)
  if (!rollVisible) fail('上周有未完成任务时未出现顺延按钮')
  await evaluate(`[...document.querySelectorAll('[data-board="weekly"] .tp-btn')].find(b => b.textContent.includes('顺延')).click(); true`)
  await sleep(600)
  const rolled = await evaluate(`![...document.querySelectorAll('[data-board="weekly"] .tp-check-text-input')].some(t => t.value === '上周旧任务')`)
  if (!rolled) fail('顺延后标记任务仍在上周列表')
  const rolledApi = await (await fetch(`${BASE}/api/taskplanner/state`)).json()
  const rolledTask = Object.values(rolledApi.weekly).flat().find((t) => t.text === '上周旧任务')
  if (!rolledTask) fail('API 中未找到顺延到本周的任务')
  console.log('OK 周任务顺延到本周生效')

  // 10. 项目：创建独立项目卡 + 项目任务
  await evaluate(SET_INPUT('.tp-proj-new-input', '网站重构'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('.tp-proj-new-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(400)
  const projectCard = await evaluate(`(() => {
    const card = [...document.querySelectorAll('.tp-proj-card[data-project-id]')].find(c => c.querySelector('.tp-proj-title').textContent === '网站重构')
    return card ? { id: card.dataset.projectId, name: card.querySelector('.tp-proj-title').textContent } : null
  })()`)
  if (!projectCard || projectCard.name !== '网站重构') fail(`项目未创建: ${JSON.stringify(projectCard)}`)
  await evaluate(SET_INPUT(`.tp-proj-card[data-project-id="${projectCard.id}"] .tp-check-input`, '项目任务1'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('.tp-proj-card[data-project-id="${projectCard.id}"] .tp-check-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(400)
  const projectTask = await evaluate(`[...document.querySelectorAll('.tp-proj-card[data-project-id="${projectCard.id}"] .tp-check-text-input')].some(t => t.value === '项目任务1')`)
  if (!projectTask) fail('项目任务未添加（找不到标记文本）')
  // 项目卡宽度与日任务板一致
  const widthMatch = await evaluate(`(() => {
    const daily = document.querySelector('[data-board="daily"]').getBoundingClientRect().width
    const card = document.querySelector('.tp-proj-card[data-project-id]').getBoundingClientRect().width
    return { daily: Math.round(daily), card: Math.round(card), match: Math.abs(daily - card) <= 2 }
  })()`)
  if (!widthMatch.match) fail(`项目卡宽度 ${widthMatch.card} 与日任务板 ${widthMatch.daily} 不一致`)
  console.log(`OK 项目创建、项目任务添加、项目卡宽度=${widthMatch.card}px（=日任务板）生效`)

  // 11. Esc 关闭面板 + 布局断言（主区域显示：侧边栏可见，浮层从侧边栏右缘开始）
  const layout = await evaluate(`(() => {
    const o = document.querySelector('.tp-overlay')
    const p = document.querySelector('.tp-panel')
    const frame = document.querySelector('[data-shell-overlay]').parentElement
    const sidebarCol = frame.querySelector('[class*="sidebarCol"]')
    const sidebarRect = sidebarCol ? sidebarCol.getBoundingClientRect() : { width: 0 }
    const drawer = !!frame.querySelector('[data-sidebar-mask]')
    const overlayRect = o.getBoundingClientRect()
    const style = {
      position: getComputedStyle(o).position,
      panelWidth: p.offsetWidth,
      panelHeight: p.offsetHeight,
      overlayLeft: Math.round(overlayRect.left),
      sidebarWidth: Math.round(sidebarRect.width),
      drawer,
      expectedLeft: drawer ? 0 : Math.round(sidebarRect.width),
    }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    return style
  })()`)
  await sleep(300)
  const closed = await evaluate(`!document.querySelector('.tp-overlay')`)
  if (!closed) fail('Esc 未关闭面板')
  if (layout.position !== 'absolute') fail(`浮层 position 应为 absolute，实际 ${layout.position}`)
  if (layout.panelWidth < 400 || layout.panelHeight < 300) fail(`面板尺寸异常: ${JSON.stringify(layout)}`)
  if (Math.abs(layout.overlayLeft - layout.expectedLeft) > 2) fail(`浮层未对齐侧边栏右缘: overlayLeft=${layout.overlayLeft} 期望 ${layout.expectedLeft}（drawer=${layout.drawer}）`)
  console.log(`OK Esc 关闭面板；浮层左缘=${layout.overlayLeft}（侧边栏 ${layout.sidebarWidth}），面板 ${layout.panelWidth}x${layout.panelHeight}`)

  // 12. 重新打开面板，日期/周状态保留
  await evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(300)
  const retained = await evaluate(`(() => {
    const weekly = document.querySelector('[data-board="weekly"]')
    const hasCurrentBtn = [...weekly.querySelectorAll('.tp-btn')].some(b => b.textContent === '本周')
    return { open: !!document.querySelector('.tp-overlay'), weeklyAtPrevWeek: hasCurrentBtn }
  })()`)
  if (!retained.open) fail('重开后面板未打开')
  if (!retained.weeklyAtPrevWeek) fail('重开后周任务视图未保留在上周')
  console.log('OK 重开面板后周视图状态保留')

  // 13. 截图
  const shot = await send('Page.captureScreenshot', { format: 'png' })
  const { writeFileSync } = await import('node:fs')
  writeFileSync(new URL('./browser-smoke.png', import.meta.url), Buffer.from(shot.data, 'base64'))
  console.log('OK 截图已保存 tests/browser-smoke.png')

  // 14. 控制台错误检查
  const errors = events
    .filter((e) => e.method === 'Log.entryAdded' && ['error', 'warning'].includes(e.params.entry.level) && e.params.entry.source !== 'network')
    .map((e) => e.params.entry.text)
  if (errors.length > 0) {
    console.log(`警告：页面日志有 ${errors.length} 条 error/warning:`)
    for (const e of errors.slice(0, 10)) console.log(`  - ${e}`)
  } else {
    console.log('OK 页面无控制台错误')
  }

  console.log('ALL PASS')
  ws.close()
  await sleep(1500) // 等 beforeunload keepalive 落盘，避免覆盖还原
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
