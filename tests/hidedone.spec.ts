import { describe, expect, it } from 'vitest'
import { filterUnfinishedTree, newTask, type Task } from '../src/data'

function tree(text: string, done = false, children: Task[] = []): Task {
  const t = newTask(text)
  t.done = done
  t.children = children
  return t
}

describe('隐藏已完成任务过滤', () => {
  it('已完成任务连同子树隐藏，未完成保留', () => {
    const list = [
      tree('A'), // 未完成
      tree('B', true, [tree('B1')]), // 已完成父，子任务随之一并隐藏
      tree('C', false, [tree('C1', true), tree('C2')]), // 未完成父：隐藏已完成子，保留未完成子
    ]
    const filtered = filterUnfinishedTree(list)
    expect(filtered.map((t) => t.text)).toEqual(['A', 'C'])
    expect(filtered[1].children.map((c) => c.text)).toEqual(['C2'])
    // 原列表不被修改
    expect(list).toHaveLength(3)
    expect(list[1].children).toHaveLength(1)
  })

  it('全完成时返回空数组', () => {
    expect(filterUnfinishedTree([tree('X', true)])).toEqual([])
  })
})
