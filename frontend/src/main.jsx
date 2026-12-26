import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Icon } from './icons'
import { createMockData } from './mock'
import './style.css'

const navigation = [
  ['home', 'ホーム'], ['tasks', 'タスク'], ['memo', 'メモ'],
  ['community', 'コミュニティ'], ['bell', '通知'],
]
const priorityNames = { high: '高', medium: '中', low: '低' }
const rank = { high: 0, medium: 1, low: 2 }
const storageKey = 'focus-workspace-v1'
const id = () => crypto.randomUUID()
const dateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const formatDate = (value) => value ? new Date(`${value}T12:00:00`).toLocaleDateString('ja-JP', { month: 'short', day: 'numeric' }) : '期限なし'

function loadData() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey))
    if (data && ['tasks', 'memos', 'communities', 'notifications'].every(key => Array.isArray(data[key]))) return data
  } catch { /* Use the sample workspace if storage is unavailable. */ }
  return createMockData()
}

function TaskRow({ task, onToggle, onEdit }) {
  return <div className={`task-row ${task.done ? 'is-done' : ''}`}>
    <button className="check" aria-label={`${task.title}を${task.done ? '未完了に戻す' : '完了にする'}`} aria-pressed={task.done} onClick={() => onToggle(task.id)}>{task.done && '✓'}</button>
    <button className="task-content" onClick={() => onEdit(task)}>
      <strong>{task.title}</strong>
      <span className="task-meta">{task.category || '個人'} <span aria-hidden="true">·</span> {formatDate(task.due)}</span>
    </button>
    <span className={`priority priority-${task.priority}`}>優先 {priorityNames[task.priority]}</span>
  </div>
}

