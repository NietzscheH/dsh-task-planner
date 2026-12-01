/**
 * host 侧持久化 schema（zod）。
 * 与 dsh-storage-domain 约定一致：record schema 是 zod；
 * node 半边构建时 zod 保持 external，与 profile 内实例共享。
 */
import { z } from 'zod'
import { DEFAULT_SETTINGS } from './data'

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const monthKeySchema = z.string().regex(/^\d{4}-\d{2}$/)

const taskSchema: z.ZodType<import('./data').Task> = z.lazy(() =>
  z.object({
    id: z.string(),
    text: z.string(),
    done: z.boolean(),
    // default：旧数据没有完成日期，视为未完成。
    doneAt: z.string().default(''),
    children: z.array(taskSchema),
  }),
)

const tagSchema = z.object({
  id: z.string(),
  date: dateKeySchema,
  text: z.string(),
  color: z.string(),
})

const tagPresetSchema = z.object({
  id: z.string(),
  text: z.string(),
  color: z.string(),
})

const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  tasks: z.array(taskSchema),
  // default：早期版本没有归档字段的存量项目自动补 false。
  archived: z.boolean().default(false),
  // default：早期版本没有颜色字段的存量项目自动补空串。
  color: z.string().default(''),
  // default：早期版本没有隐藏完成开关的存量项目自动补 false。
  hideDone: z.boolean().default(false),
})

const settingsSchema = z.object({
  rollCopy: z.boolean().default(false),
  autoRoll: z.boolean().default(false),
  rollFuture: z.boolean().default(true),
  pendingTodayOnly: z.boolean().default(false),
  autoRollDate: z.string().default(''),
})

export const taskPlannerDataSchema = z.object({
  version: z.literal(1),
  tags: z.array(tagSchema),
  daily: z.record(dateKeySchema, z.array(taskSchema)),
  // 周任务：key 为周一日期，同样匹配 dateKey 形状。
  weekly: z.record(dateKeySchema, z.array(taskSchema)).default({}),
  // 旧版月任务：不再展示，default 保留旧数据兼容；v1 早期缺 tagPresets 同样补齐。
  monthly: z.record(monthKeySchema, z.array(taskSchema)).default({}),
  projects: z.array(projectSchema),
  // default：v1 早期没有该字段的存量数据在解析时自动补齐，避免 invalid-record。
  tagPresets: z.array(tagPresetSchema).default([]),
  // default：旧数据没有设置时补齐默认值（返回新副本，避免共享引用）。
  settings: settingsSchema.default(() => ({ ...DEFAULT_SETTINGS })),
})

export type TaskPlannerDataSchema = typeof taskPlannerDataSchema
