/** 一次性调试：在 3080 上仅测试「新建项目」流程。数据快照-还原。 */
const BASE = 'http://127.0.0.1:3080'
const CDP_BASE = 'http://127.0.0.1:9222'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const original = await (await fetch(`${BASE}/api/taskplanner/state`)).json()
  const tab = await (await fetch(`${CDP_BASE}/json/new?url=about:blank`, { method: 'PUT' })).json()
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej) })
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data)
    if (m.id !== undefined) { const w = pending.get(m.id); if (w) { pending.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result) } }
  })
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id: i, method, params })) })
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error('页面异常: ' + (r.exceptionDetails.exception?.description ?? r.exceptionDetails.text))
    return r.result.value
  }
  const SET_INPUT = (sel, val) => `(() => {
    const input = document.querySelector(${JSON.stringify(sel)})
    if (!input) return 'NO INPUT'
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(val)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return 'OK'
  })()`

  try {
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Log.enable')
    await send('Page.navigate', { url: `${BASE}/` })
    let ready = false
    for (let i = 0; i < 40; i++) { await sleep(500); ready = await ev(`!!document.querySelector('.tp-mini-cal')`); if (ready) break }
    if (!ready) throw new Error('缩略图未出现')
    await ev(`document.querySelector('.tp-mini-cal').click(); true`)
    await sleep(500)
    console.log('panel open:', await ev(`!!document.querySelector('.tp-overlay')`))
    console.log('set A:', await ev(SET_INPUT('.tp-proj-new-input', '调试A')))
    await sleep(200)
    console.log('new input value now:', await ev(`document.querySelector('.tp-proj-new-input').value`))
    const clickR = await ev(`(() => { const b = document.querySelector('.tp-proj-new .tp-btn[data-primary]'); if (!b) return 'NO BTN'; b.click(); return 'CLICKED' })()`)
    console.log('click:', clickR)
    await sleep(800)
    let data = await (await fetch(`${BASE}/api/taskplanner/state`)).json()
    console.log('after A, projects:', data.projects.map((p) => p.name))
    console.log('set B:', await ev(SET_INPUT('.tp-proj-new-input', '调试B')))
    await sleep(200)
    await ev(`(() => { document.querySelector('.tp-proj-new .tp-btn[data-primary]').click(); return true })()`)
    await sleep(800)
    data = await (await fetch(`${BASE}/api/taskplanner/state`)).json()
    console.log('after B, projects:', data.projects.map((p) => p.name))
  } finally {
    await fetch(`${BASE}/api/taskplanner/state`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(original) })
    ws.close()
  }
}
main().then(() => process.exit(0)).catch((e) => { console.error('ERR', e.message); process.exit(1) })
