/**
 * 浏览器冒烟测试 5：月历前后月填充、跨级拖拽、顺延设置行为、
 * 项目「更多」菜单与颜色、设置页 UI（尽力而为）。
 * 数据安全：快照-还原（与 smoke1-4 同模式）；默认指向 3081 测试实例。
 * 运行：node tests/browser-smoke5.mjs [baseUrl]
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:3081'
// 新版 DSH 的浏览器会话令牌（从实例启动输出获取）：设置 DSH_TEST_TOKEN 后自动拼进 URL
const TOKEN = process.env.DSH_TEST_TOKEN ?? ''
const HOME = TOKEN ? `${BASE}/?token=${encodeURIComponent(TOKEN)}` : `${BASE}/`
const CDP_BASE = 'http://127.0.0.1:9222'

function fail(message) {
  throw new Error(`FAIL: ${message}`)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function apiGet() {
  const res = await fetch(`${BASE}/api/taskplanner/state`)
  if (!res.ok) throw new Error(`GET 失败 HTTP ${res.status}`)
  return res.json()
}

async function apiPut(data) {
  const res = await fetch(`${BASE}/api/taskplanner/state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) throw new Error(`PUT 失败 HTTP ${res.status}`)
}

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
    if (result.exceptionDetails) fail(`页面脚本异常: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`)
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

function key(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function weekKey(offsetWeeks = 0) {
  const d = new Date()
  const day = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - day + offsetWeeks * 7)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const task = (id, text, done = false) => ({ id, text, done, children: [] })

async function main() {
  const original = await apiGet()
  const ct = await newTab()
  await ct.send('Page.enable')
  await ct.send('Network.enable')
  await ct.send('Network.setCacheDisabled', { cacheDisabled: true })
  await ct.send('Runtime.enable')
  await ct.send('Page.navigate', { url: HOME })
  await sleep(6000)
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

  // ---------- 1. 月历前后月填充 ----------
  const cal = await ct.evaluate(`(() => {
    const cells = [...document.querySelectorAll('.tp-cal-cell')]
    const other = cells.filter(c => c.dataset.other !== undefined)
    const allHaveDate = cells.every(c => !!c.dataset.date)
    const first = cells[0].dataset.date
    return { count: cells.length, otherCount: other.length, allHaveDate, first }
  })()`)
  if (cal.count !== 42 || !cal.allHaveDate) fail(`月历格子异常: ${JSON.stringify(cal)}`)
  if (cal.otherCount === 0) fail('没有月外格（虚化格）')
  console.log(`OK 月历 42 格全为真实日期，月外 ${cal.otherCount} 格虚化（首格 ${cal.first}）`)

  // 月外格加标签
  await ct.evaluate(`(() => {
    const cell = document.querySelector('.tp-cal-cell[data-other]')
    cell.querySelector('.tp-cal-plus').click()
    return true
  })()`)
  await sleep(300)
  await ct.evaluate(SET_INPUT('.tp-tagedit-input', '月外标签'))
  await sleep(100)
  await ct.evaluate(`document.querySelector('.tp-tagedit-actions .tp-btn[data-primary]').click(); true`)
  await sleep(600)
  let data = await apiGet()
  const outTag = data.tags.find((t) => t.text === '月外标签')
  if (!outTag) fail('月外格标签未保存')
  const outChipVisible = await ct.evaluate(`(() => {
    const cell = [...document.querySelectorAll('.tp-cal-cell[data-other]')].find(c => [...c.querySelectorAll('.tp-cal-chip')].some(ch => ch.textContent === '月外标签'))
    return !!cell
  })()`)
  if (!outChipVisible) fail('月外格标签未显示在格子上')
  console.log(`OK 月外格加标签并即时显示（${outTag.date}）`)

  // 缩略图：42 格全有日期；月外标签的日期有色点
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`) // 关
  await sleep(300)
  const thumb = await ct.evaluate(`(() => {
    const cells = [...document.querySelectorAll('.tp-mini-cell, .tp-mini-rail-cell')]
    const tagged = cells.find(c => c.dataset.date === ${JSON.stringify('')} + '') // 占位，下面用 API 日期
    return { count: cells.length, allHaveDate: cells.every(c => !!c.dataset.date) }
  })()`)
  if (thumb.count !== 42 || !thumb.allHaveDate) fail(`缩略图格子异常: ${JSON.stringify(thumb)}`)
  const thumbTagged = await ct.evaluate(`(() => {
    const cell = document.querySelector('.tp-mini-cell[data-date="${outTag.date}"], .tp-mini-rail-cell[data-date="${outTag.date}"]')
    if (!cell) return null
    const dot = cell.querySelector('.tp-mini-dot')
    const dotBg = dot ? getComputedStyle(dot).backgroundColor : ''
    const cellBg = getComputedStyle(cell).backgroundColor
    const visible = (v) => v !== '' && v !== 'rgba(0, 0, 0, 0)' && v !== 'transparent'
    return { hasColor: visible(dotBg) || visible(cellBg) }
  })()`)
  if (!thumbTagged?.hasColor) fail('缩略图月外格未显示标签颜色')
  console.log('OK 缩略图 42 格全有日期，月外标签色点显示')

  // ---------- 2. 跨级拖拽 ----------
  await apiPut({
    version: 1, tags: [], daily: {
      [key(0)]: [
        { ...task('t-a', '父A'), children: [task('t-a1', '子A1')] },
        task('t-b', '任务B'),
      ],
    }, weekly: {}, monthly: {}, projects: [], tagPresets: [],
    settings: { rollCopy: false, autoRoll: false, rollFuture: true, pendingTodayOnly: false, autoRollDate: '' },
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(500)
  // 拖 B 到 子A1 行下半 → 成为父A 的第二个子任务
  await ct.evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const findRow = (v) => [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === v)
    window.__dt5 = new DataTransfer()
    findRow('任务B').querySelector('.tp-drag-handle').dispatchEvent(new DragEvent('dragstart', { dataTransfer: window.__dt5, bubbles: true, cancelable: true }))
    return true
  })()`)
  await sleep(300)
  await ct.evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const target = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '子A1')
    const row = target.querySelector('.tp-check-row')
    const rect = row.getBoundingClientRect()
    const opts = { dataTransfer: window.__dt5, bubbles: true, cancelable: true, clientY: rect.bottom - 2 }
    row.dispatchEvent(new DragEvent('dragover', opts))
    return true
  })()`)
  await sleep(200)
  await ct.evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const target = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '子A1')
    const row = target.querySelector('.tp-check-row')
    const rect = row.getBoundingClientRect()
    const opts = { dataTransfer: window.__dt5, bubbles: true, cancelable: true, clientY: rect.bottom - 2 }
    row.dispatchEvent(new DragEvent('drop', opts))
    return true
  })()`)
  await sleep(800)
  const nested = await ct.evaluate(`(() => {
    const board = document.querySelector('[data-board="daily"]')
    const parent = [...board.querySelectorAll('.tp-check-item')].find(r => r.querySelector('.tp-check-text-input')?.value === '父A')
    const children = [...parent.querySelectorAll(':scope > .tp-check-children > .tp-check-item > .tp-check-row > .tp-check-text-input')].map(t => t.value)
    const topLevel = [...board.querySelectorAll('.tp-check-list > .tp-check-item > .tp-check-row > .tp-check-text-input')].map(t => t.value)
    return { children, topLevel }
  })()`)
  if (JSON.stringify(nested.children) !== JSON.stringify(['子A1', '任务B']) || nested.topLevel.includes('任务B')) {
    fail(`跨级拖拽失败: ${JSON.stringify(nested)}`)
  }
  console.log('OK 拖拽子任务层级：任务B 成为 父A 的第二个子任务（与子A1 同级）')

  // ---------- 3. 顺延设置行为 ----------
  const baseSettings = { rollCopy: false, autoRoll: false, rollFuture: true, pendingTodayOnly: false, autoRollDate: '' }
  // 3a. rollCopy：复制而非移动
  await apiPut({
    version: 1, tags: [], daily: { [key(-1)]: [task('t-y', '昨天任务')] }, weekly: {}, monthly: {}, projects: [], tagPresets: [],
    settings: { ...baseSettings, rollCopy: true },
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(500)
  await ct.evaluate(`document.querySelector('[data-board="daily"] .tp-icon-btn[title="前一天"]').click(); true`)
  await sleep(400)
  await ct.evaluate(`[...document.querySelectorAll('[data-board="daily"] .tp-btn')].find(b => b.textContent.includes('复制')).click(); true`)
  await sleep(800)
  data = await apiGet()
  const srcKept = (data.daily[key(-1)] ?? []).some((t) => t.text === '昨天任务')
  const copied = (data.daily[key(0)] ?? []).some((t) => t.text === '昨天任务')
  if (!srcKept || !copied) fail(`复制顺延失败: srcKept=${srcKept} copied=${copied}`)
  console.log('OK 顺延时复制：源保留 + 今天有副本')

  // 3b. rollFuture=false：未来日期不显示顺延按钮
  await apiPut({
    version: 1, tags: [], daily: { [key(1)]: [task('t-f', '明天任务')] }, weekly: {}, monthly: {}, projects: [], tagPresets: [],
    settings: { ...baseSettings, rollFuture: false },
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(500)
  await ct.evaluate(`document.querySelector('[data-board="daily"] .tp-icon-btn[title="后一天"]').click(); true`)
  await sleep(400)
  const futureRollHidden = await ct.evaluate(`![...document.querySelectorAll('[data-board="daily"] .tp-btn')].some(b => b.textContent.includes('顺延') || b.textContent.includes('复制'))`)
  if (!futureRollHidden) fail('rollFuture=false 时未来日期仍显示顺延按钮')
  console.log('OK 关闭未来顺延：明天不显示顺延按钮')

  // 3c. pendingTodayOnly：只有今天显示待办点
  await apiPut({
    version: 1, tags: [], daily: { [key(-1)]: [task('t-y2', '昨天待办')], [key(0)]: [task('t-t2', '今天待办')] }, weekly: {}, monthly: {}, projects: [], tagPresets: [],
    settings: { ...baseSettings, pendingTodayOnly: true },
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(500)
  const dots = await ct.evaluate(`(() => {
    const cells = [...document.querySelectorAll('.tp-cal-cell')]
    const todayCell = cells.find(c => c.dataset.today !== undefined)
    const todayHasDot = !!todayCell.querySelector('.tp-cal-dot')
    const anyOtherDot = cells.some(c => c.dataset.today === undefined && c.querySelector('.tp-cal-dot'))
    return { todayHasDot, anyOtherDot }
  })()`)
  if (!dots.todayHasDot || dots.anyOtherDot) fail(`待办点门控失败: ${JSON.stringify(dots)}`)
  console.log('OK 仅显示当日待办：只有今天的格子显示圆点')

  // 3d. autoRoll：启动时把上一天未完成的任务顺延到今天（移动模式，严格上一天）
  await apiPut({
    version: 1, tags: [], daily: { [key(-2)]: [task('t-a', '两天前任务')], [key(-1)]: [task('t-b', '昨天任务2')] }, weekly: {}, monthly: {}, projects: [], tagPresets: [],
    settings: { ...baseSettings, autoRoll: true },
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(7000)
  data = await apiGet()
  const todayTasks = (data.daily[key(0)] ?? []).map((t) => t.text)
  const yesterdayAfter = data.daily[key(-1)] ?? []
  if (!todayTasks.includes('昨天任务2')) fail(`自动顺延未把昨天任务带到今天: ${JSON.stringify(todayTasks)}`)
  if (yesterdayAfter.some((t) => t.text === '昨天任务2')) fail('自动顺延（移动模式）未从源移走')
  if (data.daily[key(-2)]?.[0]?.text !== '两天前任务') fail('两天前的任务不应被顺延（只取最近有未完成任务的日子）')
  if (data.settings.autoRollDate !== key(0)) fail(`autoRollDate 未记录: ${data.settings.autoRollDate}`)
  console.log('OK 自动顺延：最近的昨天任务移到今天，两天前任务保持原位，日期已记录')

  // 3e. 回归：更早日期未完成任务不得越过已完成的昨天重新顺延（bug 修复验证）
  //     A(前天,未完成) / B(昨天,已完成) → 今天不应出现 A；周任务严格取上一周
  await apiPut({
    version: 1, tags: [], daily: {
      [key(-3)]: [task('t-a', '三天前任务A')],
      [key(-2)]: [task('t-b', '两天前任务B', true)],
      [key(-1)]: [task('t-c', '昨天任务C', true)],
    }, weekly: { [weekKey(-2)]: [task('t-w', '两周前周任务')], [weekKey(-1)]: [task('t-w2', '上周周任务')] }, monthly: {}, projects: [], tagPresets: [],
    settings: { ...baseSettings, autoRoll: true },
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(7000)
  data = await apiGet()
  const todayTexts = (data.daily[key(0)] ?? []).map((t) => t.text)
  const thisWeekTexts = (data.weekly[weekKey(0)] ?? []).map((t) => t.text)
  if (todayTexts.includes('三天前任务A')) fail('回归失败：三天前的 A 越过已完成的昨天被重新顺延')
  if (todayTexts.length !== 0) fail(`回归失败：昨天已全部完成，今天不应有任何顺延: ${JSON.stringify(todayTexts)}`)
  if (JSON.stringify(thisWeekTexts) !== JSON.stringify(['上周周任务'])) fail(`周任务严格上一周失败: ${JSON.stringify(thisWeekTexts)}`)
  if ((data.weekly[weekKey(-2)] ?? []).some((t) => t.text === '两周前周任务') !== true) fail('两周前周任务不应被动')
  console.log('OK 回归：已完成副本阻断更早任务重新顺延；周任务只取上一周')

  // ---------- 4. 项目「更多」菜单与颜色 ----------
  await apiPut({
    version: 1, tags: [], daily: {}, weekly: {}, monthly: {}, projects: [{ id: 'p-c', name: '颜色项目', tasks: [], archived: false, color: '' }], tagPresets: [],
    settings: baseSettings,
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(500)
  await ct.evaluate(`(() => {
    const card = document.querySelector('.tp-proj-card[data-project-id="p-c"]')
    card.querySelector('.tp-proj-more').click()
    return true
  })()`)
  await sleep(300)
  const menuItems = await ct.evaluate(`[...document.querySelectorAll('.tp-proj-menu .tp-menu-item')].map(b => b.textContent.trim())`)
  if (!menuItems.some((t) => t.includes('归档')) || !menuItems.some((t) => t.includes('删除'))) fail(`菜单项缺失: ${JSON.stringify(menuItems)}`)
  // 点「颜色」展开色板 → 点第一个色块
  await ct.evaluate(`(() => {
    const btn = [...document.querySelectorAll('.tp-proj-menu .tp-menu-item-btn')].find(b => b.textContent.includes('颜色'))
    btn.click()
    return true
  })()`)
  await sleep(300)
  await ct.evaluate(`document.querySelector('.tp-menu-palette .tp-tagedit-swatch').click(); true`)
  await sleep(600)
  data = await apiGet()
  const colored = data.projects.find((p) => p.id === 'p-c')
  if (!colored?.color) fail('颜色未保存到项目')
  const bgOk = await ct.evaluate(`(() => {
    const card = document.querySelector('.tp-proj-card[data-project-id="p-c"]')
    return getComputedStyle(card).backgroundColor !== 'rgba(0, 0, 0, 0)'
  })()`)
  if (!bgOk) fail('项目卡背景未变色')
  console.log(`OK 项目「更多」菜单：归档/颜色/删除齐全，选色后卡片背景淡染（${colored.color}）`)

  // ---------- 5. 设置页 UI（尽力而为） ----------
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`) // 关面板
  await sleep(300)
  const triggerFound = await ct.evaluate(`!!document.querySelector('[class$="_trigger"]')`)
  if (triggerFound) {
    // 设置面板只在侧边栏展开时可交互：先展开再点触发器
    await ct.evaluate(`(() => {
      const btn = document.querySelector('button[aria-label="打开侧边栏"]')
      if (btn) btn.click()
      return true
    })()`)
    await sleep(500)
    await ct.evaluate(`document.querySelector('[class$="_trigger"]').click(); true`)
    await sleep(600)
    const sectionNav = await ct.evaluate(`(() => {
      const nav = [...document.querySelectorAll('*')].find(el => el.textContent === '日程与任务' && el.children.length === 0)
      if (nav) nav.click()
      return !!nav
    })()`)
    if (sectionNav) {
      await sleep(400)
      const settingsShown = await ct.evaluate(`(() => {
        const groups = document.querySelectorAll('.tp-settings-group-title')
        return [...groups].map(g => g.textContent)
      })()`)
      if (settingsShown.includes('顺延') && settingsShown.includes('月历')) {
        console.log('OK 设置页出现「日程与任务」段（顺延 + 月历 两组）')
        // 切换第一个开关
        await ct.evaluate(`(() => {
          const sw = document.querySelector('.tp-setting-switch')
          sw.click()
          return true
        })()`)
        await sleep(600)
        data = await apiGet()
        if (data.settings.rollCopy !== true) fail('设置页开关未写入数据')
        console.log('OK 设置页开关联动生效（rollCopy -> true）')
      } else {
        console.log('SKIP 设置段内容未找到（尽力而为）:', JSON.stringify(settingsShown))
      }
    } else {
      console.log('SKIP 设置导航项未找到（尽力而为）')
    }
  } else {
    console.log('SKIP 设置入口未找到（尽力而为）')
  }

  // ---------- 6. 上半区高度固定：任务再多也不推移下界 ----------
  const manyTasks = Array.from({ length: 30 }, (_, i) => task(`t-m${i}`, `海量任务${i}`))
  await apiPut({
    version: 1, tags: [], daily: { [key(0)]: manyTasks }, weekly: {}, monthly: {}, projects: [], tagPresets: [],
    settings: baseSettings,
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(700)
  const heightCheck = await ct.evaluate(`(() => {
    const top = document.querySelector('.tp-board-top').getBoundingClientRect()
    const cal = document.querySelector('.tp-board-cal').getBoundingClientRect()
    const daily = document.querySelector('[data-board="daily"]').getBoundingClientRect()
    const dailyEl = document.querySelector('[data-board="daily"]')
    return {
      topH: Math.round(top.height), calH: Math.round(cal.height), dailyH: Math.round(daily.height),
      dailyScrollable: dailyEl.scrollHeight > dailyEl.clientHeight + 5,
      withinTop: daily.bottom <= top.bottom + 1,
    }
  })()`)
  if (Math.abs(heightCheck.topH - heightCheck.calH) > 2) fail(`上半区高度未固定为月历高度: ${JSON.stringify(heightCheck)}`)
  if (!heightCheck.dailyScrollable) fail('任务过多时日任务板块未出现内部滚动')
  if (!heightCheck.withinTop) fail('日任务板块超出了上半区下界')
  console.log(`OK 上半区高度固定（=${heightCheck.calH}px），日任务内部滚动（${heightCheck.dailyH}px 高）`)

  // ---------- 7. 项目隐藏已完成任务 ----------
  await apiPut({
    version: 1, tags: [], daily: {}, weekly: {}, monthly: {},
    projects: [{ id: 'p-hd', name: '隐藏测试', tasks: [task('p-a', '未完成任务'), task('p-b', '已完成任务', true), { ...task('p-c', '父未完成'), children: [task('p-c1', '子已完成', true)] }], archived: false, color: '', hideDone: false }],
    tagPresets: [], settings: baseSettings,
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(600)
  await ct.evaluate(`(() => {
    const card = document.querySelector('.tp-proj-card[data-project-id="p-hd"]')
    card.querySelector('.tp-proj-more').click()
    return true
  })()`)
  await sleep(300)
  await ct.evaluate(`(() => {
    const item = [...document.querySelectorAll('.tp-proj-menu .tp-menu-item')].find(b => b.textContent.includes('隐藏已完成任务'))
    item.click()
    return true
  })()`)
  await sleep(600)
  const hidden = await ct.evaluate(`(() => {
    const card = document.querySelector('.tp-proj-card[data-project-id="p-hd"]')
    const texts = [...card.querySelectorAll('.tp-check-text-input')].map(t => t.value)
    const count = card.querySelector('.tp-proj-count').textContent
    return { texts, count }
  })()`)
  if (hidden.texts.includes('已完成任务')) fail('隐藏后已完成任务仍在显示')
  if (hidden.texts.includes('子已完成')) fail('隐藏后已完成子任务仍在显示')
  if (!hidden.texts.includes('未完成任务') || !hidden.texts.includes('父未完成')) fail(`未完成任务被误隐藏: ${JSON.stringify(hidden.texts)}`)
  if (hidden.count !== '2/4') fail(`计数应保持 2/4，实际 ${hidden.count}`)
  await sleep(1000) // 等防抖保存落盘
  let data2 = await apiGet()
  if (data2.projects.find((p) => p.id === 'p-hd')?.hideDone !== true) fail('hideDone 未落盘')
  // 再点一次恢复显示
  await ct.evaluate(`(() => {
    const card = document.querySelector('.tp-proj-card[data-project-id="p-hd"]')
    card.querySelector('.tp-proj-more').click()
    return true
  })()`)
  await sleep(300)
  await ct.evaluate(`(() => {
    const item = [...document.querySelectorAll('.tp-proj-menu .tp-menu-item')].find(b => b.textContent.includes('隐藏已完成任务'))
    item.click()
    return true
  })()`)
  await sleep(600)
  const restored = await ct.evaluate(`(() => {
    const card = document.querySelector('.tp-proj-card[data-project-id="p-hd"]')
    const texts = [...card.querySelectorAll('.tp-check-text-input')].map(t => t.value)
    return texts.includes('已完成任务')
  })()`)
  if (!restored) fail('再次点击后已完成任务未恢复显示')
  console.log('OK 项目「隐藏已完成任务」开关生效（隐藏/恢复、计数不变、落盘）')

  // ---------- 8. 无「添加」按钮 + 长任务名多行显示 ----------
  const noAddButtons = await ct.evaluate(`({
    checklist: !document.querySelector('.tp-check-add button'),
    projectNew: !document.querySelector('.tp-proj-new .tp-btn'),
  })`)
  if (!noAddButtons.checklist || !noAddButtons.projectNew) fail(`「添加」按钮未移除: ${JSON.stringify(noAddButtons)}`)
  console.log('OK 「添加」按钮已移除（日/周任务、新建项目）')

  // 长任务名自动多行 + Shift+Enter 换行
  await apiPut({
    version: 1, tags: [], daily: {}, weekly: {}, monthly: {}, projects: [], tagPresets: [], settings: baseSettings,
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(600)
  const longText = '这是一个非常非常长的任务名称'.repeat(3)
  await ct.evaluate(`(() => {
    const input = document.querySelector('[data-board="daily"] .tp-check-input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify('长任务测试')})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    return true
  })()`)
  await sleep(500)
  const multiline = await ct.evaluate(`(() => {
    const ta = document.querySelector('[data-board="daily"] .tp-check-text-input')
    if (!ta) return null
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, ${JSON.stringify(longText)})
    ta.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  if (!multiline) fail('未找到任务行 textarea')
  await sleep(500)
  const wrap = await ct.evaluate(`(() => {
    const ta = document.querySelector('[data-board="daily"] .tp-check-text-input')
    const single = 26
    return { clientH: ta.clientHeight, scrollH: ta.scrollHeight, tag: ta.tagName, wrapped: ta.clientHeight > single + 4 }
  })()`)
  if (wrap.tag !== 'TEXTAREA' || !wrap.wrapped) fail(`长任务名未多行显示: ${JSON.stringify(wrap)}`)
  console.log(`OK 长任务名自动多行（高度 ${wrap.clientH}px）`)
  // Shift+Enter 换行
  await ct.evaluate(`(() => {
    const ta = document.querySelector('[data-board="daily"] .tp-check-text-input')
    ta.focus()
    ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }))
    return true
  })()`)
  await sleep(400)
  const shiftEnter = await ct.evaluate(`(() => {
    const ta = document.querySelector('[data-board="daily"] .tp-check-text-input')
    return { rows: document.querySelectorAll('[data-board="daily"] .tp-check-item').length, focused: document.activeElement === ta }
  })()`)
  if (shiftEnter.rows !== 1) fail(`Shift+Enter 不应新建任务: ${JSON.stringify(shiftEnter)}`)
  console.log('OK Shift+Enter 不新建任务（仅换行）')

  // ---------- 9. 项目瀑布流：首行填满、最短列分配、无行内空白 ----------
  const mkTasks = (n) => Array.from({ length: n }, (_, i) => task(`t-${n}-${i}`, `任务${i}`))
  await apiPut({
    version: 1, tags: [], daily: {}, weekly: {}, monthly: {},
    projects: [
      { id: 'mw1', name: '短项目1', tasks: mkTasks(1), archived: false, color: '', hideDone: false },
      { id: 'mw2', name: '高项目2', tasks: mkTasks(12), archived: false, color: '', hideDone: false },
      { id: 'mw3', name: '短项目3', tasks: mkTasks(2), archived: false, color: '', hideDone: false },
      { id: 'mw4', name: '中项目4', tasks: mkTasks(5), archived: false, color: '', hideDone: false },
      { id: 'mw5', name: '中项目5', tasks: mkTasks(4), archived: false, color: '', hideDone: false },
    ],
    tagPresets: [], settings: baseSettings,
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(800)
  const masonry = await ct.evaluate(`(() => {
    const cols = [...document.querySelectorAll('.tp-proj-col')]
    const cards = [...document.querySelectorAll('.tp-proj-grid [data-proj-card]')].map(el => {
      const r = el.getBoundingClientRect()
      return { id: el.dataset.projCard, left: Math.round(r.left), top: Math.round(r.top), h: Math.round(r.height) }
    })
    const n = cols.length
    // 第一行 = 几何上位于最顶部的卡片集合（DOM 顺序是列优先，不能按索引取）
    const minTop = Math.min(...cards.map(c => c.top))
    const firstRow = cards.filter(c => Math.abs(c.top - minTop) <= 2)
    const firstRowSameTop = firstRow.length === n
    const firstRowDistinctLeft = new Set(firstRow.map(c => c.left)).size === n
    // 每列内部：x 相同、y 递增
    const perColOk = cols.every(col => {
      const items = cards.filter(c => {
        const el = document.querySelector('[data-proj-card="' + c.id + '"]')
        return el && el.closest('.tp-proj-col') === col
      })
      return items.every((c, i) => i === 0 || (c.left === items[0].left && c.top > items[i - 1].top))
    })
    return { colCount: n, cardCount: cards.length, firstRowSameTop, firstRowDistinctLeft, perColOk }
  })()`)
  if (masonry.colCount < 2) fail(`多列布局未生效: ${JSON.stringify(masonry)}`)
  if (masonry.cardCount !== 6) fail(`卡片数应为 5 项目 + 新建卡 = 6，实际 ${masonry.cardCount}`)
  if (!masonry.firstRowSameTop || !masonry.firstRowDistinctLeft) fail(`首行未填满: ${JSON.stringify(masonry)}`)
  if (!masonry.perColOk) fail(`列内卡片堆叠异常: ${JSON.stringify(masonry)}`)
  console.log(`OK 项目瀑布流：${masonry.colCount} 列，首行填满，列内纵向堆叠无行内空白`)

  // 拖拽按上下落点：把第 5 个项目拖到第 1 个项目上方
  await ct.evaluate(`(() => {
    const card = [...document.querySelectorAll('.tp-proj-grid [data-proj-card]')].find(c => c.querySelector('.tp-proj-title')?.textContent === '中项目5')
    window.__dt5 = new DataTransfer()
    card.querySelector('.tp-drag-handle').dispatchEvent(new DragEvent('dragstart', { dataTransfer: window.__dt5, bubbles: true, cancelable: true }))
    return true
  })()`)
  await sleep(300)
  await ct.evaluate(`(() => {
    const card = [...document.querySelectorAll('.tp-proj-grid [data-proj-card]')].find(c => c.querySelector('.tp-proj-title')?.textContent === '短项目1')
    const target = card.getBoundingClientRect()
    const opts = { dataTransfer: window.__dt5, bubbles: true, cancelable: true, clientY: target.top + 2 }
    card.dispatchEvent(new DragEvent('dragover', opts))
    return true
  })()`)
  await sleep(200)
  await ct.evaluate(`(() => {
    const card = [...document.querySelectorAll('.tp-proj-grid [data-proj-card]')].find(c => c.querySelector('.tp-proj-title')?.textContent === '短项目1')
    const target = card.getBoundingClientRect()
    const opts = { dataTransfer: window.__dt5, bubbles: true, cancelable: true, clientY: target.top + 2 }
    card.dispatchEvent(new DragEvent('drop', opts))
    return true
  })()`)
  await sleep(800)
  const dragged = await apiGet()
  const names = dragged.projects.map((p) => p.name)
  if (names[0] !== '中项目5') fail(`上下落点拖拽未生效: ${JSON.stringify(names)}`)
  console.log('OK 项目拖拽按上下落点排序生效')

  // ---------- 10. 项目完成：嵌入日任务板块的只读记录 ----------
  await apiPut({
    version: 1, tags: [], daily: {}, weekly: {}, monthly: {},
    projects: [{ id: 'p-done', name: '完成记录项目', tasks: [task('pd-1', '项目任务甲'), task('pd-2', '项目任务乙')], archived: false, color: '', hideDone: false }],
    tagPresets: [], settings: baseSettings,
  })
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(800)
  // 勾选项目任务 → 日任务板块内出现「项目完成」分组
  await ct.evaluate(`(() => {
    const card = document.querySelector('.tp-proj-card[data-project-id="p-done"]')
    const row = [...card.querySelectorAll('.tp-check-row')].find(r => r.querySelector('.tp-check-text-input')?.value === '项目任务甲')
    row.querySelector('.tp-check-box').click()
    return true
  })()`)
  await sleep(700)
  const doneGroup = await ct.evaluate(`(() => {
    const daily = document.querySelector('[data-board="daily"]')
    const group = daily?.querySelector('.tp-projdone')
    const topChildren = document.querySelector('.tp-board-top')?.children.length ?? 0
    return {
      exists: !!group,
      insideDaily: !!group && group.closest('[data-board="daily"]') !== null,
      texts: group ? [...group.querySelectorAll('.tp-projdone-text')].map(t => t.textContent) : [],
      project: group?.querySelector('.tp-projdone-project')?.textContent ?? null,
      topChildren,
    }
  })()`)
  if (!doneGroup.exists || !doneGroup.insideDaily) fail(`项目完成分组未嵌入日任务板块: ${JSON.stringify(doneGroup)}`)
  if (!doneGroup.texts.includes('项目任务甲')) fail(`项目完成分组内容不对: ${JSON.stringify(doneGroup.texts)}`)
  if (doneGroup.project !== '完成记录项目') fail(`项目名徽标不对: ${doneGroup.project}`)
  if (doneGroup.topChildren !== 3) fail(`不应新增板块: 上半区列数=${doneGroup.topChildren}`)
  console.log('OK 项目完成记录嵌在日任务板块内（含项目名徽标，未新增板块）')
  // 落盘校验：doneAt 必须真的写进 host，否则重启后记录会消失（曾因旧 node 半边剥字段漏检）
  await sleep(900)
  data = await apiGet()
  const savedDoneTask = data.projects.find((p) => p.id === 'p-done')?.tasks.find((t) => t.id === 'pd-1')
  if (savedDoneTask?.doneAt !== key(0)) fail(`doneAt 未落盘: ${JSON.stringify(savedDoneTask?.doneAt)}，期望 ${key(0)}`)
  console.log('OK doneAt 已持久化到 host（重启后不会丢）')
  // 取消勾选 → 分组消失
  await ct.evaluate(`(() => {
    const card = document.querySelector('.tp-proj-card[data-project-id="p-done"]')
    const row = [...card.querySelectorAll('.tp-check-row')].find(r => r.querySelector('.tp-check-text-input')?.value === '项目任务甲')
    row.querySelector('.tp-check-box').click()
    return true
  })()`)
  await sleep(700)
  const gone = await ct.evaluate(`!document.querySelector('[data-board="daily"] .tp-projdone')`)
  if (!gone) fail('取消勾选后项目完成分组未消失')
  console.log('OK 取消勾选项目任务后记录自动消失（无同步逻辑）')

  // 周任务完成也出现在日任务板块
  await ct.evaluate(`location.reload(); true`)
  await sleep(6000)
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(800)
  await ct.evaluate(`(() => {
    const board = document.querySelector('[data-board="weekly"]')
    const input = board.querySelector('.tp-check-input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '周任务甲')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    return true
  })()`)
  await sleep(700)
  await ct.evaluate(`(() => {
    const board = document.querySelector('[data-board="weekly"]')
    const row = [...board.querySelectorAll('.tp-check-row')].find(r => r.querySelector('.tp-check-text-input')?.value === '周任务甲')
    row.querySelector('.tp-check-box').click()
    return true
  })()`)
  await sleep(700)
  const weeklyDone = await ct.evaluate(`(() => {
    const daily = document.querySelector('[data-board="daily"]')
    const groups = [...daily.querySelectorAll('.tp-projdone')].map(g => ({
      title: g.querySelector('.tp-projdone-head')?.textContent?.trim(),
      texts: [...g.querySelectorAll('.tp-projdone-text')].map(t => t.textContent),
    }))
    return { groups }
  })()`)
  const weeklyGroup = weeklyDone.groups.find((g) => (g.title ?? '').startsWith('周任务完成'))
  if (!weeklyGroup) fail(`周任务完成分组缺失: ${JSON.stringify(weeklyDone.groups)}`)
  if (!weeklyGroup.texts.includes('周任务甲')) fail(`周任务完成分组内容不对: ${JSON.stringify(weeklyGroup)}`)
  console.log('OK 勾选周任务后出现在日任务板块的「周任务完成」分组')

  ct.close()
  await sleep(1500)
  await apiPut(original)
  console.log('ALL PASS（数据已还原）')
  process.exit(0)
}

const original0 = await apiGet()
try {
  await main()
} catch (error) {
  await apiPut(original0).catch(() => {})
  console.error(error.stack ?? String(error))
  process.exit(1)
}