function Editor({ type, item, onClose, onSave, onDelete, onDecompose }) {
  const [form, setForm] = useState(item || { title: '', body: '', description: '', category: '個人', priority: 'medium', due: dateKey() })
  const [steps, setSteps] = useState([])
  const set = (key, value) => setForm(prev => ({ ...prev, [key]: value }))
  const label = { tasks: 'タスク', memos: 'メモ', communities: 'コミュニティ' }[type]
  useEffect(() => {
    const handler = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])
  return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <section className="dialog" role="dialog" aria-modal="true" aria-label={`${label}の編集`}>
      <div className="section-heading"><h2>{label}を{item ? '編集' : '追加'}</h2><button className="icon-button" onClick={onClose} aria-label="閉じる"><Icon name="close"/></button></div>
      <form onSubmit={e => { e.preventDefault(); if (form.title.trim()) onSave({ ...form, title: form.title.trim() }) }}>
        <label>タイトル<input autoFocus required value={form.title} onChange={e => set('title', e.target.value)} /></label>
        {type === 'tasks' && <>
          <label>カテゴリ<input value={form.category || ''} onChange={e => set('category', e.target.value)} /></label>
          <div className="form-grid">
            <label>優先順位<select value={form.priority} onChange={e => set('priority', e.target.value)}>{Object.entries(priorityNames).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label>
            <label>期限<input type="date" value={form.due || ''} onChange={e => set('due', e.target.value)} /></label>
          </div>
          <button type="button" className="secondary" disabled={!form.title.trim()} onClick={() => setSteps(['必要な情報を集める', '作業を小さな単位に分けて進める', '結果を確認する'])}><Icon name="spark" size={18}/> 分解案を表示</button>
          <p className="mock-notice">AI未接続です。表示される分解案は固定のサンプルです。</p>
          {steps.length > 0 && <div className="suggestion"><p>ローカルの分解案</p><ul>{steps.map(step => <li key={step}>{step}</li>)}</ul><button type="button" className="secondary" onClick={() => { onDecompose(steps); setSteps([]) }}>子タスクとして追加</button></div>}
        </>}
        {type === 'memos' && <label>本文<textarea rows="5" value={form.body || ''} onChange={e => set('body', e.target.value)}/></label>}
        {type === 'communities' && <label>説明<textarea rows="3" value={form.description || ''} onChange={e => set('description', e.target.value)}/></label>}
        <div className="dialog-actions">{item && <button type="button" className="delete" onClick={() => onDelete(item.id)}>削除</button>}<button className="primary" type="submit">保存する</button></div>
      </form>
    </section>
  </div>
}

function App() {
  const [data, setData] = useState(loadData)
  const [page, setPage] = useState('home')
  const [editor, setEditor] = useState(null)
  const [filter, setFilter] = useState('all')
  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(data)) } catch { /* Storage may be disabled. */ } }, [data])
  const today = dateKey()
  const sorted = [...data.tasks].sort((a, b) => Number(a.done) - Number(b.done) || (rank[a.priority] ?? 3) - (rank[b.priority] ?? 3) || (a.due || '9999').localeCompare(b.due || '9999'))
  const active = sorted.filter(t => !t.done)
  const focus = active.find(t => t.due && t.due <= today) || active[0]
  const todayTasks = sorted.filter(t => t.due === today)
  const unread = data.notifications.filter(n => !n.read).length
  const navigate = key => { setPage(key); setFilter('all'); window.scrollTo(0, 0) }
  const toggle = taskId => setData(d => ({ ...d, tasks: d.tasks.map(t => t.id === taskId ? { ...t, done: !t.done } : t) }))
  const edit = task => setEditor({ type: 'tasks', item: task })
  const add = type => setEditor({ type })
  const save = form => {
    const { type, item } = editor
    setData(d => ({ ...d, [type]: item ? d[type].map(v => v.id === item.id ? { ...v, ...form } : v) : [...d[type], { ...form, id: id(), ...(type === 'tasks' ? { done: false } : {}) }] }))
    setEditor(null)
  }
  const remove = itemId => { setData(d => ({ ...d, [editor.type]: d[editor.type].filter(v => v.id !== itemId) })); setEditor(null) }
  const decompose = steps => setData(d => ({ ...d, tasks: [...d.tasks, ...steps.map(title => ({ id: id(), title, category: '分解タスク', priority: 'medium', due: today, done: false }))] }))
  const nav = (mobile = false) => <nav className={mobile ? 'mobile-nav' : 'side-nav'} aria-label="メインナビゲーション">{navigation.map(([key, label]) =>
    <button key={key} className={page === key ? 'selected' : ''} aria-current={page === key ? 'page' : undefined} onClick={() => navigate(key)}><span className="nav-icon"><Icon name={key}/></span><span>{label}</span>{key === 'bell' && unread > 0 && <i className="dot"/>}</button>
  )}</nav>
  const rows = tasks => tasks.length ? tasks.map(t => <TaskRow key={t.id} task={t} onToggle={toggle} onEdit={edit}/>) : <p className="empty">表示するタスクはありません。</p>
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Icon name="spark" size={25}/></span><span>Focus</span></div>
      <div className="nav-caption">ワークスペース</div>
      {nav()}
      <div className="sidebar-footer"><span className="avatar">F</span><span><strong>個人ワークスペース</strong><small>ローカルモード</small></span></div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="mobile-brand"><span className="brand-mark"><Icon name="spark" size={20}/></span>Focus</div><span className="desktop-breadcrumb">ワークスペース <Icon name="arrow" size={15}/> {navigation.find(([key]) => key === page)?.[1]}</span>
        <button className="icon-button notification-button" aria-label="通知を開く" onClick={() => navigate('bell')}><Icon name="bell"/>{unread > 0 && <i className="dot"/>}</button>
      </header>
      <div className="content">
        {page === 'home' && <>
          <div className="page-heading"><div><div className="eyebrow">{new Date().toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })}</div><h1>今日のワークスペース</h1><p>今やることを、ひとつずつ。</p></div></div>
          <section className="focus-card">
            <div className="focus-art" aria-hidden="true"><span/><span/><span/><span/></div>
            <div className="focus-inner"><div className="focus-label"><Icon name="spark" size={18}/> いま集中すること</div>
              <h2>{focus?.title || 'すべて完了しました'}</h2>
              <p>{focus ? `${focus.category || '個人'} · ${formatDate(focus.due)} · 優先 ${priorityNames[focus.priority]}` : '新しいタスクを追加して始めましょう。'}</p>
              <button className="focus-button" onClick={() => focus ? edit(focus) : add('tasks')}>{focus ? 'タスクを開く' : 'タスクを追加'} <Icon name="arrow" size={17}/></button>
            </div>
          </section>
          <div className="stats">
            <div><span>今日のタスク</span><strong>{todayTasks.length}<small> 件</small></strong></div>
            <div><span>完了済み</span><strong>{todayTasks.filter(t => t.done).length}<small> 件</small></strong></div>
            <div><span>未完了</span><strong>{active.length}<small> 件</small></strong></div>
          </div>
          <section className="panel"><div className="section-heading"><div><div className="eyebrow">タスク一覧</div><h2>優先順位</h2></div><button className="text-button" onClick={() => navigate('tasks')}>すべて見る <Icon name="arrow" size={16}/></button></div>
            <div className="rows">{rows(sorted.slice(0, 4))}</div>
          </section>
          <button className="floating-add" onClick={() => add('tasks')}><Icon name="plus" size={20}/> タスクを追加</button>
        </>}
        {page === 'tasks' && <>
          <div className="page-heading section-heading"><div><div className="eyebrow">ワークスペース</div><h1>タスク</h1><p>優先順位を確認して進めましょう。</p></div><button className="primary" onClick={() => add('tasks')}><Icon name="plus" size={19}/> 追加</button></div>
          <section className="panel"><div className="filters">{[['all', 'すべて'], ['active', '未完了'], ['done', '完了']].map(([key, label]) => <button className={filter === key ? 'selected' : ''} key={key} onClick={() => setFilter(key)}>{label}</button>)}</div>
            <div className="rows">{rows(sorted.filter(t => filter === 'all' || (filter === 'done' ? t.done : !t.done)))}</div></section>
        </>}
        {(page === 'memo' || page === 'community') && (() => {
          const type = page === 'memo' ? 'memos' : 'communities'
          const label = page === 'memo' ? 'メモ' : 'コミュニティ'
          return <><div className="page-heading section-heading"><div><div className="eyebrow">ワークスペース</div><h1>{label}</h1><p>{page === 'memo' ? 'アイデアや情報を整理します。' : 'チームの情報をまとめます。'}</p></div><button className="primary" onClick={() => add(type)}><Icon name="plus" size={19}/> 追加</button></div>
            <div className="cards">{data[type].map(item => <button className="item-card" key={item.id} onClick={() => setEditor({ type, item })}><Icon name={page}/><strong>{item.title}</strong><span>{item.body || item.description}</span></button>)}</div>
            {!data[type].length && <p className="empty">まだ項目がありません。</p>}</>
        })()}
        {page === 'bell' && <>
          <div className="page-heading"><div className="eyebrow">ワークスペース</div><h1>通知</h1><p>新しいお知らせを確認します。</p></div>
          <section className="panel"><div className="section-heading"><h2>お知らせ</h2><button className="text-button" disabled={!unread} onClick={() => setData(d => ({ ...d, notifications: d.notifications.map(n => ({ ...n, read: true })) }))}>すべて既読にする</button></div>
            {data.notifications.map(n => <button className="notice" key={n.id} onClick={() => setData(d => ({ ...d, notifications: d.notifications.map(v => v.id === n.id ? { ...v, read: true } : v) }))}><Icon name="bell"/><span>{n.title}</span><small>{n.read ? '既読' : '未読'}</small></button>)}
          </section>
        </>}
      </div>
    </main>
    {nav(true)}
    {editor && <Editor key={editor.item?.id || editor.type} {...editor} onClose={() => setEditor(null)} onSave={save} onDelete={remove} onDecompose={decompose}/>}
  </div>
}

createRoot(document.getElementById('root')).render(<App/>)
