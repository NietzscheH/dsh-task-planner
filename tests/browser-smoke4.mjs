/**
 * 浏览器冒烟测试 4：侧边栏月历缩略图、点击日期格跳转日/周任务、
 * markdown 式键盘交互（Enter 链 / Tab 缩进 / Shift+Tab / Backspace）、
 * 粘贴 markdown 导入、导出 Markdown 文件。
 * 数据安全：开始前快照、结束后还原（与 smoke1-3 同模式）。
 * 前置：3081 测试实例 + 9222 CDP Chrome。
 * 运行：node tests/browser-smoke4.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:3081'
// 新版 DSH 的浏览器会话令牌（从实例启动输出获取）：设置 DSH_TEST_TOKEN 后自动拼进 URL
const TOKEN = process.env.DSH_TEST_TOKEN ?? ''
const HOME = TOKEN ? `${BASE}/?token=${encodeURIComponent(TOKEN)}` : `${BASE}/`
const CDP_BASE = 'http://127.0.0.1:9222'
const DL_DIR = '/tmp/dsh-smoke4-dl'

function fail(message) {
  throw new Error(`FAIL: ${message}`)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
  const { rmSync, mkdirSync, existsSync, readdirSync, readFileSync } = await import('node:fs')
  rmSync(DL_DIR, { recursive: true, force: true })
  mkdirSync(DL_DIR, { recursive: true })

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
    if (result.exceptionDetails) fail(`页面脚本异常: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`)
    return result.result.value
  }
  const SET_INPUT = (selector, value) => `(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    if (!input) return false
    Object.getOwnPropertyDescriptor((input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype), 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`

  await send('Page.enable')
  await send('Network.enable')
  await send('Network.setCacheDisabled', { cacheDisabled: true })
  await send('Runtime.enable')
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL_DIR })
  await send('Page.navigate', { url: HOME })
  await sleep(6000)
  // 新版 DSH 首次启动的「预览版说明」弹窗会让应用根节点 inert（焦点不可用），先关掉
  await evaluate(`(() => {
    const dlg = document.querySelector('[class*="_dialog_"]')
    const btn = dlg?.querySelector('button')
    if (btn) btn.click()
    return !!btn
  })()`)
  await sleep(300)

  // 1. 缩略图存在（headless 下侧边栏折叠为窄轨 → 纯色点日历 42 格）
  const thumb = await evaluate(`({
    exists: !!document.querySelector('.tp-mini-cal'),
    railCells: document.querySelectorAll('.tp-mini-cell, .tp-mini-rail-cell').length,
    wide: document.querySelector('.tp-mini-cal').dataset.wide !== undefined,
  })`)
  if (!thumb.exists) fail('侧边栏月历缩略图未出现')
  if (thumb.wide) {
    const wideCells = await evaluate(`document.querySelectorAll('.tp-mini-cell').length`)
    if (wideCells !== 42) fail(`展开缩略图应为 42 格，实际 ${wideCells}`)
    console.log(`OK 缩略图（展开模式，42 格）`)
  } else {
    if (thumb.railCells !== 42) fail(`窄轨色点日历应为 42 格，实际 ${thumb.railCells}`)
    console.log('OK 缩略图（窄轨纯色点模式，42 格）')
  }

  // 2. 点缩略图容器打开面板
  await evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(500)
  if (!(await evaluate(`!!document.querySelector('.tp-overlay')`))) fail('点缩略图未打开面板')
  console.log('OK 点缩略图打开面板')

  // 3. 点击日期格：日/周任务跳转（+7 天跨周；若跨月先翻页）
  const jump = await evaluate(`(() => {
    const d = new Date()
    d.setDate(d.getDate() + 7)
    const target = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    let cell = document.querySelector('.tp-cal-cell[data-date="' + target + '"]')
    if (!cell) {
      document.querySelector('.tp-cal-nav-side .tp-icon-btn[title="下一月"]').click()
      cell = document.querySelector('.tp-cal-cell[data-date="' + target + '"]')
    }
    if (!cell) return { ok: false }
    const beforeDaily = document.querySelector('[data-board="daily"] .tp-check-title').textContent
    const beforeWeekly = document.querySelector('[data-board="weekly"] .tp-check-title').textContent
    cell.click()
    return { ok: true, target, beforeDaily, beforeWeekly }
  })()`)
  if (!jump.ok) fail('未找到目标日期格')
  await sleep(400)
  const afterJump = await evaluate(`(() => {
    const d = new Date()
    d.setDate(d.getDate() + 7)
    const day = d.getDate()
    const daily = document.querySelector('[data-board="daily"] .tp-check-title').textContent
    const weekly = document.querySelector('[data-board="weekly"] .tp-check-title').textContent
    return { daily, weekly, dailyChanged: daily.includes(' ' + day + ' 日') }
  })()`)
  if (!afterJump.dailyChanged) fail(`日任务未跳到目标日期: ${afterJump.daily}`)
  if (afterJump.weekly === jump.beforeWeekly) fail(`周任务未跳到目标周: ${afterJump.weekly}`)
  console.log(`OK 点击日期格跳转：日任务=${afterJump.daily}，周任务=${afterJump.weekly}`)
  // 跳回今天并回到本月（复原视图状态）
  await evaluate(`(() => {
    const back = document.querySelector('.tp-cal-nav-side .tp-btn[title="回到本月"]')
    if (back) back.click()
    const cell = document.querySelector('.tp-cal-cell[data-today]')
    if (cell) cell.click()
    return true
  })()`)
  await sleep(300)

  // 4. markdown 键盘链：顶部输入 Enter → 聚焦新行 → 行内 Enter 链
  const dailyInput = `[data-board="daily"] .tp-check-input`
  await evaluate(SET_INPUT(dailyInput, '键盘任务1'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('${dailyInput}'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(400)
  const row1Focused = await evaluate(`(() => {
    const el = document.activeElement
    return el && el.classList.contains('tp-check-text-input') && el.value === '键盘任务1'
  })()`)
  if (!row1Focused) fail('顶部 Enter 后未聚焦新任务行')
  await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); true`)
  await sleep(400)
  const emptyRowFocused = await evaluate(`document.activeElement && document.activeElement.classList.contains('tp-check-text-input') && document.activeElement.value === ''`)
  if (!emptyRowFocused) fail('行内 Enter 后未聚焦新的空行')
  await evaluate(`(() => { const input = document.activeElement; Object.getOwnPropertyDescriptor((input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype), 'value').set.call(input, '键盘任务2'); input.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
  await sleep(100)
  await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); true`)
  await sleep(400)
  await evaluate(`(() => { const input = document.activeElement; Object.getOwnPropertyDescriptor((input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype), 'value').set.call(input, '键盘任务3'); input.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
  await sleep(100)
  await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`)
  await sleep(400)
  const chain = await evaluate(`(() => {
    const values = [...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].map(t => t.value)
    return values.filter(v => v.startsWith('键盘任务'))
  })()`)
  if (JSON.stringify(chain) !== JSON.stringify(['键盘任务1', '键盘任务2', '键盘任务3'])) fail(`Enter 链结果不对: ${JSON.stringify(chain)}`)
  console.log('OK Enter 连续录入链生效')

  // 5. Tab 缩进 / Shift+Tab 反缩进
  await evaluate(`(() => {
    const input = [...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].find(t => t.value === '键盘任务2')
    input.focus()
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    return true
  })()`)
  await sleep(400)
  const indented = await evaluate(`(() => {
    const item1 = [...document.querySelectorAll('[data-board="daily"] .tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '键盘任务1')
    return [...item1.querySelectorAll('.tp-check-children .tp-check-text-input')].some(t => t.value === '键盘任务2')
  })()`)
  if (!indented) fail('Tab 缩进未生效')
  await evaluate(`(() => {
    const input = [...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].find(t => t.value === '键盘任务2')
    input.focus()
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }))
    return true
  })()`)
  await sleep(400)
  const outdented = await evaluate(`(() => {
    const topInputs = [...document.querySelectorAll('[data-board="daily"] .tp-check-list > .tp-check-item > .tp-check-row > .tp-check-text-input')].map(t => t.value)
    return topInputs.includes('键盘任务2')
  })()`)
  if (!outdented) fail('Shift+Tab 反缩进未生效')
  console.log('OK Tab 缩进 / Shift+Tab 反缩进生效')

  // 6. 空行 Backspace 删除
  await evaluate(`(() => {
    const input = [...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].find(t => t.value === '键盘任务3')
    input.focus()
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) // 造一个空行
    return true
  })()`)
  await sleep(400)
  const emptyFocused = await evaluate(`document.activeElement.classList.contains('tp-check-text-input') && document.activeElement.value === ''`)
  if (!emptyFocused) fail('未聚焦空行')
  await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true })); true`)
  await sleep(400)
  const backspaced = await evaluate(`(() => {
    const emptyCount = [...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].filter(t => t.value === '').length
    const focused = document.activeElement
    return { emptyCount, focusedIsTask3: focused?.value === '键盘任务3' }
  })()`)
  if (backspaced.emptyCount > 0 || !backspaced.focusedIsTask3) fail(`空行 Backspace 删除异常: ${JSON.stringify(backspaced)}`)
  console.log('OK 空行 Backspace 删除并聚焦上一行')

  // 7. 粘贴 markdown 导入
  await evaluate(`(() => {
    const input = document.querySelector('[data-board="daily"] .tp-check-input')
    input.focus()
    const dt = new DataTransfer()
    dt.setData('text/plain', '- [ ] 粘贴A\\n  - [ ] 粘贴B\\n- [x] 粘贴C')
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    return true
  })()`)
  await sleep(500)
  const pasted = await evaluate(`(() => {
    const values = [...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].map(t => t.value)
    const a = [...document.querySelectorAll('[data-board="daily"] .tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '粘贴A')
    const bIsChild = a && [...a.querySelectorAll('.tp-check-children .tp-check-text-input')].some(t => t.value === '粘贴B')
    const cDone = [...document.querySelectorAll('[data-board="daily"] .tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '粘贴C')?.dataset.done === 'true'
    return { hasA: values.includes('粘贴A'), bIsChild, cDone }
  })()`)
  if (!pasted.hasA || !pasted.bIsChild || !pasted.cDone) fail(`粘贴导入结果不对: ${JSON.stringify(pasted)}`)
  console.log('OK 粘贴 markdown 清单导入（含层级与勾选态）')

  // 7.5 悬浮操作只剩删除按钮，且拖拽手柄在右侧（删除键左边）
  const actionsCheck = await evaluate(`(() => {
    const item = [...document.querySelectorAll('[data-board="daily"] .tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '键盘任务1')
    const actions = item.querySelector('.tp-check-actions')
    const children = [...actions.children]
    return {
      btnCount: item.querySelectorAll('.tp-check-actions .tp-check-btn').length,
      handleInActions: children.some((c) => c.classList.contains('tp-drag-handle')),
      handleBeforeDelete: children.findIndex((c) => c.classList.contains('tp-drag-handle')) < children.findIndex((c) => c.classList.contains('tp-check-btn')),
    }
  })()`)
  if (actionsCheck.btnCount !== 1) fail(`悬浮按钮应为 1 个（删除），实际 ${actionsCheck.btnCount}`)
  if (!actionsCheck.handleInActions || !actionsCheck.handleBeforeDelete) fail(`手柄位置不对: ${JSON.stringify(actionsCheck)}`)
  console.log('OK 悬浮操作仅保留删除按钮，拖拽手柄位于其左侧')

  // 7.6 拖拽排序：把「键盘任务1」拖到「键盘任务3」之后
  // 合成拖拽分三步派发（真实拖拽是分帧事件，React 需要在事件之间重渲染）
  await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const src = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '键盘任务1')
    if (!src) return 'NO SRC'
    window.__smokeDt = new DataTransfer()
    src.querySelector('.tp-drag-handle').dispatchEvent(new DragEvent('dragstart', { dataTransfer: window.__smokeDt, bubbles: true, cancelable: true }))
    return 'OK'
  })()`)
  await sleep(300)
  await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const item = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '键盘任务3')
    if (!item) return 'NO TARGET'
    const target = item.querySelector('.tp-check-row')
    const rect = target.getBoundingClientRect()
    const opts = { dataTransfer: window.__smokeDt, bubbles: true, cancelable: true, clientY: rect.bottom - 2 }
    target.dispatchEvent(new DragEvent('dragover', opts))
    return 'OK'
  })()`)
  await sleep(200)
  await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const target = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '键盘任务3').querySelector('.tp-check-row')
    const rect = target.getBoundingClientRect()
    const opts = { dataTransfer: window.__smokeDt, bubbles: true, cancelable: true, clientY: rect.bottom - 2 }
    target.dispatchEvent(new DragEvent('drop', opts))
    return 'OK'
  })()`)
  await sleep(800)
  const orderAfterDrag = await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const topLevel = [...board.querySelectorAll('.tp-check-list > .tp-check-item > .tp-check-row > .tp-check-text-input')].map(t => t.value)
    const i1 = topLevel.indexOf('键盘任务1')
    const i2 = topLevel.indexOf('键盘任务2')
    const i3 = topLevel.indexOf('键盘任务3')
    return { i1, i2, i3, ok: i3 >= 0 && i1 > i3 && i2 < i1 }
  })()`)
  if (!orderAfterDrag.ok) fail(`任务拖拽排序未生效: ${JSON.stringify(orderAfterDrag)}`)
  console.log('OK 任务拖拽排序生效（键盘任务1 移到键盘任务3 之后）')

  // 7.7 项目拖拽排序：新建两个项目，把后者拖到前者之前
  await evaluate(SET_INPUT('.tp-proj-new-input', '拖拽项目A'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('.tp-proj-new-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(400)
  await evaluate(SET_INPUT('.tp-proj-new-input', '拖拽项目B'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('.tp-proj-new-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(400)
  await evaluate(`(() => {
    const cards = [...document.querySelectorAll('.tp-proj-card[data-project-id]')]
    const b = cards.find(c => c.querySelector('.tp-proj-title')?.textContent === '拖拽项目B')
    if (!b) return 'NO CARD B'
    window.__smokeDt = new DataTransfer()
    b.querySelector('.tp-drag-handle').dispatchEvent(new DragEvent('dragstart', { dataTransfer: window.__smokeDt, bubbles: true, cancelable: true }))
    return 'OK'
  })()`)
  await sleep(300)
  await evaluate(`(() => {
    const cards = [...document.querySelectorAll('.tp-proj-card[data-project-id]')]
    const a = cards.find(c => c.querySelector('.tp-proj-title')?.textContent === '拖拽项目A')
    if (!a) return 'NO CARD A'
    const rect = a.getBoundingClientRect()
    const opts = { dataTransfer: window.__smokeDt, bubbles: true, cancelable: true, clientY: rect.top + 2 }
    a.dispatchEvent(new DragEvent('dragover', opts))
    return 'OK'
  })()`)
  await sleep(200)
  await evaluate(`(() => {
    const cards = [...document.querySelectorAll('.tp-proj-card[data-project-id]')]
    const a = cards.find(c => c.querySelector('.tp-proj-title')?.textContent === '拖拽项目A')
    const rect = a.getBoundingClientRect()
    const opts = { dataTransfer: window.__smokeDt, bubbles: true, cancelable: true, clientY: rect.top + 2 }
    a.dispatchEvent(new DragEvent('drop', opts))
    return 'OK'
  })()`)
  await sleep(800)
  const projApi = await (await fetch(`${BASE}/api/taskplanner/state`)).json()
  const projNames = projApi.projects.map((p) => p.name)
  const ia = projNames.indexOf('拖拽项目A')
  const ib = projNames.indexOf('拖拽项目B')
  if (ia < 0 || ib < 0 || ib >= ia) fail(`项目拖拽排序未生效: ${JSON.stringify(projNames)}`)
  console.log('OK 项目拖拽排序生效（拖拽项目B 移到 拖拽项目A 之前）')

  // 7.8 项目归档与恢复
  await evaluate(SET_INPUT('.tp-proj-new-input', '归档测试项目'))
  await sleep(100)
  await evaluate(`(() => { const i = document.querySelector('.tp-proj-new-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
  await sleep(400)
  const archiveTarget = await evaluate(`(() => {
    const card = [...document.querySelectorAll('.tp-proj-card[data-project-id]')].find(c => c.querySelector('.tp-proj-title')?.textContent === '归档测试项目')
    if (!card) return null
    card.querySelector('.tp-proj-more').click()
    return card.dataset.projectId
  })()`)
  if (!archiveTarget) fail('未找到归档测试项目卡')
  await sleep(300)
  await evaluate(`(() => {
    const item = [...document.querySelectorAll('.tp-proj-menu .tp-menu-item')].find(b => b.textContent.includes('归档'))
    item.click()
    return true
  })()`)
  await sleep(600)
  const afterArchive = await evaluate(`(() => {
    const inGrid = [...document.querySelectorAll('.tp-proj-card[data-project-id] .tp-proj-title')].some(t => t.textContent === '归档测试项目')
    const archiveBtn = document.querySelector('.tp-archive-btn')
    return { inGrid, btnText: archiveBtn?.textContent ?? null }
  })()`)
  if (afterArchive.inGrid) fail('归档后项目仍在主页显示')
  if (!afterArchive.btnText.includes('(1)')) fail(`归档按钮计数不对: ${afterArchive.btnText}`)
  console.log('OK 项目归档后从主页隐藏，按钮计数更新')
  // 打开归档浮窗并恢复
  await evaluate(`document.querySelector('.tp-archive-btn').click(); true`)
  await sleep(300)
  const popItem = await evaluate(`(() => {
    const item = document.querySelector('.tp-archive-item')
    const text = item?.querySelector('.tp-archive-item-name')?.textContent ?? null
    if (item) item.click()
    return text
  })()`)
  if (popItem !== '归档测试项目') fail(`归档浮窗内容不对: ${popItem}`)
  await sleep(600)
  const restored = await evaluate(`(() => {
    const inGrid = [...document.querySelectorAll('.tp-proj-card[data-project-id] .tp-proj-title')].some(t => t.textContent === '归档测试项目')
    const popGone = !document.querySelector('.tp-archive-item')
    return { inGrid, popGone }
  })()`)
  if (!restored.inGrid) fail('恢复后项目未回到主页')
  if (!restored.popGone) fail('恢复后浮窗列表未清空')
  console.log('OK 归档浮窗恢复项目生效')

  // 7.9 删除确认弹窗：有子任务的任务与项目
  // 无子任务的任务直接删（不弹窗）
  await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const item = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '键盘任务2')
    item.querySelector('.tp-check-btn[title*="删除"]').click()
    return true
  })()`)
  await sleep(500)
  const noDialog = await evaluate(`!document.querySelector('.tp-confirm-box') && ![...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].some(t => t.value === '键盘任务2')`)
  if (!noDialog) fail('无子任务任务删除不应弹窗，或未删除')
  console.log('OK 无子任务的任务直接删除（不弹窗）')

  // 有子任务的任务：弹窗 → 取消保留 → 确认删除
  await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const item = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '粘贴A')
    item.querySelector('.tp-check-btn[title*="删除"]').click()
    return true
  })()`)
  await sleep(400)
  const dialogShown = await evaluate(`(() => {
    const box = document.querySelector('.tp-confirm-box')
    return box ? box.querySelector('.tp-confirm-message').textContent : null
  })()`)
  if (!dialogShown || !dialogShown.includes('粘贴A') || !dialogShown.includes('1 个子任务')) fail(`删除确认弹窗内容不对: ${dialogShown}`)
  await evaluate(`(() => { const btns = [...document.querySelectorAll('.tp-confirm-actions .tp-btn')]; btns.find(b => b.textContent === '取消').click(); return true })()`)
  await sleep(400)
  const keptAfterCancel = await evaluate(`[...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].some(t => t.value === '粘贴A')`)
  if (!keptAfterCancel) fail('取消后任务被删除')
  console.log('OK 有子任务任务删除弹窗 → 取消保留')
  await evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const item = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '粘贴A')
    item.querySelector('.tp-check-btn[title*="删除"]').click()
    return true
  })()`)
  await sleep(400)
  await evaluate(`(() => { const btns = [...document.querySelectorAll('.tp-confirm-actions .tp-btn')]; btns.find(b => b.textContent === '删除').click(); return true })()`)
  await sleep(500)
  const goneAfterConfirm = await evaluate(`![...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].some(t => t.value === '粘贴A' || t.value === '粘贴B')`)
  if (!goneAfterConfirm) fail('确认后任务及子任务未删除')
  console.log('OK 确认后任务与子任务一并删除')

  // 项目删除：⋮ 菜单 → 删除 → 弹窗确认
  await evaluate(`(() => {
    const card = [...document.querySelectorAll('.tp-proj-card[data-project-id]')].find(c => c.querySelector('.tp-proj-title')?.textContent === '归档测试项目')
    card.querySelector('.tp-proj-more').click()
    return true
  })()`)
  await sleep(300)
  await evaluate(`(() => {
    const item = [...document.querySelectorAll('.tp-proj-menu .tp-menu-item')].find(b => b.textContent.includes('删除'))
    item.click()
    return true
  })()`)
  await sleep(400)
  const projDialog = await evaluate(`(() => {
    const box = document.querySelector('.tp-confirm-box')
    return box ? box.querySelector('.tp-confirm-message').textContent : null
  })()`)
  if (!projDialog || !projDialog.includes('归档测试项目')) fail(`项目删除弹窗内容不对: ${projDialog}`)
  await evaluate(`(() => { const btns = [...document.querySelectorAll('.tp-confirm-actions .tp-btn')]; btns.find(b => b.textContent === '删除').click(); return true })()`)
  await sleep(500)
  const projApiAfterDelete = await (await fetch(`${BASE}/api/taskplanner/state`)).json()
  if (projApiAfterDelete.projects.some((p) => p.name === '归档测试项目')) fail('项目确认删除未生效')
  console.log('OK 项目删除弹窗确认生效')

  // 8. 导出 Markdown 文件
  await evaluate(`document.querySelector('.tp-icon-btn[title="导出 Markdown"]').click(); true`)
  await sleep(800)
  let md = null
  if (existsSync(DL_DIR)) {
    const name = readdirSync(DL_DIR).find((f) => f.endsWith('.md'))
    if (name) md = readFileSync(`${DL_DIR}/${name}`, 'utf8')
  }
  if (!md) fail('Markdown 导出文件未下载')
  if (!md.includes('- [ ] 键盘任务1') || !md.includes('- [x] 粘贴C')) fail(`Markdown 导出内容不对: ${md.slice(0, 200)}`)
  console.log('OK 导出 Markdown 文件内容正确')

  // 9. 缩略图日期格点击 = 打开面板并跳转（在面板打开状态下先关闭再测）
  await evaluate(`document.querySelector('.tp-mini-cal').click(); true`) // 关面板
  await sleep(300)
  // 先记录点击目标日期，再点击（点击月外格后缩略图会跳到该日期所在月）
  const clickDate = await evaluate(`(() => {
    const cell = document.querySelector('.tp-mini-cell[data-date], .tp-mini-rail-cell[data-date]')
    if (!cell) return null
    const date = cell.dataset.date
    cell.click()
    return date
  })()`)
  await sleep(400)
  const thumbJump = await evaluate(`(() => {
    const open = !!document.querySelector('.tp-overlay')
    const selected = document.querySelector('.tp-cal-cell[data-selected]')?.dataset.date ?? null
    const calMonth = document.querySelector('.tp-cal-title')?.textContent ?? null
    return { open, selected, calMonth }
  })()`)
  if (!thumbJump.open) fail('点缩略图日期格未打开面板')
  if (thumbJump.selected !== clickDate) fail(`缩略图跳转日期不一致: 点击 ${clickDate}，选中 ${thumbJump.selected}`)
  console.log(`OK 缩略图日期格点击 → 打开面板并选中 ${clickDate}（视图 ${thumbJump.calMonth}）`)

  ws.close()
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
