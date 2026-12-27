import { useEffect, useRef } from 'react'
import { Icon } from './icons'
import { communityColor } from './communityColor'
import { remainingLabel, shortTitle, urgency } from './schedule'

const layouts = [['list', '一覧表示'], ['grid', 'グリッド表示']]

export function TaskViewMenu({ layout, onChange }) {
  const menu = useRef(null)
  const summary = useRef(null)
  useEffect(() => {
    const dismiss = event => {
      if (menu.current?.open && !menu.current.contains(event.target)) menu.current.open = false
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [])
  function close() {
    menu.current.open = false
    summary.current.focus()
  }
  return <details ref={menu} className="task-view-menu" onKeyDown={event => {
    if (event.key === 'Escape' && menu.current.open) {
      event.preventDefault()
      close()
    }
  }} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
  }}>
    <summary ref={summary} className="icon-button" aria-label={'表示形式を変更（現在：' + layouts.find(([key]) => key === layout)[1] + '）'}>
      <Icon name={layout}/>
    </summary>
    <div className="task-view-options" role="group" aria-label="表示形式">
      {layouts.map(([key, label]) => <button key={key} aria-pressed={layout === key} onClick={() => { onChange(key); close() }}>
        <Icon name={key} size={18}/><span>{label}</span>{key === layout && <Icon name="check" size={17}/>}
      </button>)}
    </div>
  </details>
}

export function TaskCards({ tasks, layout, now, editingOrder, move, onTask, emptyAction, completed }) {
  return <div className={layout === 'grid' ? 'ranked-list ranked-grid' : 'ranked-list'}>
    {!tasks.length && <section className="empty-state">
      <p>{completed ? '完了したタスクはありません。' : '気になっていることを、まず1つ登録しましょう。'}</p>
      {!completed && <button className="primary" onClick={emptyAction}>最初のタスクを登録</button>}
    </section>}
    {tasks.map((task, index) => {
      const color = communityColor(task.community)
      return <div className={'rank-row' + (index === 0 && !completed ? ' priority-first' : '')} key={task.id}>
        <span className="rank-number" aria-label={'順位 ' + (index + 1)}>{index + 1}</span>
        <div className={`rank-card urgency-${urgency(task.due_at, now)} ${task.is_completed ? 'event-done' : ''}`}
          style={color ? { '--task-community-color': color } : undefined}>
          <button className="rank-main" onClick={() => onTask(task)} aria-label={task.title}>
            {index === 0 && !completed && <span className="priority-label">今やるべきこと</span>}
            {layout === 'grid' && <span className="rank-community">{task.community?.name || '個人'}</span>}
            <strong>{shortTitle(task.title)}</strong>
            {index === 0 && !completed && <span className="priority-risk"><b>やらなかった場合のリスク</b><span>{task.due_at ? (Date.parse(task.due_at) <= now ? '締切を過ぎています。対応が遅れる可能性があります。' : '締切までに作業を終えられない可能性があります。') : '対応を後回しにすると、作業が積み残る可能性があります。'}</span></span>}
            <span className="rank-meta">
              <span><Icon name="calendar" size={15}/>{remainingLabel(task.due_at, now)}</span>
              <span><Icon name="clock" size={15}/>{task.estimated_minutes ? task.estimated_minutes + '分' : '時間未設定'}</span>
              {!task.is_completed && typeof task.scheduled_for_user === 'boolean' && <span className="rank-schedule">
                <Icon name={task.scheduled_for_user ? 'check' : 'calendar'} size={14}/>{task.scheduled_for_user ? '予定済み' : '未配置'}
              </span>}
            </span>
          </button>
          {layout === 'list' && editingOrder && <div className="rank-controls">
            <button aria-label={task.title + 'を上へ'} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
            <button aria-label={task.title + 'を下へ'} disabled={index === tasks.length - 1} onClick={() => move(index, 1)}>↓</button>
          </div>}
        </div>
      </div>
    })}
  </div>
}
