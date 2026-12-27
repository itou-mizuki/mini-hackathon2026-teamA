import { useEffect, useId, useRef, useState } from 'react'
import { getMode, send } from './api'
import { imageUploadError, screenshotPayload, screenshotTypes } from './screenshot'
import { Icon } from './icons'
import { CommunityDot } from './CommunityDot'
import { TimeChoices } from './Planner'
import { dueTimestamp, nowInJapan, urgency } from './schedule'

function Field({ icon, label, children }) {
  return <div className="editor-field"><Icon name={icon} size={18}/><div><span className="field-label">{label}</span>{children}</div></div>
}

export function TaskEditor({ task, initialCommunity, draftNote, data, user, close, save, remove, toggle, schedule, execute }) {
  const formId = useId()
  const [requestId] = useState(() => globalThis.crypto?.randomUUID?.())
  const [startAt, setStartAt] = useState(null)
  const apiMode = getMode() === 'api'
  const due = task?.due_at ? nowInJapan(Date.parse(task.due_at)) : ''
  const noteTitle = (draftNote?.title || draftNote?.body.trim().split(/\r?\n/, 1)[0] || '').slice(0, 100)
  const [form, setForm] = useState({
    title: task?.title || noteTitle, description: task?.description || draftNote?.body.slice(0, 2000) || '', community: task?.community?.id ?? initialCommunity ?? '',
    date: due.slice(0, 10), time: due.slice(11, 16), minutes: task?.estimated_minutes ?? '',
    importance: task?.importance ?? 3, note: task?.note_id ?? draftNote?.id ?? '', remind: task?.remind_at ? nowInJapan(Date.parse(task.remind_at)).slice(0, 16) : '',
    intent: task?.intent || '', on_train: !!task?.on_train,
  })
  const [source, setSource] = useState('')
  const [image, setImage] = useState(null)
  const [preview, setPreview] = useState('')
  const [text, setText] = useState('')
  const [note, setNote] = useState('')
  const [ideas, setIdeas] = useState(null)
  const [communityName, setCommunityName] = useState('')
  const [newCommunity, setNewCommunity] = useState(null)
  const selectedCommunity = data.communities.find(community => String(community.id) === String(form.community))
    || (String(newCommunity?.id) === String(form.community) ? newCommunity : null)
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const [error, setError] = useState('')
  const canMove = !task?.created_by || task.created_by.id === user.id
  useEffect(() => {
    if (!image) { setPreview(''); return }
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])
  const update = (key, value) => {
    if (['date', 'time', 'minutes', 'on_train'].includes(key)) setStartAt(null)
    setForm(prev => ({ ...prev, [key]: value }))
  }
  const bind = key => ({ value: form[key], onChange: event => update(key, event.target.value) })
  async function run(operation) {
    if (running.current) return
    running.current = true
    setError(''); setBusy(true)
    try { await operation() }
    catch (e) { setError([e.message, ...Object.values(e.errors || {}).flat()].join(' ')) }
    finally { running.current = false; setBusy(false) }
  }
  async function generate() {
    await run(async () => {
      const payload = source === 'image' ? screenshotPayload(image, text)
        : note && source === 'note' ? { note_id: Number(note) } : { text: text.trim() }
      const { data: result } = await send('/ai/task-suggestions', 'POST', payload)
      setIdeas(result.suggestions)
    })
  }
  function changeSource(next) {
    setSource(source === next ? '' : next)
    setIdeas(null); setError(''); setImage(null); setText(''); setNote('')
  }
  function selectImage(event) {
    const file = event.target.files[0] || null
    const problem = imageUploadError(file)
    setError(problem); setIdeas(null); setImage(problem ? null : file)
    if (problem) event.target.value = ''
  }
  function adopt(idea) {
    const proposed = idea.due_at ? nowInJapan(Date.parse(idea.due_at)) : ''
    setForm(prev => ({ ...prev, title: idea.title, description: idea.description ?? prev.description,
      date: proposed ? proposed.slice(0, 10) : prev.date, time: proposed ? proposed.slice(11, 16) : prev.time,
      minutes: idea.estimated_minutes ?? prev.minutes, importance: idea.importance ?? prev.importance,
      note: source === 'note' ? note || prev.note : prev.note }))
    setSource('')
    setStartAt(null)
  }
  const submit = event => {
    event.preventDefault()
    run(async () => {
      const dueAt = dueTimestamp(form.date, form.time)
      const body = { title: form.title.trim(), description: form.description || null,
        due_at: dueAt, urgency: urgency(dueAt), importance: Number(form.importance),
        estimated_minutes: Number(form.minutes) || null, note_id: Number(form.note) || null,
        remind_at: form.remind ? form.remind + ':00+09:00' : null,
        intent: form.intent || null, on_train: form.on_train }
      if (!task && apiMode) {
        body.client_request_id = requestId
        if (startAt) body.start_at = startAt
      }
      if (canMove) body.community_id = Number(form.community) || null
      await save('tasks', task, body)
      close()
    })
  }
  return <section className="task-editor" role="dialog" aria-modal="true" aria-label={task ? 'タスクを編集' : 'タスクを追加'}>
    <header className="screen-heading"><button className="back-button" aria-label="戻る" onClick={close}><Icon name="back"/></button><h1>{task ? 'タスクを編集' : 'タスクを追加'}</h1></header>
    <div className="editor-scroll">
    {draftNote && <p className="linked-note"><Icon name="memo" size={16}/>メモから作成</p>}
    {!task && !draftNote && <div className="source-buttons">
      <button disabled={busy} onClick={() => changeSource('image')}><Icon name="camera"/>スクショから</button>
      <button disabled={busy} onClick={() => changeSource('note')}><Icon name="memo"/>メモから</button>
    </div>}
    {source && <section className="source-panel">
      {source === 'image' ? <>
        <label>スクリーンショット<input type="file" accept={screenshotTypes.join(',')} disabled={busy} onChange={selectImage}/></label>
        {preview && <img src={preview} alt="選択したスクリーンショット"/>}
        <p className="muted">JPEG・PNG・WebP、5MBまで。</p>
      </> : <label>保存済みメモ<select disabled={busy} value={note} onChange={e => { setNote(e.target.value); setIdeas(null) }}><option value="">文章を入力</option>{data.notes.map(n => <option key={n.id} value={n.id}>{n.title || n.body.slice(0, 24)}</option>)}</select></label>}
      {(source === 'image' || !note) && <label>{source === 'image' ? '補足情報（任意）' : '分解する文章'}<textarea disabled={busy} maxLength={10000} value={text} onChange={e => { setText(e.target.value); setIdeas(null) }}/></label>}
      {getMode() === 'mock' && <p className="muted">AI未接続です。画像は解析せず、デモ用の固定候補を表示します。</p>}
      {getMode() === 'api' && <p className="muted">設定によって、入力内容や画像が外部のAIサービスに送信される場合があります。</p>}
      <button className="secondary" disabled={busy || (source === 'image' ? !image : !note && !text.trim())} onClick={generate}>{busy ? '取得中…' : '分解案を取得'}</button>
      {ideas && (ideas.length ? ideas.map((idea, i) => <button key={i} className="notice" onClick={() => adopt(idea)}>{idea.title} <Icon name="arrow" size={16}/></button>) : <p>分解案はありません。</p>)}
    </section>}
    <form id={formId} className="editor-form" onSubmit={submit}>
      <Field icon="pen" label="タイトル"><input aria-label="タイトル" required maxLength={100} placeholder="タスク名を入力" {...bind('title')}/></Field>
      <Field icon="community" label="コミュニティ"><div className={selectedCommunity ? 'community-select has-dot' : 'community-select'}><CommunityDot community={selectedCommunity}/><select aria-label="コミュニティ" disabled={!canMove} {...bind('community')}>
        <option value="">個人</option>{data.communities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        {newCommunity && !data.communities.some(c => c.id === newCommunity.id) && <option value={newCommunity.id}>{newCommunity.name}</option>}
        <option value="new">＋ 新規追加</option>
      </select></div>
        {form.community === 'new' && <div className="inline-fields"><input aria-label="新しいコミュニティ名" maxLength={50} value={communityName} onChange={e => setCommunityName(e.target.value)}/><button type="button" className="secondary" disabled={busy || !communityName.trim()} onClick={() => run(async () => {
          const { data: created } = await send('/communities', 'POST', { name: communityName.trim() })
          setNewCommunity(created); update('community', created.id)
        })}>作成</button></div>}
      </Field>
      <Field icon="calendar" label="締切"><div className="inline-fields"><input aria-label="締切日" type="date" {...bind('date')}/><input aria-label="締切時刻（任意）" type="time" disabled={!form.date} {...bind('time')}/></div></Field>
      <Field icon="clock" label="作業時間">
        <input aria-label="作業時間（分）" type="number" min={1} max={1440} placeholder="分で入力" {...bind('minutes')}/>
        <div className="duration-options" role="group" aria-label="作業時間の選択肢">
          {[5, 10, 15, 30, 60].map(minutes => <button key={minutes} type="button" aria-pressed={Number(form.minutes) === minutes} onClick={() => update('minutes', String(minutes))}>{minutes}分</button>)}
        </div>
      </Field>
      <Field icon="star" label="重要度"><div className="stars" role="group" aria-label="重要度">
        {[1, 2, 3, 4, 5].map(value => <button key={value} type="button" aria-label={value + '段階'} aria-pressed={Number(form.importance) === value} className={value <= Number(form.importance) ? 'filled' : ''} onClick={() => update('importance', value)}><Icon name="star"/></button>)}
      </div></Field>
      <Field icon="memo" label="メモ"><textarea aria-label="メモ" maxLength={2000} rows={3} placeholder="補足・参考情報など" {...bind('description')}/></Field>
      <details className="advanced-task"><summary>タスクの種類・移動中の設定</summary>
        <label>種類<select {...bind('intent')}><option value="">指定なし</option><option value="want">やりたいこと</option><option value="must">やるべきこと</option></select></label>
        <label className="inline-label"><input type="checkbox" checked={form.on_train} onChange={e => update('on_train', e.target.checked)}/>電車内でできる</label>
      </details>
      {!task && apiMode && <section className="planner-section">
        <h2>いつ実行しますか？</h2>
        <TimeChoices key={JSON.stringify([form.date, form.time, form.minutes, form.on_train])} dueAt={dueTimestamp(form.date, form.time)}
          minutes={form.minutes} onTrain={form.on_train} startAt={startAt} onChange={setStartAt}/>
        {!startAt && <p className="muted">今は決めず、あとで予定に入れられます。</p>}
      </section>}
      {task && <details className="advanced-task"><summary>通知・関連メモ</summary>
        <label>通知時刻<input type="datetime-local" {...bind('remind')}/></label>
        <label>関連メモ<select {...bind('note')}><option value="">なし</option>{data.notes.map(n => <option key={n.id} value={n.id}>{n.title || n.body.slice(0, 24)}</option>)}</select></label>
      </details>}
      {task && <div className="task-actions">
        {!task.is_completed && <button type="button" className="secondary" onClick={() => execute(task)}>タスクを始める</button>}
        <button type="button" className="secondary" onClick={() => schedule(task)}>{apiMode ? task.scheduled_for_user ? '実行予定を確認・変更' : '実行時間を決める' : '実行予定を追加'}</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => run(async () => { await toggle(task); close() })}>{task.is_completed ? '未完了に戻す' : '完了にする'}</button>
        <button type="button" className="delete" disabled={busy} onClick={() => { if (window.confirm('タスクを削除しますか？')) run(async () => { await remove('tasks', task); close() }) }}>削除</button>
      </div>}
    </form>
    </div>
    <footer className="editor-footer">
      {error && <p className="error" role="alert">{error}</p>}
      <button form={formId} className="primary editor-submit" disabled={busy || form.community === 'new' || !form.title.trim()}>{busy ? '処理中…' : task ? '保存する' : startAt ? 'タスクと実行予定を登録する' : 'タスクを登録する'}</button>
    </footer>
  </section>
}
