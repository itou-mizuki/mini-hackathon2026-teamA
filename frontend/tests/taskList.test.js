import test from 'node:test'
import assert from 'node:assert/strict'
import { filterTasks, readTaskLayout, saveTaskLayout } from '../src/taskList.js'

test('layout defaults to list and reloads the saved selection per account', () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
  assert.equal(readTaskLayout(storage, 'kaede'), 'list')
  saveTaskLayout(storage, 'kaede', 'grid')
  assert.equal(readTaskLayout(storage, 'kaede'), 'grid')
  assert.equal(readTaskLayout(storage, 'another-user'), 'list')
  saveTaskLayout(storage, 'kaede', 'list')
  assert.equal(readTaskLayout(storage, 'kaede'), 'list')
  const unavailable = { getItem() { throw new Error('storage blocked') }, setItem() { throw new Error('storage blocked') } }
  assert.equal(readTaskLayout(unavailable, 'kaede'), 'list')
  assert.doesNotThrow(() => saveTaskLayout(unavailable, 'kaede', 'grid'))
})

test('community and personal filters keep the same ordered records', () => {
  const ordered = [
    { id: 12, community: { id: 7, name: '大学' } },
    { id: 8, community: { id: 9, name: 'POSSE' } },
    { id: 17, community: null },
    { id: 3, community: { id: 7, name: '大学' } },
  ]
  assert.equal(filterTasks(ordered, 'all'), ordered)
  assert.deepEqual(filterTasks(ordered, '7'), [ordered[0], ordered[3]])
  assert.deepEqual(filterTasks(ordered, 'personal'), [ordered[2]])
  assert.deepEqual(filterTasks(ordered, 'unknown'), [])
})
