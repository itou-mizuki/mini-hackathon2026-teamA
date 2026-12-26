import test from 'node:test'
import assert from 'node:assert/strict'
import { dueTimestamp, layoutDay, rankedTasks, urgency } from '../src/schedule.js'

test('urgency changes at deadline boundaries and leaves saved manual order intact', () => {
  const now = Date.parse('2026-12-27T09:00:00+09:00')
  const task = { id: 1, importance: 5, due_at: '2026-12-27T15:00:00+09:00' }
  const other = { id: 2, importance: 5, due_at: '2026-12-27T11:00:00+09:00' }
  assert.equal(urgency(task.due_at, now), 4)
  assert.equal(urgency(task.due_at, now + 3 * 3600000), 5)
  assert.equal(urgency(null, now), 1)
  assert.deepEqual(rankedTasks([task, other], [], now).map(t => t.id), [2, 1])
  assert.deepEqual(rankedTasks([task, other], [1, 2], now + 3 * 3600000).map(t => t.id), [1, 2])
  assert.equal(dueTimestamp('2026-12-27', ''), '2026-12-27T23:59:00+09:00')
})

test('timeline shares clock coordinates and keeps travel behind overlapping tasks', () => {
  const event = (title, start_time, end_time, task_id) => ({ title, start_time, end_time, task_id })
  const { entries, start, end, lanes } = layoutDay([
    event('移動', '17:00', '18:00'),
    event('報告', '17:10', '17:20', 1),
    event('準備', '17:10', '17:30', 2),
    event('復習', '17:30', '18:00', 3),
  ])
  assert.deepEqual(entries.map(e => e.end - e.start), [60, 10, 20, 30])
  assert.deepEqual(entries.map(e => e.start - start), [0, 10, 10, 30])
  assert.equal(end - start, 60)
  assert.equal(lanes, 2)
})
