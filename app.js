import { ICONS, ICON_NAMES, ICON_CATEGORIES, DEFAULT_LIST_ICONS, searchIcons, suggestIcon } from './icons.js'
import { COVER_PRESETS, coverSrc, defaultCover } from './covers.js'
import { mergeState, normalizeState, fromRemote, deepEqual, clone } from './merge.js'
import { initGestures, initSheetDrag, flip } from './gestures.js'

// ── Konfiguration ──────────────────────────────────────────────────────────

// Vorinstallierte Listen eines neuen Raums
const LIST_CONFIGS = {
  todo:         { label: 'Todo',       placeholder: 'Neue Aufgabe',         empty: 'Alles erledigt.' },
  kochliste:    { label: 'Kochliste',  placeholder: 'Rezept oder Zutat',    empty: 'Was kocht ihr als Nächstes?' },
  watchlist:    { label: 'Watchlist',  placeholder: 'Film oder Serie',      empty: 'Was wollt ihr sehen?' },
  'date-ideen': { label: 'Date Ideen', placeholder: 'Neue Date-Idee',       empty: 'Noch keine Ideen. Sei kreativ!' },
}
const DEFAULT_CONFIG = { label: 'Liste', placeholder: 'Neuer Eintrag', empty: 'Noch nichts drauf.' }

const STORAGE_KEY = 'claude-list-app-v1'      // + ":<raum>"; ohne Zusatz = Stand vor Dezember 2026
const FIREBASE_SDK = 'https://www.gstatic.com/firebasejs/10.12.2'
const PUSH_ENDPOINT = '/.netlify/functions/send-push'
// Öffentlicher VAPID-Schlüssel (der private liegt nur als Env-Variable bei Netlify)
const VAPID_PUBLIC_KEY = 'BIzaMgivZsLtIqYmsjAbU9De2QUFgbOuZT4ZwtHvDlvxfxxl2uDv8CXbumbR_l-7Dr4VJkLVaj03lHCqKu6k5dE'

const PRIORITY = { low: 'Normal', medium: 'Mittel', high: 'Hoch' }

// ── Kleine Helfer ──────────────────────────────────────────────────────────

const $ = id => document.getElementById(id)
const isPhone = matchMedia('(max-width: 700px)')
const isTouch = matchMedia('(hover: none) and (pointer: coarse)')
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)')
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const uuid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v); return true } catch (e) { console.warn('[Speicher]', e.message); return false } },
}

// Android/Samsung vibriert. iOS kennt keine Vibration, gibt aber beim Umlegen
// eines nativen Schalters einen Tick ab (von Apple in neueren Versionen für
// Skripte abgeschaltet — die Checkboxen sind deshalb echte Schalter, siehe _createRow).
let tickLabel = null
function haptic(kind = 'light') {
  if (!isTouch.matches) return
  if (navigator.vibrate) { navigator.vibrate({ light: 8, medium: 18, success: [10, 45, 16] }[kind]); return }
  if (!isIOS) return
  if (!tickLabel) {
    tickLabel = document.createElement('label')
    tickLabel.hidden = true
    tickLabel.innerHTML = '<input type="checkbox" switch tabindex="-1">'
    document.body.appendChild(tickLabel)
  }
  tickLabel.click()
}

/** Kinder eines Containers an eine Liste von Schlüsseln angleichen, ohne vorhandene Elemente neu zu bauen
 *  (so bleiben Eingaben, Fokus und Tastatur erhalten, wenn das andere Gerät etwas ändert). */
function reconcile(container, keys, create, update) {
  const want = new Set(keys)
  const have = new Map()
  for (const el of [...container.children]) want.has(el.dataset.key) ? have.set(el.dataset.key, el) : el.remove()
  let cursor = container.firstElementChild
  for (const key of keys) {
    let el = have.get(key)
    if (!el) { el = create(key); el.dataset.key = key; container.insertBefore(el, cursor) }
    else if (el === cursor) cursor = cursor.nextElementSibling
    else container.insertBefore(el, cursor)
    update(el, key)
  }
}

// ── Raum (steckt im Link: ?room=…) ─────────────────────────────────────────

const validRoom = id => (/^[\w-]{6,80}$/.test(id || '') ? id : null)

function resolveRoom() {
  const fromCookie = document.cookie.split('; ').find(c => c.startsWith('_listAppRoomId='))?.split('=')[1]
  // Vom Home-Bildschirm gestartet fehlt der Parameter. Cookie zuerst: den teilen
  // sich Safari und die installierte App auf dem iPhone, localStorage nicht.
  const id = validRoom(new URLSearchParams(location.search).get('room')) || validRoom(fromCookie) || validRoom(store.get('_listAppRoomId')) || uuid()
  const url = new URL(location.href)
  if (url.searchParams.get('room') !== id) {
    url.searchParams.set('room', id)
    history.replaceState(history.state, '', url)
  }
  return id
}

function loadLocal(room) {
  let raw = store.get(`${STORAGE_KEY}:${room}`)
  if (!raw) {
    // Übernahme aus der alten App-Version — nur, wenn der Stand zu diesem Raum gehört
    const lastRoom = store.get('_listAppRoomId')
    if (!lastRoom || lastRoom === room) raw = store.get(STORAGE_KEY)
  }
  try {
    const p = JSON.parse(raw)
    if (p && typeof p === 'object') {
      // Uralt-Format: { todo: [...], kochliste: [...] }
      const state = normalizeState(p.lists ? p : { listTypes: Object.keys(LIST_CONFIGS), lists: p })
      return { state, base: p._base ? normalizeState(p._base) : null, dirty: !!p._dirty }
    }
  } catch { /* beschädigt → wie neu */ }
  return { state: normalizeState({ listTypes: Object.keys(LIST_CONFIGS), lists: {} }), base: null, dirty: false }
}

// ── App ────────────────────────────────────────────────────────────────────

class ListApp {
  constructor() {
    this.room = resolveRoom()
    const local = loadLocal(this.room)
    this.state = local.state
    store.set('_listAppRoomId', this.room)
    document.cookie = `_listAppRoomId=${this.room}; path=/; max-age=31536000; SameSite=Lax`

    this.deviceId = store.get('_listAppDeviceId') || uuid()
    store.set('_listAppDeviceId', this.deviceId)

    // Sync
    this._base = local.base ?? clone(local.state)   // letzter gemeinsamer Stand
    this._dirty = local.dirty                       // lokale Änderungen noch nicht beim Server
    this._serverSeen = false
    this._snapSeq = 0
    this._subs = {}                                 // Push-Abos aller Geräte
    this._mySub = null
    this._deadSubs = new Set()

    // Oberfläche
    this.query = ''
    this.projectId = null
    this._open = new Set(JSON.parse(store.get('_listAppOpen') || 'null') || this.state.listTypes.slice(0, 1))
    this._settling = new Map()                      // gerade abgehakt, rutscht gleich nach unten
    this._draft = {}                                // Priorität/Foto im Eingabefeld je Liste
    this._images = new Map()
    this._imageJobs = new Map()

    this._initChrome()
    this._initSheets()
    this._initViewer()
    this._initSound()
    this._initCards()
    if (this.state.projects.some(p => p.id === history.state?.project)) this.projectId = history.state.project
    this.render()
    this._connect()
    this._initUpdates()
    this._initPush()
  }

  // ── Automatische Updates ───────────────────────

  // Der Service Worker vergleicht die App-Dateien mit dem Server und meldet neue
  // Versionen. Passt es gerade, lädt sich die App unauffällig neu, sonst fragt sie.
  _initUpdates() {
    const sw = navigator.serviceWorker
    if (!sw) return
    const hadController = !!sw.controller
    sw.register('./sw.js').catch(e => console.warn('[SW]', e.message))
    sw.addEventListener('message', e => { if (e.data === 'update') this._onUpdate() })
    sw.addEventListener('controllerchange', () => { if (hadController) this._onUpdate() })
    const check = () => { if (!document.hidden) { sw.controller?.postMessage('check'); sw.ready.then(r => r.update()).catch(() => {}) } }
    setTimeout(check, 1500)
    document.addEventListener('visibilitychange', check)
    setInterval(check, 30 * 60 * 1000)
  }

