/**
 * 侧边栏月历缩略图（方案 A）：
 * - 展开（wide）：带月份标题与日期数字的迷你月历，日期格显示标签色点；
 * - 折叠窄轨：纯色点日历（不显示数字）。
 * 点击日期格 = 打开面板并让日任务/周任务跳到该日期；点击标题/空白 = 开关面板。
 */
import { useMemo } from 'react'
import { useSyncExternalStore } from 'react'
import { formatMonthLabel, groupTagsByDate, monthGrid, todayKey, weekStart } from '../../data'
import { dataStore, panelStore } from '../store'

export function SidebarCalendar({ wide }: { wide?: boolean }): React.JSX.Element {
  const panel = useSyncExternalStore(panelStore.subscribe, panelStore.getSnapshot)
  const data = useSyncExternalStore(dataStore.subscribe, dataStore.getSnapshot).data
  const month = panel.calendarMonth
  const grid = useMemo(() => monthGrid(month), [month])
  const tagsByDate = useMemo(() => groupTagsByDate(data.tags, month), [data.tags, month])
  const today = todayKey()

  const toggle = () => {
    panelStore.update((s) => { s.open = !s.open })
  }

  const jump = (date: string) => {
    panelStore.update((s) => {
      s.open = true
      s.calendarMonth = month
      s.dailyDate = date
      s.weeklyWeek = weekStart(date)
    })
  }

  return (
    <div
      className="tp-mini-cal"
      data-wide={wide || undefined}
      data-active={panel.open || undefined}
      role="button"
      tabIndex={0}
      title={panel.open ? '关闭日程与任务面板' : '日程与任务'}
      aria-pressed={panel.open}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          toggle()
        }
      }}
    >
      {wide ? (
        <>
          <span className="tp-mini-head">{formatMonthLabel(month)}</span>
          <span className="tp-mini-week">
            {['一', '二', '三', '四', '五', '六', '日'].map((w) => <span key={w}>{w}</span>)}
          </span>
          <span className="tp-mini-grid">
            {grid.map((dateKey, i) => {
              if (dateKey === null) return <span key={`e${i}`} className="tp-mini-cell" data-other />
              const tags = tagsByDate.get(dateKey) ?? []
              return (
                <span
                  key={dateKey}
                  className="tp-mini-cell"
                  data-date={dateKey}
                  data-today={dateKey === today || undefined}
                  data-selected={dateKey === panel.dailyDate || undefined}
                  title={tags.length > 0 ? `${dateKey}：${tags.map((t) => t.text).join('、')}` : dateKey}
                  onClick={(e) => {
                    e.stopPropagation()
                    jump(dateKey)
                  }}
                >
                  <span className="tp-mini-num">{Number.parseInt(dateKey.slice(8), 10)}</span>
                  <span className="tp-mini-dots">
                    {tags.slice(0, 2).map((tag) => (
                      <span key={tag.id} className="tp-mini-dot" style={{ background: tag.color }} />
                    ))}
                    {tags.length > 2 ? <span className="tp-mini-more">+{tags.length - 2}</span> : null}
                  </span>
                </span>
              )
            })}
          </span>
        </>
      ) : (
        <span className="tp-mini-rail-grid" aria-label="月历缩略图">
          {grid.map((dateKey, i) => {
            const tags = dateKey === null ? [] : (tagsByDate.get(dateKey) ?? [])
            return (
              <span
                key={dateKey ?? `e${i}`}
                className="tp-mini-rail-cell"
                data-date={dateKey ?? undefined}
                data-today={dateKey === today || undefined}
                data-selected={dateKey === panel.dailyDate || undefined}
                style={tags[0] ? { background: tags[0].color } : undefined}
                title={dateKey ? (tags.length > 0 ? `${dateKey}：${tags.map((t) => t.text).join('、')}` : dateKey) : undefined}
                onClick={(e) => {
                  if (dateKey) {
                    e.stopPropagation()
                    jump(dateKey)
                  }
                }}
              />
            )
          })}
        </span>
      )}
    </div>
  )
}
