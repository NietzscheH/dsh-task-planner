/**
 * dsh-task-planner 数据模型与纯函数助手。
 * 本模块被 node 半边（构建时内联 schema/持久化）与 client 半边（UI）共用，
 * 不依赖任何运行时包 —— 日期、清单树等全部是纯函数，便于单测。
 */

// ---------- 数据模型 ----------

/** 日历标签：打在某个日期上的一段彩色文字。date 为 'YYYY-MM-DD'。 */
export interface Tag {
  id: string
  date: string
  text: string
  color: string
}

/** 常用标签（无日期）：保存后可从常用条拖拽到任意日期复用。 */
export interface TagPreset {
  id: string
  text: string
  color: string
}

/** 清单任务：两级结构，children 为子任务。 */
export interface Task {
  id: string
  text: string
  done: boolean
  /** 完成日期（'YYYY-MM-DD'，未完成时为空串）：用于「项目完成」记录。 */
  doneAt: string
  children: Task[]
}

/** 项目：一个以项目为主题的 checklist。 */
export interface Project {
  id: string
  name: string
  tasks: Task[]
  /** 已归档：不在主页面显示，可从归档浮窗恢复。 */
  archived: boolean
  /** 卡片背景色（'#rrggbb'，'' 为无）。 */
  color: string
  /** 隐藏已完成任务：开启后本项目内已完成任务不显示。 */
  hideDone: boolean
}

/** 插件设置（存于数据文件的 settings 字段）。 */
export interface PlannerSettings {
  /** 顺延时复制：保留源任务，目标加副本（默认移动）。 */
  rollCopy: boolean
  /** 自动顺延：上一日/周未完成任务自动顺延到今天/本周。 */
  autoRoll: boolean
  /** 未来顺延：允许把未来日期的任务顺延到现在。 */
  rollFuture: boolean
  /** 仅显示当日待办：月历待办圆点只在今天显示。 */
  pendingTodayOnly: boolean
  /** 最近一次自动顺延的执行日期（'YYYY-MM-DD'，'' 为从未）。 */
  autoRollDate: string
}

export const DEFAULT_SETTINGS: PlannerSettings = {
  rollCopy: false,
  autoRoll: false,
  rollFuture: true,
  pendingTodayOnly: false,
  autoRollDate: '',
}

/** 插件全部持久化数据。 */
export interface TaskPlannerData {
  version: 1
  tags: Tag[]
  /** 日任务：date key 'YYYY-MM-DD' -> 任务树。 */
  daily: Record<string, Task[]>
  /** 周任务：week key（周一日期 'YYYY-MM-DD'）-> 任务树。 */
  weekly: Record<string, Task[]>
  /** @deprecated 旧版月任务数据；不再展示，仅保留在存储中防止旧数据失效。 */
  monthly: Record<string, Task[]>
  projects: Project[]
  /** 常用标签（用于拖拽复用）。 */
  tagPresets: TagPreset[]
  /** 插件设置。 */
  settings: PlannerSettings
}

export function emptyData(): TaskPlannerData {
  return { version: 1, tags: [], daily: {}, weekly: {}, monthly: {}, projects: [], tagPresets: [], settings: { ...DEFAULT_SETTINGS } }
}

/** 补齐缺失字段（导入旧版备份文件时使用）；结构不合法返回 null。 */
export function normalizeData(value: unknown): TaskPlannerData | null {
  if (!looksLikeData(value)) return null
  const v = value as TaskPlannerData
  if (!Array.isArray(v.tagPresets)) v.tagPresets = []
  if (typeof v.weekly !== 'object' || v.weekly === null || Array.isArray(v.weekly)) v.weekly = {}
  // 旧数据没有 doneAt 字段：各任务树补齐为空串（未完成语义）
  const normalizeTasks = (list: Task[]): void => {
    for (const task of list) {
      if (typeof task.doneAt !== 'string') task.doneAt = ''
      normalizeTasks(task.children)
    }
  }
  for (const list of Object.values(v.daily)) normalizeTasks(list)
  for (const list of Object.values(v.weekly)) normalizeTasks(list)
  if (v.monthly) for (const list of Object.values(v.monthly)) normalizeTasks(list)
  for (const project of v.projects) {
    if (typeof project.archived !== 'boolean') project.archived = false
    if (typeof project.color !== 'string') project.color = ''
    if (typeof project.hideDone !== 'boolean') project.hideDone = false
    normalizeTasks(project.tasks)
  }
  const rawSettings = (typeof v.settings === 'object' && v.settings !== null) ? v.settings as Partial<PlannerSettings> : {}
  v.settings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    rollCopy: Boolean(rawSettings.rollCopy),
    autoRoll: Boolean(rawSettings.autoRoll),
    rollFuture: rawSettings.rollFuture === undefined ? true : Boolean(rawSettings.rollFuture),
    pendingTodayOnly: Boolean(rawSettings.pendingTodayOnly),
    autoRollDate: typeof rawSettings.autoRollDate === 'string' ? rawSettings.autoRollDate : '',
  }
  return v
}

