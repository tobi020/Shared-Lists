// Verschickt Web-Push-Mitteilungen an die anderen Geräte eines Raums.
// Aufruf nur aus der App selbst: POST { subscriptions: [...], payload: { title, body, url, tag } }
const webpush = require('web-push')

const { VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT = 'mailto:tobihsrs@gmail.com' } = process.env

// Nur echte Push-Dienste anschreiben — sonst könnte man die Funktion als Schleuder
// für Anfragen an beliebige Server missbrauchen.
const PUSH_HOSTS = [/(^|\.)googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/]
const MAX_SUBSCRIPTIONS = 20

const reply = (statusCode, data) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')

function isPushEndpoint(endpoint) {
  try {
    const { protocol, hostname } = new URL(endpoint)
    return protocol === 'https:' && PUSH_HOSTS.some(re => re.test(hostname))
  } catch { return false }
}

function isSameSite({ headers = {} }) {
  if (!headers.origin) return true
  try { return new URL(headers.origin).host === headers.host } catch { return false }
}

exports.handler = async event => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Nur POST' })
  if (!isSameSite(event)) return reply(403, { error: 'Fremde Herkunft' })
  if (!VAPID_PUBLIC || !VAPID_PRIVATE) return reply(500, { error: 'VAPID-Schlüssel fehlen' })

  let data
  try { data = JSON.parse(event.body || '{}') } catch { return reply(400, { error: 'Ungültiges JSON' }) }

  const subs = (Array.isArray(data.subscriptions) ? data.subscriptions : [])
    .filter(s => s && isPushEndpoint(s.endpoint))
    .slice(0, MAX_SUBSCRIPTIONS)
  const p = data.payload || {}
  const payload = JSON.stringify({ title: text(p.title, 80), body: text(p.body, 300), url: text(p.url, 300), tag: text(p.tag, 100) })

  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)
  const expired = []
  let sent = 0
  await Promise.all(subs.map(async sub => {
    try {
      await webpush.sendNotification(sub, payload, { TTL: 86400, urgency: 'high' })
      sent++
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) expired.push(sub.endpoint)
      else console.error('[send-push]', new URL(sub.endpoint).host, err.statusCode, err.body || err.message)
    }
  }))
  return reply(200, { sent, expired })
}
