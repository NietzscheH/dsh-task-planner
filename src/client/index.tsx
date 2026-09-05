/**
 * dsh-task-planner，浏览器半边。
 * 注册两处 UI：
 * - sidebar.footer.action：侧边栏底部的常驻开关按钮；
 * - shell.overlay：全屏浮层面板。
 * 两个槽位都由别家声明（sidebar / layout），因此全部走 slots.inject 的
 * 延迟注册模式，避免 bundle 加载顺序竞争。
 *
 * 数据在 apply 时拉取一次（GET /api/taskplanner/state），此后所有变更
 * 乐观写本地 store 并防抖 PUT 回 host；页面关闭前若有未落盘变更，
 * 用 keepalive fetch 兜底保存。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
// 空类型导入：把 sidebar / layout / settings 包的 SlotMap 声明合并进作用域，
// 使 'sidebar.footer.action'、'shell.overlay' 与 'settings.section' 成为合法槽位键。
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings-general/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { dataStore, loadData, runAutoRoll } from './store'
import { installStyles } from './styles'
import { TaskPlannerPanel } from './ui/Panel'
import { PlannerSettingsSection } from './ui/PlannerSettings'
import { SidebarCalendar } from './ui/SidebarCalendar'

export const name = 'dsh-task-planner'
export const inject = ['slots']

export function apply(ctx: Context): void {
  const slots = ctx.get('slots') as SlotRegistry

  ctx.effect(() => installStyles(), 'dsh-task-planner: stylesheet')

  ctx.effect(() => {
    const onBeforeUnload = () => {
      const snapshot = dataStore.getSnapshot()
      if (snapshot.status === 'ready' && snapshot.dirty) {
        void fetch('/api/taskplanner/state', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(snapshot.data),
          keepalive: true,
        })
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, 'dsh-task-planner: unload flush')

  slots.inject('sidebar.footer.action', () =>
    slots.register(
      {
        name: 'sidebar.footer.action',
        id: 'task-planner-toggle',
        order: 60,
      },
      SidebarCalendar,
    ),
  )

  slots.inject('shell.overlay', () =>
    slots.register(
      {
        name: 'shell.overlay',
        id: 'task-planner-panel',
        order: 60,
      },
      TaskPlannerPanel,
    ),
  )

  // 设置页：注册「日程与任务」段
  slots.inject('settings.section', () =>
    slots.register(
      {
        name: 'settings.section',
        id: 'task-planner',
        order: 10,
        label: '日程与任务',
      },
      PlannerSettingsSection,
    ),
  )

  // 跨零点自动顺延：每分钟检查一次日期变化（页面长时间开着不刷新也能触发）
  ctx.effect(() => {
    const timer = setInterval(() => {
      runAutoRoll()
    }, 60_000)
    return () => clearInterval(timer)
  }, 'dsh-task-planner: auto-roll ticker')

  void loadData()
}
