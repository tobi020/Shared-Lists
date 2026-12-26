// Service Worker: Offline-Start, automatische Updates, Push-Mitteilungen.
//
// Updates brauchen keine Versionsnummer: Bei jedem Öffnen (und wenn die App aus
// dem Hintergrund zurückkommt) werden alle Dateien mit dem Server verglichen.
// Hat sich etwas geändert, wird der komplette Satz auf einmal ausgetauscht und
// die App bekommt Bescheid („update"). So mischen sich nie alte und neue Dateien.
//
// NEUE DATEI im Projekt? Hier eintragen, sonst fehlt sie offline (Test: `node --test`).

const SHELL = [
  '/', '/style.css', '/app.js', '/icons.js', '/covers.js', '/merge.js', '/gestures.js',
  '/util.js', '/dates.js', '/dates-ui.js', '/notes-ui.js', '/firebase-config.js',
  '/manifest.json', '/favicon.ico', '/icon-180.png', '/icon-192.png', '/icon-512.png',
]
const CACHE = 'holzstein-shell'
const SDK_CACHE = 'holzstein-firebase'
const SDK = 'https://www.gstatic.com/firebasejs/'
// Beim Entwickeln immer frische Dateien (zum Testen des echten Verhaltens: http://app.localhost:3001)
const DEV = ['localhost', '127.0.0.1'].includes(location.hostname)

self.addEventListener('install', e => {
  e.waitUntil(syncShell().catch(() => {}).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k !== SDK_CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})

// Holt alle Dateien frisch und tauscht sie gemeinsam aus. true = es gab Änderungen.
let running = null
function syncShell() {
  return (running ??= (async () => {
    const cache = await caches.open(CACHE)
    const fresh = await Promise.all(SHELL.map(async path => {
      const res = await fetch(path, { cache: 'no-cache' })
      if (!res.ok || res.redirected) throw new Error(`${path}: ${res.status}`)
      return [path, res]
    }))
    let changed = false, first = false
    for (const [path, res] of fresh) {
      const old = await cache.match(path)
      if (!old) first = true
      else if (!changed && !sameBytes(await old.arrayBuffer(), await res.clone().arrayBuffer())) changed = true
    }
    if (changed || first) await Promise.all(fresh.map(([path, res]) => cache.put(path, res)))
    return changed
  })().finally(() => { running = null }))
}

function sameBytes(a, b) {
  if (a.byteLength !== b.byteLength) return false
  const x = new Uint8Array(a), y = new Uint8Array(b)
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false
  return true
}

async function checkForUpdate() {
  try {
    if (await syncShell()) for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage('update')
  } catch { /* offline — beim nächsten Mal */ }
}

self.addEventListener('message', e => { if (e.data === 'check') e.waitUntil(checkForUpdate()) })

self.addEventListener('fetch', e => {
  const { request } = e
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  // Firebase-Bibliothek: Version steht in der Adresse, ändert sich also nie
  if (request.url.startsWith(SDK)) {
    e.respondWith(caches.open(SDK_CACHE).then(async cache => {
      const hit = await cache.match(request.url)
      if (hit) return hit
      const res = await fetch(request.url, { mode: 'cors', credentials: 'omit' })
      if (res.ok) cache.put(request.url, res.clone())
      return res
    }))
    return
  }
  if (url.origin !== location.origin || url.pathname.startsWith('/.netlify/')) return

  // App-Dateien aus dem Speicher (startet sofort, auch im Funkloch)
  const path = request.mode === 'navigate' ? '/' : url.pathname
  if (!SHELL.includes(path)) return
  const cached = () => caches.open(CACHE).then(cache => cache.match(path))
  e.respondWith(DEV ? fetch(request).catch(cached) : cached().then(hit => hit || fetch(request)))
})

// ── Push ───────────────────────────────────────────────────────────────────

self.addEventListener('push', e => {
  let data = {}
  try { data = e.data?.json() ?? {} } catch { /* leer */ }
  e.waitUntil(self.registration.showNotification(data.title || 'Holz&Stein', {
    body: data.body || '',
    tag: data.tag || 'holz-stein',
    renotify: true,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: { url: data.url || '/' },
    vibrate: [60, 40, 60],
  }))
})

self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (wins[0]) return wins[0].focus()
    // Nur eigene Seiten öffnen, egal was in der Mitteilung steht
    const url = new URL(e.notification.data?.url || '/', location.origin)
    return self.clients.openWindow(url.origin === location.origin ? url.href : '/')
  })())
})
