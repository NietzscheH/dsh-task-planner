/**
 * 项目板块：每个项目一张独立卡片，卡片宽度与日/周任务板块一致
 * （由父级通过 --tp-narrow 提供），自动换行排布；末尾是新建项目卡。
 * 卡片头部手柄支持拖拽排序；「更多」⋮ 菜单收纳归档/颜色/删除；
 * 颜色选择后卡片背景淡染（color-mix 12%）。归档项目从标题栏
 * 「已归档」按钮弹出浮窗一键恢复。
 */
import { useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { filterUnfinishedTree, moveProject, newId, TAG_COLORS, taskStats, type Project, type Task } from '../../data'
import { ArchiveIcon, GripIcon, MoreIcon, TrashIcon } from '../icons'
import { dataStore, mutateData } from '../store'
import { Checklist, type DropPlacement } from './Checklist'
import { ConfirmDialog } from './ConfirmDialog'

interface ProjectCardProps {
  project: Project
  dragId: string | null
  dropPlacement: DropPlacement | null
  onDragStartProject: (id: string) => void
  onDragEndProject: () => void
  onDragOverCard: (e: DragEvent<HTMLDivElement>, id: string) => void
  onDropCard: (e: DragEvent<HTMLDivElement>, id: string) => void
}

function ProjectCard(props: ProjectCardProps): React.JSX.Element {
  const { project } = props
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState(project.name)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)

  const mutate = (fn: (root: Task[]) => void) => {
    mutateData((d) => {
      const current = d.projects.find((p) => p.id === project.id)
      if (current) fn(current.tasks)
    })
  }

  const commitRename = () => {
    const name = draft.trim()
    setRenaming(false)
    if (name === '') return
    mutateData((d) => {
      const p = d.projects.find((x) => x.id === project.id)
      if (p) p.name = name
    })
  }

  const onRenameKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitRename()
    if (e.key === 'Escape') {
      e.stopPropagation()
      setDraft(project.name)
      setRenaming(false)
    }
  }

  const deleteProject = () => {
    mutateData((d) => {
      d.projects = d.projects.filter((p) => p.id !== project.id)
    })
    setConfirmDelete(false)
    setMenuOpen(false)
  }

  const archiveProject = () => {
    mutateData((d) => {
      const p = d.projects.find((x) => x.id === project.id)
      if (p) p.archived = true
    })
    setMenuOpen(false)
  }

  const setColor = (color: string) => {
    mutateData((d) => {
      const p = d.projects.find((x) => x.id === project.id)
      if (p) p.color = p.color === color ? '' : color
    })
    setMenuOpen(false)
    setPaletteOpen(false)
  }

  const stats = taskStats(project.tasks)

  return (
    <div
      className="tp-proj-card"
      data-project-id={project.id}
      data-proj-card={project.id}
      data-drop={props.dropPlacement ?? undefined}
      style={project.color ? { background: `color-mix(in srgb, ${project.color} 12%, transparent)` } : undefined}
      onDragOver={(e) => props.onDragOverCard(e, project.id)}
      onDrop={(e) => props.onDropCard(e, project.id)}
    >
      <div className="tp-proj-head">
        {renaming ? (
          <input
            className="tp-check-edit"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onRenameKey}
            onBlur={commitRename}
          />
        ) : (
          <span
            className="tp-proj-title"
            title="双击重命名"
            onDoubleClick={() => {
              setDraft(project.name)
              setRenaming(true)
            }}
          >
            {project.name}
          </span>
        )}
        <span className="tp-proj-count">{stats.done}/{stats.total}</span>
        <span className="tp-proj-actions">
          <span
            className="tp-drag-handle"
            draggable
            title="拖拽排序"
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', project.id)
              e.dataTransfer.effectAllowed = 'move'
              props.onDragStartProject(project.id)
            }}
            onDragEnd={() => props.onDragEndProject()}
          >
            <GripIcon />
          </span>
          <div className="tp-proj-menu-wrap">
            <button
              type="button"
              className="tp-check-btn tp-proj-more"
              data-open={menuOpen || undefined}
              title="更多"
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpen((open) => !open)
                setPaletteOpen(false)
              }}
            >
              <MoreIcon />
            </button>
            {menuOpen ? (
              <>
                <div
                  className="tp-menu-backdrop"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="tp-proj-menu" role="menu">
                  <button
                    type="button"
                    className="tp-menu-item"
                    onClick={archiveProject}
                  >
                    <ArchiveIcon /> 归档
                  </button>
                  <div className="tp-menu-item tp-menu-color">
                    <button
                      type="button"
                      className="tp-menu-item-btn"
                      data-open={paletteOpen || undefined}
                      onClick={() => setPaletteOpen((open) => !open)}
                    >
                      <span className="tp-color-dot" style={{ background: project.color || 'transparent' }} />
                      颜色
                    </button>
                    {paletteOpen ? (
                      <div className="tp-menu-palette">
                        {TAG_COLORS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            className="tp-tagedit-swatch"
                            data-active={project.color === color || undefined}
                            style={{ background: color }}
                            title={color}
                            onClick={() => setColor(color)}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="tp-menu-item"
                    data-active={project.hideDone || undefined}
                    onClick={() => {
                      mutateData((d) => {
                        const p = d.projects.find((x) => x.id === project.id)
                        if (p) p.hideDone = !p.hideDone
                      })
                      setMenuOpen(false)
                    }}
                  >
                    <span className="tp-menu-item-mark">{project.hideDone ? '✓' : ''}</span> 隐藏已完成任务
                  </button>
                  <button
                    type="button"
                    className="tp-menu-item"
                    data-danger
                    onClick={() => setConfirmDelete(true)}
                  >
                    <TrashIcon /> 删除
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </span>
      </div>
      <Checklist
        list={project.hideDone ? filterUnfinishedTree(project.tasks) : project.tasks}
        mutate={mutate}
        placeholder={`添加「${project.name}」的任务…`}
      />
      {confirmDelete ? (
        <ConfirmDialog
          title="删除项目"
          message={`将删除项目「${project.name}」及其全部 ${stats.total} 个任务。`}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={deleteProject}
        />
      ) : null}
    </div>
  )
}

/** 瀑布流列间距。 */
const GAP = 16
/** 「新建项目」卡片在分配流里的伪 id。 */
const NEW_CARD = '__new__'

export function ProjectsBoard(): React.JSX.Element {
  const data = dataStore.getSnapshot().data
  const [newName, setNewName] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const [drop, setDrop] = useState<{ id: string; placement: DropPlacement } | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(false)

  const activeProjects = data.projects.filter((p) => !p.archived)
  const archivedProjects = data.projects.filter((p) => p.archived)
  const [cols, setCols] = useState<string[][]>([])

  const addProject = () => {
    const name = newName.trim()
    if (name === '') return
    mutateData((d) => {
      d.projects.push({ id: newId(), name, tasks: [], archived: false, color: '', hideDone: false })
    })
    setNewName('')
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>, id: string) => {
    if (!dragId) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const rect = e.currentTarget.getBoundingClientRect()
    const placement: DropPlacement = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
    setDrop((current) => (current?.id === id && current.placement === placement ? current : { id, placement }))
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>, id: string) => {
    if (!dragId) return
    e.preventDefault()
    const rect = e.currentTarget.getBoundingClientRect()
    const placement: DropPlacement = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
    mutateData((d) => {
      moveProject(d.projects, dragId, id, placement)
    })
    setDragId(null)
    setDrop(null)
  }

  const restoreProject = (id: string) => {
    mutateData((d) => {
      const p = d.projects.find((x) => x.id === id)
      if (p) p.archived = false
    })
  }

  // ---- 瀑布流：分列容器 + 最短列分配（Google Keep 式） ----
  const rootRef = useRef<HTMLDivElement | null>(null)
  const heightsRef = useRef(new Map<string, number>())
  const settledRef = useRef('')
  const [colCount, setColCount] = useState(1)
  const [settle, setSettle] = useState(0)
  const orderedIds = [...activeProjects.map((p) => p.id), NEW_CARD]
  const layoutKey = `${orderedIds.join('|')}#${colCount}`

  // 列数：容器宽度 / 卡片宽度（--tp-narrow）
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return undefined
    const update = () => {
      const width = el.clientWidth
      const raw = getComputedStyle(el).getPropertyValue('--tp-narrow').trim()
      const cardWidth = Number.parseFloat(raw) || 280
      setColCount(Math.max(1, Math.floor((width + GAP) / (cardWidth + GAP))))
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // 分配：按顺序放进当前最矮的列（同高取最左）→ 首行先填满，之后进最矮列。
  // 只在「项目集合/顺序/列数」变化时重算；内容变化不重排（稳定不跳动）。
  useLayoutEffect(() => {
    const heights = new Array<number>(colCount).fill(0)
    const cols: string[][] = Array.from({ length: colCount }, () => [])
    for (const id of orderedIds) {
      let best = 0
      for (let i = 1; i < colCount; i++) {
        if (heights[i] < heights[best] - 0.5) best = i
      }
      cols[best].push(id)
      heights[best] += (heightsRef.current.get(id) ?? 160) + GAP
    }
    setCols(cols)
  }, [layoutKey, settle]) // eslint-disable-line react-hooks/exhaustive-deps

  // 渲染后测量卡片高度；每个布局键首次测量完成后按真实高度再平衡一次
  useLayoutEffect(() => {
    const el = rootRef.current
    if (!el) return
    for (const node of el.querySelectorAll<HTMLElement>('[data-proj-card]')) {
      const id = node.dataset.projCard
      if (id) heightsRef.current.set(id, node.getBoundingClientRect().height)
    }
    if (settledRef.current !== layoutKey) {
      settledRef.current = layoutKey
      setSettle((n) => n + 1)
    }
  })

  return (
    <div>
      <div className="tp-section-row">
        <div className="tp-section-title">项目</div>
        <div className="tp-archive-wrap">
          <button
            type="button"
            className="tp-btn tp-archive-btn"
            data-open={archiveOpen || undefined}
            title="查看已归档项目"
            onClick={() => setArchiveOpen((open) => !open)}
          >
            <ArchiveIcon /> 已归档{archivedProjects.length > 0 ? ` (${archivedProjects.length})` : ''}
          </button>
          {archiveOpen ? (
            <>
              <div
                className="tp-archive-backdrop"
                onClick={() => setArchiveOpen(false)}
              />
              <div className="tp-archive-pop">
                <div className="tp-archive-pop-title">已归档项目（点击标题恢复）</div>
                {archivedProjects.length === 0 ? (
                  <div className="tp-archive-pop-empty">暂无归档项目</div>
                ) : (
                  archivedProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="tp-archive-item"
                      data-archived-id={p.id}
                      title={`恢复「${p.name}」`}
                      onClick={() => restoreProject(p.id)}
                    >
                      <span
                        className="tp-archive-color-dot"
                        style={p.color ? { background: p.color } : undefined}
                      />
                      <span className="tp-archive-item-name">{p.name}</span>
                      <span className="tp-proj-count">{taskStats(p.tasks).total} 任务</span>
                    </button>
                  ))
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
      <div className="tp-proj-grid" ref={rootRef}>
        {cols.map((colIds, columnIndex) => (
          <div className="tp-proj-col" key={columnIndex}>
            {colIds.map((id) => {
              if (id === NEW_CARD) {
                return (
                  <div className="tp-proj-card tp-proj-new" key={NEW_CARD} data-proj-card={NEW_CARD}>
                    <div className="tp-proj-head">
                      <span className="tp-proj-title">新建项目</span>
                    </div>
                    <div className="tp-check-add" style={{ marginBottom: 0 }}>
                      <input
                        className="tp-check-input tp-proj-new-input"
                        value={newName}
                        placeholder="项目名称…"
                        onChange={(e) => setNewName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.nativeEvent.isComposing) addProject()
                        }}
                      />
                    </div>
                  </div>
                )
              }
              const project = activeProjects.find((p) => p.id === id)
              if (!project) return null
              return (
                <ProjectCard
                  key={id}
                  project={project}
                  dragId={dragId}
                  dropPlacement={drop?.id === project.id ? drop.placement : null}
                  onDragStartProject={(pid) => setDragId(pid)}
                  onDragEndProject={() => {
                    setDragId(null)
                    setDrop(null)
                  }}
                  onDragOverCard={handleDragOver}
                  onDropCard={handleDrop}
                />
              )
            })}
          </div>
        ))}
      </div>
      {activeProjects.length === 0 ? (
        <div className="tp-check-empty">还没有项目，从上方新建一个吧</div>
      ) : null}
    </div>
  )
}
