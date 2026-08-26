/**
 * 浏览器半边共享状态。
 * - panelStore：面板开关、月历当前月份、日任务当前日期、周任务当前周；
 * - dataStore：整份任务数据 + 同步状态（加载中 / 就绪 / 出错）。
 *
 * 两个 store 都是模块级实例（与 sidechain 的 panel-state 同一模式：浏览器半边
 * 是单 bundle，所有 import 位置共享同一实例）。数据以 host 为唯一权威来源：
 * 变更乐观写入本地 store，防抖 400ms 后整份 PUT 回 host。
 */
import { createSnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import { useSyncExternalStore } from 'react'
import {
  addDays, addWeeks, copyUnfinished, currentMonthKey, currentWeekKey, emptyData,
  moveUnfinished, todayKey, type PlannerSettings, type TaskPlannerData,
} from '../data'
import { fetchState, saveState } from './api'

export interface PanelState {
  open: boolean
  /** 月历当前展示的月份。 */
  calendarMonth: string
  /** 日任务当前展示的日期。 */
  dailyDate: string
  /** 周任务当前展示的周（周一日期）。 */
  weeklyWeek: string
}

export const panelStore = createSnapshotStore<PanelState>({
  open: false,
  calendarMonth: currentMonthKey(),
  dailyDate: todayKey(),
  weeklyWeek: currentWeekKey(),
})

export type DataStatus = 'loading' | 'ready' | 'error'

export interface DataState {
  status: DataStatus
  data: TaskPlannerData
  /** 每次本地变更 +1，用于防抖保存时识别「保存期间又有新编辑」。 */
  rev: number
  /** 本地有未落盘的变更。 */
  dirty: boolean
  /** 最近一次加载/保存失败的消息。 */
  saveError: string | null
}

export const dataStore = createSnapshotStore<DataState>({
  status: 'loading',
  data: emptyData(),
  rev: 0,
  dirty: false,
  saveError: null,
})

let saveTimer: ReturnType<typeof setTimeout> | undefined
let saving = false

/** 修改任务数据并调度防抖保存。mutator 运行在 immer draft 上，可直接原地修改。 */
export function mutateData(mutator: (data: TaskPlannerData) => void): void {
  dataStore.update((s) => {
    mutator(s.data)
    s.rev += 1
    s.dirty = true
    s.saveError = null
  })
  scheduleSave()
}

function scheduleSave(): void {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    void flushSave()
  }, 400)
}

async function flushSave(): Promise<void> {
  if (saving) return
  const snapshot = dataStore.getSnapshot()
  if (snapshot.status !== 'ready' || !snapshot.dirty) return
  saving = true
  const rev = snapshot.rev
  try {
    await saveState(snapshot.data)
    dataStore.update((s) => {
      // 保存期间有新编辑则不标记干净，留给下一次 flush。
      if (s.rev === rev) {
        s.dirty = false
        s.saveError = null
      }
    })
  } catch (error) {
    dataStore.update((s) => {
      s.saveError = error instanceof Error ? error.message : String(error)
    })
  } finally {
    saving = false
  }
}

/** 立即保存（导入 / 重试按钮使用）。 */
export function saveNow(): void {
  void flushSave()
}

export async function loadData(): Promise<void> {
  try {
    const data = await fetchState()
    dataStore.set({ status: 'ready', data, rev: 0, dirty: false, saveError: null })
    runAutoRoll()
  } catch (error) {
    dataStore.update((s) => {
      s.status = 'error'
      s.saveError = error instanceof Error ? error.message : String(error)
    })
  }
}

export function retryLoad(): void {
  dataStore.update((s) => {
    s.status = 'loading'
    s.saveError = null
  })
  void loadData()
}

/** 更新插件设置（落盘走统一防抖）。 */
export function updateSettings(patch: Partial<PlannerSettings>): void {
  mutateData((d) => {
    Object.assign(d.settings, patch)
  })
}

/**
 * 自动顺延：开启时，把「上一天 / 上一周」未完成的任务顺延到今天/本周
 * （复制或移动取决于 rollCopy 设置）。
 * 每天只执行一次（autoRollDate 防抖）；无来源时也记录日期，避免当天重复扫描。
 * 来源严格取上一天/上一周：已完成的副本不会再被更早的源任务重新顺延。
 */
export function runAutoRoll(): void {
  const snapshot = dataStore.getSnapshot()
  if (snapshot.status !== 'ready') return
  const settings = snapshot.data.settings
  if (!settings.autoRoll) return
  const today = todayKey()
  if (settings.autoRollDate === today) return
  const week = currentWeekKey()
  const prevDay = addDays(today, -1)
  const prevWeek = addWeeks(week, -1)
  const hasPrevDay = (snapshot.data.daily[prevDay] ?? []).some((t) => !t.done)
  const hasPrevWeek = (snapshot.data.weekly[prevWeek] ?? []).some((t) => !t.done)
  mutateData((d) => {
    if (hasPrevDay) {
      const source = d.daily[prevDay] ?? []
      const target = (d.daily[today] ??= [])
      if (d.settings.rollCopy) copyUnfinished(source, target)
      else moveUnfinished(source, target)
    }
    if (hasPrevWeek) {
      const source = d.weekly[prevWeek] ?? []
      const target = (d.weekly[week] ??= [])
      if (d.settings.rollCopy) copyUnfinished(source, target)
      else moveUnfinished(source, target)
    }
    d.settings.autoRollDate = today
  })
}

/** React 订阅钩子：面板状态快照（引用稳定，仅变更时更新）。 */
export function usePanelState(): PanelState {
  return useSyncExternalStore(panelStore.subscribe, panelStore.getSnapshot)
}

/** React 订阅钩子：数据状态快照。 */
export function useDataState(): DataState {
  return useSyncExternalStore(dataStore.subscribe, dataStore.getSnapshot)
}
