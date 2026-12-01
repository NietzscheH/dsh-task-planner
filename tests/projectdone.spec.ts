import { describe, expect, it } from 'vitest'
import {
  addDays, emptyData, newTask, normalizeData, projectDoneOn, toggleTask, todayKey, weeklyDoneOn,
  type Project, type Task,
} from '../src/data'

function tree(text: string, done = false, doneAt = '', children: Task[] = []): Task {
  const t = newTask(text)
  t.done = done
  t.doneAt = doneAt
  t.children = children
  return t
}

function project(id: string, name: string, tasks: Task[], archived = false): Project {
  return { id, name, tasks, archived, color: '', hideDone: false }
}

const today = todayKey()
const yesterday = addDays(today, -1)

describe('项目完成记录（只读视图）', () => {
  it('newTask 的 doneAt 为空', () => {
    expect(newTask('a').doneAt).toBe('')
  })

  it('勾选记录完成日期，取消勾选清空', () => {
    const list = [tree('任务A')]
    toggleTask(list, list[0].id)
    expect(list[0].done).toBe(true)
    expect(list[0].doneAt).toBe(today)
    toggleTask(list, list[0].id)
    expect(list[0].done).toBe(false)
    expect(list[0].doneAt).toBe('')
  })

  it('projectDoneOn 只返回指定日期完成的任务，含子任务层级', () => {
    const projects = [
      project('p1', '项目一', [
        tree('顶层完成', true, today),
        tree('顶层未完成'),
        tree('父完成', true, today, [tree('子完成', true, today)]),
        tree('昨天完成', true, yesterday),
      ]),
      project('p2', '项目二', [tree('另一个项目完成', true, today)]),
      project('p3', '归档项目', [tree('归档中完成', true, today)], true),
    ]
    const entries = projectDoneOn(projects, today)
    expect(entries.map((e) => [e.projectName, e.text, e.depth])).toEqual([
      ['项目一', '顶层完成', 0],
      ['项目一', '父完成', 0],
      ['项目一', '子完成', 1],
      ['项目二', '另一个项目完成', 0],
    ])
    // 昨天的不出现，归档项目被跳过
    expect(projectDoneOn(projects, yesterday).map((e) => e.text)).toEqual(['昨天完成'])
  })

  it('空项目/无完成时返回空数组', () => {
    expect(projectDoneOn([], today)).toEqual([])
    expect(projectDoneOn([project('p', '空项目', [])], today)).toEqual([])
  })

  it('normalizeData 给旧数据补齐 doneAt', () => {
    const raw = emptyData() as unknown as Record<string, unknown>
    raw.daily = { [today]: [{ id: 'a', text: '旧任务', done: true, children: [] }] }
    raw.projects = [{ id: 'p', name: '旧项目', tasks: [{ id: 'b', text: '旧项目任务', done: true, children: [] }], archived: false, color: '', hideDone: false }]
    const data = normalizeData(raw)
    expect(data).not.toBeNull()
    expect(data!.daily[today][0].doneAt).toBe('')
    expect(data!.projects[0].tasks[0].doneAt).toBe('')
  })
})

describe('周任务完成记录（只读视图）', () => {
  it('weeklyDoneOn：按完成日期筛选、跨周、含子任务层级、按周排序', () => {
    const oldWeek = '2026-11-23'
    const thisWeek = '2026-11-30'
    const weekly: Record<string, Task[]> = {
      [thisWeek]: [
        tree('本周完成任务', true, today),
        tree('本周未完成'),
        tree('本周父完成', true, today, [tree('本周子完成', true, today)]),
      ],
      [oldWeek]: [tree('上周完成任务', true, today)],
    }
    const entries = weeklyDoneOn(weekly, today)
    expect(entries.map((e) => [e.weekKey, e.text, e.depth])).toEqual([
      [oldWeek, '上周完成任务', 0],
      [thisWeek, '本周完成任务', 0],
      [thisWeek, '本周父完成', 0],
      [thisWeek, '本周子完成', 1],
    ])
    expect(weeklyDoneOn(weekly, yesterday)).toEqual([])
  })
})
