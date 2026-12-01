/**
 * 日任务与周任务 checklist 板块。
 * 日任务按日期独立存储、周任务按周（周一日期）独立存储，均可前后翻看；
 * 翻到非当前日期/周时提供「顺延」按钮，把未完成任务搬到今天/本周。
 */
import { useMemo } from 'react'
import {
  addDays, addWeeks, copyUnfinished, currentWeekKey, formatDayLabel, formatWeekLabel,
  moveUnfinished, projectDoneOn, taskStats, todayKey, weeklyDoneOn, type Task, type TaskPlannerData,
} from '../../data'
import { ChevronLeftIcon, ChevronRightIcon } from '../icons'
import { dataStore, mutateData, panelStore, usePanelState } from '../store'
import { Checklist } from './Checklist'

export type ChecklistKind = 'daily' | 'weekly'

function boardInfo(data: TaskPlannerData, kind: ChecklistKind): {
  key: string
  list: Task[]
  isCurrent: boolean
  title: string
  currentLabel: string
} {
  if (kind === 'daily') {
    const key = panelStore.getSnapshot().dailyDate
    const list = data.daily[key] ?? []
    return { key, list, isCurrent: key === todayKey(), title: formatDayLabel(key), currentLabel: '今天' }
  }
  const key = panelStore.getSnapshot().weeklyWeek
  const list = data.weekly[key] ?? []
  return { key, list, isCurrent: key === currentWeekKey(), title: formatWeekLabel(key), currentLabel: '本周' }
}

function shift(state: PanelViewState, kind: ChecklistKind, delta: number): void {
  if (kind === 'daily') state.dailyDate = addDays(state.dailyDate, delta)
  else state.weeklyWeek = addWeeks(state.weeklyWeek, delta)
}

interface PanelViewState {
  dailyDate: string
  weeklyWeek: string
}

function resetToCurrent(state: PanelViewState, kind: ChecklistKind): void {
  if (kind === 'daily') state.dailyDate = todayKey()
  else state.weeklyWeek = currentWeekKey()
}

interface DoneEntryView {
  taskId: string
  text: string
  depth: number
  badge: string
}

/** 「完成记录」只读列表：嵌在日任务板块内，不新增板块、不写数据。 */
function DoneGroup({ title, entries }: { title: string; entries: DoneEntryView[] }): React.JSX.Element | null {
  if (entries.length === 0) return null
  return (
    <div className="tp-projdone">
      <div className="tp-projdone-head">
        {title} <span className="tp-check-count">{entries.length}</span>
      </div>
      {entries.map((entry) => (
        <div
          key={entry.taskId}
          className="tp-projdone-row"
          style={{ paddingLeft: entry.depth * 14 }}
          title={`${entry.badge} · ${entry.text}`}
        >
          <span className="tp-projdone-check">✓</span>
          <span className="tp-projdone-text">{entry.text}</span>
          <span className="tp-projdone-project">{entry.badge}</span>
        </div>
      ))}
    </div>
  )
}

/** 某日完成的周任务 + 项目任务（只读，按日任务板当前浏览日期筛选）。 */
function DoneOnDate({ data, dateKey }: { data: TaskPlannerData; dateKey: string }): React.JSX.Element {
  const weekly = weeklyDoneOn(data.weekly, dateKey).map((e) => ({
    taskId: e.taskId, text: e.text, depth: e.depth, badge: '周任务',
  }))
  const projects = projectDoneOn(data.projects, dateKey).map((e) => ({
    taskId: e.taskId, text: e.text, depth: e.depth, badge: e.projectName,
  }))
  return (
    <>
      <DoneGroup title="周任务完成" entries={weekly} />
      <DoneGroup title="项目完成" entries={projects} />
    </>
  )
}

export function ChecklistBoard({ kind }: { kind: ChecklistKind }): React.JSX.Element {
  const panel = usePanelState()
  const data = dataStore.getSnapshot().data

  const { key, list, isCurrent, title, currentLabel } = boardInfo(data, kind)
  const stats = useMemo(() => taskStats(list), [list])

  const mutate = (fn: (root: Task[]) => void) => {
    mutateData((d) => {
      const root = kind === 'daily' ? (d.daily[key] ??= []) : (d.weekly[key] ??= [])
      fn(root)
    })
  }

  const roll = () => {
    mutateData((d) => {
      const source = kind === 'daily' ? (d.daily[key] ??= []) : (d.weekly[key] ??= [])
      const target = kind === 'daily' ? (d.daily[todayKey()] ??= []) : (d.weekly[currentWeekKey()] ??= [])
      if (d.settings.rollCopy) copyUnfinished(source, target)
      else moveUnfinished(source, target)
    })
  }

  const progress = stats.total === 0 ? 0 : Math.round((stats.done / stats.total) * 100)
  const unfinished = stats.total - stats.done
  // 未来日期（设置关闭「未来顺延」时）不显示顺延按钮
  const isFuture = kind === 'daily' ? key > todayKey() : key > currentWeekKey()
  const showRoll = !isCurrent && unfinished > 0 && (!isFuture || data.settings.rollFuture)

  return (
    <div>
      <div className="tp-check-head">
        <span className="tp-check-title">{title}</span>
        <span className="tp-check-count">{stats.done}/{stats.total}</span>
      </div>
      <div className="tp-check-nav">
        <button
          type="button" className="tp-icon-btn" title={kind === 'daily' ? '前一天' : '上一周'}
          onClick={() => panelStore.update((s) => shift(s, kind, -1))}
        >
          <ChevronLeftIcon />
        </button>
        <button
          type="button" className="tp-icon-btn" title={kind === 'daily' ? '后一天' : '下一周'}
          onClick={() => panelStore.update((s) => shift(s, kind, 1))}
        >
          <ChevronRightIcon />
        </button>
        {!isCurrent ? (
          <button
            type="button" className="tp-btn" title={`回到${currentLabel}`}
            onClick={() => panelStore.update((s) => resetToCurrent(s, kind))}
          >
            {currentLabel}
          </button>
        ) : null}
        <div className="tp-check-progress">
          <div className="tp-check-bar">
            <div className="tp-check-bar-fill" style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>

      {showRoll ? (
        <div style={{ marginBottom: 10 }}>
          <button type="button" className="tp-btn" data-primary onClick={roll}>
            {data.settings.rollCopy ? '复制' : '顺延'} {unfinished} 个未完成任务到{currentLabel}
          </button>
        </div>
      ) : null}

      <Checklist
        list={list}
        mutate={mutate}
        placeholder={kind === 'daily' ? '添加当天任务…' : '添加本周任务…'}
      />

      {kind === 'daily' ? <DoneOnDate data={data} dateKey={key} /> : null}
    </div>
  )
}
