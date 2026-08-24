import { describe, expect, it } from 'vitest'
import {
  addDays, addMonths, addSubtask, addTask, dateKeyToDate, daysInMonth, emptyData,
  findTask, inMonth, indentTask, monthGrid, moveUnfinished, newTask, removeTask, renameTask,
  taskStats, toDateKey, toMonthKey, toggleTask,
} from '../src/data'

describe('日期助手', () => {
  it('toDateKey / toMonthKey 本地时区', () => {
    expect(toDateKey(new Date(2026, 7, 20))).toBe('2026-08-20')
    expect(toDateKey(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(toMonthKey(new Date(2026, 7, 1))).toBe('2026-08')
  })

  it('addDays 跨月跨年', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29') // 闰年
  })

  it('addMonths 跨年', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
  })

  it('daysInMonth 处理闰年', () => {
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2024-02')).toBe(29)
    expect(daysInMonth('2026-08')).toBe(31)
  })

  it('monthGrid 周一开始，42 格全部为真实日期（前后月填满）', () => {
    // 2026-08-01 是周六 → 首格为 2026-07-27（周一）
    const grid = monthGrid('2026-08')
    expect(grid).toHaveLength(42)
    expect(grid[0]).toBe('2026-07-27')
    expect(grid[5]).toBe('2026-08-01')
    expect(grid.filter((c) => c.slice(0, 7) === '2026-08')).toHaveLength(31)
    // 2026-08-31 是周一，index = 5 + 30 = 35
    expect(grid[35]).toBe('2026-08-31')
    expect(grid[36]).toBe('2026-09-01')
    expect(grid[41]).toBe('2026-09-06')
    // 跨年：2027-01-01 是周五 → 首格 2026-12-28
    expect(monthGrid('2027-01')[0]).toBe('2026-12-28')
  })

  it('inMonth 判断', () => {
    expect(inMonth('2026-08-01', '2026-08')).toBe(true)
    expect(inMonth('2026-07-27', '2026-08')).toBe(false)
    expect(inMonth('2026-09-06', '2026-08')).toBe(false)
  })

  it('dateKeyToDate 回读', () => {
    const d = dateKeyToDate('2026-08-20')
    expect(toDateKey(d)).toBe('2026-08-20')
  })
})

describe('清单树操作', () => {
  const fixture = () => emptyData().daily
  const seed = () => {
    const list = [] as ReturnType<typeof fixture>[string]
    addTask(list, '任务 A')
    addTask(list, '任务 B')
    addSubtask(list, list[0].id, 'A-1')
    return list
  }

  it('addTask / addSubtask 结构正确', () => {
    const list = seed()
    expect(list).toHaveLength(2)
    expect(list[0].children[0].text).toBe('A-1')
  })

  it('findTask 递归查找', () => {
    const list = seed()
    expect(findTask(list, list[0].children[0].id)?.index).toBe(0)
    expect(findTask(list, '不存在')).toBeNull()
  })

  it('toggleTask 翻转完成态', () => {
    const list = seed()
    expect(toggleTask(list, list[0].children[0].id)).toBe(true)
    expect(list[0].children[0].done).toBe(true)
    expect(toggleTask(list, '不存在')).toBe(false)
  })

  it('renameTask / removeTask', () => {
    const list = seed()
    expect(renameTask(list, list[1].id, '改名')).toBe(true)
    expect(list[1].text).toBe('改名')
    expect(removeTask(list, list[0].id)).toBe(true)
    expect(list).toHaveLength(1)
  })

  it('indentTask 变成前一个同级任务的子任务', () => {
    const list = seed()
    expect(indentTask(list, list[1].id)).toBe(true)
    expect(list).toHaveLength(1)
    expect(list[0].children).toHaveLength(2)
    expect(list[0].children[1].text).toBe('任务 B')
  })

  it('indentTask 拒绝列表头；可多层缩进', () => {
    const list = seed()
    expect(indentTask(list, list[0].id)).toBe(false) // 表头不能缩进
    expect(indentTask(list, list[1].id)).toBe(true) // B -> A 的子任务
    expect(list[0].children.map((c) => c.text)).toEqual(['A-1', '任务 B'])
    // B 的前一个同级是 A-1，再缩进一层成为 A-1 的子任务（markdown Tab 语义）
    expect(indentTask(list, list[0].children[1].id)).toBe(true)
    expect(list[0].children[0].children.map((c) => c.text)).toEqual(['任务 B'])
  })

  it('taskStats 递归统计', () => {
    const list = seed()
    toggleTask(list, list[0].id)
    expect(taskStats(list)).toEqual({ total: 3, done: 1 })
  })

  it('moveUnfinished 搬走未完成项，保留已完成项', () => {
    const source = seed()
    const target = [] as typeof source
    toggleTask(source, source[0].id) // A 完成，A-1 未完成，B 未完成
    const moved = moveUnfinished(source, target)
    expect(moved).toBe(1) // 只有 B（A 已完成，留在 source）
    expect(source).toHaveLength(1)
    expect(target).toHaveLength(1)
    expect(target[0].text).toBe('任务 B')
  })

  it('newTask 生成唯一 id', () => {
    const a = newTask('x')
    const b = newTask('x')
    expect(a.id).not.toBe(b.id)
  })
})
