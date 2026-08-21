/**
 * 面板主体：单页布局，所有板块同时显示；挂载在 shell.overlay 槽位，
 * 未打开时渲染 null。
 *
 * 布局：
 * - 面板从侧边栏右缘开始铺满主区域（侧边栏保持可见可点）。侧边栏列是
 *   shell 框架的第一个子元素，宽度动态（264–420px，折叠 56px），用
 *   ResizeObserver 跟随；测量失败时回退全屏（left=0）。
 * - 上半区三列网格：月历（2fr）+ 日任务（1fr）+ 周任务（1fr）。
 * - 下半区项目：每项目一张卡，宽度 = 日任务板的实测宽度（ResizeObserver
 *   测量后通过 --tp-narrow 传给项目网格），自动换行。
 */
import { useEffect, useRef, useState } from 'react'
import { normalizeData, serializeTasksMarkdown, todayKey } from '../../data'
import { CloseIcon, DocIcon, DownloadIcon, RefreshIcon, UploadIcon } from '../icons'
import { dataStore, panelStore, retryLoad, saveNow, useDataState, usePanelState } from '../store'
import { CalendarBoard } from './CalendarBoard'
import { ChecklistBoard } from './ChecklistBoard'
import { ProjectsBoard } from './ProjectsBoard'

/** 读取 shell 侧边栏列的当前宽度；结构不符时返回 0（全屏回退）。 */
function sidebarWidth(): number {
  const overlay = document.querySelector('[data-shell-overlay]')
  const frame = overlay?.parentElement
  const sidebarCol = frame?.firstElementChild
  if (!(sidebarCol instanceof HTMLElement)) return 0
  return Math.round(sidebarCol.getBoundingClientRect().width)
}

function exportData(): void {
  const data = dataStore.getSnapshot().data
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `task-planner-${todayKey()}.json`
  anchor.click()
  URL.revokeObjectURL(url)
}

/** 导出为 markdown 文件（各板块 checklist 用 - [ ] 语法）。 */
function exportMarkdown(): void {
  const data = dataStore.getSnapshot().data
  const lines: string[] = ['# 日程与任务', '']
  if (data.tags.length > 0) {
    lines.push('## 日历标签', '')
    for (const tag of [...data.tags].sort((a, b) => a.date.localeCompare(b.date))) {
      lines.push(`- ${tag.date} ${tag.text}`)
    }
    lines.push('')
  }
  const daily = Object.entries(data.daily).filter(([, list]) => list.length > 0).sort((a, b) => a[0].localeCompare(b[0]))
  for (const [date, list] of daily) {
    lines.push(`## 日任务 ${date}`, '', ...serializeTasksMarkdown(list), '')
  }
  const weekly = Object.entries(data.weekly).filter(([, list]) => list.length > 0).sort((a, b) => a[0].localeCompare(b[0]))
  for (const [week, list] of weekly) {
    lines.push(`## 周任务（周一起） ${week}`, '', ...serializeTasksMarkdown(list), '')
  }
  for (const project of data.projects) {
    lines.push(`## 项目：${project.name}${project.archived ? '（已归档）' : ''}`, '', ...serializeTasksMarkdown(project.tasks), '')
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `task-planner-${todayKey()}.md`
  anchor.click()
  URL.revokeObjectURL(url)
}

async function importData(file: File, onError: (message: string) => void): Promise<void> {
  try {
    const value: unknown = JSON.parse(await file.text())
    const data = normalizeData(value)
    if (data === null) throw new Error('文件不是有效的任务数据备份')
    dataStore.set({ status: 'ready', data, rev: 0, dirty: true, saveError: null })
    saveNow()
  } catch (error) {
    onError(error instanceof Error ? error.message : String(error))
  }
}

export function TaskPlannerPanel(): React.JSX.Element | null {
  const panel = usePanelState()
  const dataState = useDataState()
  const fileInput = useRef<HTMLInputElement | null>(null)
  const dailyRef = useRef<HTMLElement | null>(null)
  const [left, setLeft] = useState(0)
  const [narrowPx, setNarrowPx] = useState(280)

  useEffect(() => {
    if (!panel.open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') panelStore.update((s) => { s.open = false })
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [panel.open])

  // 跟随侧边栏宽度：面板左缘 = 侧边栏右缘（折叠/拖拽调整宽度实时生效）。
  useEffect(() => {
    if (!panel.open) return
    const update = () => setLeft(sidebarWidth())
    update()
    const overlay = document.querySelector('[data-shell-overlay]')
    const sidebarCol = overlay?.parentElement?.firstElementChild
    if (!(sidebarCol instanceof HTMLElement)) return undefined
    const observer = new ResizeObserver(update)
    observer.observe(sidebarCol)
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [panel.open])

  // 项目卡宽度 = 日任务板宽度。
  useEffect(() => {
    if (!panel.open) return
    const board = dailyRef.current
    if (!board) return
    const update = () => {
      const width = Math.round(board.getBoundingClientRect().width)
      if (width > 120) setNarrowPx(width)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(board)
    return () => observer.disconnect()
  }, [panel.open])

  if (!panel.open) return null

  const close = () => {
    panelStore.update((s) => { s.open = false })
  }

  return (
    <div className="tp-overlay" style={{ left }}>
      <div className="tp-panel" role="dialog" aria-label="日程与任务">
        <header className="tp-head">
          <span className="tp-head-title">日程与任务</span>
          <div className="tp-head-actions">
            <button type="button" className="tp-icon-btn" title="导出 Markdown" onClick={exportMarkdown}>
              <DocIcon />
            </button>
            <button type="button" className="tp-icon-btn" title="导出 JSON 备份" onClick={exportData}>
              <DownloadIcon />
            </button>
            <button
              type="button"
              className="tp-icon-btn"
              title="导入 JSON 备份"
              onClick={() => fileInput.current?.click()}
            >
              <UploadIcon />
            </button>
            <button type="button" className="tp-icon-btn" title="关闭" onClick={close}>
              <CloseIcon />
            </button>
          </div>
        </header>

        <div className="tp-body">
          {dataState.status === 'loading' ? (
            <div className="tp-center">正在读取任务数据…</div>
          ) : dataState.status === 'error' ? (
            <div className="tp-center">
              <span>{dataState.saveError ?? '任务数据加载失败'}</span>
              <button type="button" className="tp-btn" onClick={retryLoad}>
                <RefreshIcon /> 重试
              </button>
            </div>
          ) : (
            <>
              <div className="tp-board-top">
                <section className="tp-board-cal" aria-label="月历">
                  <CalendarBoard />
                </section>
                <section ref={dailyRef} className="tp-board-narrow" data-board="daily" aria-label="日任务">
                  <ChecklistBoard kind="daily" />
                </section>
                <section className="tp-board-narrow" data-board="weekly" aria-label="周任务">
                  <ChecklistBoard kind="weekly" />
                </section>
              </div>
              <section className="tp-board-projects" style={{ '--tp-narrow': `${narrowPx}px` } as React.CSSProperties} aria-label="项目">
                <ProjectsBoard />
              </section>
            </>
          )}
        </div>

        {dataState.status === 'ready' && dataState.saveError ? (
          <footer className="tp-status">
            <span>{dataState.saveError}</span>
            <button type="button" onClick={saveNow}>重试保存</button>
          </footer>
        ) : null}
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) {
            void importData(file, (message) => {
              dataStore.update((s) => { s.saveError = `导入失败：${message}` })
            })
          }
        }}
      />
    </div>
  )
}
