import { Icon } from './icons'
import { communityColor } from './communityColor'
import { remainingLabel, shortTitle, urgency } from './schedule'

const layouts = [['list', '一覧表示'], ['grid', 'グリッド表示']]

export function TaskViewMenu({ layout, onChange }) {
  return <div className="layout-switch" role="group" aria-label="表示形式">
    {layouts.map(([key, label]) => <button key={key} className="icon-button" aria-label={label} aria-pressed={layout === key} onClick={() => onChange(key)}>
      <Icon name={key}/>
    </button>)}
  </div>
}

export function TaskCards({ tasks, layout, now, editingOrder, move, onTask, emptyAction, completed }) {
  if (!tasks.length) return <section className="empty-state">
    <p>{completed ? '完了したタスクはありません。' : '気になっていることを、まず1つ登録しましょう。'}</p>
    {!completed && <button className="primary" onClick={emptyAction}>最初のタスクを登録</button>}
  </section>
  function renderTask(task, index) {
      const color = communityColor(task.community)
      return <div className={'rank-row' + (index === 0 && !completed ? ' priority-first' : '')} key={task.id}>
        <div className={`rank-card urgency-${urgency(task.due_at, now)} ${task.is_completed ? 'event-done' : ''}`}
          style={color ? { '--task-community-color': color } : undefined}>
          <button className="rank-main" onClick={() => onTask(task)} aria-label={task.title}>
            {index === 0 && !completed && <span className="priority-heading"><span className="priority-label">今やるべきこと</span><span>{task.community?.name || '個人'}</span></span>}
            <strong>{index === 0 && !completed ? task.title : shortTitle(task.title)}</strong>
            {index === 0 && !completed && <span className="priority-risk"><b>やらなかったときのリスク</b><span>{!task.due_at ? '締切は設定されていません。' : Date.parse(task.due_at) <= now ? '締切を過ぎています。' : remainingLabel(task.due_at, now) + 'で締切を迎えます。'}</span></span>}
            <span className="rank-meta">
              <span className={task.due_at && Date.parse(task.due_at) - now <= 86400000 ? 'deadline-near' : ''}><small className="metric-label">締切</small><span>{remainingLabel(task.due_at, now)}</span></span>
              <span><small className="metric-label">所要時間</small><span>{task.estimated_minutes ? task.estimated_minutes + '分' : '時間未設定'}</span></span>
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
  }
  const hasFeatured = !completed
  return <div className="task-overview">
    {hasFeatured && <div className="featured-task">{renderTask(tasks[0], 0)}</div>}
    {tasks.length > (hasFeatured ? 1 : 0) && <>
      <h2 className="other-tasks-heading">{completed ? '完了したタスク' : 'その他のタスク'}</h2>
      <div className={layout === 'grid' ? 'ranked-list ranked-grid' : 'ranked-list'}>
        {tasks.map((task, index) => hasFeatured && index === 0 ? null : renderTask(task, index))}
      </div>
    </>}
  </div>
}
