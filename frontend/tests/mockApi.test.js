import test from 'node:test'
import assert from 'node:assert/strict'
import { mockRequest } from '../src/mockApi.js'

test('mock workspace supports task lifecycle, suggestions and calendar', async () => {
  const storage = new Map()
  globalThis.localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  }
  const call = (path, method, body) => mockRequest(path, { method, body })
  const { data: task } = await call('/tasks', 'POST', {
    title: 'テスト', urgency: 4, importance: 5, due_at: '2026-12-28T10:00:00+09:00',
  })
  assert.equal(task.priority, 20)
  const { data: updated } = await call('/tasks/' + task.id, 'PATCH', { is_completed: true })
  assert.equal(updated.is_completed, true)
  const { data: day } = await call('/calendar/day?date=2026-12-28')
  assert.ok(day.tasks.some(t => t.id === task.id))
  const { data: proposal } = await call('/ai/task-suggestions', 'POST', { text: 'テスト' })
  assert.ok(proposal.suggestions.length > 0)
  const { data: bulk } = await call('/tasks/bulk', 'POST', { tasks: [{ title: '確認済み', urgency: 3, importance: 4 }] })
  assert.equal(bulk[0].title, '確認済み')
  await call('/tasks/' + task.id, 'DELETE')
  await assert.rejects(call('/tasks/' + task.id), /見つかりません/)
  await call('/notifications/read-all', 'POST')
  const notifications = await call('/notifications')
  assert.equal(notifications.meta.unread_count, 0)
})