  _onUpdate() {
    const typing = document.activeElement?.matches('input:not([type=checkbox]), textarea') || [...document.querySelectorAll('.add input')].some(i => i.value)
    const busy = typing || this._dragging || this.query || document.querySelector('dialog[open]') || !$('viewer').hidden || Object.values(this._draft).some(d => d.photo)
    const last = Number(sessionStorage.getItem('_listAppReload') || 0)
    const reload = () => { sessionStorage.setItem('_listAppReload', Date.now()); location.reload() }
    if (!busy && Date.now() - last > 60000) reload()
    else this._toast('Neue Version ist da', 'Neu laden', reload, 60000)
  }

  // ── Speichern ──────────────────────────────────

  _persist() {
    store.set(`${STORAGE_KEY}:${this.room}`, JSON.stringify({ ...this.state, _base: this._base, _dirty: this._dirty }))
  }

  /** Nach jeder Änderung am State aufrufen. */
  _commit() {
    this._dirty = true
    this._persist()
    this.render()
    this._schedulePush()
  }

  /** Änderung mit „Rückgängig". Macht nur diese Änderung rückgängig, nicht was seitdem sonst passiert ist. */
  _undoable(label, change) {
    const before = clone(this.state)
    change()
    const after = clone(this.state)
    this._commit()
    this._toast(label, 'Rückgängig', () => {
      this.state = mergeState(after, before, this.state)
      haptic('light')
      this._commit()
    })
  }

  // ── Echtzeit-Sync ──────────────────────────────

  async _connect() {
    try {
      const [{ initializeApp }, fs, { FIREBASE_CONFIG }] = await Promise.all([
        import(`${FIREBASE_SDK}/firebase-app.js`),
        import(`${FIREBASE_SDK}/firebase-firestore.js`),
        import('./firebase-config.js'),
      ])
      this._fs = fs
      this._db = fs.getFirestore(initializeApp(FIREBASE_CONFIG))
      this._ref = fs.doc(this._db, 'rooms', this.room)
      this._listen()
      this._uploadPendingImages()
    } catch (e) {
      console.warn('[Sync] nicht erreichbar:', e.message)
      this._setSync('offline')
      clearTimeout(this._connectTimer)
      this._connectTimer = setTimeout(() => this._connect(), 15000)
    }
  }

  _listen() {
    this._unlisten?.()
    this._unlisten = this._fs.onSnapshot(this._ref, { includeMetadataChanges: true }, snap => {
      if (!snap.exists()) {
        if (snap.metadata.fromCache) { this._setSync('offline'); return }
        // Neuer Raum: eigenen Stand hochladen, damit der geteilte Link ihn zeigt
        this._serverSeen = true
        this._schedulePush(0)
        return
      }
      if (!snap.metadata.fromCache) this._serverSeen = true
      this._ingest(snap.data())
      this._setSync(snap.metadata.fromCache ? 'offline' : this._dirty ? 'syncing' : 'synced')
    }, err => {
      console.error('[Sync]', err)
      this._setSync('error')
      setTimeout(() => this._listen(), 30000)
    })
  }

  /** Server-Stand mit dem eigenen zusammenführen. */
  _ingest(raw) {
    this._snapSeq++
    this._subs = raw.pushSubs && typeof raw.pushSubs === 'object' ? raw.pushSubs : {}
    const remote = fromRemote(raw, this._base)
    const merged = mergeState(this._base, this.state, remote)
    const changed = !deepEqual(merged, this.state)
    this._base = remote
    this.state = merged
    this._dirty = !deepEqual(merged, remote)
    this._persist()
    if (changed) this.render()
    const subMissing = this._mySub && !Object.values(this._subs).some(v => v?.sub?.endpoint === this._mySub.endpoint)
    if (this._dirty || subMissing) this._schedulePush()
  }

  _schedulePush(delay = 250) {
    this._pushWanted = true
    this._setSync('syncing')
    clearTimeout(this._pushTimer)
    this._pushTimer = setTimeout(() => this._flush(), delay)
  }

  async _flush() {
    if (this._pushing || !this._pushWanted || !this._serverSeen) return
    if (!navigator.onLine) { this._setSync('offline'); return }
    this._pushing = true
    this._pushWanted = false
    const sent = clone(this.state), base = this._base, seq = this._snapSeq
    let written = null
    try {
      // In einer Transaktion: lesen, abgleichen, schreiben — nie blind überschreiben
      await this._fs.runTransaction(this._db, async tx => {
        const snap = await tx.get(this._ref)
        const raw = snap.exists() ? snap.data() : null
        written = raw ? mergeState(base, sent, fromRemote(raw, base)) : sent
        tx.set(this._ref, {
          ...raw, ...clone(written),
          pushSubs: this._mergeSubs(raw?.pushSubs),
          _writtenBy: this.deviceId,
          updatedAt: this._fs.serverTimestamp(),
        })
      })
      this._retries = 0
      if (seq === this._snapSeq) {
        const now = mergeState(sent, this.state, written)
        const changed = !deepEqual(now, this.state)
        this.state = now
        this._base = written
        if (changed) this.render()
      }
      this._dirty = !deepEqual(this.state, this._base)
      this._persist()
    } catch (e) {
      this._pushWanted = true
      const offline = !navigator.onLine || e.code === 'unavailable' || /offline|network/i.test(e.message)
      if (!offline) console.error('[Sync] Schreiben fehlgeschlagen:', e)
      this._setSync(offline ? 'offline' : 'error')
      this._retries = (this._retries || 0) + 1
      clearTimeout(this._pushTimer)
      this._pushTimer = setTimeout(() => this._flush(), Math.min(60000, 2000 * 2 ** this._retries))
      return
    } finally { this._pushing = false }
    if (this._pushWanted || this._dirty) this._schedulePush()
    else this._setSync('synced')
  }

  _setSync(status) {
    const label = { synced: 'Alles synchron', syncing: 'Wird gespeichert', offline: 'Offline', error: 'Sync-Fehler' }[status]
    const el = $('sync')
    if (el.dataset.status === status) return
    el.dataset.status = status
    el.title = status === 'offline' ? 'Offline – Änderungen werden gespeichert und später synchronisiert' : label
    el.querySelector('span').textContent = label
  }

  // ── Listen, Einträge, Projekte ─────────────────

  _label(lt) { return this.state.listNames[lt] || LIST_CONFIGS[lt]?.label || DEFAULT_CONFIG.label }
  _config(lt) { return LIST_CONFIGS[lt] || DEFAULT_CONFIG }
  _icon(lt) { return ICONS[this.state.listIcons[lt]] || ICONS[DEFAULT_LIST_ICONS[lt]] || ICONS.list }
  _items(lt) { return this.state.lists[lt] || [] }
  _item(lt, id) { return this._items(lt).find(i => i.id === id) }
  _project(id = this.projectId) { return this.state.projects.find(p => p.id === id) || null }
  _projectOf(lt) { return this.state.projects.find(p => p.listTypes.includes(lt)) || null }

  addItem(lt, text) {
    text = text.trim()
    if (!text || !this.state.lists[lt]) return
    const { priority = 'low', photo = null } = this._draft[lt] || {}
    delete this._draft[lt]
    if (photo) this._saveImage(photo.id, photo.dataURL)
    this.state.lists[lt].push({ id: uuid(), text, completed: false, createdAt: Date.now(), priority, listType: lt, tags: [], notes: '', image: photo?.id ?? null })
    this._commit()
    haptic('light')
    this._sound('add')
    this._sendPush(`${this._name()} hat „${text}“ in ${this._label(lt)} hinzugefügt.`)
  }

  toggleItem(lt, id) {
    const item = this._item(lt, id)
    if (!item) return
    this._settling.set(id, item.completed)   // erst abhaken, dann nach unten rutschen
    item.completed = !item.completed
    this._commit()
    if (navigator.vibrate) haptic(item.completed ? 'success' : 'light')
    this._sound(item.completed ? 'check' : 'uncheck')
    setTimeout(() => { this._settling.delete(id); this.render() }, 420)
    if (item.completed) this._sendPush(`${this._name()} hat „${item.text}“ in ${this._label(lt)} abgehakt.`)
  }

  deleteItem(lt, id) {
    if (!this._item(lt, id)) return
    this._undoable('Eintrag gelöscht', () => { this.state.lists[lt] = this._items(lt).filter(i => i.id !== id) })
  }

  clearCompleted(lt) {
    const n = this._items(lt).filter(i => i.completed).length
    this._undoable(`${plural(n, 'Eintrag', 'Einträge')} gelöscht`, () => { this.state.lists[lt] = this._items(lt).filter(i => !i.completed) })
  }

