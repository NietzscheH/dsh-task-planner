import { describe, expect, it } from 'vitest'
import { emptyData, normalizeData } from '../src/data'
import { taskPlannerDataSchema } from '../src/schema'

describe('常用标签兼容性', () => {
  it('schema 对缺少 tagPresets 的旧数据补默认值', () => {
    const legacy = {
      version: 1,
      tags: [{ id: 't1', date: '2026-08-20', text: '发布', color: '#f87171' }],
      daily: {},
      monthly: {},
      projects: [],
    }
    const parsed = taskPlannerDataSchema.parse(legacy)
    expect(parsed.tagPresets).toEqual([])
    expect(parsed.tags[0].text).toBe('发布')
  })

  it('schema 拒绝非法 tagPresets', () => {
    const bad = { ...emptyData(), tagPresets: [{ id: 'p1' }] }
    expect(() => taskPlannerDataSchema.parse(bad)).toThrow()
  })

  it('normalizeData 为导入的旧备份补齐 tagPresets', () => {
    const legacy = { version: 1, tags: [], daily: {}, monthly: {}, projects: [] }
    const normalized = normalizeData(legacy)
    expect(normalized?.tagPresets).toEqual([])
  })

  it('normalizeData 拒绝结构不合法输入', () => {
    expect(normalizeData({ version: 2 })).toBeNull()
    expect(normalizeData('x')).toBeNull()
  })
})

describe('项目归档字段兼容性', () => {
  it('schema 对缺 archived 的旧项目补默认 false', () => {
    const legacy = {
      version: 1,
      tags: [],
      daily: {},
      weekly: {},
      monthly: {},
      projects: [{ id: 'p1', name: '旧项目', tasks: [] }],
      tagPresets: [],
    }
    const parsed = taskPlannerDataSchema.parse(legacy)
    expect(parsed.projects[0].archived).toBe(false)
  })

  it('normalizeData 为导入的旧备份补齐 archived', () => {
    const legacy = { version: 1, tags: [], daily: {}, weekly: {}, monthly: {}, projects: [{ id: 'p1', name: '旧项目', tasks: [] }], tagPresets: [] }
    const normalized = normalizeData(legacy)
    expect(normalized?.projects[0].archived).toBe(false)
  })
})
