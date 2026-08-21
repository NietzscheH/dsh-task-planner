/**
 * 通用 checklist 编辑器（markdown 式块编辑）：
 * - 每行是常驻无边框输入框（实时提交，IME 安全）；
 * - Enter：提交并新建下一个同级空行（连续录入）；
 * - Tab / Shift+Tab：整行缩进 / 反向缩进（光标保持）；
 * - 空行 Backspace：删除并聚焦上一行；空行失焦自动删除；
 * - 顶部输入框支持粘贴 markdown checklist 文本批量导入。
 */
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import {
  addSubtask, addTask, indentTask, insertAfter, outdentTask, parseChecklistMarkdown,
  removeTask, renameTask, toggleTask, type Task,
} from '../../data'
import { CheckIcon, IndentIcon, SubIcon, TrashIcon } from '../icons'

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

interface TaskRowProps {
  task: Task
  /** 是否有上一个同级任务（决定能否缩进）。 */
  indentable: boolean
  /** 上一个同级任务的 id（Backspace 聚焦目标）。 */
  prevId: string | null
  /** 父任务的 id（无上一同级时 Backspace 聚焦目标）。 */
  parentId: string | null
  mutate: ChecklistProps['mutate']
  /** 聚焦顶部输入框（列表已空时使用）。 */
  onFocusTop: () => void
}

function TaskRow({ task, indentable, prevId, parentId, mutate, onFocusTop }: TaskRowProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement | null>(null)

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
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
    <div className="tp-check-item" data-done={task.done || undefined}>
      <div className="tp-check-row">
        <button
          type="button"
          className="tp-check-box"
          data-done={task.done || undefined}
          aria-label={task.done ? '标记未完成' : '标记完成'}
          onClick={() => mutate((root) => toggleTask(root, task.id))}
        >
          {task.done ? <CheckIcon /> : null}
        </button>
        <input
          ref={inputRef}
          className="tp-check-text-input"
          data-task-input={task.id}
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
          <button
            type="button"
            className="tp-check-btn"
            title="缩进为上一项的子任务（Tab）"
            disabled={!indentable}
            style={indentable ? undefined : { visibility: 'hidden' }}
            onClick={() => {
              mutate((root) => indentTask(root, task.id))
              focusTaskInput(task.id)
            }}
          >
            <IndentIcon />
          </button>
          <button
            type="button"
            className="tp-check-btn"
            title="添加子任务"
            onClick={() => {
              const box: { value: Task | null } = { value: null }
              mutate((root) => {
                box.value = addSubtask(root, task.id, '')
              })
              if (box.value) focusTaskInput(box.value.id)
            }}
          >
            <SubIcon />
          </button>
          <button
            type="button"
            className="tp-check-btn"
            data-danger
            title="删除"
            onClick={() => mutate((root) => removeTask(root, task.id))}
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
              task={child}
              indentable={index > 0}
              prevId={index > 0 ? task.children[index - 1].id : null}
              parentId={task.id}
              mutate={mutate}
              onFocusTop={onFocusTop}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function Checklist({ list, mutate, placeholder }: ChecklistProps): React.JSX.Element {
  const [draft, setDraft] = useState('')
  const topRef = useRef<HTMLInputElement | null>(null)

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
            if (e.key === 'Enter') {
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
        <button type="button" className="tp-btn" data-primary onClick={addFromTop}>
          添加
        </button>
      </div>
      {list.length === 0 ? (
        <div className="tp-check-empty">还没有任务，从上方输入框添加（支持粘贴 markdown 清单）</div>
      ) : (
        <div className="tp-check-list">
          {list.map((task, index) => (
            <TaskRow
              key={task.id}
              task={task}
              indentable={index > 0}
              prevId={index > 0 ? list[index - 1].id : null}
              parentId={null}
              mutate={mutate}
              onFocusTop={() => topRef.current?.focus()}
            />
          ))}
        </div>
      )}
    </div>
  )
}
