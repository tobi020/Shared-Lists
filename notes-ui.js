// Zettel: eine kleine Nachricht (Text, Zeichnung oder Bild), die beim anderen oben in der App
// liegt und genau einmal angesehen werden kann. Bewusst ohne Push-Mitteilung.
//
// Im Raum steht nur, DASS es einen Zettel gibt: { id, from, name, paper, createdAt }. Der Inhalt
// liegt einzeln unter images/{id} und wird beim Ansehen auf dem Server geleert.

import { ICONS } from './icons.js'
import { dayMonth, today } from './dates.js'
import { $, isTouch, calmMotion, esc, uuid, store, haptic, setText, reconcile, EASE_OUT } from './util.js'

const PAPERS = { gelb: '#ffe694', rosa: '#ffcdd3', blau: '#c4e1ff', gruen: '#cdeec6', weiss: '#fbf8f0' }
const PENS = { schwarz: '#1d1d22', rot: '#e0263a', blau: '#2263d6', gruen: '#1c8a4e', orange: '#f28a12' }
const WIDTHS = [.012, .032]     // Strichstärke im Verhältnis zur Blattbreite
const MODES = ['text', 'draw', 'photo']
const BURN_KEY = '_listAppBurn'

const paperOf = key => PAPERS[key] || PAPERS.gelb
const textSize = s => (s.length <= 40 ? 'xl' : s.length <= 110 ? 'l' : s.length <= 200 ? 'm' : 's')
const emptyDraft = () => ({ mode: 'text', paper: 'gelb', pen: 'schwarz', width: 0, text: '', strokes: [], photo: null })

function ago(ts) {
  const min = Math.floor((Date.now() - ts) / 60000)
  if (min < 1) return 'gerade eben'
  if (min < 60) return `vor ${min} Min.`
  if (min < 24 * 60) return `vor ${Math.floor(min / 60)} Std.`
  return dayMonth(today(new Date(ts)))
}

/** Striche zeichnen. Punkte sind im Verhältnis zur Blattbreite gespeichert, also unabhängig von der Größe. */
function drawStroke(ctx, w, { color, width, points }, from = 0) {
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = width * w
  ctx.lineCap = ctx.lineJoin = 'round'
  if (points.length === 1) {
    ctx.beginPath()
    ctx.arc(points[0][0] * w, points[0][1] * w, width * w / 2, 0, 7)
    ctx.fill()
    return
  }
  const mid = i => [(points[i - 1][0] + points[i][0]) / 2 * w, (points[i - 1][1] + points[i][1]) / 2 * w]
  ctx.beginPath()
  for (let i = Math.max(1, from); i < points.length; i++) {
    i === 1 ? ctx.moveTo(points[0][0] * w, points[0][1] * w) : ctx.moveTo(...mid(i - 1))
    ctx.quadraticCurveTo(points[i - 1][0] * w, points[i - 1][1] * w, ...mid(i))
  }
  ctx.stroke()
}