/** 标签色板（与面板里的色块一致）。 */
export const TAG_COLORS = [
  '#f87171', '#fb923c', '#facc15', '#4ade80',
  '#2dd4bf', '#60a5fa', '#a78bfa', '#f472b6',
] as const

// ---------- id ----------

/** 生成新 id。浏览器用 crypto.randomUUID；非浏览器环境回退到时间戳+随机。 */
export function newId(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } }
  if (g.crypto?.randomUUID) return g.crypto.randomUUID()
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// ---------- 日期助手 ----------

/** 本地时区的 'YYYY-MM-DD'。 */
export function toDateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 'YYYY-MM'。 */
export function toMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function todayKey(): string {
  return toDateKey(new Date())
}

export function currentMonthKey(): string {
  return toMonthKey(new Date())
}

/** dateKey -> Date（本地时区）。无效输入返回 Invalid Date。 */
export function dateKeyToDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10))
  return new Date(y, m - 1, d)
}

/** dateKey 加 delta 天。 */
export function addDays(dateKey: string, delta: number): string {
  const d = dateKeyToDate(dateKey)
  d.setDate(d.getDate() + delta)
  return toDateKey(d)
}

/** monthKey 加 delta 月。 */
export function addMonths(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10))
  const d = new Date(y, m - 1 + delta, 1)
  return toMonthKey(d)
}

export function daysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10))
  return new Date(y, m, 0).getDate()
}

/**
 * 月历网格：42 格（6 行 × 7 列），周一开始，前后月日期填满。
 * 每格都是真实 dateKey；是否本月由调用方比较前 7 位判断。
 */
export function monthGrid(monthKey: string): string[] {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10))
  const first = new Date(y, m - 1, 1)
  const lead = (first.getDay() + 6) % 7 // 周一为 0
  const start = addDays(`${monthKey}-01`, -lead)
  const cells: string[] = []
  for (let i = 0; i < 42; i++) cells.push(addDays(start, i))
  return cells
}

/** 日期是否属于某个月（'YYYY-MM'）。 */
export function inMonth(dateKey: string, monthKey: string): boolean {
  return dateKey.slice(0, 7) === monthKey
}

const WEEKDAY_ZH = ['日', '一', '二', '三', '四', '五', '六']

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10))
  return `${y} 年 ${m} 月`
}

