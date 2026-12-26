const key = 'focus-mock-api-v1'
const day = (offset = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function initial() {
  // Preserve the original local workspace when upgrading the mock.
  let old
  try { old = JSON.parse(localStorage.getItem('focus-workspace-v1')) } catch { /* fresh workspace */ }
  const user = { id: 1, name: '個人ワークスペース', email: 'demo@example.com' }
  const tasks = old?.tasks || [
    { id: 't1', title: '企画書の骨子をまとめる', priority: 'high', due: day(), done: false },
    { id: 't2', title: 'チームの進捗を確認する', priority: 'medium', due: day(), done: false },
    { id: 't3', title: '参考資料を整理する', priority: 'low', due: day(1), done: false },
  ]
  return {
    user, next: 1000,
    tasks: tasks.map((t, i) => ({ id: i + 1, title: t.title, description: '', due_at: t.due ? t.due + 'T18:00:00+09:00' : null, urgency: t.priority === 'high' ? 5 : t.priority === 'low' ? 2 : 3, importance: 4, is_completed: !!t.done, community: null })),
    notes: (old?.memos || [{ title: 'アイデアメモ', body: 'タスクを小さなステップに分けて整理する。' }]).map((n, i) => ({ ...n, id: i + 100 })),
    communities: (old?.communities || [{ title: 'プロジェクトチーム', description: 'チームの情報を共有する場所' }]).map((c, i) => ({ ...c, id: i + 200, name: c.name || c.title, role: 'owner', members_count: 1, invite_code: 'DEMO1234' })),
    notifications: (old?.notifications || [{ title: '今日のタスクを確認しましょう', read: false }]).map((n, i) => ({ id: 'n' + i, message: n.title, read_at: n.read ? new Date().toISOString() : null })),
    events: [],
  }
}
const fail = (status, message) => { const error = new Error(message); error.status = status; throw error }
export async function mockRequest(path, { method = 'GET', body = {} } = {}) {
  await new Promise(resolve => setTimeout(resolve, 100))
  let db
  try { db = JSON.parse(localStorage.getItem(key)) } catch { /* initialize */ }
  if (!db) db = initial()
  const url = new URL(path, 'http://mock.local')
  const parts = url.pathname.split('/').filter(Boolean)
  const [resource, itemId, action, memberId] = parts
  const persist = () => localStorage.setItem(key, JSON.stringify(db))
  const result = data => { persist(); return { data: structuredClone(data) } }
  const create = (collection, fields) => {
    const item = { ...fields, id: db.next++ }
    db[collection].push(item)
    return item
  }
  const task = fields => ({ urgency: 3, importance: 3, is_completed: false, due_at: null, community: null, ...fields, community: db.communities.find(c => c.id === fields.community_id) || null, priority: (fields.urgency || 3) * (fields.importance || 3) })
  if (resource === 'health') return result({ status: 'mock' })
  if (['login', 'register'].includes(resource)) return result({ user: { ...db.user, name: body.name || db.user.name, email: body.email || db.user.email }, token: 'mock-session' })
  if (resource === 'logout') return result(null)
  if (resource === 'me') return result(db.user)
  if (resource === 'calendar') {
    const date = url.searchParams.get('date')
    const month = url.searchParams.get('month')
    const oneDay = d => ({ date: d, events: db.events.filter(e => e.date === d), tasks: db.tasks.filter(t => t.due_at?.slice(0, 10) === d) })
    if (itemId === 'day') return result(oneDay(date))
    const [year, m] = month.split('-').map(Number)
    const count = new Date(year, m, 0).getDate()
    return result({ month, days: Array.from({ length: count }, (_, i) => oneDay(`${month}-${String(i + 1).padStart(2, '0')}`)) })
  }
  if (resource === 'ai') return result({ note_id: body.note_id || null, suggestions: ['必要な情報を集める', '作業を進める', '結果を確認する'].map(title => ({ title, description: null, due_at: null, estimated_minutes: 30, urgency: 3, importance: 3 })) })
  if (resource === 'tasks' && itemId === 'bulk' && method === 'POST') return result(body.tasks.map(t => create('tasks', task(t))))
  if (resource === 'communities' && itemId === 'join') {
    const c = db.communities.find(v => v.invite_code === body.invite_code)
    if (!c) fail(422, '招待コードを確認してください。')
    return result(c)
  }
  if (resource === 'notifications' && itemId === 'read-all') {
    db.notifications.forEach(n => { n.read_at ||= new Date().toISOString() })
    return result(null)
  }
  if (!['tasks', 'notes', 'communities', 'notifications', 'events'].includes(resource)) fail(404, '見つかりません。')
  const collection = db[resource]
  const item = collection.find(v => String(v.id) === itemId)
  if (itemId && !item) fail(404, '見つかりません。')
  if (resource === 'notifications' && action === 'read' && method === 'PATCH') {
    item.read_at ||= new Date().toISOString()
    return result(item)
  }
  if (method === 'GET') {
    if (itemId) return result(item)
    let items = [...collection]
    const status = url.searchParams.get('status')
    if (resource === 'tasks' && status && status !== 'all') items = items.filter(t => !!t.is_completed === (status === 'completed'))
    if (resource === 'tasks') items.sort((a, b) => (b.urgency * b.importance) - (a.urgency * a.importance) || (a.due_at || '9999').localeCompare(b.due_at || '9999'))
    if (resource === 'events') items = items.filter(e => e.date >= url.searchParams.get('from') && e.date <= url.searchParams.get('to'))
    const total = items.length
    const per = Number(url.searchParams.get('per_page') || 100)
    const page = Number(url.searchParams.get('page') || 1)
    const unread_count = db.notifications.filter(n => !n.read_at).length
    return { data: structuredClone(items.slice((page - 1) * per, page * per)), meta: { current_page: page, last_page: Math.max(1, Math.ceil(total / per)), per_page: per, total, unread_count } }
  }
  if (method === 'POST') {
    const fields = resource === 'tasks' ? task(body) : resource === 'communities' ? { ...body, role: 'owner', members_count: 1, invite_code: 'DEMO1234' } : body
    return result(create(resource, fields))
  }
  if (method === 'PATCH') {
    Object.assign(item, body)
    if (resource === 'tasks') {
      item.priority = item.urgency * item.importance
      if ('community_id' in body) item.community = db.communities.find(c => c.id === body.community_id) || null
    }
    return result(item)
  }
  if (method === 'DELETE') {
    db[resource] = collection.filter(v => v !== item)
    return result(null)
  }
  fail(400, '操作できません。')
}
