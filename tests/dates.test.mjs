import { test } from 'node:test'
import assert from 'node:assert/strict'
import { statusOf, nextDate, reminderText, rangeText, daysBetween, today, normalizeDates, inDays } from '../dates.js'
import { countdown } from '../dates.js'
import { runReminders, dueReminders, fields, validRoom } from '../netlify/lib/reminders-core.mjs'
import { mergeState, normalizeState, fromRemote } from '../merge.js'

const ev = (date, o = {}) => normalizeDates([{ id: 'x', kind: 'event', title: 'Zahnarzt', date, ...o }])[0]

test('Tage zählen, auch über Zeitumstellung und Jahreswechsel', () => {
  assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2)
  assert.equal(daysBetween('2027-10-30', '2027-11-01'), 2)
  assert.equal(daysBetween('2026-12-26', '2027-01-05'), 10)
})

test('Geburtstag: nächster Termin, Alter, 29. Februar', () => {
  const lisa = ev('1997-06-14', { kind: 'birthday', title: 'Lisa' })
  assert.deepEqual([statusOf(lisa, '2027-06-14').days, statusOf(lisa, '2027-06-14').years], [0, 30])
  assert.equal(nextDate(lisa, '2027-06-15'), '2028-06-14')
  const schalt = ev('2000-02-29', { kind: 'birthday' })
  assert.equal(nextDate(schalt, '2027-01-01'), '2027-02-28')
  assert.equal(nextDate(schalt, '2028-01-01'), '2028-02-29')
})

test('Zeitraum: vorher, währenddessen, danach', () => {
  const trip = ev('2027-06-14', { kind: 'project', end: '2027-06-21', projectId: 'p' })
  assert.equal(statusOf(trip, '2027-05-22').days, 23)
  assert.deepEqual([statusOf(trip, '2027-06-14').day, statusOf(trip, '2027-06-14').of], [1, 8])
  assert.deepEqual([statusOf(trip, '2027-06-16').day, statusOf(trip, '2027-06-16').past], [3, false])
  assert.equal(statusOf(trip, '2027-06-22').past, true)
  assert.equal(rangeText(trip), '14.–21. Juni')
  assert.equal(rangeText({ date: '2027-05-28', end: '2027-06-03' }), '28. Mai – 3. Juni')
})

test('erinnert nur an runden Tagen, übermorgen, morgen und heute', () => {
  const e = ev('2027-06-14', { time: '14:30' }), days = []
  for (let i = 0; i <= 120; i++) {
    const day = new Date(Date.UTC(2027, 5, 14 - i)).toISOString().slice(0, 10)
    if (reminderText(e, day)) days.push(i)
  }
  assert.deepEqual(days, [0, 1, 2, 10, 30, 50, 100])
  assert.equal(reminderText(e, '2027-06-13'), 'Morgen, 14:30 Uhr: Zahnarzt')
  assert.equal(reminderText(e, '2027-06-12'), 'Übermorgen, 14:30 Uhr: Zahnarzt')
  assert.equal(reminderText(ev('1997-06-14', { kind: 'birthday', title: 'Lisa' }), '2027-06-04'), 'In 10 Tagen hat Lisa Geburtstag und wird 30.')
  assert.equal(reminderText(ev('2022-06-14', { kind: 'anniversary', title: 'Jahrestag' }), '2027-06-14'), 'Heute: Jahrestag (5 Jahre)')
  assert.equal(reminderText(ev('2027-06-14', { kind: 'project', title: 'Neapelreise' }), '2027-05-15'), 'Noch 30 Tage bis Neapelreise')
  assert.equal(inDays(23), 'in 23 Tagen')
})

test('Berliner Datum, egal in welcher Zeitzone der Server läuft', () => {
  assert.equal(today(new Date('2027-06-13T22:30:00Z'), 'Europe/Berlin'), '2027-06-14')
})

test('Datenbankformat wird umgewandelt', () => {
  assert.deepEqual(fields({ a: { stringValue: 'x' }, b: { arrayValue: { values: [{ mapValue: { fields: { n: { integerValue: '3' }, z: { nullValue: null } } } }] } }, c: { arrayValue: {} } }), { a: 'x', b: [{ n: 3, z: null }], c: [] })
  assert.ok(validRoom('6a85a19c-9666-4fd4')); assert.ok(!validRoom('../x')); assert.ok(!validRoom(null))
})

