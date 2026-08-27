import { describe, expect, it } from 'vitest'
import { addSubtask, addTask, moveProject, moveTask, type Project } from '../src/data'

describe('拖拽排序', () => {
  it('moveTask：同列表内向后移动', () => {
    const list: ReturnType<typeof addTask>[] = []
    const a = addTask(list, 'A')
    const b = addTask(list, 'B')
    const c = addTask(list, 'C')
    expect(moveTask(list, a.id, c.id, 'after')).toBe(true)
    expect(list.map((t) => t.text)).toEqual(['B', 'C', 'A'])
  })

  it('moveTask：同列表内向前移动', () => {
    const list: ReturnType<typeof addTask>[] = []
    const a = addTask(list, 'A')
    const b = addTask(list, 'B')
    const c = addTask(list, 'C')
    expect(moveTask(list, c.id, a.id, 'before')).toBe(true)
    expect(list.map((t) => t.text)).toEqual(['C', 'A', 'B'])
  })

  it('moveTask：跨层级移动（子任务移出到顶层）', () => {
    const list: ReturnType<typeof addTask>[] = []
    const a = addTask(list, 'A')
    addTask(list, 'B')
    const a1 = addSubtask(list, a.id, 'A-1')!
    expect(moveTask(list, a1.id, a.id, 'after')).toBe(true)
    expect(list.map((t) => t.text)).toEqual(['A', 'A-1', 'B'])
  })

  it('moveTask：拖到目标子树内（成环）被拒绝', () => {
    const list: ReturnType<typeof addTask>[] = []
    const a = addTask(list, 'A')
    addTask(list, 'B')
    const a1 = addSubtask(list, a.id, 'A-1')!
    // 把 A 移到它自己的子任务 A-1 之前 → 成环，拒绝
    expect(moveTask(list, a.id, a1.id, 'before')).toBe(false)
    expect(list.map((t) => t.text)).toEqual(['A', 'B'])
  })

  it('moveTask：同任务与不存在任务 no-op', () => {
    const list: ReturnType<typeof addTask>[] = []
    const a = addTask(list, 'A')
    expect(moveTask(list, a.id, a.id, 'before')).toBe(false)
    expect(moveTask(list, a.id, 'missing', 'before')).toBe(false)
  })

  it('moveProject：前后移动', () => {
    const projects: Project[] = [
      { id: 'p1', name: '一', tasks: [], archived: false, color: '', hideDone: false },
      { id: 'p2', name: '二', tasks: [], archived: false, color: '', hideDone: false },
      { id: 'p3', name: '三', tasks: [], archived: false, color: '', hideDone: false },
    ]
    expect(moveProject(projects, 'p1', 'p3', 'after')).toBe(true)
    expect(projects.map((p) => p.name)).toEqual(['二', '三', '一'])
    expect(moveProject(projects, 'p1', 'p2', 'before')).toBe(true)
    expect(projects.map((p) => p.name)).toEqual(['一', '二', '三'])
  })
})
