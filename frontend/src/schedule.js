const minute = 60000
const day = 1440 * minute
export const nowInJapan = (now = Date.now()) => new Date(now + 9 * 60 * minute).toISOString()
export const dateToday = (now = Date.now()) => nowInJapan(now).slice(0, 10)
export const dueTimestamp = (date, time) => date ? date + 'T' + (time || '23:59') + ':00+09:00' : null

export function urgency(due, now = Date.now()) {
  if (!due) return 1
  const remaining = Date.parse(due) - now
  if (remaining <= 3 * 60 * minute) return 5
  if (remaining <= day) return 4
  if (remaining <= 3 * day) return 3
  if (remaining <= 7 * day) return 2
  return 1
}

export function remainingLabel(due, now) {
  if (!due) return '締切なし'
  const remaining = Date.parse(due) - now
  if (remaining <= 0) return '期限超過'
  if (remaining >= day) return 'あと' + Math.floor(remaining / day) + '日'
  if (remaining >= 60 * minute) return 'あと' + Math.floor(remaining / (60 * minute)) + '時間'
  return 'あと' + Math.ceil(remaining / minute) + '分'
}

export function rankedTasks(tasks, manualOrder, now) {
  const order = new Map(manualOrder.map((id, index) => [id, index]))
  return [...tasks].sort((a, b) => {
    const manual = (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity)
    if (manual) return manual
    return urgency(b.due_at, now) * b.importance - urgency(a.due_at, now) * a.importance
      || (a.due_at ? Date.parse(a.due_at) : Infinity) - (b.due_at ? Date.parse(b.due_at) : Infinity)
      || String(a.id).localeCompare(String(b.id))
  })
}

export const minutesAt = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const clockAt = minutes => [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, '0')).join(':')
export const duration = event => minutesAt(event.end_time) - minutesAt(event.start_time)
export const commute = event => event.source !== 'google' && !event.task_id && (event.kind === 'train'
  || (!event.kind && /^(移動|通学|電車)(?:$|[\s：:（(])/.test(event.title)))
export function activeCommute(events, now) {
  const local = nowInJapan(now)
  const minute = minutesAt(local.slice(11, 16))
  return events.find(event => event.date === local.slice(0, 10) && commute(event)
    && minutesAt(event.start_time) <= minute && minute < minutesAt(event.end_time))
}
export const shortTitle = (title, length = 10) => {
  const chars = Array.from(title)
  return chars.length > length ? chars.slice(0, length).join('') + '…' : title
}
export const dateHeading = date => new Intl.DateTimeFormat('ja-JP', {
  month: 'long', day: 'numeric', weekday: 'short', timeZone: 'Asia/Tokyo',
}).format(new Date(date + 'T00:00:00+09:00')).replace(/\((.)\)/, ' ($1)')

// Use the same scale for card offsets, durations, and the clock axis.
export function layoutDay(events, minTargetMinutes = 0) {
  const sorted = events.filter(event => duration(event) > 0).sort((a, b) => minutesAt(a.start_time) - minutesAt(b.start_time))
  const lanes = []
  const entries = sorted.map(event => {
    const start = minutesAt(event.start_time)
    const end = minutesAt(event.end_time)
    const targetLength = Math.max(end - start, minTargetMinutes)
    const targetStart = Math.min(1440 - targetLength, Math.max(0, (start + end - targetLength) / 2))
    const targetEnd = targetStart + targetLength
    let lane = 0
    if (!commute(event)) {
      lane = lanes.findIndex(until => until <= targetStart)
      if (lane < 0) lane = lanes.length
      lanes[lane] = targetEnd
    }
    return { event, start, end, targetStart, targetEnd, lane }
  })
  const start = entries.length ? Math.floor(entries[0].start / 30) * 30 : 0
  const end = entries.length ? Math.ceil(Math.max(...entries.map(e => e.end)) / 30) * 30 : 0
  return { entries, start, end, lanes: Math.max(lanes.length, 1) }
}
