/**
 * 板块 1：月日历。点「+」给日期打彩色标签；点标签编辑/删除；标签可拖到
 * 其他日期；有未完成日任务的日期显示圆点；双击日期跳转到该日日任务板块。
 * 常用标签条：标签编辑器可把标签「存为常用」，之后从常用条拖到任意日期复用。
 */
import { useMemo, useRef, useState, type DragEvent } from 'react'
import {
  addMonths, currentMonthKey, formatMonthLabel, monthGrid, newId, taskStats,
  TAG_COLORS, todayKey, weekStart, type Tag, type TaskPlannerData,
} from '../../data'
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, StarIcon, TrashIcon } from '../icons'
import { dataStore, mutateData, panelStore, usePanelState } from '../store'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

interface TagEditor {
  date: string
  tagId: string | null
  text: string
  color: string
}

function pendingOf(data: TaskPlannerData, dateKey: string): number {
  const stats = taskStats(data.daily[dateKey] ?? [])
  return stats.total - stats.done
}

export function CalendarBoard(): React.JSX.Element {
  const panel = usePanelState()
  const data = dataStore.getSnapshot().data
  const month = panel.calendarMonth
  const [editor, setEditor] = useState<TagEditor | null>(null)
  const [dragOverDate, setDragOverDate] = useState<string | null>(null)
  const [presetSaved, setPresetSaved] = useState(false)
  const presetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const tagsByDate = useMemo(() => {
    const map = new Map<string, Tag[]>()
    for (const tag of data.tags) {
      if (!tag.date.startsWith(`${month}-`)) continue
      const list = map.get(tag.date) ?? []
      list.push(tag)
      map.set(tag.date, list)
    }
    return map
  }, [data.tags, month])

  const grid = useMemo(() => monthGrid(month), [month])
  const today = todayKey()

  const openNewTag = (date: string) => {
    setEditor({ date, tagId: null, text: '', color: TAG_COLORS[3] })
  }

  /** 点击日期格：右侧日任务跳到该日期、周任务跳到该周。 */
  const jumpToDate = (date: string) => {
    panelStore.update((s) => {
      s.dailyDate = date
      s.weeklyWeek = weekStart(date)
    })
  }

  const saveEditor = () => {
    if (!editor) return
    const text = editor.text.trim()
    if (text === '') {
      setEditor(null)
      return
    }
    const { date, tagId, color } = editor
    mutateData((d) => {
      if (tagId === null) {
        d.tags.push({ id: newId(), date, text, color })
      } else {
        const tag = d.tags.find((t) => t.id === tagId)
        if (tag) {
          tag.text = text
          tag.color = color
        }
      }
    })
    setEditor(null)
  }

  const deleteEditorTag = () => {
    if (!editor?.tagId) return
    const { tagId } = editor
    mutateData((d) => {
      d.tags = d.tags.filter((t) => t.id !== tagId)
    })
    setEditor(null)
  }

  /** 把编辑器当前内容存为常用标签（按文本+颜色去重）。 */
  const saveAsPreset = () => {
    if (!editor) return
    const text = editor.text.trim()
    if (text === '') return
    mutateData((d) => {
      const exists = d.tagPresets.some((p) => p.text === text && p.color === editor.color)
      if (!exists) d.tagPresets.push({ id: newId(), text, color: editor.color })
    })
    setPresetSaved(true)
    if (presetTimer.current) clearTimeout(presetTimer.current)
    presetTimer.current = setTimeout(() => setPresetSaved(false), 1600)
  }

  /** 常用标签：点击添加到今天。 */
  const addPresetToToday = (presetId: string) => {
    const preset = dataStore.getSnapshot().data.tagPresets.find((p) => p.id === presetId)
    if (!preset) return
    const date = todayKey()
    mutateData((d) => {
      d.tags.push({ id: newId(), date, text: preset.text, color: preset.color })
    })
  }

  const removePreset = (presetId: string) => {
    mutateData((d) => {
      d.tagPresets = d.tagPresets.filter((p) => p.id !== presetId)
    })
  }

  const onCellDrop = (e: DragEvent<HTMLDivElement>, date: string) => {
    e.preventDefault()
    setDragOverDate(null)
    const payload = e.dataTransfer.getData('text/plain')
    if (!payload) return
    // 常用标签拖放：payload 形如 preset:<id>，在目标日期创建同文同色的标签。
    if (payload.startsWith('preset:')) {
      const presetId = payload.slice('preset:'.length)
      const preset = dataStore.getSnapshot().data.tagPresets.find((p) => p.id === presetId)
      if (!preset) return
      mutateData((d) => {
        d.tags.push({ id: newId(), date, text: preset.text, color: preset.color })
      })
      return
    }
    // 已有标签拖放：移动到目标日期。
    mutateData((d) => {
      const tag = d.tags.find((t) => t.id === payload)
      if (tag) tag.date = date
    })
  }

  return (
    <div>
      <div className="tp-cal-nav">
        <div className="tp-cal-nav-side">
          <button
            type="button" className="tp-icon-btn" title="上一月"
            onClick={() => panelStore.update((s) => { s.calendarMonth = addMonths(s.calendarMonth, -1) })}
          >
            <ChevronLeftIcon />
          </button>
          <span className="tp-cal-title">{formatMonthLabel(month)}</span>
          <button
            type="button" className="tp-icon-btn" title="下一月"
            onClick={() => panelStore.update((s) => { s.calendarMonth = addMonths(s.calendarMonth, 1) })}
          >
            <ChevronRightIcon />
          </button>
          <button
            type="button" className="tp-btn" title="回到本月"
            onClick={() => panelStore.update((s) => { s.calendarMonth = currentMonthKey() })}
          >
            本月
          </button>
        </div>
        <div className="tp-cal-nav-side" />
      </div>

      <div className="tp-presets">
        <span className="tp-presets-label">常用</span>
        {data.tagPresets.length === 0 ? (
          <span className="tp-presets-hint">在标签编辑器里点「存为常用」，之后拖到日期格即可复用</span>
        ) : (
          data.tagPresets.map((preset) => (
            <span
              key={preset.id}
              className="tp-preset-chip"
              data-preset-id={preset.id}
              style={{ '--chip': preset.color } as React.CSSProperties}
              draggable
              title="拖到日期格添加；点击添加到今天"
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', `preset:${preset.id}`)
                e.dataTransfer.effectAllowed = 'copy'
              }}
              onClick={() => addPresetToToday(preset.id)}
            >
              <span className="tp-preset-text">{preset.text}</span>
              <button
                type="button"
                className="tp-preset-del"
                title="删除常用标签"
                onClick={(e) => {
                  e.stopPropagation()
                  removePreset(preset.id)
                }}
              >
                ×
              </button>
            </span>
          ))
        )}
      </div>

      {editor ? (
        <div className="tp-tagedit">
          <div className="tp-tagedit-title">
            {formatMonthLabel(month)} · 为 {editor.date.slice(8)} 日{editor.tagId ? '编辑标签' : '添加标签'}
          </div>
          <input
            className="tp-tagedit-input"
            value={editor.text}
            autoFocus
            placeholder="标签文本，例如：出差 / 生日 / 截止"
            onChange={(e) => setEditor({ ...editor, text: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveEditor()
              if (e.key === 'Escape') setEditor(null)
            }}
          />
          <div className="tp-tagedit-row">
            <div className="tp-tagedit-colors">
              {TAG_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className="tp-tagedit-swatch"
                  data-active={editor.color === color || undefined}
                  style={{ background: color }}
                  title={`颜色 ${color}`}
                  onClick={() => setEditor({ ...editor, color })}
                />
              ))}
            </div>
            <div className="tp-tagedit-actions">
              {editor.tagId ? (
                <button type="button" className="tp-icon-btn" title="删除标签" onClick={deleteEditorTag}>
                  <TrashIcon />
                </button>
              ) : null}
              <button
                type="button"
                className="tp-btn"
                data-saved={presetSaved || undefined}
                title="把此标签保存为常用，之后可直接拖拽复用"
                disabled={editor.text.trim() === ''}
                onClick={saveAsPreset}
              >
                <StarIcon /> {presetSaved ? '已存为常用' : '存为常用'}
              </button>
              <button type="button" className="tp-btn" onClick={() => setEditor(null)}>取消</button>
              <button type="button" className="tp-btn" data-primary onClick={saveEditor}>保存</button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="tp-cal-week">
        {WEEKDAYS.map((w) => <div key={w} className="tp-cal-weekday">{w}</div>)}
      </div>
      <div className="tp-cal-grid">
        {grid.map((dateKey, i) => {
          if (dateKey === null) return <div key={`empty-${i}`} className="tp-cal-cell" data-other />
          const tags = tagsByDate.get(dateKey) ?? []
          const pending = pendingOf(data, dateKey)
          return (
            <div
              key={dateKey}
              className="tp-cal-cell"
              data-date={dateKey}
              data-today={dateKey === today || undefined}
              data-selected={dateKey === panel.dailyDate || undefined}
              data-drop={dragOverDate === dateKey || undefined}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOverDate(dateKey)
              }}
              onDragLeave={() => {
                setDragOverDate((current) => (current === dateKey ? null : current))
              }}
              onDrop={(e) => onCellDrop(e, dateKey)}
              onClick={() => jumpToDate(dateKey)}
            >
              <div className="tp-cal-day" data-today={dateKey === today || undefined}>
                <span>{Number.parseInt(dateKey.slice(8), 10)}</span>
                <button
                  type="button" className="tp-cal-plus" title="添加标签"
                  onClick={(e) => {
                    e.stopPropagation()
                    openNewTag(dateKey)
                  }}
                >
                  <PlusIcon />
                </button>
              </div>
              {tags.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  className="tp-cal-chip"
                  data-tag-id={tag.id}
                  style={{ '--chip': tag.color } as React.CSSProperties}
                  draggable
                  title={`${tag.text}（拖拽可移动，点击可编辑）`}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', tag.id)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onClick={(e) => {
                    e.stopPropagation()
                    setEditor({ date: tag.date, tagId: tag.id, text: tag.text, color: tag.color })
                  }}
                >
                  {tag.text}
                </button>
              ))}
              {pending > 0 ? <span className="tp-cal-dot" title={`${pending} 个未完成任务`}>{pending} 待办</span> : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