export const notesUI = {
  _noteStarted() { const d = this._noteDraft; return !!(d.text.trim() || d.strokes.length || d.photo) },

  // ── Schreiben ──────────────────────────────────

  _initNotes() {
    this._noteDraft = emptyDraft()
    this._knownNotes = null
    const sheet = $('sheet-note'), text = $('note-text'), canvas = $('note-canvas')
    const swatch = (attr, key, color) => `<button type="button" role="radio" data-${attr}="${key}" aria-label="${attr === 'pen' ? 'Stift' : 'Papier'} ${key.replace('ue', 'ü').replace('ss', 'ß')}" style="--c:${color}"></button>`
    $('note-papers').innerHTML = Object.entries(PAPERS).map(([k, c]) => swatch('paper', k, c)).join('')
    $('note-pens').innerHTML = Object.entries(PENS).map(([k, c]) => swatch('pen', k, c)).join('')
      + `<button type="button" id="note-width" aria-label="Strichstärke"><i></i></button><button type="button" id="note-undo" aria-label="Letzten Strich entfernen">${ICONS.undo}</button>`
    $('note-pick').innerHTML = `${ICONS.camera}<span>Foto auswählen</span>`

    sheet.querySelector('form').addEventListener('submit', e => { e.preventDefault(); this._sendNote() })
    sheet.querySelector('.sheet-head [data-close]').addEventListener('click', () => { this._noteDraft = { ...emptyDraft(), paper: this._noteDraft.paper } })
    text.addEventListener('input', () => { this._noteDraft.text = text.value; this._renderNoteForm() })
    $('note-mode').addEventListener('click', e => {
      const mode = e.target.closest('[data-mode]')?.dataset.mode
      if (!mode) return
      this._noteDraft.mode = mode
      haptic('light')
      this._renderNoteForm()
      if (mode === 'text') text.focus()
      if (mode === 'photo' && !this._noteDraft.photo) this._pickNotePhoto()
    })
    $('note-pick').addEventListener('click', () => this._pickNotePhoto())
    $('note-photo').addEventListener('click', () => this._pickNotePhoto())
    sheet.addEventListener('click', e => {
      const { paper, pen } = e.target.closest('[data-paper], [data-pen]')?.dataset || {}
      if (paper) this._noteDraft.paper = paper
      if (pen) this._noteDraft.pen = pen
      if (paper || pen) { haptic('light'); this._renderNoteForm() }
    })
    // Papierwahl soll beim Schreiben die Tastatur nicht schließen
    $('note-papers').addEventListener('mousedown', e => e.preventDefault())
    $('note-width').addEventListener('click', () => { this._noteDraft.width ^= 1; haptic('light'); this._renderNoteForm() })
    $('note-undo').addEventListener('click', () => { this._noteDraft.strokes.pop(); haptic('light'); this._renderNoteForm() })

    // Zeichnen
    let stroke = null, pointer = null
    const at = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.width].map(v => Math.round(v * 1e4) / 1e4) }
    canvas.addEventListener('pointerdown', e => {
      if (stroke || (e.pointerType === 'mouse' && e.button)) return
      e.preventDefault()
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      const d = this._noteDraft
      stroke = { color: PENS[d.pen], width: WIDTHS[d.width], points: [at(e)] }
      d.strokes.push(stroke)
      drawStroke(canvas.getContext('2d'), canvas.width, stroke)
    })
    canvas.addEventListener('pointermove', e => {
      if (!stroke || e.pointerId !== pointer) return
      const from = stroke.points.length, all = e.getCoalescedEvents?.() || []
      for (const p of all.length ? all : [e]) stroke.points.push(at(p))
      drawStroke(canvas.getContext('2d'), canvas.width, stroke, from)
    })
    const end = e => { if (stroke && e.pointerId === pointer) { stroke = null; this._renderNoteForm() } }
    canvas.addEventListener('pointerup', end)
    canvas.addEventListener('pointercancel', end)
    new ResizeObserver(() => this._paintNote()).observe(canvas)

    this._initNoteView()
  },

  _composeNote() {
    $('note-text').value = this._noteDraft.text
    this._renderNoteForm()
    this._openSheet('sheet-note', this._noteDraft.mode === 'text' ? $('note-text') : $('sheet-note').querySelector('.sheet-panel'))
    this._renderNoteForm()
  },

  _renderNoteForm() {
    const d = this._noteDraft, text = $('note-text')
    $('note-mode').dataset.i = MODES.indexOf(d.mode)
    $('note-mode').querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', b.dataset.mode === d.mode))
    $('note-paper').style.setProperty('--paper', d.mode === 'photo' ? 'var(--fill)' : paperOf(d.paper))
    text.hidden = d.mode !== 'text'
    text.dataset.size = textSize(d.text)
    $('note-canvas').hidden = $('note-pens').hidden = d.mode !== 'draw'
    $('note-papers').hidden = d.mode === 'photo'
    $('note-pick').hidden = d.mode !== 'photo' || !!d.photo
    $('note-photo').hidden = d.mode !== 'photo' || !d.photo
    if (d.photo && $('note-photo').firstChild.src !== d.photo) $('note-photo').firstChild.src = d.photo
    for (const b of $('note-papers').children) b.setAttribute('aria-checked', b.dataset.paper === d.paper)
    for (const b of $('note-pens').querySelectorAll('[data-pen]')) b.setAttribute('aria-checked', b.dataset.pen === d.pen)
    $('note-width').dataset.width = d.width
    $('note-undo').disabled = !d.strokes.length
    $('note-send').disabled = !this._noteContent(true) || !!this._sendingNote
    if (d.mode === 'text') this._grow(text)
    if (d.mode === 'draw') this._paintNote()
  },

  _paintNote() {
    const c = $('note-canvas'), w = Math.round(c.clientWidth * devicePixelRatio), h = Math.round(c.clientHeight * devicePixelRatio)
    if (!w) return
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, w, h)
    this._noteDraft.strokes.forEach(s => drawStroke(ctx, w, s))
  },

  async _pickNotePhoto() {
    const photo = await this._pickPhoto()
    if (photo) this._noteDraft.photo = photo.dataURL
    this._renderNoteForm()
  },

  /** Inhalt des Zettels als { kind, text | src }; `check` prüft nur, ob etwas da ist. */
  _noteContent(check = false) {
    const d = this._noteDraft
    if (d.mode === 'text') return d.text.trim() ? { kind: 'text', text: d.text.trim() } : null
    if (d.mode === 'photo') return d.photo ? { kind: 'photo', src: d.photo } : null
    if (!d.strokes.length) return null
    if (check) return { kind: 'draw' }
    const from = $('note-canvas'), c = document.createElement('canvas'), ctx = c.getContext('2d')
    c.width = 1000
    c.height = Math.round(1000 * from.height / from.width)
    ctx.fillStyle = paperOf(d.paper)
    ctx.fillRect(0, 0, c.width, c.height)
    d.strokes.forEach(s => drawStroke(ctx, c.width, s))
    return { kind: 'draw', src: c.toDataURL('image/jpeg', .9) }
  },

  _writeNote(id, data) {
    return this._fs.setDoc(this._fs.doc(this._db, 'images', id), { data, roomId: this.room, createdAt: Date.now() })
  },

  async _sendNote() {
    const content = this._noteContent()
    if (!content || this._sendingNote) return
    if (!this._db || !navigator.onLine) { this._toast('Gerade offline'); return }
    if (!store.get('_listAppUsername')) {
      const res = await this._ask({ title: 'Wie heißt du?', placeholder: 'Vorname' })
      if (!res) return
      store.set('_listAppUsername', res.value)
    }
    const { paper } = this._noteDraft, id = uuid()
    this._sendingNote = true
    this._renderNoteForm()
    try {
      // Erst der Inhalt, dann der Hinweis darauf — so ist nie ein leerer Zettel zu sehen
      let timer
      await Promise.race([this._writeNote(id, JSON.stringify(content)), new Promise((_, no) => { timer = setTimeout(() => no(new Error('Zeitüberschreitung')), 20000) })])
      clearTimeout(timer)
    } catch (e) {
      console.warn('[Zettel]', e.message)
      this._toast('Der Zettel konnte nicht verschickt werden')
      return
    } finally { this._sendingNote = false; this._renderNoteForm() }
    this.state.notes.push({ id, from: this.deviceId, name: this._name(), paper: content.kind === 'photo' ? 'weiss' : paper, createdAt: Date.now() })
    this._commit()
    this._noteDraft = { ...emptyDraft(), paper }
    this._closeSheet($('sheet-note'))
    haptic('success')
    this._sound('note')
    this._toast('Zettel verschickt')
  },

  // ── Ansehen ────────────────────────────────────

  /** Zettel der anderen. Eigene erkennt die App auch auf dem Zweitgerät — am Namen. */
  _unreadNotes() {
    const me = store.get('_listAppUsername')
    return this.state.notes.filter(n => n.from !== this.deviceId && !(me && n.name === me))
  },

  _renderNotes() {
    const box = $('notes'), notes = this._unreadNotes(), byId = new Map(notes.map(n => [n.id, n]))
    const fresh = notes.filter(n => this._knownNotes && !this._knownNotes.has(n.id))
    this._knownNotes = new Set(byId.keys())
    box.hidden = !notes.length || !!this.query
    reconcile(box, [...byId.keys()], () => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'note-banner'
      el.dataset.action = 'open-note'
      el.innerHTML = `<span class="note-mini"></span><span class="date-main"><b></b><small></small></span>${ICONS.chevron}`
      if (!calmMotion.matches) el.animate([{ opacity: 0, transform: 'translateY(-26px) rotate(-1.5deg)' }, { opacity: 1, transform: 'none' }], { duration: 480, easing: EASE_OUT })
      return el
    }, (el, id) => {
      const n = byId.get(id)
      el.style.setProperty('--paper', paperOf(n.paper))
      setText(el.querySelector('b'), n.name === 'Jemand' ? 'Ein Zettel für dich' : `Zettel von ${n.name}`)
      setText(el.querySelector('small'), ago(n.createdAt))
    })
    if (!fresh.length) return
    this._sound('note')
    const n = fresh.at(-1)
    if ($('scroller').scrollTop > 60 || document.querySelector('dialog[open]')) this._toast(n.name === 'Jemand' ? 'Ein Zettel für dich' : `Zettel von ${n.name}`, 'Ansehen', () => this._openNote(n.id), 8000)
  },

  async _openNote(id) {
    const note = this.state.notes.find(n => n.id === id)
    if (!note || this._openingNote) return
    this._openingNote = true
    const banner = $('notes').querySelector(`[data-key="${CSS.escape(id)}"]`)
    banner?.classList.add('loading')
    let content = null
    try {
      if (!this._db) throw new Error('offline')
      const raw = (await this._fs.getDoc(this._fs.doc(this._db, 'images', id))).data()?.data
      content = raw ? JSON.parse(raw) : { kind: 'gone' }
    } catch (e) { console.warn('[Zettel]', e.message) }
    this._openingNote = false
    banner?.classList.remove('loading')
    if (!content) { this._toast('Gerade nicht erreichbar'); return }

    const image = ['draw', 'photo'].includes(content.kind) && String(content.src).startsWith('data:image/')
    if (image || content.kind === 'text') {
      this._showNote(note, content)
      haptic('light')
    } else this._toast('Der Zettel wurde schon angesehen')
    // Einmal angesehen → weg: hier, beim anderen und auf dem Server
    this.state.notes = this.state.notes.filter(n => n.id !== id)
    this._commit()
    this._burnNotes(id)
  },

  /** Inhalte angesehener Zettel auf dem Server leeren; ohne Netz beim nächsten Start. */
  async _burnNotes(add) {
    const list = new Set(JSON.parse(store.get(BURN_KEY) || '[]'))
    if (add) list.add(add)
    store.set(BURN_KEY, JSON.stringify([...list]))
    if (!this._db) return
    for (const id of list) {
      try { await this._writeNote(id, '') } catch (e) { console.warn('[Zettel]', e.message); continue }
      const left = JSON.parse(store.get(BURN_KEY) || '[]').filter(x => x !== id)
      store.set(BURN_KEY, JSON.stringify(left))
    }
  },

  _showNote(note, content) {
    const d = $('note-view'), sheet = d.querySelector('.note-sheet')
    d.querySelector('.viewer-avatar').textContent = note.name[0].toUpperCase()
    d.querySelector('.viewer-name').innerHTML = `${esc(note.name)}<small>${ago(note.createdAt)}</small>`
    sheet.className = `note-sheet ${content.kind}`
    sheet.style.setProperty('--paper', paperOf(note.paper))
    sheet.style.transform = ''
    sheet.replaceChildren()
    if (content.kind === 'text') {
      const p = document.createElement('p')
      p.textContent = String(content.text).slice(0, 400)
      p.dataset.size = textSize(p.textContent)
      sheet.append(p)
    } else {
      const img = new Image()
      img.alt = content.kind === 'draw' ? 'Zeichnung' : 'Bild'
      img.draggable = false
      img.src = content.src
      sheet.append(img)
    }
    d.classList.remove('closing')
    d.showModal()
    d.focus({ preventScroll: true })
  },

  _initNoteView() {
    const d = $('note-view'), sheet = d.querySelector('.note-sheet')
    let s = null
    const close = (x = 0, y = 120) => {
      if (!d.open || d.classList.contains('closing')) return
      d.classList.add('closing')
      const from = sheet.style.transform || 'none', far = Math.max(1, 700 / Math.max(1, Math.hypot(x, y)))
      const anim = calmMotion.matches ? null : sheet.animate([{ transform: from, opacity: 1 }, { transform: `translate(${x * far}px, ${y * far}px) rotate(${x / 12 + 8}deg) scale(.7)`, opacity: 0 }], { duration: 280, easing: 'ease-in', fill: 'forwards' })
      setTimeout(() => { d.close(); anim?.cancel(); sheet.replaceChildren(); sheet.style.transform = '' }, anim ? 270 : 0)
    }
    d.addEventListener('cancel', e => { e.preventDefault(); close() })
    d.querySelector('.viewer-close').addEventListener('click', () => close())
    d.addEventListener('pointerdown', e => {
      if (e.target.closest('.viewer-close') || s) return
      s = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, outside: !sheet.contains(e.target) }
      d.setPointerCapture(e.pointerId)
    })
    d.addEventListener('pointermove', e => {
      if (e.pointerId !== s?.id) return
      s.dx = e.clientX - s.x
      s.dy = e.clientY - s.y
      sheet.style.transition = 'none'
      sheet.style.transform = `translate(${s.dx}px, ${s.dy}px) rotate(${s.dx / 26}deg)`
    })
    const end = e => {
      if (e.pointerId !== s?.id) return
      const { dx, dy, outside } = s, dist = Math.hypot(dx, dy)
      s = null
      sheet.style.transition = ''
      if (e.type === 'pointerup' && dist > 110) close(dx, dy)
      else if (e.type === 'pointerup' && outside && dist < 8) close()
      else sheet.style.transform = ''
    }
    d.addEventListener('pointerup', end)
    d.addEventListener('pointercancel', end)
  },
}
