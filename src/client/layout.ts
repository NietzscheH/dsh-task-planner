/**
 * 布局小工具：定位 shell 的侧边栏列并读取其宽度。
 *
 * 新版 DSH 的框架结构变化：
 * - 宽视口：框架首个子元素是侧边栏列（class 含 "sidebarCol"）；
 * - 窄视口（<768）：进入「抽屉模式」，框架首个子元素变成遮罩层
 *   （data-sidebar-mask），侧边栏是覆盖层——此时面板应占满主区域。
 * 因此用 class 特征定位侧边栏列，抽屉模式返回 null（宽度回退 0）。
 */

function frameOf(): HTMLElement | null {
  const overlay = document.querySelector('[data-shell-overlay]')
  const frame = overlay?.parentElement
  return frame instanceof HTMLElement ? frame : null
}

/** 抽屉模式（窄视口）：侧边栏是覆盖层，不占主区域宽度。 */
export function isDrawerMode(): boolean {
  const frame = frameOf()
  return frame !== null && frame.querySelector('[data-sidebar-mask]') !== null
}

/** 侧边栏列元素；抽屉模式下返回 null。 */
export function sidebarColumn(): HTMLElement | null {
  const frame = frameOf()
  if (frame === null || isDrawerMode()) return null
  const col = frame.querySelector<HTMLElement>('[class*="sidebarCol"]')
  return col
}

/** 侧边栏列的当前宽度；取不到或抽屉模式返回 0（面板占满主区域）。 */
export function sidebarWidth(): number {
  const col = sidebarColumn()
  if (col === null) return 0
  const width = Math.round(col.getBoundingClientRect().width)
  return width > 0 ? width : 0
}

/** 面板左缘：侧边栏宽度（收藏式宽度为 0 时面板占满）。 */
export function panelLeft(): number {
  return sidebarWidth()
}
