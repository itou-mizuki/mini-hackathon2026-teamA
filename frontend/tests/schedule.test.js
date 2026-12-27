import test from 'node:test'
import assert from 'node:assert/strict'
import { activeCommute, dueTimestamp, layoutDay, rankedTasks, urgency } from '../src/schedule.js'
import { communityColor } from '../src/communityColor.js'

test('community colors depend on shared API identity instead of list position', () => {
  assert.equal(communityColor({ id: 1, name: '大学' }), '#D99A32')
  assert.equal(communityColor({ id: 2, name: 'POSSE' }), '#299B77')
  assert.equal(communityColor({ id: 3, name: '合唱サークル' }), '#9671CA')
  assert.equal(communityColor({ id: 42, name: '新しい分類' }), communityColor({ id: 42, name: '分類を改名' }))
  assert.equal(communityColor(null), null)
})

test('scenery has an active commute only inside the current local travel slot', () => {
  const ride = { title: '移動', date: '2026-12-27', start_time: '08:00', end_time: '09:00' }
  const at = time => Date.parse('2026-12-27T' + time + ':00+09:00')
  assert.equal(activeCommute([ride], at('07:59')), undefined)
  assert.equal(activeCommute([ride], at('08:00')), ride)
  assert.equal(activeCommute([ride], at('09:00')), undefined)
  assert.equal(activeCommute([{ ...ride, date: '2026-12-26' }], at('08:30')), undefined)
  assert.equal(activeCommute([{ ...ride, task_id: 2 }], at('08:30')), undefined)
  assert.equal(activeCommute([{ ...ride, source: 'google' }], at('08:30')), undefined)
})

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

test('compact cards keep their real times while short adjacent targets get separate lanes', () => {
  const { entries } = layoutDay([
    { title: '移動', start_time: '08:00', end_time: '09:00' },
    { title: '短い作業', start_time: '08:00', end_time: '08:10', task_id: 1 },
    { title: '次の作業', start_time: '08:10', end_time: '08:30', task_id: 2 },
    { title: '深夜の予定', start_time: '23:55', end_time: '23:59', task_id: 3 },
  ], 22)
  const [, short, next, late] = entries
  assert.equal(short.end - short.start, 10)
  assert.equal(next.start, short.end)
  assert.equal(short.targetEnd - short.targetStart, 22)
  assert.notEqual(short.lane, next.lane)
  assert.equal(late.targetEnd, 1440)
  assert.equal(late.targetEnd - late.targetStart, 22)
})
