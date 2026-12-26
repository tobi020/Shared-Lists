// Die App meldet hier einen Raum an, der Termine hat, damit er erinnert wird.
//   POST { room }  → { ok }          GET → letzter Lauf der Erinnerungen (zur Kontrolle)
import { fetchRoom, validRoom } from '../lib/reminders-core.mjs'
import { openStore } from '../lib/store.mjs'
import { FIREBASE_CONFIG } from '../../firebase-config.js'

const MAX_ROOMS = 500

export default async req => {
  const store = openStore()
  if (req.method === 'GET') return Response.json({ lastRun: await store.get('last-run') })
  if (req.method !== 'POST') return Response.json({ error: 'Nur GET/POST' }, { status: 405 })
  const origin = req.headers.get('origin')
  if (origin && new URL(origin).host !== new URL(req.url).host) return Response.json({ error: 'Fremde Herkunft' }, { status: 403 })

  const { room } = await req.json().catch(() => ({}))
  if (!validRoom(room)) return Response.json({ error: 'Ungültiger Raum' }, { status: 400 })
  if (!await store.get(`rooms/${room}`)) {
    if (!await fetchRoom(room, FIREBASE_CONFIG)) return Response.json({ error: 'Raum nicht gefunden' }, { status: 404 })
    if ((await store.list('rooms/')).length >= MAX_ROOMS) return Response.json({ error: 'Voll' }, { status: 507 })
    await store.set(`rooms/${room}`, { since: new Date().toISOString() })
  }
  return Response.json({ ok: true })
}
