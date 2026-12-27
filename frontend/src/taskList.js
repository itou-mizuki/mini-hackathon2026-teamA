export function filterTasks(tasks, filter) {
  if (filter === 'all') return tasks
  if (filter === 'personal') return tasks.filter(task => !task.community)
  return tasks.filter(task => String(task.community?.id) === filter)
}

export function readTaskLayout(storage, key) {
  try {
    return storage.getItem(key) === 'grid' ? 'grid' : 'list'
  } catch {
    return 'list'
  }
}

export function saveTaskLayout(storage, key, layout) {
  try { storage.setItem(key, layout) } catch { /* Keep the current selection in memory. */ }
}
