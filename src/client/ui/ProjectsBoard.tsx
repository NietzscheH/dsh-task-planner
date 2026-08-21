/**
 * 项目板块：每个项目一张独立卡片，卡片宽度与日/周任务板块一致
 * （由父级通过 --tp-narrow 提供），自动换行排布；末尾是新建项目卡。
 */
import { useState, type KeyboardEvent } from 'react'
import { newId, taskStats, type Project, type Task } from '../../data'
import { PlusIcon, TrashIcon } from '../icons'
import { dataStore, mutateData } from '../store'
import { Checklist } from './Checklist'

function ProjectCard({ project }: { project: Project }): React.JSX.Element {
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState(project.name)
  const [confirmDelete, setConfirmDelete] = useState(false)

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
      setDraft(project.name)
      setRenaming(false)
    }
  }

  const deleteProject = () => {
    if (!confirmDelete) {
      setConfirmDelete(true)
      return
    }
    mutateData((d) => {
      d.projects = d.projects.filter((p) => p.id !== project.id)
    })
  }

  const stats = taskStats(project.tasks)

  return (
    <div className="tp-proj-card" data-project-id={project.id}>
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
        <button
          type="button"
          className="tp-check-btn"
          data-danger
          title={confirmDelete ? '再点一次确认删除' : '删除项目'}
          onClick={deleteProject}
        >
          <TrashIcon />
        </button>
      </div>
      <Checklist list={project.tasks} mutate={mutate} placeholder={`添加「${project.name}」的任务…`} />
    </div>
  )
}

export function ProjectsBoard(): React.JSX.Element {
  const data = dataStore.getSnapshot().data
  const [newName, setNewName] = useState('')

  const addProject = () => {
    const name = newName.trim()
    if (name === '') return
    mutateData((d) => {
      d.projects.push({ id: newId(), name, tasks: [] })
    })
    setNewName('')
  }

  return (
    <div>
      <div className="tp-section-title">项目</div>
      <div className="tp-proj-grid">
        {data.projects.map((project) => (
          <ProjectCard key={project.id} project={project} />
        ))}
        <div className="tp-proj-card tp-proj-new">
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
                if (e.key === 'Enter') addProject()
              }}
            />
            <button type="button" className="tp-btn" data-primary title="新建项目" onClick={addProject}>
              <PlusIcon />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
