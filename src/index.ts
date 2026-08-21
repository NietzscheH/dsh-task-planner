/**
 * dsh-task-planner，node 半边：
 * - 通过 storage domain（json backend）把整份任务数据持久化到
 *   $DSH_HOME/storages/task-planner.json（state 表的 'main' 记录）；
 * - 注册 /api/taskplanner/state（GET/PUT）供浏览器半边读写。
 *
 * v1 不注册任何 AI 工具；数据形状与 API 保持工具友好，v2 可直接在
 * 本文件里加 taskplanner_list / taskplanner_add 等工具读写同一 domain。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import { defineDomain, domainTable, type Domain, type DomainFacility } from '@deepseek-ai/dsh-storage-domain'
import { ZodError } from 'zod'
import { emptyData, type TaskPlannerData } from './data'
import { taskPlannerDataSchema } from './schema'

export const name = 'dsh-task-planner'
export const inject = ['storageDomain', 'webServer']

const STATE_KEY = 'main'

const DOMAIN_SPEC = defineDomain({
  // 名称必须匹配 /^[a-z][a-z0-9_]*$/（连字符不允许）。
  name: 'task_planner',
  version: 1,
  tables: {
    state: domainTable(taskPlannerDataSchema),
  },
})

const MAX_BODY_BYTES = 2 * 1024 * 1024

/** webServer 服务的最小结构面（避免把 dsh-host-webserver 加进依赖）。 */
interface WebServerLike {
  register(route: {
    kind: 'exact' | 'prefix'
    path: string
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
  }): () => void
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buf.length
    if (size > MAX_BODY_BYTES) throw new Error('request body too large')
    chunks.push(buf)
  }
  if (chunks.length === 0) throw new Error('empty request body')
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export function apply(ctx: Context): void {
  const facility = ctx.get('storageDomain') as DomainFacility
  const webServer = ctx.get('webServer') as WebServerLike

  // domain 打开是异步的；路由 handler 始终等待该 promise（打开失败 → 请求 500）。
  // effect 同步执行，apply 返回时 ready 必已赋值；open 的拒绝始终被观察，
  // 不会成为未处理拒绝。
  let ready!: Promise<Domain<typeof DOMAIN_SPEC>>

  ctx.effect(() => {
    let disposed = false
    ready = facility.open(DOMAIN_SPEC).then((domain) => {
      if (disposed) void domain.close()
      return domain
    })
    void ready.catch(() => {})
    return async () => {
      disposed = true
      const domain = await ready.catch(() => undefined)
      if (domain) await domain.close()
    }
  }, 'dsh-task-planner: storage domain')

  ctx.effect(() => {
    const unregister = webServer.register({
      kind: 'exact',
      path: '/api/taskplanner/state',
      handler: async (req, res) => {
        try {
          if (req.method === 'GET') {
            const domain = await ready
            sendJson(res, 200, domain.table('state').get(STATE_KEY) ?? emptyData())
            return
          }
          if (req.method === 'PUT') {
            const body = await readJsonBody(req)
            const data = taskPlannerDataSchema.parse(body) as TaskPlannerData
            const domain = await ready
            await domain.table('state').put(STATE_KEY, data)
            res.writeHead(204)
            res.end()
            return
          }
          res.writeHead(405, { Allow: 'GET, PUT' })
          res.end()
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          sendJson(res, error instanceof ZodError ? 400 : 500, { error: message })
        }
      },
    })
    return unregister
  }, 'dsh-task-planner: http route')
}
