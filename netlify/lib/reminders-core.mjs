// Kern der Erinnerungen, ohne Netlify-Abhängigkeiten (dadurch testbar).
//
// Der Server darf nicht alle Räume auflisten (Datenbankregeln). Deshalb meldet die App
// einen Raum einmal an, sobald er Termine hat; hier wird nur diese Liste abgearbeitet.
import { reminderText, today, normalizeDates } from '../../dates.js'

export const ZONE = 'Europe/Berlin'
const FROM_HOUR = 9, UNTIL_HOUR = 22   // niemanden nachts wecken

export const validRoom = id => typeof id === 'string' && /^[\w-]{6,80}$/.test(id)

/** Firestore-REST-Werte ({ stringValue: … }) in normale JavaScript-Werte umwandeln. */
export function plain(v) {
  if (!v) return null
  if ('mapValue' in v) return fields(v.mapValue.fields)
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(plain)
  if ('integerValue' in v) return Number(v.integerValue)
  if ('nullValue' in v) return null
  return Object.values(v)[0]
}
export const fields = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, plain(v)]))

/** Liest nur, was für Erinnerungen nötig ist. null = Raum gibt es nicht. */
export async function fetchRoom(room, { projectId, apiKey }) {
  const mask = ['dates', 'projects', 'pushSubs'].map(f => `mask.fieldPaths=${f}`).join('&')
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/rooms/${room}?${mask}&key=${apiKey}`)
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`Firestore ${r.status}`)
  return fields((await r.json()).fields)
}

/** Heute fällige Mitteilungen eines Raums: [{ id, body }] */
export function dueReminders(doc, day) {
  const names = new Map((doc.projects || []).map(p => [String(p?.id), p?.name]))
  return normalizeDates(doc.dates).flatMap(d => {
    if (d.mute) return []
    if (d.kind === 'project') {
      if (!names.has(d.projectId)) return []
      d.title = names.get(d.projectId)
    }
    const body = reminderText(d, day)
    return body ? [{ id: `${d.id}@${d.date}`, body }] : []
  })
}

/** Stündlicher Lauf. Was heute schon verschickt wurde, steht in `sent/<tag>/<raum>`. */
export async function runReminders({ store, load, send, now = new Date(), siteUrl = '' }) {
  const day = today(now, ZONE)
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', hourCycle: 'h23' }).format(now))
  const result = { at: now.toISOString(), hour, rooms: 0, sent: 0, failed: 0 }
  if (hour >= FROM_HOUR && hour < UNTIL_HOUR) {
    for (const key of await store.list('rooms/')) {
      const room = key.slice('rooms/'.length)
      try {
        const doc = await load(room)
        if (!doc) { await store.delete(key); continue }
        result.rooms++
        const subs = Object.values(doc.pushSubs || {}).map(v => v?.sub).filter(Boolean)
        const sentKey = `sent/${day}/${room}`, done = new Set(await store.get(sentKey) || [])
        const due = dueReminders(doc, day).filter(r => !done.has(r.id))
        if (!subs.length || !due.length) continue
        for (const r of due) {
          // Erst vermerken, dann senden: lieber einmal zu wenig als doppelt
          done.add(r.id)
          await store.set(sentKey, [...done])
          result.sent += (await send(subs, { title: 'Holz&Stein', body: r.body, url: `${siteUrl}/?room=${room}`, tag: `termin-${r.id}` })).sent
        }
      } catch (e) { result.failed++; console.error('[reminders]', e.message) }
    }
    for (const key of await store.list('sent/')) if (!key.startsWith(`sent/${day}/`)) await store.delete(key)
  }
  await store.set('last-run', result)
  return result
}
