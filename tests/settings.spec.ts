import { describe, expect, it } from 'vitest'
import {
  copyUnfinished, DEFAULT_SETTINGS, emptyData, moveUnfinished, newTask, normalizeData, type Task,
} from '../src/data'
import { taskPlannerDataSchema } from '../src/schema'

function tree(text: string, done = false, children: Task[] = []): Task {
  const t = newTask(text)
  t.done = done
  t.children = children
  return t
}

describe('顺延设置与助手', () => {
  it('emptyData 带默认设置', () => {
    expect(emptyData().settings).toEqual(DEFAULT_SETTINGS)
    expect(DEFAULT_SETTINGS.rollFuture).toBe(true)
  })

  it('schema 对缺 settings 的旧数据补默认值', () => {
    const legacy = { version: 1, tags: [], daily: {}, weekly: {}, monthly: {}, projects: [], tagPresets: [] }
    const parsed = taskPlannerDataSchema.parse(legacy)
    expect(parsed.settings).toEqual(DEFAULT_SETTINGS)
  })

  it('schema 对缺 color 的旧项目补空串', () => {
    const legacy = { version: 1, tags: [], daily: {}, weekly: {}, monthly: {}, projects: [{ id: 'p', name: 'x', tasks: [], archived: false }], tagPresets: [] }
    const parsed = taskPlannerDataSchema.parse(legacy)
    expect(parsed.projects[0].color).toBe('')
  })

  it('normalizeData 补齐 settings 与项目 color，并做布尔规整', () => {
    const legacy = {
      version: 1, tags: [], daily: {}, weekly: {}, monthly: {},
      projects: [{ id: 'p', name: 'x', tasks: [], archived: true }],
      tagPresets: [],
      settings: { rollCopy: 1, autoRoll: 'yes' },
    }
    const normalized = normalizeData(legacy)!
    expect(normalized.settings.rollCopy).toBe(true)
    expect(normalized.settings.autoRoll).toBe(true)
    expect(normalized.settings.rollFuture).toBe(true) // 缺省保持开
    expect(normalized.settings.autoRollDate).toBe('')
    expect(normalized.projects[0].color).toBe('')
  })

  it('copyUnfinished：复制整棵树、源保留、按 id 去重', () => {
    const source = [tree('A', false, [tree('A-1')]), tree('B', true), tree('C')]
    const target = [tree('A')] // 与 source 的 A 同 id（模拟已复制过的去重场景）→ 需要同 id
    // 构造同 id：直接把 source 的 A 的克隆放进 target
    const aCopy = { ...source[0], children: source[0].children.map((c) => ({ ...c })) }
    target[0] = aCopy
    const copied = copyUnfinished(source, target)
    expect(copied).toBe(1) // 只有 C（A 已在目标、B 已完成）
    expect(target.map((t) => t.text)).toEqual(['A', 'C'])
    expect(source.map((t) => t.text)).toEqual(['A', 'B', 'C']) // 源保留
  })

  it('moveUnfinished 行为不变（默认移动模式）', () => {
    const source = [tree('A'), tree('B', true)]
    const target: Task[] = []
    moveUnfinished(source, target)
    expect(source.map((t) => t.text)).toEqual(['B'])
    expect(target.map((t) => t.text)).toEqual(['A'])
  })
})
