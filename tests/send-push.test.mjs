import { test } from 'node:test'
import assert from 'node:assert/strict'
import Module, { createRequire } from 'node:module'

// web-push wird erst bei Netlify installiert → hier durch eine Attrappe ersetzen
const calls = []
const fake = {
  setVapidDetails() {},
  async sendNotification(sub, payload) {
    if (sub.endpoint.includes('tot')) throw Object.assign(new Error('weg'), { statusCode: 410 })
    calls.push({ endpoint: sub.endpoint, payload: JSON.parse(payload) })
  },
}
const load = Module._load
Module._load = function (name, ...rest) { return name === 'web-push' ? fake : load.call(this, name, ...rest) }
Object.assign(process.env, { VAPID_PUBLIC: 'x', VAPID_PRIVATE: 'y' })
const { handler } = createRequire(import.meta.url)('../netlify/functions/send-push.js')

const post = (body, headers = { host: 'app.example', origin: 'https://app.example' }) => handler({ httpMethod: 'POST', headers, body: JSON.stringify(body) })
const sub = url => ({ endpoint: url, keys: {} })

test('schickt an Google (Samsung) und Apple (iPhone), meldet abgelaufene', async () => {
  calls.length = 0
  const r = await post({ subscriptions: [sub('https://fcm.googleapis.com/fcm/send/a'), sub('https://web.push.apple.com/b'), sub('https://fcm.googleapis.com/tot')], payload: { title: 'T', body: 'B', url: 'U', tag: 'X' } })
  assert.deepEqual(JSON.parse(r.body), { sent: 2, expired: ['https://fcm.googleapis.com/tot'] })
  assert.deepEqual(calls[0].payload, { title: 'T', body: 'B', url: 'U', tag: 'X' })
})

test('fremde Ziele werden ignoriert', async () => {
  calls.length = 0
  await post({ subscriptions: ['https://evil.example/x', 'http://fcm.googleapis.com/x', 'https://googleapis.com.evil.example/x', 'kaputt', 'http://169.254.169.254/'].map(sub) })
  assert.equal(calls.length, 0)
})

test('andere Webseiten, falsche Methode, kaputte Daten', async () => {
  assert.equal((await post({}, { host: 'app.example', origin: 'https://evil.example' })).statusCode, 403)
  assert.equal((await handler({ httpMethod: 'GET', headers: {} })).statusCode, 405)
  assert.equal((await handler({ httpMethod: 'POST', headers: {}, body: '{' })).statusCode, 400)
})
