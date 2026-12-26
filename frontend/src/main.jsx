import React, { useCallback, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Icon } from './icons'
import { getMode, setMode, getToken, setToken, request, send, listAll } from './api'
import './style.css'

const navItems = [['home', 'ホーム'], ['tasks', 'タスク'], ['calendar', 'カレンダー'], ['memo', 'メモ'], ['community', 'コミュニティ'], ['bell', '通知']]
const jst = date => new Date(date.getTime() + 9 * 3600000).toISOString()
const today = () => jst(new Date()).slice(0, 10)
const localInput = value => value ? jst(new Date(value)).slice(0, 16) : ''
const timestamp = value => value ? value + ':00+09:00' : null
const dateLabel = value => value ? new Date(value).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'short', day: 'numeric' }) : '期限なし'
const priority = task => task.priority ?? task.urgency * task.importance
const errorText = e => [e.message || '処理できませんでした。', ...Object.values(e.errors || {}).flat()].join(' ')
const emptyData = { tasks: [], notes: [], communities: [], notifications: [] }
const iconName = key => key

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
    <div className="brand"><span className="brand-mark"><Icon name="spark"/></span>Focus</div>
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
    <ModePicker mode={mode} change={change}/>
  </div></main>
}

function TaskRow({ task, toggle, edit }) {
  return <div className={'task-row ' + (task.is_completed ? 'is-done' : '')}>
    <button className="check" aria-pressed={!!task.is_completed} aria-label={task.title + (task.is_completed ? 'を未完了に戻す' : 'を完了にする')} onClick={() => toggle(task)}>{task.is_completed ? '✓' : ''}</button>
    <button className="task-content" onClick={() => edit(task)}><strong>{task.title}</strong><span className="task-meta">{task.community?.name || '個人'} · {dateLabel(task.due_at)}</span></button>
    <span className={'priority priority-' + (priority(task) >= 16 ? 'high' : priority(task) >= 8 ? 'medium' : 'low')}>優先 {priority(task)}</span>
  </div>
}

