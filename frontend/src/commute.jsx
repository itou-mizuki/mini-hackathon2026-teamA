import { useEffect, useState } from 'react'
import { Icon } from './icons'
import { request } from './api'
import { clockAt, commute, dateHeading, duration, layoutDay, minutesAt, nowInJapan, remainingLabel, shortTitle, urgency } from './schedule'

export function useSchedule(path, revision) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    let active = true
    request(path).then(({ data }) => {
      if (active) setResult({ path, revision, data })
    }).catch(error => {
      if (active) setResult({ path, revision, error: error.message })
    })
    return () => { active = false }
  }, [path, revision])
  return result?.path === path && result.revision === revision ? result : {}
}

export function EventTime({ event }) {
  return <span>{event.start_time}–{event.end_time}（{duration(event)}分）</span>
}

export function Today({ date, tasks, now, schedule, onCalendar, onEvent, add }) {
  const { data, error } = schedule
  const { entries, start, end, lanes } = layoutDay(data?.events || [])
  const travelEntries = entries.filter(({ event }) => commute(event))
  const ticks = Array.from({ length: (end - start) / 30 + 1 }, (_, i) => start + i * 30)
  const scale = 4.4
  return <>
    <header className="screen-heading"><h1>{dateHeading(date)}</h1><button className="icon-button" aria-label="カレンダーを開く" onClick={onCalendar}><Icon name="calendar"/></button></header>
    {error && <p role="alert" className="error">{error}</p>}
    {!data && !error && <p role="status">予定を読み込み中…</p>}
    {data && !entries.length && <p className="empty">今日の予定はありません。タスク詳細から実行予定を設定できます。</p>}
    {entries.length > 0 && <div className="timeline" style={{ height: (end - start) * scale }}>
      {ticks.map(tick => <div className="timeline-tick" key={tick} style={{ top: (tick - start) * scale }}><time>{clockAt(tick)}</time></div>)}
      <div className="timeline-events">
        {entries.map(({ event, start: from, end: until, lane }) => {
          const task = tasks.find(t => t.id === event.task_id)
          const travel = commute(event)
          const onTravel = !travel && lane === 0 && travelEntries.some(entry => entry.start < until && from < entry.end)
          const inset = onTravel ? `min(44px, ${35 / lanes}%)` : '0px'
          return <button key={event.id}
            className={`timeline-event ${travel ? 'travel' : 'urgency-' + urgency(task?.due_at, now)} ${task?.is_completed ? 'event-done' : ''}`}
            style={{ top: (from - start) * scale, height: (until - from) * scale,
              left: travel ? 0 : `calc(${lane * 100 / lanes}% + ${inset})`,
              width: travel ? '100%' : `calc(${100 / lanes}% - ${inset})` }}
            onClick={() => onEvent(event, data.events)} aria-label={`${task?.title || event.title} ${event.start_time}–${event.end_time}`}>
            {travel && <Icon name="train" size={21}/>}<span><strong>{task?.title || event.title}</strong><EventTime event={event}/></span>
          </button>
        })}
      </div>
    </div>}
    <button className="fab" aria-label="タスクを追加" onClick={add}><Icon name="plus" size={27}/></button>
  </>
}

export function TaskCards({ tasks, now, editingOrder, move, onTask }) {
  return <div className="ranked-list">
    {!tasks.length && <p className="empty">タスクはありません。</p>}
    {tasks.map((task, index) => <div key={task.id} className={`rank-card urgency-${urgency(task.due_at, now)} ${task.is_completed ? 'event-done' : ''}`}>
      <button className="rank-main" onClick={() => onTask(task)} aria-label={task.title}>
        <strong>{shortTitle(task.title)}</strong>
        <span className="rank-meta"><span><Icon name="calendar" size={15}/>{remainingLabel(task.due_at, now)}</span>
          <span><Icon name="clock" size={15}/>{task.estimated_minutes ? task.estimated_minutes + '分' : '時間未設定'}</span></span>
      </button>
      <span className="rank-number" aria-label={'順位 ' + (index + 1)}>{index + 1}</span>
      {editingOrder && <div className="rank-controls">
        <button aria-label={task.title + 'を上へ'} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
        <button aria-label={task.title + 'を下へ'} disabled={index === tasks.length - 1} onClick={() => move(index, 1)}>↓</button>
      </div>}
    </div>)}
  </div>
}

export function Execution({ task, event, events, close, complete }) {
  const total = event ? duration(event) * 60 : (task.estimated_minutes || 0) * 60
  const [remaining, setRemaining] = useState(total)
  const [end, setEnd] = useState(() => Date.now() + total * 1000)
  const [now, setNow] = useState(Date.now)
  const [status, setStatus] = useState('ready')
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (status !== 'done') return
    const timer = setTimeout(close, 650)
    return () => clearTimeout(timer)
  }, [status, close])
  const left = end === null || status === 'done' ? remaining : Math.max(0, Math.ceil((end - now) / 1000))
  const label = [Math.floor(left / 60), left % 60].map(n => String(n).padStart(2, '0')).join(':')
  const minuteNow = minutesAt(nowInJapan(now).slice(11, 16))
  const currentDate = nowInJapan(now).slice(0, 10)
  const ride = events.find(e => e.date === currentDate && commute(e) && minutesAt(e.start_time) <= minuteNow && minutesAt(e.end_time) > minuteNow)
  function toggle() {
    setRemaining(left)
    setEnd(end === null ? Date.now() + left * 1000 : null)
  }
  async function finish() {
    setStatus('saving')
    try {
      await complete(task)
      setRemaining(left)
      setStatus('done')
    } catch { setStatus('error') }
  }
  return <section className="execution" role="dialog" aria-modal="true" aria-label="タスクを終わらせる">
    <header className="screen-heading"><button className="back-button" onClick={close} aria-label="戻る"><Icon name="back"/></button><h1>タスクを終わらせる</h1></header>
    <h2>{task.title}</h2>
    {event ? <EventTime event={event}/> : <p>実行予定なし{total > 0 ? '（' + total / 60 + '分）' : ''}</p>}
    <div className={`timer ${left <= 60 && total > 0 ? 'timer-final' : ''} ${status === 'done' ? 'celebrate' : ''}`} style={{ '--remaining': (total ? left / total : 0) * 100 + '%' }}>
      <div className="timer-face"><span>{status === 'done' ? '達成しました' : '残り'}</span><strong>{total ? label : '—'}</strong></div>
    </div>
    <div className="execution-actions"><button className="pause" disabled={!left || status === 'done'} aria-label={end === null ? '再開' : '一時停止'} onClick={toggle}><Icon name={end === null ? 'play' : 'pause'}/></button>
      <button className="achieve" disabled={status === 'saving' || status === 'done'} onClick={finish}><Icon name="tasks"/>{status === 'saving' ? '保存中…' : '達成'}</button></div>
    {status === 'error' && <p role="alert">完了を保存できませんでした。再度お試しください。</p>}
    <div className="ride"><Icon name="train" size={28}/><div>通学の残り時間<strong>{ride ? 'あと ' + (minutesAt(ride.end_time) - minuteNow) + ' 分' : '移動中の予定なし'}</strong></div></div>
  </section>
}