  _dropItem({ id, fromList, toList, order }) {
    const item = this._item(fromList, id)
    if (!item || !this.state.lists[toList]) { this.render(); return }
    if (fromList !== toList) {
      this.state.lists[fromList] = this._items(fromList).filter(i => i.id !== id)
      this.state.lists[toList].push({ ...item, listType: toList })
      this._toast(`Nach „${this._label(toList)}“ verschoben`)
    }
    // Reihenfolge der Anzeige übernehmen; ein frisch hereingezogener Eintrag landet hinten
    const pos = new Map(order.map((k, i) => [k, i]))
    const before = this._items(toList).map(i => i.id).join()
    this.state.lists[toList].sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6))
    if (fromList === toList && before === this._items(toList).map(i => i.id).join()) { this.render(); return }
    this._commit()
  }

  _dropList({ lt, projectId, order }) {
    this._hideHint()
    if (projectId) { this._moveList(lt, projectId); return }
    // Nur die sichtbaren Listen tauschen untereinander die Plätze
    const project = this._project()
    const target = project ? project.listTypes : this.state.listTypes
    const visible = new Set(order), queue = [...order]
    const next = target.map(k => (visible.has(k) ? queue.shift() : k))
    project ? (project.listTypes = next) : (this.state.listTypes = next)
    this._commit()
  }

  _moveList(lt, projectId) {
    const p = this._project(projectId)
    this._undoable(p ? `„${this._label(lt)}“ liegt jetzt in „${p.name}“` : `„${this._label(lt)}“ aus dem Projekt gelöst`, () => {
      this.state.projects.forEach(pr => { pr.listTypes = pr.listTypes.filter(k => k !== lt) })
      p?.listTypes.push(lt)
    })
  }

  async addList(projectId = this.projectId) {
    const res = await this._ask({ title: 'Neue Liste', placeholder: 'Name, z. B. Einkaufsliste', ok: 'Erstellen', icon: 'list' })
    if (!res) return null
    const lt = `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    this.state.listTypes.push(lt)
    this.state.lists[lt] = []
    this.state.listNames[lt] = res.value
    this.state.listIcons[lt] = res.icon
    this._project(projectId)?.listTypes.push(lt)
    this._setOpen(lt, true)
    this._commit()
    haptic('success')
    this._reveal(lt)
    return lt
  }

  async renameList(lt) {
    const res = await this._ask({ title: 'Liste umbenennen', value: this._label(lt) })
    if (!res || !this.state.lists[lt]) return
    this.state.listNames[lt] = res.value
    this._commit()
  }

  async deleteList(lt) {
    const n = this._items(lt).length
    if (n && !await this._confirm(`„${this._label(lt)}“ löschen?`, `${plural(n, 'Eintrag wird', 'Einträge werden')} mitgelöscht – auf allen Geräten.`, 'Liste löschen')) return
    this._undoable('Liste gelöscht', () => {
      this.state.listTypes = this.state.listTypes.filter(k => k !== lt)
      delete this.state.lists[lt]
      delete this.state.listNames[lt]
      delete this.state.listIcons[lt]
      this.state.projects.forEach(p => { p.listTypes = p.listTypes.filter(k => k !== lt) })
    })
  }

  async pickListIcon(lt) {
    const key = await this._pickIcon(this.state.listIcons[lt] || DEFAULT_LIST_ICONS[lt] || 'list')
    if (!key || !this.state.lists[lt]) return
    this.state.listIcons[lt] = key
    this._commit()
  }

  async addProject() {
    const res = await this._ask({ title: 'Neues Projekt', placeholder: 'Name, z. B. Neapelreise', ok: 'Erstellen' })
    if (!res) return
    this.state.projects.push({ id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: res.value, image: null, coverPreset: null, listTypes: [] })
    this._commit()
    haptic('success')
  }

  async renameProject(id) {
    const res = await this._ask({ title: 'Projekt umbenennen', value: this._project(id).name })
    const p = this._project(id)
    if (!res || !p) return
    p.name = res.value
    this._commit()
  }

  async deleteProject(id) {
    const p = this._project(id), n = p.listTypes.length
    const text = n ? `${n === 1 ? 'Die enthaltene Liste bleibt' : `Die ${n} enthaltenen Listen bleiben`} erhalten und ${n === 1 ? 'liegt' : 'liegen'} danach wieder auf der Startseite.` : 'Das Projekt ist leer.'
    if (!await this._confirm(`„${p.name}“ löschen?`, text, 'Projekt löschen')) return
    if (this.projectId === id) this.closeProject()
    this._undoable('Projekt gelöscht', () => { this.state.projects = this.state.projects.filter(x => x.id !== id) })
  }

  _setCover(id, cover) {
    const p = this._project(id)
    if (!p) return
    Object.assign(p, { image: null, coverPreset: null }, cover)
    this._commit()
  }

  // ── Navigation ─────────────────────────────────

  openProject(id) {
    // Eigener Verlaufseintrag: Zurück-Geste (iPhone) und Zurück-Taste (Samsung) führen auf die Startseite
    history.pushState({ project: id }, '')
    this._showProject(id)
  }

  closeProject() {
    if (history.state?.project) history.back()
    else this._showProject(null)
  }

  _showProject(id, animate = true) {
    if (id && !this._project(id)) id = null
    if (id === this.projectId) return
    const from = this.projectId
    const tileImg = key => document.querySelector(`.tile[data-key="${CSS.escape(key)}"] .cover`)
    const update = () => {
      this.projectId = id
      this._clearSearch()
      if (id) {
        this._homeScroll = $('scroller').scrollTop
        const lists = this._project(id).listTypes
        if (lists.length === 1) this._setOpen(lists[0], true)
      }
      this.render()
      $('scroller').scrollTop = id ? 0 : this._homeScroll || 0
      if (!id && from) { const el = tileImg(from); if (el) el.style.viewTransitionName = 'cover' }
    }
    if (!animate || !document.startViewTransition || calmMotion.matches || document.hidden) { update(); return }
    // Titelbild wächst aus der Kachel in den Kopf (und zurück)
    const el = id && tileImg(id)
    if (el) el.style.viewTransitionName = 'cover'
    const html = document.documentElement
    html.classList.add('vt-nav')
    html.dataset.vt = id ? 'in' : 'out'
    const vt = document.startViewTransition(() => { if (el) el.style.viewTransitionName = ''; update() })
    vt.finished.catch(() => {}).then(() => {
      html.classList.remove('vt-nav')
      document.querySelectorAll('.tile .cover').forEach(c => { c.style.viewTransitionName = '' })
    })
  }

  // ── Darstellung ────────────────────────────────

  render() {
    if (this._dragging) { this._renderLater = true; return }
    const q = this.query.toLowerCase()
    if (this.projectId && !this._project()) this.projectId = null
    const project = q ? null : this._project()

    this._renderHero(project)

    const showTiles = !q && !project && this.state.projects.length > 0
    $('projects').hidden = !showTiles
    if (showTiles) reconcile($('tiles'), this.state.projects.map(p => p.id), () => this._createTile(), (el, id) => this._updateTile(el, id))

    const grouped = new Set(this.state.projects.flatMap(p => p.listTypes))
    let keys
    if (q) keys = this.state.listTypes.filter(lt => this._matches(lt).length || this._label(lt).toLowerCase().includes(q))
    else if (project) keys = project.listTypes
    else keys = this.state.listTypes.filter(lt => !grouped.has(lt))

    $('lists-title').textContent = q ? 'Treffer' : 'Listen'
    $('lists-title').hidden = !q && !showTiles
    reconcile($('cards'), keys, lt => this._createCard(lt), (el, lt) => this._updateCard(el, lt))

    const empty = $('empty-page')
    empty.hidden = keys.length > 0
    if (!keys.length) {
      empty.innerHTML = q ? `${ICONS.inbox}<p>Nichts gefunden für „${esc(this.query)}“.</p>`
        : `${ICONS.inbox}<p>${project ? 'Noch keine Liste in diesem Projekt.' : this.state.projects.length ? 'Alle Listen liegen in Projekten.' : 'Noch keine Listen.'}</p><button class="btn quiet" type="button" data-action="new-list">Liste anlegen</button>`
    }
    $('drag-hint').hidden = !isTouch.matches || !!q || !!project || keys.length < 2 || !!store.get('_listAppHintSeen')
  }

  _hideHint() { store.set('_listAppHintSeen', '1'); $('drag-hint').hidden = true }

  _coverImg(img, p) {
    const key = p.image || p.coverPreset || defaultCover(p.id)
    if (img.dataset.cover === key) return
    img.dataset.cover = key
    if (!p.image) { img.src = coverSrc(key); return }
    img.removeAttribute('src')
    this._loadImage(p.image).then(url => { if (img.dataset.cover === key) img.src = url || coverSrc(defaultCover(p.id)) })
  }

  _projectSummary(p) {
    if (!p.listTypes.length) return 'Noch leer'
    const open = p.listTypes.reduce((n, lt) => n + this._items(lt).filter(i => !i.completed).length, 0)
    return `${plural(p.listTypes.length, 'Liste', 'Listen')} · ${open} offen`
  }

  _renderHero(p) {
    const hero = $('hero')
    hero.hidden = !p
    document.body.classList.toggle('in-project', !!p)
    if (!p) return
    if (!hero.firstChild) {
      hero.innerHTML = `
        <img class="cover" alt="" />
        <button class="glass round" type="button" data-action="close-project" aria-label="Zurück zur Startseite">${ICONS.back}</button>
        <button class="glass round" type="button" data-action="project-menu" aria-label="Projekt-Optionen">${ICONS.more}</button>
        <div class="hero-text"><h2></h2><p></p></div>`
    }
    hero.dataset.key = p.id
    this._coverImg(hero.querySelector('img'), p)
    hero.querySelector('h2').textContent = p.name
    hero.querySelector('.hero-text p').textContent = this._projectSummary(p)
  }

  _createTile() {
    const el = document.createElement('article')
    el.className = 'tile'
    el.innerHTML = `
      <button class="tile-open" type="button" data-action="open-project"><img class="cover" alt="" /><span class="tile-text"><b></b><small></small></span></button>
      <button class="glass round small" type="button" data-action="project-menu" aria-label="Projekt-Optionen">${ICONS.more}</button>`
    return el
  }

  _updateTile(el, id) {
    const p = this._project(id)
    this._coverImg(el.querySelector('img'), p)
    el.querySelector('b').textContent = p.name
    el.querySelector('small').textContent = this._projectSummary(p)
  }

  _createCard(lt) {
    const el = document.createElement('article')
    el.className = 'card'
    el.innerHTML = `
      <div class="card-head">
        <button class="icon-tile no-drag" type="button" data-action="pick-icon" aria-label="Icon ändern"></button>
        <button class="card-title" type="button" data-action="toggle-card"><b></b><small></small></button>
        <button class="icon-btn no-drag" type="button" data-action="card-menu" aria-label="Listen-Optionen">${ICONS.more}</button>
        <button class="chev" type="button" data-action="toggle-card" tabindex="-1" aria-hidden="true">${ICONS.chevron}</button>
      </div>
      <div class="card-body"><div>
        <div class="rows"></div>
        <p class="card-empty"></p>
        <form class="add" autocomplete="off">
          <button class="icon-btn add-prio" type="button" data-action="cycle-prio">${ICONS.prio}</button>
          <input type="text" maxlength="500" enterkeyhint="send" autocapitalize="sentences" />
          <button class="icon-btn add-photo" type="button" data-action="add-photo" aria-label="Foto anhängen">${ICONS.camera}</button>
          <button class="add-send" type="submit" aria-label="Hinzufügen">${ICONS.arrowUp}</button>
        </form>
        <button class="clear-done" type="button" data-action="clear-done"></button>
      </div></div>`
    el.querySelector('.add input').placeholder = this._config(lt).placeholder
    return el
  }

  _updateCard(el, lt) {
    const items = this._items(lt)
    const done = items.filter(i => i.completed).length
    const open = items.length - done
    const q = this.query
    const isOpen = !!q || this._open.has(lt) || !isPhone.matches
    const fresh = !el.dataset.ready
    el.dataset.ready = '1'

    const icon = this._icon(lt), tile = el.querySelector('.icon-tile')
    if (tile._icon !== icon) { tile.innerHTML = icon; tile._icon = icon }
    el.querySelector('.card-title b').textContent = this._label(lt)
    const inProject = q && this._projectOf(lt)
    el.querySelector('.card-title small').textContent = inProject ? `in ${inProject.name}`
      : !items.length ? 'Leer' : !open ? 'Alles erledigt' : done ? `${open} offen · ${done} erledigt` : `${open} offen`

    el.classList.toggle('open', isOpen)
    el.querySelector('.card-title').setAttribute('aria-expanded', isOpen)
    el.querySelector('.card-body').inert = !isOpen

    // Offene zuerst, Erledigte unten
    const isDone = i => (this._settling.has(i.id) ? this._settling.get(i.id) : i.completed)
    const visible = q ? this._matches(lt) : items
    const sorted = [...visible.filter(i => !isDone(i)), ...visible.filter(isDone)]
    const byId = new Map(sorted.map(i => [i.id, i]))
    const rows = el.querySelector('.rows')
    const update = () => reconcile(rows, sorted.map(i => i.id), () => {
      const row = this._createRow()
      if (!fresh && isOpen && !calmMotion.matches) row.animate([{ opacity: 0, transform: 'scale(.96)' }, {}], { duration: 260, easing: 'ease-out' })
      return row
    }, (row, id) => this._updateRow(row, byId.get(id)))
    isOpen && !fresh ? flip([...rows.children], update) : update()

    const empty = el.querySelector('.card-empty')
    empty.hidden = visible.length > 0
    empty.textContent = q ? 'Kein passender Eintrag.' : this._config(lt).empty

    const clear = el.querySelector('.clear-done')
    clear.hidden = !done || !!q
    clear.textContent = `Erledigte löschen (${done})`

    this._updateDraft(el, lt)
  }

  _updateDraft(el, lt) {
    const { priority = 'low', photo } = this._draft[lt] || {}
    const prio = el.querySelector('.add-prio')
    prio.dataset.priority = priority
    prio.setAttribute('aria-label', `Priorität: ${PRIORITY[priority]}`)
    const btn = el.querySelector('.add-photo')
    if ((btn.dataset.photo || '') !== (photo?.id || '')) {
      btn.dataset.photo = photo?.id || ''
      btn.innerHTML = photo ? `<img src="${photo.dataURL}" alt="" />` : ICONS.camera
      btn.setAttribute('aria-label', photo ? 'Angehängtes Foto entfernen' : 'Foto anhängen')
    }
  }

  _createRow() {
    const row = document.createElement('div')
    row.className = 'row'
    // „switch": auf dem iPhone ein nativer Schalter (unsichtbar über dem Kreis) — nur der tickt beim Antippen
    row.innerHTML = `
      <button class="row-delete" type="button" data-action="delete-item" tabindex="-1">${ICONS.trash}<span>Löschen</span></button>
      <div class="row-fg">
        <label class="check no-drag"><input type="checkbox" switch /><i>${ICONS.check}</i></label>
        <button class="row-main" type="button" data-action="edit-item"><span class="row-text"></span><span class="row-notes"></span><span class="row-tags"></span></button>
        <button class="thumb no-drag" type="button" data-action="view-photo" aria-label="Foto ansehen" hidden><img alt="" /></button>
        <button class="icon-btn row-x" type="button" data-action="delete-item" aria-label="Löschen">${ICONS.trash}</button>
      </div>`
    return row
  }

  _updateRow(row, item) {
    const box = row.querySelector('input')
    if (box.checked !== item.completed) box.checked = item.completed
    const sig = JSON.stringify([item.text, item.completed, item.priority, item.tags, item.notes, item.image])
    if (row.dataset.sig === sig) return
    row.dataset.sig = sig
    row.classList.toggle('done', item.completed)
    row.dataset.priority = item.priority
    box.setAttribute('aria-label', `${item.text} – ${item.completed ? 'erledigt' : 'offen'}`)
    row.querySelector('.row-text').textContent = item.text
    row.querySelector('.row-notes').textContent = item.notes
    row.querySelector('.row-tags').innerHTML = item.tags.map(t => `<span>${esc(t)}</span>`).join('')
    const thumb = row.querySelector('.thumb'), img = thumb.querySelector('img')
    thumb.hidden = !item.image
    if (item.image && img.dataset.id !== item.image) {
      img.dataset.id = item.image
      img.removeAttribute('src')
      this._loadImage(item.image).then(url => { if (url && img.dataset.id === item.image) img.src = url })
    }
  }

  _setOpen(lt, open) {
    open ? this._open.add(lt) : this._open.delete(lt)
    store.set('_listAppOpen', JSON.stringify([...this._open].filter(k => this.state.lists[k])))
  }

  _reveal(lt) {
    requestAnimationFrame(() => document.querySelector(`.card[data-key="${CSS.escape(lt)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }))
  }

  // ── Suche ──────────────────────────────────────

  _matches(lt) {
    const q = this.query.toLowerCase()
    return this._items(lt).filter(i => `${i.text}\n${i.notes}\n${i.tags.join('\n')}`.toLowerCase().includes(q))
  }

  _clearSearch() {
    this.query = ''
    $('search').value = ''
    $('search-clear').hidden = true
  }

  // ── Kopfleiste ─────────────────────────────────

  _initChrome() {
    const scroller = $('scroller'), top = $('top'), search = $('search')
    const onScroll = () => {
      top.classList.toggle('scrolled', scroller.scrollTop > 6)
      top.classList.toggle('compact', scroller.scrollTop > 48 && !this.query && document.activeElement !== search)
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    search.addEventListener('focus', onScroll)
    search.addEventListener('blur', onScroll)

    search.addEventListener('input', () => {
      this.query = search.value.trim()
      $('search-clear').hidden = !search.value
      this.render()
      scroller.scrollTop = 0
    })
    search.addEventListener('keydown', e => { if (e.key === 'Enter') search.blur() })
    $('search-clear').addEventListener('click', () => { this._clearSearch(); this.render(); search.focus() })

    $('add-menu-btn').addEventListener('click', e => {
      if (this._project()) { this.addList(); return }
      this._menu(e.currentTarget, [
        { icon: 'list', label: 'Neue Liste', run: () => this.addList(null) },
        { icon: 'folder', label: 'Neues Projekt', run: () => this.addProject() },
      ])
    })
    $('theme-btn').addEventListener('click', e => this._toggleTheme(e.currentTarget))
    $('share-btn').addEventListener('click', () => this._share())
    $('notify-btn').addEventListener('click', () => this._onBell())

    addEventListener('popstate', e => this._showProject(e.state?.project ?? null, !e.hasUAVisualTransition))
    addEventListener('online', () => { this._fs ? this._schedulePush(0) : this._connect() })
    addEventListener('offline', () => this._setSync('offline'))
    document.addEventListener('visibilitychange', () => { if (document.hidden && this._pushWanted) this._flush() })
    isPhone.addEventListener('change', () => this.render())
    // iOS wertet :active nur aus, wenn es einen Touch-Listener gibt
    document.addEventListener('touchstart', () => {}, { passive: true })

    // Tastatur auf dem iPhone verdeckt die Seite, statt sie zu verkleinern → Sheets mitwandern lassen
    const vv = window.visualViewport
    const fit = () => {
      const keyboard = innerHeight - vv.height > 120 && vv.scale < 1.05
      const s = document.documentElement.style
      keyboard ? s.setProperty('--vvh', `${vv.height}px`) : s.removeProperty('--vvh')
      keyboard ? s.setProperty('--vvt', `${vv.offsetTop}px`) : s.removeProperty('--vvt')
    }
    vv?.addEventListener('resize', fit)
    vv?.addEventListener('scroll', fit)
  }

  _toggleTheme(btn) {
    const html = document.documentElement
    const next = html.dataset.theme === 'light' ? 'dark' : 'light'
    const apply = () => {
      if (next === 'light') html.dataset.theme = 'light'
      else delete html.dataset.theme
      document.querySelector('meta[name=theme-color]').content = next === 'light' ? '#f2f2f5' : '#0b0b0d'
      store.set('_listAppTheme', next)
    }
    haptic('light')
    if (!document.startViewTransition || calmMotion.matches || document.hidden) { apply(); return }
    const r = btn.getBoundingClientRect()
    html.style.setProperty('--tx', `${r.left + r.width / 2}px`)
    html.style.setProperty('--ty', `${r.top + r.height / 2}px`)
    html.classList.add('vt-theme')
    document.startViewTransition(apply).finished.catch(() => {}).then(() => html.classList.remove('vt-theme'))
  }

  async _share() {
    const url = location.href
    if (navigator.share && isTouch.matches) {
      try { await navigator.share({ title: 'Holz&Stein', text: 'Unsere gemeinsamen Listen', url }); return }
      catch (e) { if (e.name === 'AbortError') return }
    }
    try { await navigator.clipboard.writeText(url); this._toast('Link kopiert') }
    catch { this._ask({ title: 'Link teilen', value: url, max: 500 }) }
  }

  // ── Karten: Tippen, Wischen, Ziehen ────────────

  _initCards() {
    const root = $('dashboard')
    const keyOf = el => el.closest('.card')?.dataset.key

    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]')
      if (!btn) return
      const lt = keyOf(btn), id = btn.closest('.row')?.dataset.key
      const projectId = btn.closest('.tile, .hero')?.dataset.key
      switch (btn.dataset.action) {
        case 'toggle-card':
          if (!isPhone.matches) { if (btn.classList.contains('card-title')) this.renameList(lt); break }
          if (this.query) break
          this._setOpen(lt, !this._open.has(lt))
          haptic('light')
          this.render()
          if (this._open.has(lt)) setTimeout(() => this._reveal(lt), 260)
          break
        case 'pick-icon': this.pickListIcon(lt); break
        case 'card-menu': this._listMenu(lt, btn); break
        case 'edit-item': this._editItem(lt, id); break
        case 'delete-item': this.deleteItem(lt, id); break
        case 'view-photo': this._viewPhoto(lt, id); break
        case 'clear-done': this.clearCompleted(lt); break
        case 'cycle-prio': {
          const order = ['low', 'medium', 'high'], d = (this._draft[lt] ??= {})
          d.priority = order[(order.indexOf(d.priority || 'low') + 1) % 3]
          haptic('light')
          this._updateDraft(btn.closest('.card'), lt)
          break
        }
        case 'add-photo': this._draftPhoto(lt); break
        case 'new-list': this.addList(); break
        case 'open-project': this.openProject(projectId); break
        case 'close-project': this.closeProject(); break
        case 'project-menu': this._projectMenu(projectId, btn); break
      }
    })

    // Knöpfe im Eingabefeld sollen die Tastatur nicht schließen
    root.addEventListener('mousedown', e => { if (e.target.closest('.add button')) e.preventDefault() })

    root.addEventListener('change', e => {
      if (e.target.matches('.check input')) this.toggleItem(keyOf(e.target), e.target.closest('.row').dataset.key)
    })
    root.addEventListener('input', e => {
      const form = e.target.closest('.add')
      if (form) form.classList.toggle('filled', !!e.target.value.trim())
    })
    root.addEventListener('submit', e => {
      e.preventDefault()
      const input = e.target.querySelector('input')
      this.addItem(keyOf(e.target), input.value)
      input.value = ''
      e.target.classList.remove('filled')
      input.focus()
    })

    initGestures({
      root, scroller: $('scroller'), haptic,
      topInset: () => $('add-menu-btn').getBoundingClientRect().bottom,
      onSwipeDelete: row => { this._hideHint(); this.deleteItem(keyOf(row), row.dataset.key) },
      onItemDrop: d => this._dropItem(d),
      onListDrop: d => this._dropList(d),
      onDragState: on => {
        this._dragging = on
        if (!on && this._renderLater) { this._renderLater = false; queueMicrotask(() => this.render()) }
      },
    })
  }

  _listMenu(lt, anchor) {
    const current = this._projectOf(lt)
    const targets = this.state.projects.filter(p => p !== current)
    this._menu(anchor, [
      { icon: 'pencil', label: 'Umbenennen', run: () => this.renameList(lt) },
      { icon: 'palette', label: 'Icon ändern', run: () => this.pickListIcon(lt) },
      targets.length && { icon: 'folder', label: 'In Projekt verschieben', run: () => this._menu(anchor, targets.map(p => ({ icon: 'folder', label: p.name, run: () => this._moveList(lt, p.id) }))) },
      current && { icon: 'exit', label: 'Aus Projekt lösen', run: () => this._moveList(lt, null) },
      { icon: 'trash', label: 'Liste löschen', danger: true, run: () => this.deleteList(lt) },
    ])
  }

  _projectMenu(id, anchor) {
    this._menu(anchor, [
      { icon: 'pencil', label: 'Umbenennen', run: () => this.renameProject(id) },
      { icon: 'image', label: 'Titelbild ändern', run: () => this._pickCover(id) },
      { icon: 'trash', label: 'Projekt löschen', danger: true, run: () => this.deleteProject(id) },
    ])
  }

  // ── Menü ───────────────────────────────────────

  _menu(anchor, entries) {
    entries = entries.filter(Boolean)
    haptic('light')
    const layer = document.createElement('div')
    layer.className = 'menu-layer'
    layer.innerHTML = `<div class="menu glass" role="menu">${entries.map((x, i) =>
      `<button type="button" role="menuitem" data-i="${i}" class="${x.danger ? 'danger' : ''}"><span>${esc(x.label)}</span>${ICONS[x.icon]}</button>`).join('')}</div>`
    document.body.appendChild(layer)
    const menu = layer.firstChild
    const a = anchor.getBoundingClientRect(), m = menu.getBoundingClientRect()
    const below = a.bottom + 8 + m.height < innerHeight - 12
    const left = Math.max(12, Math.min(innerWidth - m.width - 12, a.right - m.width))
    menu.style.left = `${left}px`
    menu.style.top = `${below ? a.bottom + 8 : Math.max(12, a.top - 8 - m.height)}px`
    menu.style.transformOrigin = `${a.left + a.width / 2 - left}px ${below ? 0 : m.height}px`
    menu.classList.add('in')

    const onKey = e => {
      const btns = [...menu.children], i = btns.indexOf(document.activeElement)
      if (e.key === 'Escape') close(true)
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); btns[(i + (e.key === 'ArrowDown' ? 1 : btns.length - 1)) % btns.length].focus() }
      else if (e.key === 'Tab') close()
    }
    const close = refocus => {
      document.removeEventListener('keydown', onKey)
      menu.classList.replace('in', 'out')
      layer.style.pointerEvents = 'none'
      setTimeout(() => layer.remove(), 160)
      if (refocus) anchor.focus()
    }
    document.addEventListener('keydown', onKey)
    layer.addEventListener('click', e => {
      const btn = e.target.closest('[data-i]')
      if (!btn && menu.contains(e.target)) return
      close()
      if (btn) entries[btn.dataset.i].run()
    })
    menu.firstChild.focus({ preventScroll: true })
  }

  // ── Sheets ─────────────────────────────────────

  _initSheets() {
    document.querySelectorAll('dialog.sheet').forEach(d => {
      if (d.querySelector('.sheet-head')) initSheetDrag(d.querySelector('.sheet-panel'), () => this._closeSheet(d))
      d.addEventListener('cancel', e => { e.preventDefault(); this._closeSheet(d) })
      d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) this._closeSheet(d) })
    })

    $('edit-photo-add').innerHTML = `${ICONS.camera} Foto hinzufügen`
    $('sheet-edit').querySelector('form').addEventListener('submit', e => { e.preventDefault(); this._saveEdit() })
    $('edit-text').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this._saveEdit() } })
    $('edit-priority').addEventListener('click', e => {
      const b = e.target.closest('[data-priority]')
      if (b) { this._setEditPriority(b.dataset.priority); haptic('light') }
    })
    $('edit-delete').addEventListener('click', () => {
      const { lt, id } = this._editing
      this._closeSheet($('sheet-edit'))
      this.deleteItem(lt, id)
    })
    $('edit-photo-add').addEventListener('click', async () => {
      const photo = await this._pickPhoto()
      if (photo && this._editing) { this._editing.photo = photo; this._showEditPhoto(photo.dataURL) }
    })
    $('edit-photo-remove').addEventListener('click', () => { this._editing.photo = null; this._showEditPhoto(null) })
    $('edit-photo-view').addEventListener('click', () => this._openViewer($('edit-photo-view').firstChild.src, this._icon(this._editing.lt), $('edit-text').value))
    for (const id of ['edit-text', 'edit-notes']) $(id).addEventListener('input', e => this._grow(e.target))

    $('icon-search').addEventListener('input', e => this._renderIconGrid(e.target.value))
  }

  _openSheet(id, focus) {
    const d = $(id)
    d.classList.remove('closing')
    d.querySelector('.sheet-panel').style.translate = ''
    if (!d.open) d.showModal()
    focus?.focus()   // direkt im Tipp-Ereignis, sonst öffnet iOS die Tastatur nicht
    return d
  }

  _closeSheet(d) {
    if (!d.open || d.classList.contains('closing')) return
    d.classList.add('closing')
    setTimeout(() => { d.classList.remove('closing'); d.close() }, calmMotion.matches ? 0 : 230)
  }

  /** Texteingabe-Sheet. Liefert { value, icon } oder null bei Abbruch. */
  _ask({ title, text = '', value = '', placeholder = '', ok = 'Fertig', icon = null, max = 40 }) {
    const d = $('sheet-ask'), input = $('ask-input'), tile = $('ask-icon'), form = d.querySelector('form')
    $('ask-title').textContent = title
    $('ask-text').textContent = text
    $('ask-text').hidden = !text
    $('ask-ok').textContent = ok
    input.maxLength = max
    input.value = value
    input.placeholder = placeholder
    let picked = null
    const showIcon = () => { icon = picked || suggestIcon(input.value) || 'list'; tile.innerHTML = ICONS[icon] }
    tile.hidden = !icon
    if (icon) showIcon()

    return new Promise(resolve => {
      const off = new AbortController(), on = { signal: off.signal }
      const finish = result => { off.abort(); resolve(result) }
      if (!tile.hidden) {
        input.addEventListener('input', () => { if (!picked) showIcon() }, on)
        tile.addEventListener('click', async () => { picked = await this._pickIcon(icon) || picked; showIcon() }, on)
      }
      form.addEventListener('submit', e => {
        e.preventDefault()
        const v = input.value.trim()
        if (!v) { input.focus(); form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); return }
        finish({ value: v, icon })
        this._closeSheet(d)
      }, on)
      d.addEventListener('close', () => finish(null), on)
      this._openSheet('sheet-ask', input)
      if (value) input.select()
    })
  }

  _confirm(title, text, ok, { danger = true, cancel = true } = {}) {
    const d = $('sheet-confirm')
    $('confirm-title').textContent = title
    $('confirm-text').textContent = text
    $('confirm-ok').textContent = ok
    $('confirm-ok').className = `btn ${danger ? 'danger' : 'primary'}`
    $('confirm-cancel').hidden = !cancel
    return new Promise(resolve => {
      const off = new AbortController(), on = { signal: off.signal }
      const finish = v => { off.abort(); resolve(v) }
      $('confirm-ok').addEventListener('click', () => { finish(true); this._closeSheet(d) }, on)
      d.addEventListener('close', () => finish(false), on)
      this._openSheet('sheet-confirm', isTouch.matches ? d.querySelector('.sheet-panel') : cancel ? $('confirm-cancel') : $('confirm-ok'))
    })
  }

  _inform(title, text) { return this._confirm(title, text, 'Verstanden', { danger: false, cancel: false }) }

  _pickIcon(current) {
    const d = $('sheet-icon'), grid = $('icon-grid')
    this._iconCurrent = current
    $('icon-search').value = ''
    this._renderIconGrid('')
    grid.scrollTop = 0
    return new Promise(resolve => {
      const off = new AbortController(), on = { signal: off.signal }
      const finish = v => { off.abort(); resolve(v) }
      grid.addEventListener('click', e => {
        const b = e.target.closest('[data-icon]')
        if (!b) return
        haptic('light')
        finish(b.dataset.icon)
        this._closeSheet(d)
      }, on)
      d.addEventListener('close', () => finish(null), on)
      // Auf dem Handy nicht gleich die Tastatur öffnen — sie würde die Icons verdecken
      this._openSheet('sheet-icon', isTouch.matches ? null : $('icon-search'))
    })
  }

  _renderIconGrid(query) {
    const btn = k => `<button type="button" data-icon="${k}" aria-label="${ICON_NAMES[k]}" title="${ICON_NAMES[k]}" class="${k === this._iconCurrent ? 'on' : ''}">${ICONS[k]}</button>`
    if (query.trim()) {
      const hits = searchIcons(query)
      $('icon-grid').innerHTML = hits.map(btn).join('') || '<p>Kein Icon gefunden.</p>'
    } else $('icon-grid').innerHTML = ICON_CATEGORIES.map(c => `<h3>${esc(c.name)}</h3>${c.icons.map(btn).join('')}`).join('')
  }

  _pickCover(id) {
    const p = this._project(id), d = $('sheet-cover'), grid = $('cover-grid')
    const current = p.image ? 'photo' : p.coverPreset || defaultCover(p.id)
    grid.innerHTML = `<button type="button" data-cover="photo" class="cover-photo ${current === 'photo' ? 'on' : ''}">${ICONS.camera}<span>Eigenes Foto</span></button>`
      + COVER_PRESETS.map(c => `<button type="button" data-cover="${c.key}" class="${c.key === current ? 'on' : ''}"><img src="${coverSrc(c.key)}" alt="" /><span>${c.name}</span></button>`).join('')
    grid.onclick = async e => {
      const key = e.target.closest('[data-cover]')?.dataset.cover
      if (!key) return
      if (key === 'photo') {
        const photo = await this._pickPhoto()
        if (!photo) return
        this._saveImage(photo.id, photo.dataURL)
        this._setCover(id, { image: photo.id })
      } else this._setCover(id, { coverPreset: key })
      haptic('light')
      this._closeSheet(d)
    }
    this._openSheet('sheet-cover')
  }

  // ── Eintrag bearbeiten ─────────────────────────

  _grow(el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` }

  _setEditPriority(p) {
    this._editing.priority = p
    $('edit-priority').dataset.value = p
    $('edit-priority').querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', b.dataset.priority === p))
  }

  _showEditPhoto(src) {
    $('edit-photo-add').hidden = !!src
    $('edit-photo-preview').hidden = !src
    if (src) $('edit-photo-view').firstChild.src = src
  }

  _editItem(lt, id) {
    const item = this._item(lt, id)
    if (!item) return
    this._editing = { lt, id, before: clone(item) }   // photo: undefined = unverändert
    $('edit-title').textContent = this._label(lt)
    $('edit-text').value = item.text
    $('edit-notes').value = item.notes
    $('edit-tags').value = item.tags.join(', ')
    this._setEditPriority(item.priority)
    this._showEditPhoto(null)
    if (item.image) this._loadImage(item.image).then(url => { if (url && this._editing?.id === id && this._editing.photo === undefined) this._showEditPhoto(url) })
    // Auf dem Handy erst mal ohne Tastatur zeigen; tippen kann man immer noch
    const panel = $('sheet-edit').querySelector('.sheet-panel')
    const d = this._openSheet('sheet-edit', isTouch.matches ? panel : $('edit-text'))
    d.querySelector('.sheet-body').scrollTop = 0
    this._grow($('edit-text'))
    this._grow($('edit-notes'))
  }

  _saveEdit() {
    const { lt, id, before, priority, photo } = this._editing
    const text = $('edit-text').value.replace(/\s*\n\s*/g, ' ').trim()
    if (!text) { $('edit-text').focus(); return }
    const next = { text, priority, notes: $('edit-notes').value.trim(), tags: [...new Set($('edit-tags').value.split(',').map(t => t.trim()).filter(Boolean))], image: before.image }
    if (photo !== undefined) {
      if (photo) this._saveImage(photo.id, photo.dataURL)
      next.image = photo?.id ?? null
    }
    this._closeSheet($('sheet-edit'))
    const item = this._item(lt, id)
    if (!item) { this._toast('Der Eintrag wurde inzwischen gelöscht'); return }
    // Nur wirklich geänderte Felder übernehmen, damit nichts vom anderen Gerät überschrieben wird
    let changed = false
    for (const k of Object.keys(next)) if (!deepEqual(next[k], before[k])) { item[k] = next[k]; changed = true }
    if (changed) this._commit()
  }

  // ── Kurzmeldungen ──────────────────────────────

  _toast(text, action, run, ms = action ? 6000 : 2600) {
    const box = $('toasts')
    box.replaceChildren()
    const el = document.createElement('div')
    el.className = 'toast glass'
    el.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`
    const close = () => { clearTimeout(timer); el.classList.add('out'); setTimeout(() => el.remove(), 220) }
    const timer = setTimeout(close, ms)
    el.querySelector('button')?.addEventListener('click', () => { close(); run() })
    box.appendChild(el)
  }

  // ── Push-Benachrichtigungen ────────────────────

  _name() { return store.get('_listAppUsername') || 'Jemand' }

  async _initPush() {
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    if (!supported) {
      if (isIOS) this._setBell('install')
      else $('notify-btn').hidden = true
      return
    }
    if (Notification.permission === 'denied') { this._setBell('denied'); return }
    this._setBell('off')
    if (Notification.permission !== 'granted') return
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
    if (!sub) return
    this._mySub = sub.toJSON()
    this._setBell('on')
    if (this._serverSeen && !Object.values(this._subs).some(v => v?.sub?.endpoint === this._mySub.endpoint)) this._schedulePush()
  }

  _setBell(state) {
    const b = $('notify-btn')
    b.dataset.state = state
    const label = { on: 'Benachrichtigungen sind an', off: 'Benachrichtigungen einschalten', denied: 'Benachrichtigungen sind blockiert', install: 'Benachrichtigungen einrichten', busy: 'Einen Moment …' }[state]
    b.title = label
    b.setAttribute('aria-label', label)
  }

  async _onBell() {
    const state = $('notify-btn').dataset.state
    if (state === 'busy') return
    if (state === 'install') return this._inform('Nur als App auf dem iPhone', 'Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“. Öffne die App von dort und tippe hier noch einmal auf die Glocke.')
    if (state === 'denied') return this._inform('Benachrichtigungen sind blockiert', 'Erlaube sie in den Einstellungen deines Handys oder Browsers für diese Seite und lade die App neu.')
    const wasOn = state === 'on'
    this._setBell('busy')
    try {
      if (wasOn) {
        const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
        if (sub) { this._deadSubs.add(sub.endpoint); await sub.unsubscribe() }
        this._mySub = null
        this._setBell('off')
        this._schedulePush()
        this._toast('Benachrichtigungen sind aus')
        return
      }
      // Als Allererstes fragen: Safari erlaubt das nur direkt nach dem Antippen
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') { this._setBell(perm === 'denied' ? 'denied' : 'off'); return }
      if (!store.get('_listAppUsername')) {
        const res = await this._ask({ title: 'Wie heißt du?', text: 'Dein Name steht in den Mitteilungen, die die anderen bekommen.', placeholder: 'Vorname' })
        if (res) store.set('_listAppUsername', res.value)
      }
      const key = Uint8Array.from(atob(VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
      const sub = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
      this._mySub = sub.toJSON()
      this._deadSubs.delete(this._mySub.endpoint)
      this._setBell('on')
      this._schedulePush()
      haptic('success')
      this._toast('Benachrichtigungen sind an')
    } catch (e) {
      console.error('[Push]', e)
      this._setBell('off')
      this._toast('Benachrichtigungen konnten nicht eingeschaltet werden')
    }
  }

  /** Eigenes Abo eintragen, tote und doppelte entfernen. */
  _mergeSubs(remote) {
    const out = {}
    for (const [k, v] of Object.entries(remote || {})) {
      const ep = v?.sub?.endpoint
      if (ep && !this._deadSubs.has(ep) && ep !== this._mySub?.endpoint) out[k] = v
    }
    if (this._mySub) out[this.deviceId] = { sub: clone(this._mySub), ts: Date.now(), name: this._name() }
    return out
  }

  async _sendPush(body) {
    const subs = new Map(Object.values(this._subs).filter(v => v?.sub?.endpoint && v.sub.endpoint !== this._mySub?.endpoint).map(v => [v.sub.endpoint, v.sub]))
    if (!subs.size || location.hostname === 'localhost' || location.hostname === '127.0.0.1') return
    try {
      const r = await fetch(PUSH_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subscriptions: [...subs.values()], payload: { title: 'Holz&Stein', body, url: location.href, tag: this.room } }),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const { expired = [] } = await r.json()
      if (expired.length) { expired.forEach(ep => this._deadSubs.add(ep)); this._schedulePush() }
    } catch (e) { console.warn('[Push] nicht gesendet:', e.message) }
  }

  // ── Töne ───────────────────────────────────────

  _initSound() {
    const unlock = () => { this._audio ??= new (window.AudioContext || window.webkitAudioContext)() }
    document.addEventListener('pointerup', unlock, { once: true })
  }

  _sound(kind) {
    const ctx = this._audio
    if (!ctx) return
    if (ctx.state !== 'running') ctx.resume()
    const [type, from, to, dur, vol] = { check: ['sine', 520, 880, .22, .12], uncheck: ['sine', 520, 260, .15, .08], add: ['triangle', 660, 880, .12, .09] }[kind]
    const osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime
    osc.connect(gain).connect(ctx.destination)
    osc.type = type
    osc.frequency.setValueAtTime(from, t)
    osc.frequency.exponentialRampToValueAtTime(to, t + dur * .45)
    gain.gain.setValueAtTime(vol, t)
    gain.gain.exponentialRampToValueAtTime(.001, t + dur)
    osc.start(t)
    osc.stop(t + dur)
  }

  // ── Fotos: IndexedDB auf dem Gerät + Firestore für die anderen ─────────────

  _imgDB() {
    return (this._imgDBPromise ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('holzstein-img', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('img')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    }))
  }

  async _imgStore(mode, run) {
    const db = await this._imgDB()
    return new Promise((resolve, reject) => {
      const req = run(db.transaction('img', mode).objectStore('img'))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }

  /** data:-URL zu einer Foto-ID. Der Eintrag ist oft schneller da als sein Foto → mehrmals nachsehen. */
  _loadImage(id, waits = [1000, 2000, 4000, 8000, 15000, 30000]) {
    if (this._images.has(id)) return Promise.resolve(this._images.get(id))
    if (waits.length && this._imageJobs.has(id)) return this._imageJobs.get(id)
    const job = (async () => {
      for (let i = 0; ; i++) {
        const url = await this._fetchImage(id)
        if (url) { this._images.set(id, url); return url }
        if (i >= waits.length) return null
        await new Promise(r => setTimeout(r, waits[i]))
      }
    })()
    if (waits.length) { this._imageJobs.set(id, job); job.then(() => this._imageJobs.delete(id)) }
    return job
  }

  async _fetchImage(id) {
    const local = this._images.get(id) || await this._imgStore('readonly', s => s.get(id)).catch(() => null)
    if (local || !this._db) return local
    try {
      const data = (await this._fs.getDoc(this._fs.doc(this._db, 'images', id))).data()?.data
      if (typeof data !== 'string' || !data.startsWith('data:image/')) return null
      this._imgStore('readwrite', s => s.put(data, id)).catch(() => {})
      return data
    } catch (e) { console.warn('[Foto] laden:', e.message); return null }
  }

  _pendingImages(change) {
    const ids = new Set(JSON.parse(store.get('_listAppPendingImages') || '[]'))
    if (change) { change(ids); store.set('_listAppPendingImages', JSON.stringify([...ids])) }
    return ids
  }

  /** Lokal sichern und hochladen; klappt das Hochladen nicht, wird es beim nächsten Start nachgeholt. */
  async _saveImage(id, dataURL) {
    this._images.set(id, dataURL)
    this._pendingImages(s => s.add(id))
    await this._imgStore('readwrite', s => s.put(dataURL, id)).catch(() => {})
    this._uploadPendingImages()
  }

  async _uploadPendingImages() {
    if (!this._db) return
    for (const id of this._pendingImages()) {
      const data = this._images.get(id) || await this._imgStore('readonly', s => s.get(id)).catch(() => null)
      if (data) {
        try { await this._fs.setDoc(this._fs.doc(this._db, 'images', id), { data, roomId: this.room, createdAt: Date.now() }) }
        catch (e) { console.warn('[Foto] hochladen:', e.message); continue }
      }
      this._pendingImages(s => s.delete(id))
    }
  }

  _pickPhoto() {
    const input = $('photo-input')
    return new Promise(resolve => {
      input.onchange = async () => {
        const file = input.files[0]
        input.value = ''
        if (!file) return resolve(null)
        try { resolve({ id: uuid(), dataURL: await this._compress(file) }) }
        catch { this._toast('Das Bild konnte nicht gelesen werden'); resolve(null) }
      }
      input.oncancel = () => resolve(null)
      input.click()
    })
  }

  /** Verkleinern: höchstens 1280 px und sicher unter dem 1-MB-Limit eines Firestore-Dokuments. */
  async _compress(file) {
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      for (let max = 1280, quality = .74; ; max *= .8, quality -= .06) {
        const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
        const c = document.createElement('canvas')
        c.width = Math.round(img.naturalWidth * s)
        c.height = Math.round(img.naturalHeight * s)
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        const out = c.toDataURL('image/jpeg', quality)
        if (out.length < 900_000 || max < 500) return out
      }
    } finally { URL.revokeObjectURL(url) }
  }

  async _draftPhoto(lt) {
    const d = (this._draft[lt] ??= {})
    if (d.photo) delete d.photo
    else {
      const photo = await this._pickPhoto()
      if (!photo) return
      ;(this._draft[lt] ??= {}).photo = photo
    }
    const card = document.querySelector(`.card[data-key="${CSS.escape(lt)}"]`)
    if (card) this._updateDraft(card, lt)
  }

  async _viewPhoto(lt, id) {
    const item = this._item(lt, id)
    const url = item && await this._loadImage(item.image, [])
    url ? this._openViewer(url, this._icon(lt), item.text) : this._toast('Foto ist gerade nicht erreichbar')
  }

  // ── Foto-Vollbild: wischen schließt, zwei Finger zoomen, Doppeltipp zoomt ──

  _initViewer() {
    const v = $('viewer'), img = v.querySelector('img'), chrome = [v.querySelector('.viewer-head'), v.querySelector('.viewer-close')]
    const pts = new Map()
    let scale = 1, x = 0, y = 0, start = null, moved = false, lastTap = 0, opener = null

    const draw = (smooth = false) => {
      img.style.transition = smooth ? 'transform .3s cubic-bezier(.2,.8,.2,1)' : 'none'
      img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
      const fade = scale <= 1 ? Math.min(1, Math.hypot(x, y) / 340) : 0
      v.style.setProperty('--dim', String(1 - fade * .85))
      chrome.forEach(c => { c.style.opacity = String(1 - fade * 1.6) })
    }
    const reset = smooth => { scale = 1; x = 0; y = 0; draw(smooth) }
    const close = () => {
      if (v.hidden) return
      v.classList.remove('in')
      setTimeout(() => { v.hidden = true; img.removeAttribute('src'); if (v.parentElement !== document.body) document.body.appendChild(v); opener?.focus?.() }, 200)
    }
    this._openViewer = (url, icon, name) => {
      opener = document.activeElement
      // Über einem offenen Sheet muss das Bild in dessen Ebene liegen
      ;(document.querySelector('dialog[open]') || document.body).appendChild(v)
      img.src = url
      v.querySelector('.viewer-avatar').innerHTML = icon
      v.querySelector('.viewer-name').textContent = name
      reset(false)
      v.hidden = false
      requestAnimationFrame(() => v.classList.add('in'))
      setTimeout(() => v.classList.add('in'), 40)
      v.querySelector('.viewer-close').focus({ preventScroll: true })
    }

    const begin = () => {
      const [a, b] = [...pts.values()]
      start = { x, y, scale, px: b ? (a.x + b.x) / 2 : a.x, py: b ? (a.y + b.y) / 2 : a.y, d: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
    }
    v.addEventListener('pointerdown', e => {
      if (e.target.closest('.viewer-close')) return
      v.setPointerCapture(e.pointerId)
      if (!pts.size) moved = false
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      begin()
    })
    v.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a, b] = [...pts.values()]
      const px = b ? (a.x + b.x) / 2 : a.x, py = b ? (a.y + b.y) / 2 : a.y
      if (Math.hypot(px - start.px, py - start.py) > 8 || b) moved = true
      if (b) scale = Math.min(5, Math.max(.7, start.scale * Math.hypot(a.x - b.x, a.y - b.y) / start.d))
      x = start.x + px - start.px
      y = start.y + py - start.py
      draw()
    })
    const up = e => {
      if (!pts.delete(e.pointerId)) return
      if (pts.size) { begin(); return }
      if (scale < 1.05) {
        if (start.d === 0 && Math.hypot(x, y) > 110) { x *= 3; y *= 3; draw(true); close(); return }
        reset(true)
      }
      if (moved || e.type === 'pointercancel') return
      const now = Date.now()
      if (now - lastTap < 300) { lastTap = 0; clearTimeout(this._viewerTap); scale > 1 ? reset(true) : (scale = 2.5, x = (innerWidth / 2 - e.clientX) * 1.5, y = (innerHeight / 2 - e.clientY) * 1.5, draw(true)) }
      else { lastTap = now; this._viewerTap = setTimeout(() => { if (scale <= 1) close() }, 300) }
    }
    v.addEventListener('pointerup', up)
    v.addEventListener('pointercancel', up)
    v.querySelector('.viewer-close').addEventListener('click', e => { e.stopPropagation(); close() })
    v.addEventListener('click', e => e.stopPropagation())
    addEventListener('keydown', e => { if (e.key === 'Escape' && !v.hidden) { e.preventDefault(); e.stopImmediatePropagation(); close() } }, true)
  }
}

window.app = new ListApp()
sessionStorage.removeItem('_listAppBoot')