function EntityEditor({ type, item, data, close, save, remove }) {
  const [form, setForm] = useState(() => type === 'tasks' ? {
    title: item?.title || '', description: item?.description || '', due: localInput(item?.due_at),
    remind: localInput(item?.remind_at), urgency: item?.urgency || 3, importance: item?.importance || 3,
    estimated_minutes: item?.estimated_minutes || '', note_id: item?.note_id || '', community_id: item?.community?.id || '',
  } : type === 'events' ? { title: item?.title || '', date: item?.date || today(), start_time: item?.start_time || '09:00', end_time: item?.end_time || '10:00', task_id: item?.task_id || '' }
    : { title: item?.title || '', name: item?.name || '', body: item?.body || '', description: item?.description || '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }))
  const input = (key, label, props = {}) => <label>{label}<input {...props} value={form[key]} onChange={e => set(key, e.target.value)}/></label>
  const select = (key, label, options) => <label>{label}<select value={form[key]} onChange={e => set(key, e.target.value)}>{options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
  const label = { tasks: 'タスク', notes: 'メモ', communities: 'コミュニティ', events: '予定' }[type]
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    const body = type === 'tasks' ? {
      title: form.title, description: form.description || null, due_at: timestamp(form.due), remind_at: timestamp(form.remind),
      urgency: Number(form.urgency), importance: Number(form.importance), estimated_minutes: form.estimated_minutes ? Number(form.estimated_minutes) : null,
      note_id: form.note_id ? Number(form.note_id) : null, community_id: form.community_id ? Number(form.community_id) : null,
    } : type === 'notes' ? { title: form.title || null, body: form.body }
      : type === 'communities' ? { name: form.name, description: form.description || null }
        : { title: form.title, date: form.date, start_time: form.start_time, end_time: form.end_time, task_id: form.task_id ? Number(form.task_id) : null }
    try { await save(type, item, body); close() } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  async function del() {
    if (!window.confirm(label + 'を削除しますか？')) return
    setBusy(true); setError('')
    try { await remove(type, item); close() } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return <Modal title={label + (item?.id ? 'を編集' : 'を追加')} close={close}><form onSubmit={submit}>
    {type === 'communities' ? input('name', '名前', { required: true, maxLength: 50 }) : input('title', 'タイトル', { required: type !== 'notes', maxLength: 100 })}
    {type === 'tasks' && <>
      <label>説明<textarea maxLength="2000" value={form.description} onChange={e => set('description', e.target.value)}/></label>
      <div className="form-grid">{input('due', '期限', { type: 'datetime-local' })}{input('remind', '通知時刻', { type: 'datetime-local' })}</div>
      <div className="form-grid">{select('urgency', '緊急度', [1,2,3,4,5].map(v => [v, v]))}{select('importance', '重要度', [1,2,3,4,5].map(v => [v, v]))}</div>
      {input('estimated_minutes', '見積時間（分）', { type: 'number', min: 1, max: 1440 })}
      {select('note_id', '関連メモ', [['', 'なし'], ...data.notes.map(n => [n.id, n.title || n.body.slice(0, 20)])])}
      {select('community_id', 'コミュニティ', [['', '個人'], ...data.communities.map(c => [c.id, c.name])])}
    </>}
    {type === 'notes' && <label>本文<textarea required maxLength="10000" rows="5" value={form.body} onChange={e => set('body', e.target.value)}/></label>}
    {type === 'communities' && <label>説明<textarea maxLength="500" value={form.description} onChange={e => set('description', e.target.value)}/></label>}
    {type === 'events' && <>
      {input('date', '日付', { type: 'date', required: true })}
      <div className="form-grid">{input('start_time', '開始', { type: 'time', required: true })}{input('end_time', '終了', { type: 'time', required: true })}</div>
      {select('task_id', '関連タスク', [['', 'なし'], ...data.tasks.map(t => [t.id, t.title])])}
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="dialog-actions">{item?.id && <button type="button" className="delete" disabled={busy} onClick={del}>削除</button>}<button className="primary" disabled={busy}>{busy ? '保存中…' : '保存する'}</button></div>
  </form></Modal>
}

function Suggestions({ note, close, refresh }) {
  const [text, setText] = useState(note?.body || '')
  const [ideas, setIdeas] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function generate(e) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const { data } = await send('/ai/task-suggestions', 'POST', note ? { note_id: Number(note.id) } : { text })
      setIdeas(data.suggestions.map(s => ({ ...s, selected: true, due: localInput(s.due_at) })))
    } catch (err) { setError(err.status === 503 ? 'AIを利用できません。タスク画面から手入力できます。' : errorText(err)) } finally { setBusy(false) }
  }
  const update = (i, key, value) => setIdeas(prev => prev.map((s, index) => index === i ? { ...s, [key]: value } : s))
  async function register(e) {
    e.preventDefault(); setBusy(true); setError('')
    const tasks = ideas.filter(s => s.selected).map(s => ({
      title: s.title, description: s.description || null, due_at: timestamp(s.due),
      estimated_minutes: s.estimated_minutes ? Number(s.estimated_minutes) : null,
      urgency: Number(s.urgency), importance: Number(s.importance), ...(note ? { note_id: Number(note.id) } : {}),
    }))
    try { await send('/tasks/bulk', 'POST', { tasks }); await refresh(); close() }
    catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return <Modal title="タスク分解" close={close}>
    {getMode() === 'mock' && <p className="mock-notice">AI未接続です。固定のサンプルを表示します。</p>}
    {getMode() === 'api' && <p className="muted">内容は設定されたAIサービスに送信される場合があります。</p>}
    {!ideas ? <form onSubmit={generate}>
      <label>分解する内容<textarea required maxLength="10000" value={text} readOnly={!!note} onChange={e => setText(e.target.value)}/></label>
      <button className="primary" disabled={busy}>{busy ? '案を取得中…' : '分解案を取得'}</button>
    </form> : <form onSubmit={register}>
      <p className="muted">登録する案を選び、内容を編集してください。</p>
      {!ideas.length && <p>分解案がありません。手入力で登録してください。</p>}
      {ideas.map((s, i) => <div className="suggestion" key={i}>
        <label className="inline-label"><input type="checkbox" checked={s.selected} onChange={e => update(i, 'selected', e.target.checked)}/> 案 {i + 1} を登録</label>
        <label>タイトル<input required={s.selected} maxLength="100" value={s.title} onChange={e => update(i, 'title', e.target.value)}/></label>
        <label>説明<input value={s.description || ''} maxLength="2000" onChange={e => update(i, 'description', e.target.value)}/></label>
        <div className="form-grid">{['urgency', 'importance'].map((key, k) => <label key={key}>{k ? '重要度' : '緊急度'}<select value={s[key]} onChange={e => update(i, key, e.target.value)}>{[1,2,3,4,5].map(v => <option key={v}>{v}</option>)}</select></label>)}</div>
        <label>期限<input type="datetime-local" value={s.due} onChange={e => update(i, 'due', e.target.value)}/></label>
        <label>見積時間（分）<input type="number" min="1" max="1440" value={s.estimated_minutes || ''} onChange={e => update(i, 'estimated_minutes', e.target.value)}/></label>
      </div>)}
      <button className="primary" disabled={busy || !ideas.some(s => s.selected)}>{busy ? '登録中…' : '選択した案を登録'}</button>
      <button type="button" className="secondary" onClick={() => setIdeas(null)}>入力に戻る</button>
    </form>}
    {error && <p role="alert" className="error">{error}</p>}
  </Modal>
}

function Calendar({ data, edit, revision }) {
  const [date, setDate] = useState(today())
  const [month, setMonth] = useState(today().slice(0, 7))
  const [days, setDays] = useState([])
  const [dayData, setDayData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    setDays([]); setDayData(null); setError('')
    Promise.all([request('/calendar/month?month=' + month), request('/calendar/day?date=' + date)])
      .then(([m, d]) => { if (live) { setDays(m.data.days); setDayData(d.data) } })
      .catch(e => { if (live) setError(errorText(e)) })
    return () => { live = false }
  }, [month, date, revision])
  const move = amount => {
    const [y, m] = month.split('-').map(Number)
    const d = new Date(Date.UTC(y, m - 1 + amount, 1)).toISOString().slice(0, 10)
    setMonth(d.slice(0, 7)); setDate(d)
  }
  const offset = new Date(month + '-01T00:00:00Z').getUTCDay()
  return <>
    <section className="panel calendar-panel">
      <div className="section-heading"><button className="secondary" onClick={() => move(-1)} aria-label="前月">‹</button><h2>{month.replace('-', '年')}月</h2><button className="secondary" onClick={() => move(1)} aria-label="翌月">›</button></div>
      {error ? <p role="alert" className="error">{error}</p> : !days.length ? <p>読み込み中…</p> : <div className="calendar-grid">
        {['日','月','火','水','木','金','土'].map(d => <span key={d} className="weekday">{d}</span>)}
        {Array.from({ length: offset }, (_, i) => <span key={'blank' + i}/>)}
        {days.map(d => <button key={d.date} className={'calendar-day ' + (date === d.date ? 'selected' : '')} onClick={() => setDate(d.date)} aria-pressed={date === d.date}>
          {Number(d.date.slice(-2))}<small>{d.events.length + d.tasks.length ? '•' : '\u00a0'}</small>
        </button>)}
      </div>}
    </section>
    <section className="panel day-panel"><div className="section-heading"><h2>{date} の予定</h2><button className="primary" onClick={() => edit('events', { date })}>予定を追加</button></div>
      {dayData && <>
        {dayData.events.map(e => <button className="notice" key={e.id} onClick={() => edit('events', e)}><span>{e.start_time}–{e.end_time}　{e.title}</span></button>)}
        {dayData.tasks.map(t => <button className="notice" key={t.id} onClick={() => edit('tasks', t)}><span>タスク · {t.title}</span></button>)}
        {!dayData.events.length && !dayData.tasks.length && <p className="empty">予定とタスクはありません。</p>}
      </>}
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
  const [revision, setRevision] = useState(0)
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
  const navigate = p => { setPage(p); setFilter('all'); setError(''); window.scrollTo(0, 0) }
  const edit = (type, item) => setModal({ type, item })
  async function save(type, item, body) {
    await send('/' + type + (item?.id ? '/' + item.id : ''), item?.id ? 'PATCH' : 'POST', body)
    await refresh()
  }
  async function remove(type, item) {
    await send('/' + type + '/' + item.id, 'DELETE')
    await refresh()
  }
  async function action(path, method, body) {
    try { await send(path, method, body); await refresh(); return true }
    catch (e) { setError(errorText(e)); return false }
  }
  async function toggle(task) {
    await action('/tasks/' + task.id, 'PATCH', { is_completed: !task.is_completed })
  }
  const unread = data.notifications.filter(n => !n.read_at).length
  const open = data.tasks.filter(t => !t.is_completed)
  const focus = open[0]
  const nav = mobile => <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label="メインナビゲーション">
    {navItems.map(([key, label]) => <button key={key} className={page === key ? 'selected' : ''} aria-current={page === key ? 'page' : undefined} onClick={() => navigate(key)}>
      <span className="nav-icon"><Icon name={iconName(key)}/></span><span>{label}</span>{key === 'bell' && unread > 0 && <i className="dot"/>}
    </button>)}
  </nav>
  const rows = tasks => tasks.length ? tasks.map(t => <TaskRow key={t.id} task={t} toggle={toggle} edit={v => edit('tasks', v)}/>) : <p className="empty">タスクはありません。</p>
  const [invite, setInvite] = useState('')
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Icon name="spark" size={25}/></span>Focus</div>
      <div className="nav-caption">ワークスペース</div>{nav()}
      <div className="sidebar-footer"><span className="avatar">F</span><span><strong>{user?.name || 'ワークスペース'}</strong><small>{mode === 'mock' ? 'モックモード' : 'API接続'}</small></span></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="mobile-brand"><span className="brand-mark"><Icon name="spark" size={20}/></span>Focus</div>
        <span className="desktop-breadcrumb">ワークスペース <Icon name="arrow" size={15}/> {navItems.find(([k]) => k === page)?.[1]}</span>
        <div className="top-actions"><ModePicker mode={mode} change={changeMode}/><button className="text-button" onClick={logout}>ログアウト</button>
          <button className="icon-button notification-button" aria-label="通知を開く" onClick={() => navigate('bell')}><Icon name="bell"/>{unread > 0 && <i className="dot"/>}</button></div>
      </header>
      <div className="content">
        {error && <div className="error" role="alert">{error} <button className="text-button" onClick={refresh}>再読み込み</button></div>}
        {loading && <p className="loading" role="status">読み込み中…</p>}
        {page === 'home' && <>
          <div className="page-heading"><div className="eyebrow">{new Date().toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</div>
            <h1>今日のワークスペース</h1><p>今やることを、ひとつずつ。</p></div>
          <section className="focus-card"><div className="focus-art" aria-hidden="true"><span/><span/><span/><span/></div>
            <div className="focus-inner"><div className="focus-label"><Icon name="spark" size={18}/> いま集中すること</div>
              <h2>{focus?.title || '未完了のタスクはありません'}</h2>
              <p>{focus ? (focus.community?.name || '個人') + ' · ' + dateLabel(focus.due_at) : '新しいタスクを追加できます。'}</p>
              <button className="focus-button" onClick={() => edit('tasks', focus)}>{focus ? 'タスクを開く' : 'タスクを追加'} <Icon name="arrow" size={17}/></button>
            </div>
          </section>
          <div className="stats"><div><span>今日の期限</span><strong>{data.tasks.filter(t => t.due_at?.slice(0, 10) === today()).length}<small> 件</small></strong></div>
            <div><span>完了済み</span><strong>{data.tasks.filter(t => t.is_completed).length}<small> 件</small></strong></div>
            <div><span>未完了</span><strong>{open.length}<small> 件</small></strong></div></div>
          <section className="panel"><div className="section-heading"><div><div className="eyebrow">タスク一覧</div><h2>優先順位</h2></div>
            <button className="text-button" onClick={() => navigate('tasks')}>すべて見る <Icon name="arrow" size={16}/></button></div>
            <div className="rows">{rows(open.slice(0, 3))}</div></section>
          <button className="floating-add" onClick={() => edit('tasks')}><Icon name="plus" size={20}/> タスクを追加</button>
        </>}
        {page === 'tasks' && <>
          <div className="page-heading section-heading"><div><div className="eyebrow">ワークスペース</div><h1>タスク</h1><p>優先順位を確認して進めましょう。</p></div>
            <button className="primary" onClick={() => edit('tasks')}><Icon name="plus" size={19}/> 追加</button></div>
          <section className="panel"><div className="filters">{[['all','すべて'],['open','未完了'],['done','完了']].map(([k, v]) => <button key={k} className={filter === k ? 'selected' : ''} onClick={() => setFilter(k)}>{v}</button>)}</div>
            <div className="rows">{rows(data.tasks.filter(t => filter === 'all' || !!t.is_completed === (filter === 'done')))}</div></section>
          <button className="floating-add" onClick={() => setModal({ type: 'suggestions' })}><Icon name="spark" size={18}/> タスク分解</button>
        </>}
        {page === 'calendar' && <>
          <div className="page-heading"><div className="eyebrow">ワークスペース</div><h1>カレンダー</h1><p>日ごとの予定とタスクを確認します。</p></div>
          <Calendar data={data} edit={edit} revision={revision}/>
        </>}
        {(page === 'memo' || page === 'community') && (() => {
          const type = page === 'memo' ? 'notes' : 'communities'
          const label = page === 'memo' ? 'メモ' : 'コミュニティ'
          return <><div className="page-heading section-heading"><div><div className="eyebrow">ワークスペース</div><h1>{label}</h1><p>{page === 'memo' ? 'アイデアや情報を整理します。' : 'チームの情報をまとめます。'}</p></div>
            <button className="primary" onClick={() => edit(type)}><Icon name="plus" size={19}/> 追加</button></div>
            {page === 'community' && <form className="join-form" onSubmit={async e => { e.preventDefault(); if (await action('/communities/join', 'POST', { invite_code: invite })) setInvite('') }}>
              <label>招待コード<input required value={invite} onChange={e => setInvite(e.target.value)}/></label><button className="secondary">参加する</button></form>}
            <div className="cards">{data[type].map(item => <div className="item-card" key={item.id}>
              <Icon name={page}/><button className="card-title" onClick={() => page === 'memo' ? edit(type, item) : setModal({ type: 'detail', item })}>{item.title || item.name || 'メモ'}</button>
              <span>{item.body || item.description}</span>
              {page === 'memo' && <button className="text-button" onClick={() => setModal({ type: 'suggestions', item })}>タスク分解</button>}
            </div>)}</div>
            {!data[type].length && <p className="empty">まだ項目がありません。</p>}</>
        })()}
        {page === 'bell' && <>
          <div className="page-heading"><div className="eyebrow">ワークスペース</div><h1>通知</h1><p>新しいお知らせを確認します。</p></div>
          <section className="panel"><div className="section-heading"><h2>お知らせ</h2><button className="text-button" disabled={!unread} onClick={() => action('/notifications/read-all', 'POST')}>すべて既読にする</button></div>
            {data.notifications.map(n => <button className="notice" key={n.id} onClick={() => action('/notifications/' + n.id + '/read', 'PATCH')}><Icon name="bell"/><span>{n.message}</span><small>{n.read_at ? '既読' : '未読'}</small></button>)}
            {!data.notifications.length && <p className="empty">通知はありません。</p>}
          </section>
        </>}
      </div>
    </main>
    {nav(true)}
    {modal && ['tasks','notes','communities','events'].includes(modal.type) && <EntityEditor key={modal.type + (modal.item?.id || 'new')} type={modal.type} item={modal.item} data={data} close={() => setModal(null)} save={save} remove={remove}/>}
    {modal?.type === 'suggestions' && <Suggestions note={modal.item} close={() => setModal(null)} refresh={refresh}/>}
    {modal?.type === 'detail' && <CommunityDetail item={modal.item} user={user} close={() => setModal(null)} edit={edit} refresh={refresh}/>}
  </div>
}

function App() {
  const [mode, updateMode] = useState(getMode)
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [authError, setAuthError] = useState('')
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
