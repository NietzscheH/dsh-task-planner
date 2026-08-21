/**
 * 布局小工具：读取 shell 侧边栏列的当前宽度。
 * 结构不符时返回 0（回退为全屏定位）。
 */
export function sidebarWidth(): number {
  if (typeof document === 'undefined') return 0
  const overlay = document.querySelector('[data-shell-overlay]')
  const frame = overlay?.parentElement
  const sidebarCol = frame?.firstElementChild
  if (!(sidebarCol instanceof HTMLElement)) return 0
  return Math.round(sidebarCol.getBoundingClientRect().width)
}
