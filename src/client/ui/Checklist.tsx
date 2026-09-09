/**
 * 通用 checklist 编辑器（markdown 式块编辑）：
 * - 每行是常驻无边框输入框（实时提交，IME 安全）；
 * - Enter：提交并新建下一个同级空行（连续录入）；
 * - Tab / Shift+Tab：整行缩进 / 反向缩进（光标保持）；
 * - 空行 Backspace：删除并聚焦上一行；空行失焦自动删除；
 * - 顶部输入框支持粘贴 markdown checklist 文本批量导入；
 * - 拖拽手柄可对任务排序（落点上半=插前、下半=插后，支持跨层级移动）。
 */
import { useLayoutEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'
import {
  addTask, indentTask, insertAfter, moveTask, outdentTask, parseChecklistMarkdown,
  removeTask, renameTask, taskStats, toggleTask, type Task,
} from '../../data'
import { CheckIcon, GripIcon, TrashIcon } from '../icons'
import { ConfirmDialog } from './ConfirmDialog'

export interface ChecklistProps {
  /** 当前列表（来自 dataStore 快照，随数据变更整体重渲染）。 */
  list: Task[]
  /** 对列表执行修改；内部通过 findTask 定位到根列表中的目标节点。 */
  mutate: (fn: (root: Task[]) => void) => void
  placeholder?: string
}

/** 任务行移动/新建后按 id 聚焦其输入框（双 rAF 等待 React 重渲染）。 */
function focusTaskInput(id: string): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLInputElement>(`[data-task-input="${id}"]`)
      if (!el) return
      el.focus()
      const len = el.value.length
      el.setSelectionRange(len, len)
    })
  })
}

export type DropPlacement = 'before' | 'after'

interface TaskRowProps {
  task: Task
  /** 上一个同级任务的 id（Backspace 聚焦目标）。 */
  prevId: string | null
  /** 父任务的 id（无上一同级时 Backspace 聚焦目标）。 */
  parentId: string | null
  mutate: ChecklistProps['mutate']
  /** 聚焦顶部输入框（列表已空时使用）。 */
  onFocusTop: () => void
  /** 拖拽状态（由父级 Checklist 统一管理）。 */
  dragId: string | null
  /** 查询某任务的当前落点位置。 */
  dropPlacementOf: (id: string) => DropPlacement | null
  onDragStartTask: (id: string) => void
  onDragEndTask: () => void
  onDragOverRow: (e: DragEvent<HTMLDivElement>, id: string) => void
  onDropRow: (e: DragEvent<HTMLDivElement>, id: string) => void
  /** 请求删除（有子任务时由父级弹确认，无子任务直接删）。 */
  onRequestDelete: (task: Task) => void
}

