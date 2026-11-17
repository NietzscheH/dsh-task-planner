/**
 * 浏览器冒烟测试 2：刷新持久化、标签拖拽、导出/导入、关页兜底保存。
 * 前置：3081 测试实例 + 9222 CDP Chrome。
 * 运行：node tests/browser-smoke2.mjs [baseUrl]
 */
import { writeFileSync, existsSync, rmSync, readFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const BASE = process.argv[2] ?? 'http://127.0.0.1:3081'
// 新版 DSH 的浏览器会话令牌（从实例启动输出获取）：设置 DSH_TEST_TOKEN 后自动拼进 URL
const TOKEN = process.env.DSH_TEST_TOKEN ?? ''
const HOME = TOKEN ? `${BASE}/?token=${encodeURIComponent(TOKEN)}` : `${BASE}/`
const CDP_BASE = 'http://127.0.0.1:9222'
const DL_DIR = join(tmpdir(), 'dsh-smoke-dl')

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

async function openPanel(ct) {
  await sleep(5500)
  // 新版 DSH 首次启动的「预览版说明」弹窗会让应用根节点 inert（焦点不可用），先关掉
  await ct.evaluate(`(() => {
    const dlg = document.querySelector('[class*="_dialog_"]')
    const btn = dlg?.querySelector('button')
    if (btn) btn.click()
    return !!btn
  })()`)
  await sleep(300)
  const hasToggle = await ct.evaluate(`!!document.querySelector('.tp-mini-cal')`)
  if (!hasToggle) fail('按钮未出现')
  await ct.evaluate(`document.querySelector('.tp-mini-cal').click(); true`)
  await sleep(400)
  const open = await ct.evaluate(`!!document.querySelector('.tp-overlay')`)
  if (!open) fail('面板未打开')
}

async function main() {
  rmSync(DL_DIR, { recursive: true, force: true })
  mkdirSync(DL_DIR, { recursive: true })

  // ---------- 1. 刷新持久化 ----------
  {
    const ct = await newTab()
    await ct.send('Page.enable')
  await ct.send('Network.enable')
  await ct.send('Network.setCacheDisabled', { cacheDisabled: true })
    await ct.send('Runtime.enable')
    await ct.send('Page.navigate', { url: HOME })
    await openPanel(ct)
    await ct.evaluate(SET_INPUT('[data-board="daily"] .tp-check-input', '刷新持久化任务'))
    await sleep(100)
    await ct.evaluate(`(() => { const i = document.querySelector('[data-board="daily"] .tp-check-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
    await sleep(1200) // 防抖保存
    await ct.evaluate(`location.reload(); true`)
    await openPanel(ct)
    const text = await ct.evaluate(`[...document.querySelectorAll('[data-board="daily"] .tp-check-text-input')].some(t => t.value === '刷新持久化任务')`)
    if (!text) fail('刷新后标记任务未恢复')
    console.log('OK 刷新后数据从 host 恢复')
    ct.close()
    await sleep(300)
  }

  // ---------- 2. 标签拖拽（CDP 真实拖拽） ----------
  {
      const ct = await newTab()
    await ct.send('Page.enable')
    await ct.send('Runtime.enable')
    await ct.send('Page.navigate', { url: HOME })
    await openPanel(ct)
    await ct.evaluate(`true`) // 单页布局：月历始终可见，无需切页签
    await sleep(300)
    // 在今天格添加标签
    await ct.evaluate(`(() => { const cell = document.querySelector('.tp-cal-cell[data-today]'); cell.querySelector('.tp-cal-plus').click(); return true })()`)
    await sleep(200)
    await ct.evaluate(SET_INPUT('.tp-tagedit-input', '拖拽我'))
    await sleep(100)
    await ct.evaluate(`document.querySelector('.tp-tagedit-actions .tp-btn[data-primary]').click(); true`)
    await sleep(500)
    // 页面内合成带 DataTransfer 的 drag 事件，直测 drop 处理链路
    // （原生 dragstart/setData 是浏览器内置行为；drop 处理器才是插件代码）
    await ct.evaluate(`(() => {
      const cells = [...document.querySelectorAll('.tp-cal-cell')]
      const today = cells.findIndex(c => c.dataset.today !== undefined)
      const target = cells[today + 1]
      const tagId = [...document.querySelectorAll('.tp-cal-chip')].find(c => c.textContent === '拖拽我').getAttribute('data-tag-id')
      const dt = new DataTransfer()
      dt.setData('text/plain', tagId)
      const dragEvent = (type) => new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true })
      target.dispatchEvent(dragEvent('dragenter'))
      target.dispatchEvent(dragEvent('dragover'))
      target.dispatchEvent(dragEvent('drop'))
      return true
    })()`)
    await sleep(800)
    const data = await apiData()
    const tag = data.tags.find((t) => t.text === '拖拽我')
    if (!tag) fail('拖拽后标签丢失')
    const today = new Date()
    const expected = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1)
    const expectedKey = `${expected.getFullYear()}-${String(expected.getMonth() + 1).padStart(2, '0')}-${String(expected.getDate()).padStart(2, '0')}`
    if (tag.date !== expectedKey) fail(`拖拽后日期不对: ${tag.date}，预期 ${expectedKey}`)
    console.log(`OK 标签拖拽到次日（${tag.date}）生效`)
    ct.close()
    await sleep(300)
  }

  // ---------- 3. 导出 ----------
  {
      // 造一点数据
    await fetch(`${BASE}/api/taskplanner/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 1, tags: [{ id: 'x1', date: '2026-08-20', text: '导出验证', color: '#f87171' }], daily: {}, monthly: {}, projects: [] }),
    })
    const ct = await newTab()
    await ct.send('Page.enable')
    await ct.send('Runtime.enable')
    await ct.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL_DIR })
    await ct.send('Page.navigate', { url: HOME })
    await openPanel(ct)
    await ct.evaluate(`document.querySelector('.tp-icon-btn[title="导出 JSON 备份"]').click(); true`)
    await sleep(800)
    // 文件名带当天日期，扫描目录取第一个 json
    let downloaded = null
    if (existsSync(DL_DIR)) {
      const { readdirSync } = await import('node:fs')
      const name = readdirSync(DL_DIR).find((f) => f.endsWith('.json'))
      if (name) downloaded = readFileSync(join(DL_DIR, name), 'utf8')
    }
    if (!downloaded) fail('导出文件未下载')
    const parsed = JSON.parse(downloaded)
    if (parsed.tags?.[0]?.text !== '导出验证') fail('导出内容不对')
    console.log('OK 导出 JSON 备份成功')
    ct.close()
    await sleep(300)
  }

  // ---------- 4. 导入 ----------
  {
      const importFile = join(tmpdir(), 'dsh-smoke-import.json')
    writeFileSync(importFile, JSON.stringify({ version: 1, tags: [], daily: { '2026-08-21': [{ id: 'i1', text: '导入的任务', done: false, children: [] }] }, monthly: {}, projects: [] }))
    const ct = await newTab()
    await ct.send('Page.enable')
    await ct.send('Runtime.enable')
    await ct.send('Page.navigate', { url: HOME })
    await openPanel(ct)
    const doc = await ct.send('DOM.getDocument')
    const node = await ct.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: 'input[type=file][data-tp-import]' })
    await ct.send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [importFile] })
    await sleep(1200)
    const data = await apiData()
    const imported = Object.values(data.daily).flat().find((t) => t.text === '导入的任务')
    if (!imported) fail('导入后数据未写入')
    console.log('OK 导入 JSON 备份成功')
    ct.close()
    await sleep(300)
  }

  // ---------- 5. 关页兜底保存（beforeunload keepalive） ----------
  {
      const ct = await newTab()
    await ct.send('Page.enable')
    await ct.send('Runtime.enable')
    await ct.send('Page.navigate', { url: HOME })
    await openPanel(ct)
    await ct.evaluate(SET_INPUT('[data-board="daily"] .tp-check-input', '关页兜底任务'))
    await sleep(100)
    await ct.evaluate(`(() => { const i = document.querySelector('[data-board="daily"] .tp-check-input'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true })()`)
    // 不等 400ms 防抖，立刻关闭页面
    await ct.send('Page.close')
    await sleep(1500)
    const data = await apiData()
    const flushed = Object.values(data.daily).flat().find((t) => t.text === '关页兜底任务')
    if (!flushed) fail('关页兜底保存未生效（数据丢失）')
    console.log('OK 关页前未落盘变更通过 keepalive 保存')
  }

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
