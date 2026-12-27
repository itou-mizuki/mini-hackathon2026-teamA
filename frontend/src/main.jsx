import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Icon } from './icons'
import { CommunityDot } from './CommunityDot'
import { communityColor } from './communityColor'
import { canSwitchMode, getMode, setMode, getToken, setToken, request, send, listAll } from './api'
import { Today, Execution, EventTime, useSchedule } from './commute'
import { TaskCards, TaskViewMenu } from './TaskCards'
import { filterTasks, readTaskLayout, saveTaskLayout } from './taskList'
import { TaskEditor } from './taskEditor'
import { ScheduleEditor } from './Planner'
import { useGoogleCalendar, GoogleSettings } from './googleCalendar'
import { clockAt, dateHeading, dateToday, minutesAt, nowInJapan, rankedTasks, shortTitle, urgency } from './schedule'
import './style.css'

const navItems = [['home', '今日'], ['memo', 'メモ'], ['tasks', 'タスク'], ['calendar', 'カレンダー']]
const jst = date => new Date(date.getTime() + 9 * 3600000).toISOString()
const today = () => jst(new Date()).slice(0, 10)
const localInput = value => value ? jst(new Date(value)).slice(0, 16) : ''
const timestamp = value => value ? value + ':00+09:00' : null
const errorText = e => [e.message || '処理できませんでした。', ...Object.values(e.errors || {}).flat()].join(' ')
const emptyData = { tasks: [], notes: [], communities: [], notifications: [] }

function ModePicker({ mode, change }) {
  return <label className="mode-picker">接続モード
    <select value={mode} onChange={e => change(e.target.value)}>
      <option value="mock">モック</option><option value="api">API接続</option>
    </select>
  </label>
}

function Modal({ title, close, children }) {
  useEffect(() => {
    const key = e => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close])
  return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) close() }}>
    <section className="dialog" role="dialog" aria-modal="true" aria-label={title}>
      <div className="section-heading"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label="閉じる"><Icon name="close"/></button></div>
      {children}
    </section>
  </div>
}

function Auth({ mode, change, onAuth }) {
  const [register, setRegister] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', password: '', password_confirmation: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const field = key => ({ value: form[key], onChange: e => setForm({ ...form, [key]: e.target.value }) })
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const { data } = await send(register ? '/register' : '/login', 'POST', register ? form : { email: form.email, password: form.password })
      onAuth(data)
    } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return <main className="auth-page"><div className="auth-card panel">
    <div className="brand"><span className="brand-mark"><Icon name="spark"/></span>CommuteTask</div>
    <h1>{register ? 'ユーザー登録' : 'ログイン'}</h1>
    <p className="muted">{mode === 'mock' ? 'モックモードでは実際の認証は行いません。' : 'ワークスペースにログインしてください。'}</p>
    <form onSubmit={submit}>
      {register && <label>名前<input required maxLength="50" {...field('name')}/></label>}
      <label>メールアドレス<input type="email" required autoComplete="email" {...field('email')}/></label>
      <label>パスワード<input type="password" required minLength={register ? 8 : undefined} autoComplete={register ? 'new-password' : 'current-password'} {...field('password')}/></label>
      {register && <label>パスワード確認<input type="password" required autoComplete="new-password" {...field('password_confirmation')}/></label>}
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? '処理中…' : register ? '登録する' : 'ログイン'}</button>
    </form>
    <button className="text-button" onClick={() => { setRegister(!register); setError('') }}>{register ? 'ログインに戻る' : '新規登録はこちら'}</button>
    {canSwitchMode && <ModePicker mode={mode} change={change}/>}
  </div></main>
}

