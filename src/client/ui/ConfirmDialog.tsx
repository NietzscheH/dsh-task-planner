/**
 * 删除确认弹窗：Portal 到 body，覆盖主区域（左侧让出侧边栏），
 * Esc 在捕获阶段拦截（先于面板的 Esc 关闭监听，只取消弹窗）。
 */
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { sidebarWidth } from '../layout'

export interface ConfirmDialogProps {
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title, message, confirmLabel = '删除', onConfirm, onCancel,
}: ConfirmDialogProps): React.JSX.Element {
  const [left, setLeft] = useState(sidebarWidth())

  useEffect(() => {
    const update = () => setLeft(sidebarWidth())
    update()
    const overlay = document.querySelector('[data-shell-overlay]')
    const sidebarCol = overlay?.parentElement?.firstElementChild
    const observer = sidebarCol instanceof HTMLElement ? new ResizeObserver(update) : null
    if (observer && sidebarCol instanceof HTMLElement) observer.observe(sidebarCol)
    window.addEventListener('resize', update)
    // 捕获阶段拦截 Esc：只取消弹窗，不冒泡到面板的 Esc 关闭监听。
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCancel()
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', update)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [onCancel])

  return createPortal(
    <div
      className="tp-confirm-backdrop"
      style={{ left }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="tp-confirm-box" role="alertdialog" aria-label={title}>
        <div className="tp-confirm-title">{title}</div>
        <div className="tp-confirm-message">{message}</div>
        <div className="tp-confirm-actions">
          <button type="button" className="tp-btn" onClick={onCancel}>取消</button>
          <button type="button" className="tp-btn" data-danger onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
