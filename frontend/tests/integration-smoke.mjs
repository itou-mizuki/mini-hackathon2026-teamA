// Run explicitly against the local development API. Creates two synthetic users.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'

const base = process.env.API_BASE_URL || 'http://localhost:8000/api'
const password = randomBytes(24).toString('base64url')
const email = 'integration-' + randomUUID() + '@example.com'
const otherEmail = 'integration-' + randomUUID() + '@example.com'
let token, otherToken, taskId, noteId, communityId, eventId, bulkId
let passed = 0, failed = 0

async function api(path, method = 'GET', body, auth = token) {
  const response = await fetch(base + path, {
    method,
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  if (!response.ok) throw new Error(method + ' ' + path.split('?')[0] + ': HTTP ' + response.status)
  return response.status === 204 ? null : (await response.json()).data
}
async function check(name, fn) {
  try { await fn(); passed++; console.log('PASS', name) }
  catch (error) { failed++; console.log('FAIL', name, error.message); throw error }
}
const credentials = { email, password }
try {
  await check('health', async () => assert.equal((await api('/health')).status, 'ok'))
  await check('register', async () => {
    token = (await api('/register', 'POST', { name: '統合テスト', ...credentials, password_confirmation: password })).token
    assert.ok(token)
  })
  await check('logout and login', async () => {
    await api('/logout', 'POST'); token = null
    token = (await api('/login', 'POST', credentials)).token
    assert.equal((await api('/me')).email, email)
  })
  await check('task create and priority', async () => {
    const task = await api('/tasks', 'POST', { title: '統合テストタスク', urgency: 4, importance: 5, remind_at: new Date(Date.now() - 60000).toISOString() })
    taskId = task.id
    assert.equal(task.priority, 20)
  })
  await check('task edit and persistence', async () => {
    await api('/tasks/' + taskId, 'PATCH', { title: '統合テスト更新' })
    assert.equal((await api('/tasks/' + taskId)).title, '統合テスト更新')
  })
  await check('notification creation and read', async () => {
    let notices = []
    for (let i = 0; i < 18; i++) {
      notices = await api('/notifications')
      if (notices.some(n => n.task_id === taskId)) break
      await new Promise(resolve => setTimeout(resolve, 5000))
    }
    const notice = notices.find(n => n.task_id === taskId)
    assert.ok(notice, 'scheduler did not create reminder')
    assert.ok((await api('/notifications/' + notice.id + '/read', 'PATCH')).read_at)
    await api('/notifications/read-all', 'POST')
  })
  await check('task complete', async () => {
    assert.equal((await api('/tasks/' + taskId, 'PATCH', { is_completed: true })).is_completed, true)
  })
  await check('note create and task from note', async () => {
    noteId = (await api('/notes', 'POST', { title: '統合メモ', body: '構成を決める。資料を集める。' })).id
    bulkId = (await api('/tasks', 'POST', { title: 'メモから作成', note_id: noteId })).id
    assert.equal((await api('/notes/' + noteId)).title, '統合メモ')
  })
  await check('AI mock suggestions and reviewed bulk registration', async () => {
    const result = await api('/ai/task-suggestions', 'POST', { note_id: noteId })
    assert.ok(result.suggestions.length)
    const tasks = await api('/tasks/bulk', 'POST', { tasks: [{ title: '確認済みの案', note_id: noteId, urgency: 3, importance: 4 }] })
    assert.ok(tasks[0].id)
    await api('/tasks/' + tasks[0].id, 'DELETE')
  })
  await check('calendar and event', async () => {
    const date = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)
    eventId = (await api('/events', 'POST', { title: '統合予定', date, start_time: '10:00', end_time: '11:00', task_id: taskId })).id
    assert.ok((await api('/calendar/day?date=' + date)).events.some(e => e.id === eventId))
    assert.ok((await api('/calendar/month?month=' + date.slice(0, 7))).days.length)
  })
  await check('community create and join', async () => {
    const community = await api('/communities', 'POST', { name: '統合テストチーム' })
    communityId = community.id
    otherToken = (await api('/register', 'POST', { name: '統合テスト参加者', email: otherEmail, password, password_confirmation: password }, null)).token
    assert.equal((await api('/communities/join', 'POST', { invite_code: community.invite_code }, otherToken)).id, communityId)
    assert.equal((await api('/communities/' + communityId)).members_count, 2)
  })
  await check('task delete', async () => {
    await api('/tasks/' + taskId, 'DELETE'); taskId = null
  })
} catch { process.exitCode = 1 }
finally {
  // Clean up only resources created by this run. Accounts have no delete endpoint.
  for (const [path, id] of [['/events/', eventId], ['/tasks/', bulkId], ['/notes/', noteId], ['/communities/', communityId], ['/tasks/', taskId]]) {
    if (id && token) {
      try { await api(path + id, 'DELETE') } catch { console.log('Cleanup failed:', path) }
    }
  }
  for (const auth of [otherToken, token]) if (auth) {
    try { await api('/logout', 'POST', undefined, auth) } catch { console.log('Logout failed') }
  }
  console.log('Integration checks:', passed, 'passed,', failed, 'failed')
}