function EntityEditor({ type, item, data, close, save, remove, convertNote }) {
  const [form, setForm] = useState(() => type === 'events' ? { title: item?.title || '', date: item?.date || today(), start_time: item?.start_time || '09:00', end_time: item?.end_time || '10:00', task_id: item?.task_id || '', kind: item?.kind || '' }
    : { title: item?.title || '', name: item?.name || '', body: item?.body || '', description: item?.description || '', color: item?.color || (type === 'communities' && item ? communityColor(item) : '#287BB5') })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }))
  const input = (key, label, props = {}) => <label>{label}<input {...props} value={form[key]} onChange={e => set(key, e.target.value)}/></label>
  const select = (key, label, options) => <label>{label}<select value={form[key]} onChange={e => set(key, e.target.value)}>{options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
  const label = { tasks: 'タスク', notes: 'メモ', communities: 'コミュニティ', events: '予定' }[type]
  async function submit(e) {
    e.preventDefault()
    const convert = e.nativeEvent.submitter?.value === 'convert'
    setBusy(true); setError('')
    const body = type === 'notes' ? { title: form.title || null, body: form.body }
      : type === 'communities' ? { name: form.name, description: form.description || null, color: form.color }
        : { title: form.title, date: form.date, start_time: form.start_time, end_time: form.end_time, task_id: form.task_id ? Number(form.task_id) : null, kind: form.task_id ? null : form.kind || null }
    try {
      const saved = await save(type, item, body)
      if (type === 'notes' && convert) convertNote(saved)
      else close()
    } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  async function del() {
    if (!window.confirm(label + 'を削除しますか？')) return
    setBusy(true); setError('')
    try { await remove(type, item); close() } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return <Modal title={label + (item?.id ? 'を編集' : 'を追加')} close={close}><form onSubmit={submit}>
    {type === 'communities' ? input('name', '名前', { required: true, maxLength: 50 }) : input('title', 'タイトル', { required: type !== 'notes', maxLength: 100 })}
    {type === 'notes' && <label>本文<textarea required maxLength="10000" rows="5" value={form.body} onChange={e => set('body', e.target.value)}/></label>}
    {type === 'communities' && <>
      <label>識別カラー<input type="color" value={form.color} onChange={e => set('color', e.target.value)}/></label>
      <label>説明<textarea maxLength="500" value={form.description} onChange={e => set('description', e.target.value)}/></label>
    </>}
    {type === 'events' && <>
      {!form.task_id && select('kind', '時間の種類', [['', '通常の予定'], ['train', '電車移動'], ['free', '確保する自由時間']])}
      {!item?.id && !form.task_id && <button type="button" className="secondary" onClick={() => setForm(prev => ({ ...prev, kind: 'train', title: prev.title || '移動' }))}><Icon name="train" size={18}/>移動時間にする</button>}
      {input('date', '日付', { type: 'date', required: true })}
      <div className="form-grid">{input('start_time', '開始', { type: 'time', required: true })}{input('end_time', '終了', { type: 'time', required: true })}</div>
      {select('task_id', '関連タスク', [['', 'なし'], ...data.tasks.map(t => [t.id, t.title])])}
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="dialog-actions">
      {item?.id && <button type="button" className="delete" disabled={busy} onClick={del}>削除</button>}
      <button type="submit" className="primary" disabled={busy}>{busy ? '保存中…' : '保存する'}</button>
      {type === 'notes' && <button type="submit" className="secondary" value="convert" disabled={busy}>保存してタスク化</button>}
    </div>
  </form></Modal>
}

function Suggestions({ note, communities, close, refresh, schedule }) {
  const [text, setText] = useState(note?.body || '')
  const [ideas, setIdeas] = useState(null)
  const [saved, setSaved] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function generate(e) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const { data } = await send('/ai/task-suggestions', 'POST', note ? { note_id: Number(note.id) } : { text })
      setIdeas(data.suggestions.map(s => ({ ...s, selected: true, due: localInput(s.due_at), community: '', requestId: crypto.randomUUID() })))
    } catch (err) { setError(err.status === 503 ? 'AIを利用できません。タスク画面から手入力できます。' : errorText(err)) } finally { setBusy(false) }
  }
  const update = (i, key, value) => setIdeas(prev => prev.map((s, index) => index === i ? { ...s, [key]: value } : s))
  async function register(e) {
    e.preventDefault(); setBusy(true); setError('')
    const tasks = ideas.filter(s => s.selected).map(s => ({
      title: s.title, description: s.description || null, due_at: timestamp(s.due),
      estimated_minutes: s.estimated_minutes ? Number(s.estimated_minutes) : null,
      client_request_id: s.requestId, community_id: Number(s.community) || null,
      urgency: urgency(timestamp(s.due)), importance: Number(s.importance), ...(note ? { note_id: Number(note.id) } : {}),
    }))
    try { const { data } = await send('/tasks/bulk', 'POST', { tasks }); setSaved(data); await refresh() }
    catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return <Modal title="タスク分解" close={close}>
    {getMode() === 'mock' && <p className="mock-notice">AI未接続です。固定のサンプルを表示します。</p>}
    {getMode() === 'api' && <p className="muted">内容は設定されたAIサービスに送信される場合があります。</p>}
    {saved ? <section><p role="status">タスクを登録しました。実行時間を決めるタスクを選べます。</p>
      {saved.map(task => <button type="button" className="notice" key={task.id} onClick={() => schedule(task)}>{task.title} の実行時間を決める</button>)}
      <button type="button" className="secondary" onClick={close}>閉じる</button>
    </section> : !ideas ? <form onSubmit={generate}>
      <label>分解する内容<textarea required maxLength="10000" value={text} readOnly={!!note} onChange={e => setText(e.target.value)}/></label>
      <button className="primary" disabled={busy}>{busy ? '案を取得中…' : '分解案を取得'}</button>
    </form> : <form onSubmit={register}>
      <p className="muted">登録する案を選び、内容を編集してください。</p>
      {!ideas.length && <p>分解案がありません。手入力で登録してください。</p>}
      {ideas.map((s, i) => <div className="suggestion" key={i}>
        <label className="inline-label"><input type="checkbox" checked={s.selected} onChange={e => update(i, 'selected', e.target.checked)}/> 案 {i + 1} を登録</label>
        <label>タイトル<input required={s.selected} maxLength="100" value={s.title} onChange={e => update(i, 'title', e.target.value)}/></label>
        <label>説明<input value={s.description || ''} maxLength="2000" onChange={e => update(i, 'description', e.target.value)}/></label>
        <label>コミュニティ<select value={s.community} onChange={e => update(i, 'community', e.target.value)}><option value="">個人</option>
          {communities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <div className="form-grid">{['importance'].map(key => <label key={key}>重要度<select value={s[key]} onChange={e => update(i, key, e.target.value)}>{[1,2,3,4,5].map(v => <option key={v}>{v}</option>)}</select></label>)}</div>
        <label>期限<input type="datetime-local" value={s.due} onChange={e => update(i, 'due', e.target.value)}/></label>
        <label>見積時間（分）<input type="number" min="1" max="1440" value={s.estimated_minutes || ''} onChange={e => update(i, 'estimated_minutes', e.target.value)}/></label>
      </div>)}
      <button className="primary" disabled={busy || !ideas.some(s => s.selected)}>{busy ? '登録中…' : '選択した案を登録'}</button>
      <button type="button" className="secondary" onClick={() => setIdeas(null)}>入力に戻る</button>
    </form>}
    {error && <p role="alert" className="error">{error}</p>}
  </Modal>
}

function Calendar({ tasks, edit, revision, onEvent, currentDate, now, openGoogle }) {
  const [date, setDate] = useState(currentDate)
  const [month, setMonth] = useState(currentDate.slice(0, 7))
  const monthly = useSchedule('/calendar/month?month=' + month, revision)
  const daily = useSchedule('/calendar/day?date=' + date, revision)
  const taskFor = event => tasks.find(task => task.id === event.task_id)
  const move = amount => {
    const [y, m] = month.split('-').map(Number)
    const d = new Date(Date.UTC(y, m - 1 + amount, 1)).toISOString().slice(0, 10)
    setMonth(d.slice(0, 7)); setDate(d)
  }
  const offset = (new Date(month + '-01T00:00:00Z').getUTCDay() + 6) % 7
  return <>
    <header className="screen-heading calendar-heading"><button className="icon-button" onClick={() => move(-1)} aria-label="前月"><Icon name="back"/></button><h1>{month.replace('-', '年')}月</h1><button className="icon-button" onClick={() => move(1)} aria-label="翌月"><Icon name="arrow"/></button></header>
    {openGoogle && <div className="calendar-tools"><button className="text-button" onClick={openGoogle}><Icon name="calendar" size={17}/>Google カレンダー連携</button></div>}
    {monthly.google?.stale && <p className="muted">Google の予定は最終同期時点の内容です。</p>}
    {monthly.error && <p role="alert" className="error">{monthly.error}</p>}
    {!monthly.data && !monthly.error && <p role="status">読み込み中…</p>}
    {monthly.data && <div className="calendar-grid">
      {['月','火','水','木','金','土','日'].map(d => <span key={d} className="weekday">{d}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={'blank' + i}/>)}
      {monthly.data.days.map(d => {
        const preview = d.events.find(event => event.task_id) || d.events[0]
        const task = preview && taskFor(preview)
        return <button key={d.date} className={'calendar-day ' + (date === d.date ? 'selected' : '')} onClick={() => setDate(d.date)} aria-pressed={date === d.date}>
          <span className="date-number">{Number(d.date.slice(-2))}</span>
          {preview && <span className={`calendar-chip community-title urgency-${urgency(task?.due_at, now)} ${preview.source === 'google' ? 'external-event' : ''}`} style={{ '--task-community-color': communityColor(task?.community) || 'transparent' }}>
            <span>{preview.source === 'google' ? 'G · ' : ''}{shortTitle(task?.title || preview.title, 5)}</span>
          </span>}
          {d.events.length > 1 && <small>+{d.events.length - 1}件</small>}
        </button>
      })}
    </div>}
    <section className="day-panel"><div className="section-heading"><h2>{dateHeading(date)}</h2><button className="icon-button" aria-label="予定を追加" onClick={() => edit('events', { date })}><Icon name="plus"/></button></div>
      {daily.error && <p className="error" role="alert">{daily.error}</p>}
      {!daily.data && !daily.error && <p role="status">読み込み中…</p>}
      {daily.data?.events.map(event => {
        const task = taskFor(event)
        return <button className={`day-event urgency-${urgency(task?.due_at, now)} ${event.source === 'google' ? 'external-event' : !task ? 'local-event' : ''}`} style={{ '--task-community-color': communityColor(task?.community) || 'transparent' }} key={event.id} onClick={() => onEvent(event, daily.data.events)}>
          <strong className="community-title"><span>{event.source === 'google' ? 'G · ' : ''}{task?.title || event.title}</span></strong><EventTime event={event}/>
        </button>
      })}
      {daily.data?.events.length === 0 && <p className="empty">実行予定はありません。</p>}
    </section>
  </>
}

function CommunityDetail({ item, close, edit, refresh, user }) {
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { request('/communities/' + item.id).then(r => setDetail(r.data)).catch(e => setError(errorText(e))) }, [item.id])
  async function leave(id) {
    if (!window.confirm('メンバーを削除しますか？')) return
    try { await send('/communities/' + item.id + '/members/' + id, 'DELETE'); await refresh(); close() }
    catch (e) { setError(errorText(e)) }
  }
  return <Modal title={item.name} close={close}>
    <p>{item.description || '説明はありません。'}</p>
    {detail && <>
      {detail.invite_code && <p>招待コード {detail.invite_code}</p>}
      <h3>メンバー</h3>
      {(detail.members || []).map(m => <div className="notice" key={m.id}><span>{m.name} · {m.role}</span>
        {((detail.role === 'owner' && m.role !== 'owner') || (m.id === user?.id && detail.role !== 'owner')) && <button className="text-button" onClick={() => leave(m.id)}>{m.id === user?.id ? '退会' : '削除'}</button>}
      </div>)}
      {detail.role === 'owner' && <button className="secondary" onClick={() => edit('communities', detail)}>編集</button>}
    </>}
    {error && <p className="error" role="alert">{error}</p>}
  </Modal>
}

function Workspace({ user, mode, changeMode, logout }) {
  const [page, setPage] = useState('home')
  const [data, setData] = useState(emptyData)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null)
  const [filter, setFilter] = useState('all')
  const [completed, showCompleted] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const menu = useRef(null)
  const [now, setNow] = useState(Date.now)
  const orderKey = 'commute-order-' + mode + '-' + user.id
  const layoutKey = 'commute-layout-' + mode + '-' + user.id
  const [taskLayout, setTaskLayout] = useState(() => readTaskLayout(localStorage, layoutKey))
  const [manualOrder, setManualOrder] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(orderKey))
      return Array.isArray(saved) ? saved : []
    } catch { return [] }
  })
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    const sync = () => setNow(Date.now())
    document.addEventListener('visibilitychange', sync)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', sync) }
  }, [])
  const [revision, setRevision] = useState(0)
  const refreshCalendar = useCallback(() => setRevision(revision => revision + 1), [])
  const google = useGoogleCalendar(mode, page, refreshCalendar)
  const date = dateToday(now)
  const todaySchedule = useSchedule('/calendar/day?date=' + date, revision)
  const close = useCallback(() => setModal(null), [])
  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [tasks, notes, communities, notifications] = await Promise.all([
        listAll('/tasks?status=all&sort=priority'), listAll('/notes'), request('/communities'), listAll('/notifications'),
      ])
      setData({ tasks, notes, communities: communities.data, notifications })
      setRevision(r => r + 1)
    } catch (e) { setError(errorText(e)) } finally { setLoading(false) }
  }, [])
  useEffect(() => { refresh() }, [refresh])
  useEffect(() => {
    const timer = setInterval(() => {
      listAll('/notifications').then(notifications => setData(d => ({ ...d, notifications }))).catch(() => {})
    }, 60000)
    return () => clearInterval(timer)
  }, [])
  const navigate = p => {
    setPage(p); setFilter('all'); setError('')
    if (menu.current) menu.current.open = false
    window.scrollTo(0, 0)
  }
  const edit = (type, item) => setModal({ type, item })
  const convertNote = note => setModal({ type: 'tasks', draftNote: note })
  function viewCommunityTasks(community) {
    navigate('tasks')
    showCompleted(false)
    setFilter(String(community.id))
  }
  async function save(type, item, body) {
    const result = await send('/' + type + (item?.id ? '/' + item.id : ''), item?.id ? 'PATCH' : 'POST', body)
    await refresh()
    return result.data
  }
  async function remove(type, item) {
    await send('/' + type + '/' + item.id, 'DELETE')
    await refresh()
  }
  async function action(path, method, body) {
    try { await send(path, method, body); await refresh(); return true }
    catch (e) { setError(errorText(e)); return false }
  }
  async function setCompleted(task, isCompleted) {
    await send('/tasks/' + task.id, 'PATCH', { is_completed: isCompleted })
    setData(prev => ({ ...prev, tasks: prev.tasks.map(t => t.id === task.id ? { ...t, is_completed: isCompleted } : t) }))
    await refresh()
  }
  const toggle = task => setCompleted(task, !task.is_completed)
  const unread = data.notifications.filter(n => !n.read_at).length
  const ordered = rankedTasks(data.tasks.filter(t => !!t.is_completed === completed), manualOrder, now)
  const visible = filterTasks(ordered, filter)
  function changeTaskLayout(layout) {
    setTaskLayout(layout)
    saveTaskLayout(localStorage, layoutKey, layout)
    if (layout === 'grid') setOrdering(false)
  }
  function toggleOrdering() {
    if (taskLayout === 'grid') {
      changeTaskLayout('list')
      setOrdering(true)
    } else setOrdering(!ordering)
  }
  function storeOrder(ids) {
    setManualOrder(ids)
    localStorage.setItem(orderKey, JSON.stringify(ids))
  }
  function move(index, step) {
    const ids = ordered.map(task => task.id)
    const a = ids.indexOf(visible[index].id)
    const b = ids.indexOf(visible[index + step].id)
    const moved = ids[a]
    ids[a] = ids[b]
    ids[b] = moved
    storeOrder([...manualOrder.filter(id => !ids.includes(id)), ...ids])
  }
  function openEvent(event, events) {
    const task = data.tasks.find(t => t.id === event.task_id)
    setModal({ type: 'event-detail', item: event, task, events })
  }
  function execute(task, event, events = todaySchedule.data?.events || []) {
    const time = nowInJapan(now).slice(11, 16)
    const slots = events.filter(e => e.task_id === task.id)
    const current = slots.find(e => e.start_time <= time && time < e.end_time) || slots.find(e => e.start_time >= time) || slots.at(-1)
    setModal({ type: 'execution', task, item: event || current })
  }
  function schedule(task, initialEvent) {
    if (mode === 'api') {
      setModal({ type: 'schedule', task, item: initialEvent })
      return
    }
    const start = minutesAt(nowInJapan(now).slice(11, 16))
    edit('events', { title: task.title, date, start_time: clockAt(Math.min(start, 1438)),
      end_time: clockAt(Math.min(start + (task.estimated_minutes || 30), 1439)), task_id: task.id })
  }
  function addEvent(at) {
    const start = at ?? Math.min(1410, Math.floor(minutesAt(nowInJapan(now).slice(11, 16)) / 30) * 30)
    edit('events', { date, start_time: clockAt(start), end_time: clockAt(Math.min(start + 30, 1439)) })
  }
  const addTask = () => edit('tasks', { community: filter === 'all' ? null : data.communities.find(c => String(c.id) === filter) })
  const nav = <nav className="mobile-nav" aria-label="メインナビゲーション">
    {navItems.map(([key, label]) => <button key={key} className={page === key ? 'selected' : ''} aria-current={page === key ? 'page' : undefined} onClick={() => navigate(key)}>
      <Icon name={key}/><span>{label}</span>
    </button>)}
  </nav>
  const [invite, setInvite] = useState('')
  return <div className="app-shell">
    <main className="main">
      <div className="content">
        {error && <div className="error" role="alert">{error} <button className="text-button" onClick={refresh}>再読み込み</button></div>}
        {loading && <p className="loading" role="status">読み込み中…</p>}
        {page === 'home' && <Today date={date} tasks={data.tasks} schedule={todaySchedule} now={now} onCalendar={() => navigate('calendar')} onEvent={openEvent} add={() => edit('tasks')} addEvent={addEvent}/>}
        {page === 'tasks' && <>
          <header className="screen-heading"><h1>タスク</h1><div className="task-header-actions">
            <TaskViewMenu layout={taskLayout} onChange={changeTaskLayout}/>
            <button className="icon-button" aria-label="順位を調整" aria-pressed={ordering} onClick={toggleOrdering}><Icon name="sort"/></button>
            <button className="icon-button" aria-label="タスクを追加" onClick={addTask}><Icon name="plus"/></button>
          </div></header>
          <div className="community-tabs task-community-tabs" aria-label="コミュニティ">
            <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>すべて</button>
            <button aria-pressed={filter === 'personal'} onClick={() => setFilter('personal')}>個人</button>
            {data.communities.map(community => <button key={community.id} style={{ '--task-community-color': communityColor(community) }} aria-pressed={filter === String(community.id)} onClick={() => setFilter(String(community.id))}>
              {community.name}
            </button>)}
          </div>
          {ordering && <button className="text-button" onClick={() => storeOrder([])}>自動順位に戻す</button>}
          {(!loading || visible.length > 0) && <TaskCards tasks={visible} layout={taskLayout} now={now} editingOrder={ordering} move={move} onTask={task => edit('tasks', task)} emptyAction={addTask} completed={completed}/>}
          <button className="text-button completed-switch" onClick={() => showCompleted(!completed)}>{completed ? '未完了を見る' : '完了済みを見る'}</button>
        </>}
        {page === 'calendar' && <Calendar tasks={data.tasks} currentDate={date} edit={edit} revision={revision} onEvent={openEvent} now={now}
          openGoogle={mode === 'api' ? () => setModal({ type: 'google' }) : null}/>}
        {(page === 'memo' || page === 'community') && (() => {
          const type = page === 'memo' ? 'notes' : 'communities'
          const label = page === 'memo' ? 'メモ' : 'コミュニティ'
          return <><header className="screen-heading"><h1>{label}</h1>
            <button className="icon-button" aria-label={label + 'を追加'} onClick={() => edit(type)}><Icon name="plus"/></button></header>
            <p className="section-intro">{page === 'memo' ? '気になることを書き出して、次の行動に変えましょう。' : '大学やサークルなど、タスクを分類します。'}</p>
            <div className="cards">{data[type].map(item => <div className={page === 'memo' ? 'item-card memo-card' : 'item-card'} key={item.id}>
              {page === 'memo' ? <>
                <button className="memo-open" aria-label={item.title || 'メモを編集'} onClick={() => edit(type, item)}>
                  <span className="card-heading"><Icon name="memo" size={18}/><strong>{item.title || 'メモ'}</strong></span>
                  <span className="memo-body">{item.body}</span>
                </button>
                <div className="card-actions">
                  <button className="primary" onClick={() => convertNote(item)}>タスク化</button>
                  <button className="text-button memo-ai" onClick={() => setModal({ type: 'suggestions', item })}>AIで分解</button>
                </div>
              </> : <>
                <div className="section-heading"><div className="card-heading"><CommunityDot community={item}/><button className="card-title" onClick={() => viewCommunityTasks(item)}>{item.name}</button></div>
                  <span className="community-count">未完了 {data.tasks.filter(task => !task.is_completed && task.community?.id === item.id).length}件</span>
                </div><div className="card-actions">
                {item.role === 'owner' && <button className="secondary" aria-label={item.name + 'を編集'} onClick={() => edit(type, item)}>編集</button>}
                <button className="text-button" aria-label={item.name + 'の共有設定'} onClick={() => setModal({ type: 'detail', item })}>共有設定</button>
                </div>
              </>}
            </div>)}</div>
            {!loading && !data[type].length && <div className="empty-state"><button className="primary" onClick={() => edit(type)}>{label}を作成</button></div>}
            {page === 'community' && <details className="invite-details"><summary>招待コードで参加</summary>
              <form className="join-form" onSubmit={async e => { e.preventDefault(); if (await action('/communities/join', 'POST', { invite_code: invite.trim() })) setInvite('') }}>
                <label>招待コード<input required value={invite} onChange={e => setInvite(e.target.value)}/></label><button className="secondary">参加する</button>
              </form>
            </details>}</>
        })()}
        {page === 'bell' && <>
          <div className="page-heading"><div className="eyebrow">ワークスペース</div><h1>通知</h1><p>新しいお知らせを確認します。</p></div>
          <section className="panel"><div className="section-heading"><h2>お知らせ</h2><button className="text-button" disabled={!unread} onClick={() => action('/notifications/read-all', 'POST')}>すべて既読にする</button></div>
            {data.notifications.map(n => <button className="notice" key={n.id} onClick={() => action('/notifications/' + n.id + '/read', 'PATCH')}><Icon name="bell"/><span>{n.message}</span><small>{n.read_at ? '既読' : '未読'}</small></button>)}
            {!data.notifications.length && <p className="empty">通知はありません。</p>}
          </section>
        </>}
      </div>
      <footer className="workspace-tools">
        <details ref={menu} className="utility-menu"><summary aria-label="その他の機能"><Icon name="menu" size={20}/>その他の機能</summary>
          <div><button onClick={() => navigate('community')}>コミュニティ</button>
            <button onClick={() => navigate('bell')}>通知{unread ? ' (' + unread + ')' : ''}</button>{canSwitchMode && <ModePicker mode={mode} change={changeMode}/>}<button onClick={logout}>ログアウト</button></div>
        </details>
      </footer>
    </main>
    {nav}
    {modal && ['notes','communities','events'].includes(modal.type) && <EntityEditor key={modal.type + (modal.item?.id || 'new')} type={modal.type} item={modal.item} data={data} close={close} save={save} remove={remove} convertNote={convertNote}/>}
    {modal?.type === 'tasks' && <div className="screen-overlay"><TaskEditor task={modal.item?.id ? modal.item : undefined} initialCommunity={modal.item?.community?.id} draftNote={modal.draftNote} data={data} user={user} close={close} save={save} remove={remove} toggle={toggle} schedule={schedule} execute={execute}/></div>}
    {modal?.type === 'event-detail' && <Modal title={modal.task?.title || modal.item.title} close={close}>
      <EventTime event={modal.item}/>{modal.item.source === 'google' && <p className="muted">Google カレンダー（読み取り専用） · {modal.item.busy ? '予定あり' : '空き時間として扱う'}</p>}<div className="task-actions">
        {modal.task && !modal.task.is_completed && <button className="primary" onClick={() => execute(modal.task, modal.item, modal.events)}>タスクを始める</button>}
        {modal.task && <button className="secondary" onClick={() => edit('tasks', modal.task)}>タスク詳細</button>}
        {modal.item.source !== 'google' && <button className="secondary" onClick={() => modal.task && mode === 'api' ? schedule(modal.task, modal.item) : edit('events', modal.item)}>予定を編集</button>}
      </div>
    </Modal>}
    {modal?.type === 'google' && <Modal title="Google カレンダー連携" close={close}><GoogleSettings google={google}/></Modal>}
    {modal?.type === 'schedule' && <Modal title="実行時間を決める" close={close}><ScheduleEditor task={modal.task} initialEvent={modal.item} close={close} onSaved={refresh}/></Modal>}
    {modal?.type === 'execution' && <div className="screen-overlay execution-overlay"><Execution task={modal.task} event={modal.item} todayEvents={todaySchedule.data?.events || []} close={close} complete={task => setCompleted(task, true)}/></div>}
    {modal?.type === 'suggestions' && <Suggestions note={modal.item} communities={data.communities} close={close} refresh={refresh} schedule={schedule}/>}
    {modal?.type === 'detail' && <CommunityDetail item={modal.item} user={user} close={() => setModal(null)} edit={edit} refresh={refresh}/>}
  </div>
}