const memory = init => { const m = new Map(Object.entries(init)); return { m, get: async k => m.get(k) ?? null, set: async (k, v) => void m.set(k, structuredClone(v)), delete: async k => void m.delete(k), list: async p => [...m.keys()].filter(k => k.startsWith(p)) } }
const room = (over = {}) => ({ dates: [{ id: 'proj:p', kind: 'project', projectId: 'p', date: '2027-06-14' }, { id: 'z', kind: 'event', title: 'Zahnarzt', date: '2027-05-16' }], projects: [{ id: 'p', name: 'Neapelreise' }], pushSubs: { a: { sub: { endpoint: 'https://web.push.apple.com/a' } } }, ...over })
const at = iso => new Date(iso)

test('Lauf: ab 9 Uhr, jede Erinnerung genau einmal, auch bei stündlicher Wiederholung', async () => {
  const store = memory({ 'rooms/raum-eins': {}, 'sent/2027-05-14/raum-eins': ['alt'] }), sent = []
  const run = iso => runReminders({ store, load: async () => room(), send: async (s, p) => { sent.push(p.body); return { sent: s.length } }, now: at(iso), siteUrl: 'https://app' })
  await run('2027-05-15T06:00:00Z'); assert.deepEqual(sent, [], '8 Uhr: noch nichts')
  await run('2027-05-15T07:00:00Z'); assert.deepEqual(sent, ['Noch 30 Tage bis Neapelreise', 'Morgen: Zahnarzt'])
  await run('2027-05-15T08:00:00Z'); await run('2027-05-15T12:00:00Z'); assert.equal(sent.length, 2)
  assert.ok(!store.m.has('sent/2027-05-14/raum-eins'), 'alte Vermerke werden aufgeräumt')
  await run('2027-05-15T21:00:00Z'); assert.equal(sent.length, 2, 'nachts nichts')
})

test('Lauf: ein kaputter Raum hält die anderen nicht auf, gelöschte fliegen raus', async () => {
  const store = memory({ 'rooms/kaputt-1': {}, 'rooms/weg-1234': {}, 'rooms/gut-1234': {} }), sent = [], err = console.error
  console.error = () => {}
  const r = await runReminders({ store, load: async id => { if (id === 'kaputt-1') throw new Error('x'); return id === 'weg-1234' ? null : room() }, send: async (s, p) => { sent.push(p); return { sent: 1 } }, now: at('2027-05-15T07:00:00Z') })
  console.error = err
  assert.equal(sent.length, 2); assert.equal(r.failed, 1); assert.ok(!store.m.has('rooms/weg-1234'))
})

test('Zeitraum eines gelöschten Projekts erinnert nicht mehr', () => {
  assert.deepEqual(dueReminders(room({ projects: [] }), '2027-05-15').map(r => r.body), ['Morgen: Zahnarzt'])
})

test('Sync: Termine beider Geräte bleiben, alte App-Version löscht sie nicht', () => {
  const base = normalizeState({ listTypes: ['k'], lists: { k: [] }, dates: [{ id: 'a', date: '2027-01-01', title: 'A' }] })
  const A = normalizeState({ ...base, dates: [...base.dates, { id: 'b', date: '2027-02-01', title: 'B' }] })
  const B = normalizeState({ ...base, dates: [{ ...base.dates[0], title: 'Umbenannt' }] })
  assert.deepEqual(mergeState(base, A, B).dates.map(d => d.title).sort(), ['B', 'Umbenannt'])
  const { dates, notes, ...alt } = base
  assert.equal(fromRemote(alt, base).dates.length, 1)
})

test('Countdown-Anzeige und unbekanntes Geburtsjahr', () => {
  const trip = ev('2027-06-14', { kind: 'project', end: '2027-06-21', projectId: 'p' })
  const at = day => countdown(statusOf(trip, day))
  assert.deepEqual([at('2027-05-22'), at('2027-06-13'), at('2027-06-14'), at('2027-06-16'), at('2027-06-22')], [['23', 'Tage'], ['Morgen', ''], ['Heute', ''], ['Tag 3', 'von 8'], null])
  assert.equal(statusOf(ev('1997-06-14', { kind: 'birthday', noYear: true }), '2027-06-14').years, 0)
  assert.equal(reminderText(ev('1997-06-14', { kind: 'birthday', title: 'Lisa', noYear: true }), '2027-06-14'), 'Heute hat Lisa Geburtstag.')
})

test('stumme Termine erinnern nicht', () => {
  assert.equal(dueReminders(room({ dates: [{ id: 'z', kind: 'event', title: 'Zahnarzt', date: '2027-05-16', mute: true }] }), '2027-05-15').length, 0)
})