export function formatDayLabel(dateKey: string): string {
  const d = dateKeyToDate(dateKey)
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 周${WEEKDAY_ZH[d.getDay()]}`
}

/** 'YYYY-MM-DD' 与 'YYYY-MM' 的互转。 */
export function dateKeyOfMonth(dateKey: string): string {
  return dateKey.slice(0, 7)
}

export function monthKeyOfDate(monthKey: string): string {
  return monthKey.slice(0, 7)
}

// ---------- 周助手（周一为周起点） ----------

/** dateKey 所在周的周一日期。 */
export function weekStart(dateKey: string): string {
  const d = dateKeyToDate(dateKey)
  const day = (d.getDay() + 6) % 7 // 周一=0 … 周日=6
  d.setDate(d.getDate() - day)
  return toDateKey(d)
}

/** 周任务当前周 key（本周一的日期）。 */
export function currentWeekKey(): string {
  return weekStart(todayKey())
}

/** weekKey（周一日期）加 delta 周。 */
export function addWeeks(weekKey: string, delta: number): string {
  return addDays(weekKey, delta * 7)
}

/** 周标签：'8月17日 – 8月23日 · 2026'。 */
export function formatWeekLabel(weekKey: string): string {
  const start = dateKeyToDate(weekKey)
  const end = dateKeyToDate(addDays(weekKey, 6))
  const fmt = (d: Date) => `${d.getMonth() + 1}月${d.getDate()}日`
  if (start.getFullYear() !== end.getFullYear()) {
    return `${start.getFullYear()}年${fmt(start)} – ${end.getFullYear()}年${fmt(end)}`
  }
  if (start.getMonth() !== end.getMonth()) {
    return `${fmt(start)} – ${fmt(end)} · ${start.getFullYear()}`
  }
  return `${fmt(start)} – ${fmt(end)}`
}

// ---------- 清单树助手（原地修改，供 immer draft 或单测直接使用） ----------

export function newTask(text: string): Task {
  return { id: newId(), text, done: false, doneAt: '', children: [] }
}

/** 深度查找任务节点，返回父列表与下标，找不到返回 null。 */
export function findTask(list: Task[], id: string): { list: Task[]; index: number } | null {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return { list, index: i }
    const found = findTask(list[i].children, id)
    if (found) return found
  }
  return null
}

export function addTask(list: Task[], text: string): Task {
  const task = newTask(text)
  list.push(task)
  return task
}

/** 给某个任务（或其祖先）添加子任务。 */
export function addSubtask(list: Task[], parentId: string, text: string): Task | null {
  const found = findTask(list, parentId)
  if (!found) return null
  const task = newTask(text)
  found.list[found.index].children.push(task)
  return task
}

export function toggleTask(list: Task[], id: string): boolean {
  const found = findTask(list, id)
  if (!found) return false
  const task = found.list[found.index]
  task.done = !task.done
  // 完成日期：勾选时记今天，取消时清空（「项目完成」视图据此按日期筛选）。
  task.doneAt = task.done ? todayKey() : ''
  return true
}

export function renameTask(list: Task[], id: string, text: string): boolean {
  const found = findTask(list, id)
  if (!found) return false
  found.list[found.index].text = text
  return true
}

export function removeTask(list: Task[], id: string): boolean {
  const found = findTask(list, id)
  if (!found) return false
  found.list.splice(found.index, 1)
  return true
}

/**
 * 把任务缩进成「前一个同级任务」的子任务（markdown checklist 的 Tab 语义）。
 * 位于列表头或缩进到自身祖先时返回 false。
 */
export function indentTask(list: Task[], id: string): boolean {
  const found = findTask(list, id)
  if (!found || found.index === 0) return false
  const target = found.list[found.index - 1]
  // 不能缩进成自己后代的子任务（会形成环）。
  if (findTask(target.children, id)) return false
  const [moved] = found.list.splice(found.index, 1)
  target.children.push(moved)
  return true
}

/**
 * 反向缩进（Shift+Tab 语义）：把任务移到其父级之后（与父级同级），
 * 子任务跟随。没有父级（顶层任务）时返回 false。
 */
export function outdentTask(list: Task[], id: string): boolean {
  const found = findTask(list, id)
  if (!found) return false
  // 找到任务所在的父节点：从根列表搜索，记录父任务链。
  const parent = findParent(list, id)
  if (!parent) return false
  const [moved] = found.list.splice(found.index, 1)
  parent.list.splice(parent.index + 1, 0, moved)
  return true
}

/** 找到包含该任务为直接子节点的父任务（顶层返回 null）。 */
export function findParent(list: Task[], id: string): { list: Task[]; index: number } | null {
  for (let i = 0; i < list.length; i++) {
    for (const child of list[i].children) {
      if (child.id === id) return { list, index: i }
    }
    const deeper = findParent(list[i].children, id)
    if (deeper) return deeper
  }
  return null
}

/** 在任务后插入一个新的同级空任务（markdown Enter 语义）。 */
export function insertAfter(list: Task[], id: string, text = ''): Task | null {
  const found = findTask(list, id)
  if (!found) return null
  const task = newTask(text)
  found.list.splice(found.index + 1, 0, task)
  return task
}

/**
 * 拖拽排序：把任务移动到目标任务的同级位置（before/after）。
 * 目标在拖拽任务的子树内时拒绝（会成环）。子任务跟随移动。
 */
export function moveTask(list: Task[], id: string, targetId: string, placement: 'before' | 'after'): boolean {
  if (id === targetId) return false
  const src = findTask(list, id)
  if (!src) return false
  const target = findTask(list, targetId)
  if (!target) return false
  // 目标在拖拽任务子树内 → 成环，拒绝。
  if (findTask(src.list[src.index].children, targetId)) return false
  let targetIndex = target.index + (placement === 'after' ? 1 : 0)
  const [moved] = src.list.splice(src.index, 1)
  // 同一列表且源在插入点之前：移除后插入点前移一位。
  if (src.list === target.list && src.index < targetIndex) targetIndex -= 1
  target.list.splice(targetIndex, 0, moved)
  return true
}

/** 拖拽排序：移动项目到目标项目位置（before/after）。 */
export function moveProject(projects: Project[], id: string, targetId: string, placement: 'before' | 'after'): boolean {
  if (id === targetId) return false
  const from = projects.findIndex((p) => p.id === id)
  const to = projects.findIndex((p) => p.id === targetId)
  if (from < 0 || to < 0) return false
  let targetIndex = to + (placement === 'after' ? 1 : 0)
  const [moved] = projects.splice(from, 1)
  if (from < targetIndex) targetIndex -= 1
  projects.splice(targetIndex, 0, moved)
  return true
}

/**
 * 解析 markdown checklist 文本为任务树（粘贴导入）。
 * 支持 "- [ ]" / "- [x]" 与不带勾选框的 "- " 项目；缩进层级决定父子关系
 * （2 空格或 Tab 一级；任意 2 空格倍数）。
 */
export function parseChecklistMarkdown(source: string): Task[] {
  const roots: Task[] = []
  const stack: { level: number; task: Task }[] = []
  for (const raw of source.split(/\r?\n/)) {
    const match = raw.match(/^(\s*)[-*+]\s+(?:\[( |x|X)\]\s+)?(.*)$/)
    if (!match) continue
    const indent = match[1].replace(/\t/g, '  ').length
    const text = match[3].trim()
    if (text === '' && match[2] === undefined) continue // 空项目行忽略
    const task = newTask(text)
    task.done = match[2] === 'x' || match[2] === 'X'
    while (stack.length > 0 && stack[stack.length - 1].level >= indent) stack.pop()
    if (stack.length === 0) {
      roots.push(task)
    } else {
      stack[stack.length - 1].task.children.push(task)
    }
    stack.push({ level: indent, task })
  }
  return roots
}

export interface TaskStats {
  total: number
  done: number
}

export interface ProjectDoneEntry {
  projectId: string
  projectName: string
  taskId: string
  text: string
  /** 缩进层级（0 = 项目顶层任务）。 */
  depth: number
}

/**
 * 某日完成的项目任务（按项目顺序、树顺序展开，含子任务）。
 * 只读视图：不生成数据，取消勾选后 doneAt 清空即自动消失。
 */
export function projectDoneOn(projects: Project[], dateKey: string): ProjectDoneEntry[] {
  const entries: ProjectDoneEntry[] = []
  const walk = (projectId: string, projectName: string, tasks: Task[], depth: number): void => {
    for (const task of tasks) {
      if (task.done && task.doneAt === dateKey) {
        entries.push({ projectId, projectName, taskId: task.id, text: task.text, depth })
      }
      walk(projectId, projectName, task.children, depth + 1)
    }
  }
  for (const project of projects) {
    if (project.archived) continue
    walk(project.id, project.name, project.tasks, 0)
  }
  return entries
}

export interface WeeklyDoneEntry {
  weekKey: string
  taskId: string
  text: string
  /** 缩进层级。 */
  depth: number
}

/** 某日完成的周任务（跨所有周，按周顺序、树顺序展开，含子任务）。 */
export function weeklyDoneOn(weekly: Record<string, Task[]>, dateKey: string): WeeklyDoneEntry[] {
  const entries: WeeklyDoneEntry[] = []
  const walk = (weekKey: string, tasks: Task[], depth: number): void => {
    for (const task of tasks) {
      if (task.done && task.doneAt === dateKey) {
        entries.push({ weekKey, taskId: task.id, text: task.text, depth })
      }
      walk(weekKey, task.children, depth + 1)
    }
  }
  for (const [weekKey, tasks] of Object.entries(weekly)) {
    walk(weekKey, tasks, 0)
  }
  entries.sort((a, b) => (a.weekKey === b.weekKey ? 0 : a.weekKey < b.weekKey ? -1 : 1))
  return entries
}

/** 递归统计完成度（含子任务）。 */
export function taskStats(list: Task[]): TaskStats {
  let total = 0
  let done = 0
  const walk = (tasks: Task[]) => {
    for (const t of tasks) {
      total += 1
      if (t.done) done += 1
      walk(t.children)
    }
  }
  walk(list)
  return { total, done }
}

/** 已启用日期。 */
export interface TaskStatsOfDate {
  dateKey: string
  stats: TaskStats
}

/**
 * 「顺延」：把 source 中所有未完成的任务（连同子任务原样搬走）移动到 target 末尾，
 * source 保留已完成项。返回搬走的任务数。
 */
export function moveUnfinished(source: Task[], target: Task[]): number {
  const unfinished = source.filter((t) => !t.done)
  if (unfinished.length === 0) return 0
  for (const t of unfinished) target.push(t)
  for (const t of unfinished) {
    const i = source.indexOf(t)
    if (i >= 0) source.splice(i, 1)
  }
  return unfinished.length
}

// ---------- 轻量结构校验（client 侧导入时使用；host 侧用 zod 全量校验） ----------/** 结构校验，仅检查关键字段类型，不保证全量 schema —— 用于浏览器侧导入文件。 */
export function looksLikeData(value: unknown): value is TaskPlannerData {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  if (v.version !== 1) return false
  if (!Array.isArray(v.tags) || !Array.isArray(v.projects)) return false
  if (typeof v.daily !== 'object' || v.daily === null || Array.isArray(v.daily)) return false
  // weekly 为当前主字段；旧版备份没有 weekly 时接受 monthly（normalizeData 补齐）。
  const hasWeekly = typeof v.weekly === 'object' && v.weekly !== null && !Array.isArray(v.weekly)
  const hasMonthly = typeof v.monthly === 'object' && v.monthly !== null && !Array.isArray(v.monthly)
  return hasWeekly || hasMonthly
}

/**
 * 过滤已完成任务（「隐藏已完成」开关用）：
 * 已完成任务连同子树整体隐藏；未完成任务保留，其子任务递归过滤。
 * 返回浅克隆树（显示用；数据层操作仍作用于完整列表）。
 */
export function filterUnfinishedTree(tasks: Task[]): Task[] {
  const out: Task[] = []
  for (const task of tasks) {
    if (task.done) continue
    out.push({ ...task, children: filterUnfinishedTree(task.children) })
  }
  return out
}

/** 深度克隆任务（保留 id，用于复制顺延的去重）。 */
function cloneTask(task: Task): Task {
  return { id: task.id, text: task.text, done: task.done, doneAt: task.doneAt, children: task.children.map(cloneTask) }
}

/**
 * 「复制顺延」：把 source 中未完成的任务整棵复制到 target 末尾，
 * 源保留；按任务 id 去重（目标已有同 id 则跳过）。返回复制数。
 */
export function copyUnfinished(source: Task[], target: Task[]): number {
  const targetIds = new Set(target.map((t) => t.id))
  let copied = 0
  for (const task of source) {
    if (task.done || targetIds.has(task.id)) continue
    target.push(cloneTask(task))
    copied += 1
  }
  return copied
}

// ---------- 视图助手 ----------

/** 把所有标签按日期分组（月历与侧边栏缩略图共用，含月外日期）。 */
export function groupTagsByDate(tags: Tag[]): Map<string, Tag[]> {
  const map = new Map<string, Tag[]>()
  for (const tag of tags) {
    const list = map.get(tag.date) ?? []
    list.push(tag)
    map.set(tag.date, list)
  }
  return map
}

/** 序列化任务树为 markdown checklist 行（导出用）。 */
export function serializeTasksMarkdown(list: Task[], depth = 0): string[] {
  const lines: string[] = []
  const indent = '  '.repeat(depth)
  for (const task of list) {
    // 多行任务文本：首行带列表标记，续行按 indent + 2 空格缩进（保持列表结构）
    const [first = '', ...rest] = task.text.split('\n')
    lines.push(`${indent}- [${task.done ? 'x' : ' '}] ${first}`)
    for (const line of rest) lines.push(`${indent}  ${line}`)
    lines.push(...serializeTasksMarkdown(task.children, depth + 1))
  }
  return lines
}