function App() {
  const [mode, updateMode] = useState(getMode)
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [authError, setAuthError] = useState('')
  useEffect(() => {
    const root = document.documentElement
    const keyboard = event => { if (event.key === 'Tab') root.dataset.keyboardFocus = 'true' }
    const pointer = () => { delete root.dataset.keyboardFocus }
    document.addEventListener('keydown', keyboard)
    document.addEventListener('pointerdown', pointer)
    return () => {
      document.removeEventListener('keydown', keyboard)
      document.removeEventListener('pointerdown', pointer)
      pointer()
    }
  }, [])
  useEffect(() => {
    let live = true
    setReady(false)
    if (mode === 'mock') {
      setUser(sessionStorage.getItem('focus-mock-out') ? null : { id: 1, name: '個人ワークスペース' })
      setReady(true)
    } else if (getToken()) {
      request('/me').then(r => { if (live) setUser(r.data) }).catch(e => {
        if (live) { setUser(null); setAuthError(errorText(e)) }
      }).finally(() => { if (live) setReady(true) })
    } else { setUser(null); setReady(true) }
    const expired = () => { setUser(null); setAuthError('ログインし直してください。') }
    window.addEventListener('focus-unauthorized', expired)
    return () => { live = false; window.removeEventListener('focus-unauthorized', expired) }
  }, [mode])
  const changeMode = m => { setUser(null); setReady(false); setMode(m); updateMode(m); setAuthError('') }
  const onAuth = data => {
    if (mode === 'api') setToken(data.token)
    else sessionStorage.removeItem('focus-mock-out')
    setAuthError(''); setUser(data.user)
  }
  async function logout() {
    try {
      if (mode === 'api') await send('/logout', 'POST')
      else sessionStorage.setItem('focus-mock-out', '1')
      if (mode === 'api') setToken(null)
      setUser(null); setAuthError('')
    } catch (e) { setAuthError(errorText(e)) }
  }
  if (!ready) return <p className="loading">読み込み中…</p>
  return <>{authError && <div className="error" role="alert">{authError}</div>}
    {user ? <Workspace key={mode} user={user} mode={mode} changeMode={changeMode} logout={logout}/>
      : <Auth key={mode} mode={mode} change={changeMode} onAuth={onAuth}/>}</>
}

createRoot(document.getElementById('root')).render(<App/>)
