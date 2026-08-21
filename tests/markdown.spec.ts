import { describe, expect, it } from 'vitest'
import {
  addSubtask, addTask, findParent, indentTask, insertAfter, outdentTask,
  parseChecklistMarkdown, serializeTasksMarkdown, type Task,
} from '../src/data'

describe('markdown 式任务操作', () => {
  const seed = (): Task[] => []

  it('outdentTask：子任务移回父级之后，孙任务跟随', () => {
    const list = seed()
    const a = addTask(list, 'A')
    addTask(list, 'B')
    const b1 = addSubtask(list, a.id, 'A-1')!
    const b2 = addSubtask(list, a.id, 'A-2')!
    const c = addSubtask(list, b2.id, 'A-2-1')!
    expect(outdentTask(list, b2.id)).toBe(true)
    // A-2 移出 A 的 children，插到 A 之后（与 B 同级）
    expect(list.map((t) => t.text)).toEqual(['A', 'A-2', 'B'])
    expect(list[1].children.map((t) => t.text)).toEqual(['A-2-1'])
    expect(b1.text).toBe('A-1')
    expect(c.text).toBe('A-2-1')
    // 顶层任务不能再反缩进
    expect(outdentTask(list, a.id)).toBe(false)
  })

  it('insertAfter：插入同级空任务', () => {
    const list = seed()
    const a = addTask(list, 'A')
    addTask(list, 'B')
    const inserted = insertAfter(list, a.id)!
    expect(list.map((t) => t.text)).toEqual(['A', '', 'B'])
    expect(inserted.id).not.toBe(a.id)
  })

  it('findParent：定位直接父级', () => {
    const list = seed()
    const a = addTask(list, 'A')
    const b = addSubtask(list, a.id, 'A-1')!
    expect(findParent(list, b.id)?.index).toBe(0)
    expect(findParent(list, a.id)).toBeNull()
  })

  it('parseChecklistMarkdown：层级与勾选状态', () => {
    const source = '- [ ] 任务一\n  - [x] 子任务\n    - [ ] 孙任务\n- 普通项目\n* [ ] 星号项目\n普通文本忽略\n- [] 也接受（无勾选框语法回退为纯文本）'
    const roots = parseChecklistMarkdown(source)
    expect(roots).toHaveLength(4)
    expect(roots[0].text).toBe('任务一')
    expect(roots[0].children[0].text).toBe('子任务')
    expect(roots[0].children[0].done).toBe(true)
    expect(roots[0].children[0].children[0].text).toBe('孙任务')
    expect(roots[1].text).toBe('普通项目')
    expect(roots[1].done).toBe(false)
    expect(roots[2].text).toBe('星号项目')
    expect(roots[3].text).toBe('[] 也接受（无勾选框语法回退为纯文本）')
  })

  it('serializeTasksMarkdown：往返一致', () => {
    const list = seed()
    const a = addTask(list, 'A')
    addTask(list, 'B')
    addSubtask(list, a.id, 'A-1')
    const lines = serializeTasksMarkdown(list)
    expect(lines).toEqual(['- [ ] A', '  - [ ] A-1', '- [ ] B'])
    const round = parseChecklistMarkdown(lines.join('\n'))
    expect(serializeTasksMarkdown(round)).toEqual(lines)
  })

  it('indentTask 与 outdentTask 互逆', () => {
    const list = seed()
    const a = addTask(list, 'A')
    const b = addTask(list, 'B')
    expect(indentTask(list, b.id)).toBe(true)
    expect(list[0].children[0].text).toBe('B')
    expect(outdentTask(list, b.id)).toBe(true)
    expect(list.map((t) => t.text)).toEqual(['A', 'B'])
  })
})