function TaskRow(props: TaskRowProps): React.JSX.Element {
  const { task, prevId, parentId, mutate, onFocusTop } = props
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  // 自动高度：随内容（含换行）增高，长任务名多行显示
  useLayoutEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [task.text])

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (task.text.trim() === '') {
        inputRef.current?.blur() // 空行失焦即删除
        return
      }
      const box: { value: Task | null } = { value: null }
      mutate((root) => {
        box.value = insertAfter(root, task.id)
      })
      if (box.value) focusTaskInput(box.value.id)
      return
    }
    if (e.key === 'Tab') {
      e.preventDefault()
      if (e.shiftKey) {
        mutate((root) => outdentTask(root, task.id))
      } else {
        mutate((root) => indentTask(root, task.id))
      }
      focusTaskInput(task.id) // 行移动后重新聚焦
      return
    }
    if (e.key === 'Backspace' && task.text === '') {
      e.preventDefault()
      mutate((root) => removeTask(root, task.id))
      if (prevId) focusTaskInput(prevId)
      else if (parentId) focusTaskInput(parentId)
      else onFocusTop()
      return
    }
    if (e.key === 'Escape') {
      e.stopPropagation() // 防止冒泡到面板的 Esc 关闭监听
      inputRef.current?.blur()
    }
  }

  return (
    <div
      className="tp-check-item"
      data-done={task.done || undefined}
    >
      <div
        className="tp-check-row"
        data-drop={props.dropPlacementOf(task.id) ?? undefined}
        onDragOver={(e) => props.onDragOverRow(e, task.id)}
        onDrop={(e) => props.onDropRow(e, task.id)}
      >
        <button
          type="button"
          className="tp-check-box"
          data-done={task.done || undefined}
          aria-label={task.done ? '标记未完成' : '标记完成'}
          onClick={() => mutate((root) => toggleTask(root, task.id))}
        >
          {task.done ? <CheckIcon /> : null}
        </button>
        <textarea
          ref={inputRef}
          className="tp-check-text-input"
          data-task-input={task.id}
          rows={1}
          defaultValue={task.text}
          placeholder="输入任务…"
          spellCheck={false}
          onChange={(e) => mutate((root) => renameTask(root, task.id, e.target.value))}
          onKeyDown={handleKeyDown}
          onBlur={() => {
            // 空行失焦自动删除（文本以已实时提交的 store 值为准）
            if (task.text.trim() === '') mutate((root) => removeTask(root, task.id))
          }}
        />
        <span className="tp-check-actions">
          <span
            className="tp-drag-handle"
            draggable
            title="拖拽排序"
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', task.id)
              e.dataTransfer.effectAllowed = 'move'
              props.onDragStartTask(task.id)
            }}
            onDragEnd={() => props.onDragEndTask()}
          >
            <GripIcon />
          </span>
          <button
            type="button"
            className="tp-check-btn"
            data-danger
            title="删除（空行可直接按 Backspace）"
            onClick={() => props.onRequestDelete(task)}
          >
            <TrashIcon />
          </button>
        </span>
      </div>
      {task.children.length > 0 ? (
        <div className="tp-check-children">
          {task.children.map((child, index) => (
            <TaskRow
              key={child.id}
              {...props}
              task={child}
              prevId={index > 0 ? task.children[index - 1].id : null}
              parentId={task.id}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function Checklist({ list, mutate, placeholder }: ChecklistProps): React.JSX.Element {
  const [draft, setDraft] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const [drop, setDrop] = useState<{ id: string; placement: DropPlacement } | null>(null)
  const [confirm, setConfirm] = useState<Task | null>(null)
  const topRef = useRef<HTMLInputElement | null>(null)

  /** 删除：无子任务直接删；有子任务弹确认。 */
  const requestDelete = (task: Task) => {
    if (task.children.length === 0) {
      mutate((root) => removeTask(root, task.id))
      return
    }
    setConfirm(task)
  }

  const addFromTop = () => {
    const text = draft.trim()
    if (text === '') return
    const box: { value: Task | null } = { value: null }
    mutate((root) => {
      box.value = addTask(root, text)
    })
    setDraft('')
    if (box.value) focusTaskInput(box.value.id)
  }

  /** 粘贴 markdown checklist 文本时批量导入为任务。 */
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text/plain')
    if (!/^\s*[-*+]\s/.test(text)) return
    const tasks = parseChecklistMarkdown(text)
    if (tasks.length === 0) return
    e.preventDefault()
    const box: { value: string | null } = { value: null }
    mutate((root) => {
      for (const task of tasks) {
        root.push(task)
        box.value ??= task.id
      }
    })
    if (box.value) focusTaskInput(box.value)
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>, id: string) => {
    if (!dragId) return
    e.preventDefault()
    e.stopPropagation() // 只让最内层行处理，避免祖先行抢落点
    e.dataTransfer.dropEffect = 'move'
    const rect = e.currentTarget.getBoundingClientRect()
    const placement: DropPlacement = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
    setDrop((current) => (current?.id === id && current.placement === placement ? current : { id, placement }))
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>, id: string) => {
    if (!dragId) return
    e.preventDefault()
    e.stopPropagation()
    const rect = e.currentTarget.getBoundingClientRect()
    const placement: DropPlacement = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
    mutate((root) => moveTask(root, dragId, id, placement))
    setDragId(null)
    setDrop(null)
  }

  const rowProps = {
    mutate,
    onFocusTop: () => topRef.current?.focus(),
    dragId,
    dropPlacementOf: (id: string) => (drop?.id === id ? drop.placement : null),
    onDragStartTask: (id: string) => setDragId(id),
    onDragEndTask: () => {
      setDragId(null)
      setDrop(null)
    },
    onDragOverRow: handleDragOver,
    onDropRow: handleDrop,
    onRequestDelete: requestDelete,
  }

  return (
    <div>
      <div className="tp-check-add">
        <input
          ref={topRef}
          className="tp-check-input"
          value={draft}
          placeholder={placeholder ?? '输入任务，回车添加…'}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              addFromTop()
            }
            if (e.key === 'Escape') {
              e.stopPropagation()
              topRef.current?.blur()
            }
          }}
          onPaste={onPaste}
        />
      </div>
      {list.length === 0 ? (
        <div className="tp-check-empty">还没有任务，从上方输入框添加（支持粘贴 markdown 清单）</div>
      ) : (
        <div className="tp-check-list">
          {list.map((task, index) => (
            <TaskRow
              key={task.id}
              {...rowProps}
              task={task}
              prevId={index > 0 ? list[index - 1].id : null}
              parentId={null}
            />
          ))}
        </div>
      )}
      {confirm ? (
        <ConfirmDialog
          title="删除任务"
          message={`将删除「${confirm.text.trim() || '（空任务）'}」及其 ${taskStats(confirm.children).total} 个子任务。`}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            mutate((root) => removeTask(root, confirm.id))
            setConfirm(null)
          }}
        />
      ) : null}
    </div>
  )
}
