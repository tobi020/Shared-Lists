// Termine in der Oberfläche: Übersicht, Countdown auf dem Titelbild, Anlegen und Bearbeiten.
// Die Rechnerei steckt in dates.js; diese Methoden werden in app.js an ListApp gehängt.

import { ICONS, suggestIcon } from './icons.js'
import { clone, deepEqual } from './merge.js'
import { today, statusOf, countdown, rangeText, dayMonth, monthYear, longDate, shortWeekday, isYearly } from './dates.js'
import { $, isPhone, isTouch, esc, uuid, store, haptic, setText, reconcile } from './util.js'

const REGISTER_ENDPOINT = '/.netlify/functions/register-room'
const KIND_ICON = { event: 'calendar', birthday: 'cake', anniversary: 'heart', project: 'folder' }
const KINDS = ['event', 'birthday', 'anniversary']
const FIELDS = ['kind', 'title', 'date', 'end', 'time', 'icon', 'note', 'projectId', 'noYear', 'mute']

export const datesUI = {
  _date(id) { return this.state.dates.find(d => d.id === id) || null },
  _period(projectId) { return this.state.dates.find(d => d.kind === 'project' && d.projectId === projectId) || null },
  _dateTitle(d) { return d.kind === 'project' ? this._project(d.projectId)?.name || '' : d.title },
  _dateIcon(d) { return ICONS[d.icon] || ICONS[KIND_ICON[d.kind]] },

  /** [{ d, st }], Nächstes zuerst; Vergangenes hinten (Jüngstes zuerst). */
  _sorted(dates) {
    const day = today()
    return dates.map(d => ({ d, st: statusOf(d, day) })).sort((a, b) =>
      a.st.past - b.st.past || (a.st.past ? b.st.days - a.st.days : a.st.days - b.st.days) || (a.d.time || '').localeCompare(b.d.time || ''))
  },

  // ── Darstellung ────────────────────────────────

  /** Füllt den Termin-Bereich der sichtbaren Ansicht. Liefert, wie viele Termine es dort gibt. */
  _renderDates(view, project, q) {
    const all = this.state.dates
    let list, total
    if (q) {
      list = this._sorted(all.filter(d => `${this._dateTitle(d)}\n${d.note}`.toLowerCase().includes(q)))
      total = list.length
    } else if (project) {
      list = this._sorted(all.filter(d => d.kind !== 'project' && d.projectId === project.id)).filter(x => !x.st.past)
      total = list.length
    } else {
      // Zeiträume von Projekten stehen schon auf deren Titelbild
      const own = all.filter(d => d.kind !== 'project')
      list = this._sorted(own).filter(x => !x.st.past).slice(0, isPhone.matches ? 3 : 6)
      total = own.length
    }
    view.querySelector('.dates').hidden = !total
    this._fillDates(view.querySelector('.date-list'), list, !project)
    if ($('sheet-dates').open) this._renderAllDates()
    return total
  },

  _fillDates(box, list, withProject = true) {
    box.hidden = !list.length
    const byId = new Map(list.map(x => [x.d.id, x]))
    reconcile(box, [...byId.keys()], () => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'date-row'
      el.dataset.action = 'edit-date'
      el.innerHTML = '<span class="icon-tile"></span><span class="date-main"><b></b><small></small></span><span class="date-when"><b></b><small></small></span>'
      return el
    }, (el, id) => {
      const { d, st } = byId.get(id), icon = this._dateIcon(d), tile = el.firstChild
      if (tile._icon !== icon) { tile.innerHTML = icon; tile._icon = icon }
      const [big, small] = countdown(st) || ['', '']
      setText(el.querySelector('.date-main b'), this._dateTitle(d))
      setText(el.querySelector('.date-main small'), this._dateSub(d, st, withProject))
      setText(el.querySelector('.date-when b'), big)
      setText(el.querySelector('.date-when small'), small)
      el.classList.toggle('soon', !st.past && st.days <= 1)
      el.classList.toggle('past', st.past)
    })
  },

  _dateSub(d, st, withProject) {
    const far = Math.abs(st.days) > 330 ? ` ${st.date.slice(0, 4)}` : ''
    const day = d.end ? rangeText(d) + far : isYearly(d) ? dayMonth(st.date) : `${shortWeekday(st.date)}, ${dayMonth(st.date)}${far}`
    const years = st.years && (d.kind === 'birthday' ? `wird ${st.years}` : st.years === 1 ? '1 Jahr' : `${st.years} Jahre`)
    const project = withProject && d.kind !== 'project' && this._project(d.projectId)?.name
    return [day, d.time && `${d.time} Uhr`, years, project].filter(Boolean).join(' · ')
  },

  /** Countdown auf dem Titelbild (Kachel und Kopf). */
  _renderCount(el, p) {
    const box = el.querySelector('.count'), period = this._period(p.id), c = period && countdown(statusOf(period, today()))
    box.hidden = !c
    el.classList.toggle('has-count', !!c)
    if (!c) return
    const html = `<b class="${/^\d/.test(c[0]) ? 'num' : ''}">${c[0]}</b><small>${c[1] === 'Tage' ? 'Tage noch' : c[1]}</small>`
    if (box._html !== html) { box.innerHTML = html; box._html = html }
  },

  _showAllDates() {
    this._renderAllDates()
    this._openSheet('sheet-dates', $('sheet-dates').querySelector('.sheet-panel')).querySelector('.sheet-body').scrollTop = 0
  },

  _renderAllDates() {
    const groups = new Map()
    for (const x of this._sorted(this.state.dates)) {
      const key = x.st.past ? 'Vergangen' : x.st.days < 0 ? 'Jetzt' : monthYear(x.st.date)
      groups.set(key, [...(groups.get(key) || []), x])
    }
    reconcile($('all-dates'), [...groups.keys()], key => {
      const el = document.createElement('section')
      el.innerHTML = `<h3 class="group-title">${esc(key)}</h3><div class="date-list"></div>`
      return el
    }, (el, key) => this._fillDates(el.lastChild, groups.get(key)))
    if (!groups.size) this._closeSheet($('sheet-dates'))
  },

  // ── Anlegen und Bearbeiten ─────────────────────

  _initDates() {
    const sheet = $('sheet-date'), form = sheet.querySelector('form')
    const field = name => form.querySelector(`[data-field="${name}"]`)
    this._dateField = field

    $('dates-new').addEventListener('click', () => this._editDate(null))
    $('all-dates').addEventListener('click', e => { const b = e.target.closest('[data-key].date-row'); if (b) this._editDate(b.dataset.key) })

    $('date-kind').addEventListener('click', e => {
      const kind = e.target.closest('[data-kind]')?.dataset.kind
      if (!kind || kind === this._dateDraft.kind) return
      const d = this._dateDraft, name = $('date-name')
      if (kind === 'anniversary' && !name.value) name.value = 'Jahrestag'
      else if (d.kind === 'anniversary' && name.value === 'Jahrestag') name.value = ''
      d.kind = kind
      haptic('light')
      this._renderDateForm()
    })
    $('date-name').addEventListener('input', () => this._renderDateForm())
    $('date-icon').addEventListener('click', async () => {
      const icon = await this._pickIcon(this._dateIconKey())
      if (icon) { this._dateDraft.icon = icon; this._renderDateForm() }
    })
    for (const name of ['date', 'end', 'time', 'projectId']) {
      const input = field(name).querySelector('input, select')
      input.addEventListener('change', () => {
        const d = this._dateDraft
        d[name] = input.value || null
        // Wer das Geburtsjahr nicht kennt, lässt das aktuelle stehen → dann kein Alter anzeigen
        if (name === 'date' && d.date && !this._yearTouched) d.noYear = d.date.slice(0, 4) >= today().slice(0, 4)
        if (d.end && d.date && d.end <= d.date) d.end = null
        this._renderDateForm()
      })
      // Am Rechner öffnet sich der Kalender sonst nur über sein kleines Symbol
      if (input.tagName === 'INPUT') input.addEventListener('click', () => { if (!isTouch.matches) try { input.showPicker() } catch { /* dann eben tippen */ } })
      field(name).querySelector('.row-clear')?.addEventListener('click', () => { this._dateDraft[name] = null; haptic('light'); this._renderDateForm() })
    }
    field('years').querySelector('input').addEventListener('change', e => { this._yearTouched = true; this._dateDraft.noYear = !e.target.checked })
    field('remind').querySelector('input').addEventListener('change', e => { this._dateDraft.mute = !e.target.checked })
    form.addEventListener('submit', e => { e.preventDefault(); this._saveDate() })
    $('date-delete').addEventListener('click', () => {
      const { id, kind } = this._dateDraft
      this._closeSheet(sheet)
      if (this._date(id)) this._undoable(kind === 'project' ? 'Zeitraum entfernt' : 'Termin gelöscht', () => { this.state.dates = this.state.dates.filter(d => d.id !== id) })
    })

    // Um Mitternacht (oder beim Zurückkommen am nächsten Tag) stimmen die Tage sonst nicht mehr
    let day = today()
    const tick = () => { if (!document.hidden && day !== today()) { day = today(); this.render() } }
    document.addEventListener('visibilitychange', tick)
    setInterval(tick, 30000)
  },

  _editPeriod(projectId) {
    const p = this._period(projectId)
    p ? this._editDate(p.id) : this._editDate(null, { id: `proj:${projectId}`, kind: 'project', projectId })
  },

  _editDate(id, preset = {}) {
    const existing = this._date(id)
    if (id && !existing) return
    this._dateBefore = existing && clone(existing)
    this._dateDraft = existing ? clone(existing) : { id: uuid(), kind: 'event', title: '', date: null, end: null, time: null, icon: '', note: '', projectId: null, noYear: false, mute: false, ...preset }
    this._yearTouched = !!existing
    const d = this._dateDraft, isPeriod = d.kind === 'project', projects = this.state.projects
    $('date-title').textContent = isPeriod ? this._dateTitle(d) : existing ? 'Termin' : 'Neuer Termin'
    $('date-name').value = d.title
    $('date-note').value = d.note
    $('date-delete').hidden = !existing
    $('date-delete').textContent = isPeriod ? 'Zeitraum entfernen' : 'Termin löschen'
    this._dateField('projectId').querySelector('select').innerHTML = `<option value="">Keins</option>${projects.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}`
    this._renderDateForm()
    const sheet = this._openSheet('sheet-date', existing || isPeriod ? $('sheet-date').querySelector('.sheet-panel') : $('date-name'))
    sheet.querySelector('.sheet-body').scrollTop = 0
    this._grow($('date-note'))
  },

  _dateIconKey() {
    const { icon, kind } = this._dateDraft
    return icon || (kind === 'event' && suggestIcon($('date-name').value)) || KIND_ICON[kind]
  },

  _renderDateForm() {
    const d = this._dateDraft, isPeriod = d.kind === 'project', yearly = isYearly(d)
    const show = (name, on) => { this._dateField(name).hidden = !on }
    $('date-kind').hidden = $('date-name-row').hidden = isPeriod
    $('date-kind').dataset.i = KINDS.indexOf(d.kind)
    $('date-kind').querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', b.dataset.kind === d.kind))
    $('date-name').placeholder = d.kind === 'birthday' ? 'Name' : 'Titel'
    $('date-icon').innerHTML = ICONS[this._dateIconKey()]

    show('end', !yearly)
    show('time', d.kind === 'event')
    show('projectId', d.kind === 'event' && this.state.projects.length > 0)
    show('years', yearly)
    setText(this._dateField('years').querySelector('span'), d.kind === 'birthday' ? 'Alter anzeigen' : 'Jahre anzeigen')
    this._dateField('years').querySelector('input').checked = !d.noYear
    this._dateField('remind').querySelector('input').checked = !d.mute
    setText(this._dateField('date').querySelector('span'), !yearly ? (isPeriod || d.end ? 'Beginn' : 'Datum') : d.kind === 'birthday' ? 'Geboren am' : 'Seit')

    const value = (name, text, empty) => {
      const row = this._dateField(name), input = row.querySelector('input, select'), out = row.querySelector('.value')
      if (input.value !== (d[name] || '')) input.value = d[name] || ''
      setText(out, text || empty)
      row.classList.toggle('empty', !text)
      const clear = row.querySelector('.row-clear')
      if (clear) clear.hidden = !text
    }
    value('date', d.date && longDate(d.date), 'Wählen')
    value('end', d.end && longDate(d.end), 'Ohne')
    value('time', d.time && `${d.time} Uhr`, 'Ohne')
    value('projectId', this._project(d.projectId)?.name, 'Keins')
    this._dateField('end').querySelector('input').min = d.date || ''
  },

  _saveDate() {
    const d = this._dateDraft, isPeriod = d.kind === 'project'
    d.title = isPeriod ? '' : $('date-name').value.trim()
    d.note = $('date-note').value.trim()
    const missing = !isPeriod && !d.title ? $('date-name-row') : !d.date ? this._dateField('date') : null
    if (missing) {
      if (missing.id) $('date-name').focus()
      missing.classList.remove('shake')
      void missing.offsetWidth
      missing.classList.add('shake')
      return
    }
    if (!isPeriod) d.icon = d.icon || (this._dateIconKey() === KIND_ICON[d.kind] ? '' : this._dateIconKey())
    if (isYearly(d)) { d.end = null; d.time = null; d.projectId = null }
    else d.noYear = false
    if (d.kind !== 'event') d.time = null

    this._closeSheet($('sheet-date'))
    const before = this._dateBefore, now = this._date(d.id)
    if (before && !now) { this._toast('Der Termin wurde inzwischen gelöscht'); return }
    if (now) {
      // Nur geänderte Felder, damit nichts vom anderen Gerät überschrieben wird
      const changed = FIELDS.filter(k => !deepEqual(d[k], (before || now)[k]))
      if (!changed.length) return
      changed.forEach(k => { now[k] = d[k] })
    } else this.state.dates.push(clone(d))
    this._commit()
    haptic('success')
    if (!before) {
      this._sound('add')
      this._sendPush(isPeriod ? `${this._name()} hat den Zeitraum für „${this._dateTitle(d)}“ eingetragen: ${rangeText(d)}.`
        : d.kind === 'birthday' ? `${this._name()} hat den Geburtstag von ${d.title} eingetragen.`
        : `${this._name()} hat „${d.title}“ am ${dayMonth(d.date)} eingetragen.`)
    }
    if (statusOf(d, today()).past) this._toast('Gespeichert – liegt in der Vergangenheit')
    else if (!d.mute && $('notify-btn').dataset.state === 'off' && !store.get('_listAppAskedRemind')) {
      store.set('_listAppAskedRemind', '1')
      this._toast('Mitteilungen sind aus', 'Einschalten', () => this._onBell())
    }
  },

  // ── Erinnerungen ───────────────────────────────

  /** Der Server erinnert nur Räume, die sich gemeldet haben (er darf die Datenbank nicht durchsuchen). */
  async _registerReminders() {
    const day = today(), key = `_listAppReminders:${this.room}`
    if (/(^|\.)localhost$|^127\./.test(location.hostname) || this._registering) return
    if (store.get(key) === day.slice(0, 7) || !this.state.dates.some(d => !d.mute && !statusOf(d, day).past)) return
    this._registering = true
    try {
      const r = await fetch(REGISTER_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room: this.room }) })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      store.set(key, day.slice(0, 7))   // einmal im Monat auffrischen
      this._registering = false
    } catch (e) {
      console.warn('[Erinnerungen]', e.message)
      setTimeout(() => { this._registering = false }, 60000)
    }
  },
}
