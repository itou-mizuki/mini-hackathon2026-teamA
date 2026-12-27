import { useEffect, useState } from 'react'
import { request, send } from './api'
import { dateHeading, dateToday, nowInJapan } from './schedule'

const local = value => value ? nowInJapan(Date.parse(value)).slice(0, 16) : ''
const iso = value => value ? value + ':00+09:00' : null
const failure = error => [error.message, ...Object.values(error.errors || {}).flat()].join(' ')

export function TimeChoices({ dueAt, minutes, onTrain, eventId, startAt, onChange }) {
  const [status, setStatus] = useState(null)
  const [manual, setManual] = useState(Boolean(startAt))
  const [more, setMore] = useState(false)
  const duration = Number(minutes)
  const canSchedule = Number.isInteger(duration) && duration >= 1 && duration <= 1440
  const queryKey = JSON.stringify([dueAt, duration, onTrain, eventId])
  const result = status?.key === queryKey ? status : null
  useEffect(() => {
    if (!canSchedule) return
    let active = true
    const timer = setTimeout(async () => {
      try {
        const { data } = await send('/schedule/suggestions', 'POST', {
          due_at: dueAt, estimated_minutes: duration, on_train: onTrain, event_id: eventId || null,
        })
        if (active) setStatus({ key: queryKey, data })
      } catch (error) {
        if (active) setStatus({ key: queryKey, error: failure(error) })
      }
    }, 400)
    return () => { clearTimeout(timer); active = false }
  }, [dueAt, duration, onTrain, eventId, queryKey, canSchedule])
  const slots = result?.data?.slots || []
  return <section className="time-choices" aria-label="実行時間の候補">
    {!canSchedule ? <p className="muted">所要時間を入力すると、候補が表示されます。</p>
      : !result ? <p role="status" className="muted">空き時間を確認中…</p> : null}
    {result?.error && <p role="alert" className="error">{result.error}</p>}
    {result?.data?.reason && <p className="muted">{result.data.reason} 締切や所要時間を見直すか、あとで予定を決められます。</p>}
    <div className="time-slot-list">
      {slots.slice(0, more ? slots.length : 3).map(slot => {
        const from = local(slot.start_at)
        return <button type="button" key={slot.start_at} aria-pressed={!manual && startAt === slot.start_at} onClick={() => { setManual(false); onChange(slot.start_at) }}>
          <strong>{dateHeading(from.slice(0, 10))} {from.slice(11)}〜{local(slot.end_at).slice(11)}</strong>
          <span>{slot.kind === 'train' ? '電車移動' : '空き時間'}</span>
        </button>
      })}
    </div>
    {slots.length > 3 && <button type="button" className="text-button" onClick={() => setMore(!more)}>{more ? '候補を閉じる' : 'ほかの候補を見る'}</button>}
    {canSchedule && <button className="text-button" type="button" onClick={() => { setManual(!manual); if (manual) onChange(null) }}>{manual ? '日時の指定を閉じる' : '自分で日時を指定する'}</button>}
    {manual && <label>実行開始（日本時間）<input type="datetime-local" min={dateToday() + 'T00:00'} value={local(startAt)} onChange={event => onChange(iso(event.target.value))}/></label>}
    {startAt && <button className="text-button" type="button" onClick={() => { setManual(false); onChange(null) }}>選択を取り消す</button>}
  </section>
}

export function ScheduleEditor({ task, initialEvent, close, onSaved }) {
  const [slots, setSlots] = useState(null)
  const [eventId, setEventId] = useState(initialEvent?.id || '')
  const [startAt, setStartAt] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    request('/tasks/' + task.id + '/schedule').then(({ data }) => {
      if (active) { setSlots(data); setEventId(initialEvent?.id || data[0]?.id || '') }
    }).catch(e => { if (active) setError(failure(e)) })
    return () => { active = false }
  }, [task.id, initialEvent])
  const current = slots?.find(slot => String(slot.id) === String(eventId))
  async function persist(remove = false) {
    setBusy(true); setError('')
    try {
      const base = '/tasks/' + task.id + '/schedule'
      if (remove) await send(base + '/' + eventId, 'DELETE')
      else await send(base, 'PUT', { start_at: startAt, event_id: eventId || null })
      await onSaved()
      close()
    } catch (e) { setError(failure(e)) } finally { setBusy(false) }
  }
  return <>
    <p>{task.title}</p>
    {!slots && !error && <p role="status">実行予定を確認中…</p>}
    {slots?.length > 1 && <label>実行予定<select value={eventId} onChange={e => { setEventId(e.target.value); setStartAt(null) }}>
      {slots.map(slot => <option value={slot.id} key={slot.id}>{slot.date} {slot.start_time}</option>)}
    </select></label>}
    {current && <p className="muted">現在の予定 {current.date} {current.start_time}〜{current.end_time}</p>}
    {slots && task.estimated_minutes && !task.is_completed && <TimeChoices key={eventId} dueAt={task.due_at} minutes={task.estimated_minutes}
      onTrain={!!task.on_train} eventId={eventId} startAt={startAt} onChange={setStartAt}/>}
    {slots && !task.estimated_minutes && <p className="muted">タスクの編集画面で所要時間を設定してください。</p>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="task-actions">
      {current && <button className="secondary" type="button" disabled={busy} onClick={() => persist(true)}>実行予定のみ解除</button>}
      <button className="primary" type="button" disabled={!startAt || busy || !slots} onClick={() => persist()}>{current ? '実行予定を変更する' : '実行予定を登録する'}</button>
    </div>
  </>
}
