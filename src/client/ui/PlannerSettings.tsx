/**
 * 插件设置页：注册在 DSH 设置视图的 settings.section 槽位。
 * 设置存于插件自己的数据文件（data.settings），开关直接落盘。
 * 分组：顺延（顺延时复制 / 自动顺延 / 未来顺延）+ 月历（仅显示当日待办）。
 */
import type { PlannerSettings } from '../../data'
import { updateSettings, useDataState } from '../store'

interface ToggleRowProps {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}

function ToggleRow({ label, description, checked, onChange }: ToggleRowProps): React.JSX.Element {
  return (
    <label className="tp-setting-row">
      <span className="tp-setting-text">
        <span className="tp-setting-label">{label}</span>
        <span className="tp-setting-desc">{description}</span>
      </span>
      <input
        type="checkbox"
        className="tp-setting-switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  )
}

export function PlannerSettingsSection(): React.JSX.Element {
  const data = useDataState().data
  const settings: PlannerSettings = data.settings

  const set = (patch: Partial<PlannerSettings>) => updateSettings(patch)

  return (
    <div className="tp-settings">
      <div className="tp-settings-group">
        <div className="tp-settings-group-title">顺延</div>
        <ToggleRow
          label="顺延时复制"
          description="顺延任务时保留原日期/原周的任务（默认是移走）。"
          checked={settings.rollCopy}
          onChange={(v) => set({ rollCopy: v })}
        />
        <ToggleRow
          label="自动顺延"
          description="每天首次打开时，把上一日/上一周未完成的任务自动顺延到今天/本周。"
          checked={settings.autoRoll}
          onChange={(v) => set({ autoRoll: v })}
        />
        <ToggleRow
          label="未来顺延"
          description="允许把未来日期（如明天）的任务顺延到今天/本周。"
          checked={settings.rollFuture}
          onChange={(v) => set({ rollFuture: v })}
        />
      </div>
      <div className="tp-settings-group">
        <div className="tp-settings-group-title">月历</div>
        <ToggleRow
          label="仅显示当日待办"
          description="开启后，非当日的日期即使有未完成任务，也不在月历上显示待办圆点。"
          checked={settings.pendingTodayOnly}
          onChange={(v) => set({ pendingTodayOnly: v })}
        />
      </div>
      <div className="tp-settings-note">
        设置随任务数据一起保存在本插件的存储文件中，修改即时生效。
      </div>
    </div>
  )
}
