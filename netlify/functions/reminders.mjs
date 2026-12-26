// Läuft stündlich und verschickt fällige Termin-Erinnerungen (ab 9 Uhr deutscher Zeit).
import webpush from 'web-push'
import push from '../lib/push.js'
import { runReminders, fetchRoom } from '../lib/reminders-core.mjs'
import { openStore } from '../lib/store.mjs'
import { FIREBASE_CONFIG } from '../../firebase-config.js'

export default async () => {
  const result = await runReminders({
    store: openStore(),
    load: room => fetchRoom(room, FIREBASE_CONFIG),
    send: (subs, payload) => push.sendToAll(webpush, subs, payload),
    siteUrl: process.env.URL || '',
  })
  console.log('[reminders]', JSON.stringify(result))
}

export const config = { schedule: '0 * * * *' }
