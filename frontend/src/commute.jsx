import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './icons'
import { CommunityDot } from './CommunityDot'
import { request } from './api'
import { activeCommute, clockAt, commute, dateHeading, duration, layoutDay, minutesAt, nowInJapan, remainingLabel, shortTitle, urgency } from './schedule'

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

export function Today({ date, tasks, now, schedule, onCalendar, onEvent, add, addEvent }) {
  const { data, error } = schedule
  const scale = 2
  const { entries, lanes } = layoutDay(data?.events || [], 44 / scale)
  const travelEntries = entries.filter(({ event }) => commute(event))
  const ticks = Array.from({ length: 48 }, (_, i) => i * 30)
  const currentTime = nowInJapan(now).slice(11, 16)
  const currentMinute = minutesAt(currentTime)
  const viewport = useRef(null)
  const positionedDate = useRef(null)
  useLayoutEffect(() => {
    if (positionedDate.current === date) return
    viewport.current.scrollTop = Math.max(0, (Math.floor(currentMinute / 30) * 30 - 30) * scale)
    positionedDate.current = date
  }, [date, currentMinute])
  return <>
    <header className="screen-heading"><h1>{dateHeading(date)}</h1><button className="icon-button" aria-label="カレンダーを開く" onClick={onCalendar}><Icon name="calendar"/></button></header>
    {error && <p role="alert" className="error">{error}</p>}
    {!data && !error && <p role="status">予定を読み込み中…</p>}
    {data && !entries.length && <section className="empty-state">
      <p>まずは通学時間や、今日やることを予定に入れてみましょう。</p>
      <button className="primary" onClick={() => addEvent()}>最初の予定を追加</button>
    </section>}
    <p className="timeline-hint">時刻を選ぶと予定を追加できます。</p>
    <div className="timeline-scroll" ref={viewport} aria-label="今日の時間軸">
    <div className="timeline" style={{ height: 1440 * scale }}>
      {ticks.map(tick => <div className="timeline-tick" key={tick} style={{ top: tick * scale }}>
        <button aria-label={clockAt(tick) + 'に予定を追加'} onClick={() => addEvent(tick)}>{clockAt(tick)}</button>
      </div>)}
      <div className="timeline-now" style={{ top: currentMinute * scale }}>
        <time aria-label={'現在時刻 ' + currentTime}>{currentTime}</time>
      </div>
      <div className="timeline-events">
        {travelEntries.map(({ event, start, end }) => <div className="travel-band" key={event.id} style={{ top: start * scale, height: (end - start) * scale }}>
          <button onClick={() => onEvent(event, data.events)} aria-label={`${event.title} ${event.start_time}–${event.end_time}`}><Icon name="train" size={21}/></button>
          <span><strong>{event.title}</strong><EventTime event={event}/></span>
        </div>)}
        {entries.map(({ event, start: from, end: until, targetStart, targetEnd, lane }) => {
          if (commute(event)) return null
          const task = tasks.find(t => t.id === event.task_id)
          const onTravel = lane === 0 && travelEntries.some(entry => entry.start < targetEnd && targetStart < entry.end)
          const inset = onTravel ? `min(44px, ${35 / lanes}%)` : '0px'
          return <button key={event.id}
            className="timeline-hit"
            style={{ top: targetStart * scale, height: (targetEnd - targetStart) * scale,
              left: `calc(${lane * 100 / lanes}% + ${inset})`,
              width: `calc(${100 / lanes}% - ${inset})` }}
            onClick={() => onEvent(event, data.events)} aria-label={`${task?.title || event.title} ${event.start_time}–${event.end_time}`}>
            <span className={`timeline-event urgency-${urgency(task?.due_at, now)} ${task?.is_completed ? 'event-done' : ''}`}
              style={{ top: (from - targetStart) * scale, height: (until - from) * scale }}>
              <strong className="community-title"><CommunityDot community={task?.community}/><span>{task?.title || event.title}</span></strong>{until - from >= 16 && <EventTime event={event}/>}
            </span>
          </button>
        })}
      </div>
    </div></div>
    <button className="fab" aria-label="タスクを追加" onClick={add}><Icon name="plus" size={27}/></button>
  </>
}

