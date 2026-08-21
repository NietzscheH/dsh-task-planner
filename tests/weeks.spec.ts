import { describe, expect, it } from 'vitest'
import {
  addWeeks, currentWeekKey, formatWeekLabel, todayKey, weekStart,
} from '../src/data'

describe('周助手', () => {
  it('weekStart 回到周一', () => {
    expect(weekStart('2026-08-20')).toBe('2026-08-17') // 周四 → 周一
    expect(weekStart('2026-08-17')).toBe('2026-08-17') // 周一不变
    expect(weekStart('2026-08-23')).toBe('2026-08-17') // 周日 → 周一
    expect(weekStart('2026-08-01')).toBe('2026-07-27') // 跨月
    expect(weekStart('2027-01-01')).toBe('2026-12-28') // 跨年（2027-01-01 是周五）
  })

  it('addWeeks 跨月跨年', () => {
    expect(addWeeks('2026-08-17', 1)).toBe('2026-08-24')
    expect(addWeeks('2026-08-24', -1)).toBe('2026-08-17')
    expect(addWeeks('2026-12-28', 1)).toBe('2027-01-04')
  })

  it('currentWeekKey 等于今天所在周的周一', () => {
    expect(currentWeekKey()).toBe(weekStart(todayKey()))
  })

  it('formatWeekLabel 周内/跨月/跨年', () => {
    expect(formatWeekLabel('2026-08-17')).toBe('8月17日 – 8月23日')
    expect(formatWeekLabel('2026-08-31')).toBe('8月31日 – 9月6日 · 2026')
    expect(formatWeekLabel('2026-12-28')).toBe('2026年12月28日 – 2027年1月3日')
  })
})
