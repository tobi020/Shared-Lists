// Verschickt eine Mitteilung an die anderen Geräte eines Raums.
// Aufruf nur aus der App selbst: POST { subscriptions: [...], payload: { title, body, url, tag } }
const webpush = require('web-push')
const { sendToAll } = require('../lib/push.js')

const reply = (statusCode, data) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })

function isSameSite({ headers = {} }) {
  if (!headers.origin) return true
  try { return new URL(headers.origin).host === headers.host } catch { return false }
}

exports.handler = async event => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Nur POST' })
  if (!isSameSite(event)) return reply(403, { error: 'Fremde Herkunft' })
  if (!process.env.VAPID_PUBLIC || !process.env.VAPID_PRIVATE) return reply(500, { error: 'VAPID-Schlüssel fehlen' })
  let data
  try { data = JSON.parse(event.body || '{}') } catch { return reply(400, { error: 'Ungültiges JSON' }) }
  return reply(200, await sendToAll(webpush, data.subscriptions, data.payload))
}