export function TaskCards({ tasks, now, editingOrder, move, onTask, emptyAction, completed }) {
  return <div className="ranked-list">
    {!tasks.length && <section className="empty-state">
      <p>{completed ? '完了したタスクはありません。' : '気になっていることを、まず1つ登録しましょう。'}</p>
      {!completed && <button className="primary" onClick={emptyAction}>最初のタスクを登録</button>}
    </section>}
    {tasks.map((task, index) => <div key={task.id} className={`rank-card urgency-${urgency(task.due_at, now)} ${task.is_completed ? 'event-done' : ''}`}>
      <span className="rank-number" aria-label={'順位 ' + (index + 1)}>{index + 1}</span>
      <button className="rank-main" onClick={() => onTask(task)} aria-label={task.title}>
        <strong className="community-title"><CommunityDot community={task.community}/><span>{shortTitle(task.title)}</span></strong>
        <span className="rank-meta"><span><Icon name="calendar" size={15}/>{remainingLabel(task.due_at, now)}</span>
          <span><Icon name="clock" size={15}/>{task.estimated_minutes ? task.estimated_minutes + '分' : '時間未設定'}</span></span>
      </button>
      {editingOrder && <div className="rank-controls">
        <button aria-label={task.title + 'を上へ'} disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
        <button aria-label={task.title + 'を下へ'} disabled={index === tasks.length - 1} onClick={() => move(index, 1)}>↓</button>
      </div>}
    </div>)}
  </div>
}

const skyline = {
  far: 'M0 120V92H26V71H57V80H89V48H129V69H151V62H184V94H216V74H245V48H271V59H297V82H325V70H354V88H379V61H408V78H447V91H480V120Z',
  near: 'M0 120V104H29V79H67V58H94V86H130V96H165V69H191V39H216V69H230V100H264V81H306V92H347V56H373V65H397V90H419V78H448V101H480V120Z',
}

function TrainScenery() {
  return <div className="train-scenery" aria-hidden="true">
    {Object.entries(skyline).map(([layer, path]) => <svg className={'train-scenery-' + layer} key={layer} viewBox="0 0 960 120" preserveAspectRatio="none">
      <path d={path}/><path d={path} transform="translate(480 0)"/>
    </svg>)}
  </div>
}

export function Execution({ task, event, todayEvents, close, complete }) {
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
    const timer = setTimeout(close, 1100)
    return () => clearTimeout(timer)
  }, [status, close])
  const left = end === null || status === 'done' ? remaining : Math.max(0, Math.ceil((end - now) / 1000))
  const label = [Math.floor(left / 60), left % 60].map(n => String(n).padStart(2, '0')).join(':')
  const minuteNow = minutesAt(nowInJapan(now).slice(11, 16))
  const ride = activeCommute(todayEvents, now)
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
    {ride && <TrainScenery/>}
    <header className="screen-heading"><button className="back-button" onClick={close} aria-label="戻る"><Icon name="back"/></button><h1>タスクを終わらせる</h1></header>
    <h2>{task.title}</h2>
    {event ? <EventTime event={event}/> : <p>実行予定なし{total > 0 ? '（' + total / 60 + '分）' : ''}</p>}
    <div className={`timer ${left <= 60 && total > 0 ? 'timer-final' : ''} ${status === 'done' ? 'celebrate' : ''}`} style={{ '--remaining': (total ? left / total : 0) * 100 + '%' }}>
      <div className="timer-face">{status === 'done' ? <div className="completion" role="status"><Icon name="tasks" size={45}/><span>タスク達成！</span></div> : <><span>残り</span><strong>{total ? label : '—'}</strong></>}</div>
    </div>
    <div className="execution-actions"><button className="pause" disabled={!left || status === 'done'} aria-label={end === null ? '再開' : '一時停止'} onClick={toggle}><Icon name={end === null ? 'play' : 'pause'}/></button>
      <button className="achieve" disabled={status === 'saving' || status === 'done'} onClick={finish}><Icon name="tasks"/>{status === 'saving' ? '保存中…' : '達成'}</button></div>
    {status === 'error' && <p role="alert">完了を保存できませんでした。再度お試しください。</p>}
    <div className="ride"><Icon name="train" size={28}/><div>通学の残り時間<strong>{ride ? 'あと ' + (minutesAt(ride.end_time) - minuteNow) + ' 分' : '移動中の予定なし'}</strong></div></div>
  </section>
}
