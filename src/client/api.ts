/**
 * 浏览器半边与 host 半边之间的 HTTP 通道。
 * host 半边注册了 /api/taskplanner/state（GET/PUT），同源 fetch 即可。
 */
import { looksLikeData, type TaskPlannerData } from '../data'

export async function fetchState(): Promise<TaskPlannerData> {
  const res = await fetch('/api/taskplanner/state', {
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`读取任务数据失败（HTTP ${res.status}）`)
  const payload: unknown = await res.json()
  if (!looksLikeData(payload)) throw new Error('任务数据格式异常，无法读取')
  return payload
}

export async function saveState(data: TaskPlannerData): Promise<void> {
  const res = await fetch('/api/taskplanner/state', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  if (!res.ok) {
    let message = `保存任务数据失败（HTTP ${res.status}）`
    try {
      const body = (await res.json()) as { error?: unknown }
      if (typeof body.error === 'string' && body.error !== '') message = body.error
    } catch {
      // 响应体不是 JSON，保留默认消息
    }
    throw new Error(message)
  }
}
