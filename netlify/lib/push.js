// Gemeinsames für alle Funktionen, die Push-Mitteilungen verschicken.

// Nur echte Push-Dienste anschreiben — sonst könnte man die Funktionen als Schleuder
// für Anfragen an beliebige Server missbrauchen.
const PUSH_HOSTS = [/(^|\.)googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/]
const MAX_SUBSCRIPTIONS = 20

function isPushEndpoint(endpoint) {
  try {
    const { protocol, hostname } = new URL(endpoint)
    return protocol === 'https:' && PUSH_HOSTS.some(re => re.test(hostname))
  } catch { return false }
}

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')

/** Verschickt eine Mitteilung an mehrere Geräte. Liefert { sent, expired: [endpoint] }. */
async function sendToAll(webpush, subscriptions, p = {}) {
  const { VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT = 'mailto:tobihsrs@gmail.com' } = process.env
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)
  const payload = JSON.stringify({ title: text(p.title, 80), body: text(p.body, 300), url: text(p.url, 300), tag: text(p.tag, 100) })
  const subs = [...new Map((Array.isArray(subscriptions) ? subscriptions : []).filter(s => s && isPushEndpoint(s.endpoint)).map(s => [s.endpoint, s])).values()]
  const expired = []
  let sent = 0
  await Promise.all(subs.slice(0, MAX_SUBSCRIPTIONS).map(async sub => {
    try {
      await webpush.sendNotification(sub, payload, { TTL: 86400, urgency: 'high' })
      sent++
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) expired.push(sub.endpoint)
      else console.error('[push]', new URL(sub.endpoint).host, err.statusCode, err.body || err.message)
    }
  }))
  return { sent, expired }
}

module.exports = { isPushEndpoint, sendToAll }
