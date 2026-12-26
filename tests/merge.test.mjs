import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeState, normalizeState, mergeOrder, deepEqual, clone } from '../merge.js'

const item = (id, over = {}) => ({ id, text: id, completed: false, createdAt: 1, priority: 'low', listType: 'k', tags: [], notes: '', image: null, ...over })
const state = (over = {}) => normalizeState({ listTypes: ['k', 't'], listNames: {}, listIcons: {}, lists: { k: [item('a'), item('b'), item('c')], t: [] }, projects: [], ...over })
const edit = (s, fn) => { const c = clone(s); fn(c); return normalizeState(c) }
const ids = (s, lt = 'k') => s.lists[lt].map(i => i.id)

test('beide fügen gleichzeitig etwas hinzu → beides bleibt (Milch & Brot)', () => {
  const base = state()
  const A = edit(base, s => s.lists.k.push(item('milch')))
  const B = edit(base, s => s.lists.k.push(item('brot')))
  assert.deepEqual(new Set(ids(mergeState(base, B, A))), new Set(['a', 'b', 'c', 'milch', 'brot']))
})

test('einer hakt ab, der andere bearbeitet den Text → beides übernommen', () => {
  const base = state()
  const A = edit(base, s => { s.lists.k[0].completed = true })
  const B = edit(base, s => { s.lists.k[0].text = 'neu' })
  const m = mergeState(base, B, A).lists.k[0]
  assert.equal(m.completed, true)
  assert.equal(m.text, 'neu')
})

test('Löschen kommt an und taucht nicht wieder auf', () => {
  const base = state()
  const remote = edit(base, s => { s.lists.k.splice(1, 1) })
  assert.deepEqual(ids(mergeState(base, base, remote)), ['a', 'c'])
  assert.deepEqual(ids(mergeState(base, remote, base)), ['a', 'c'])
})

test('gelöscht vs. bearbeitet → der bearbeitete Eintrag überlebt', () => {
  const base = state()
  const A = edit(base, s => { s.lists.k.splice(0, 1) })
  const B = edit(base, s => { s.lists.k[0].notes = 'wichtig' })
  assert.ok(ids(mergeState(base, A, B)).includes('a'))
  assert.ok(ids(mergeState(base, B, A)).includes('a'))
})

test('Umsortieren hier, Hinzufügen dort', () => {
  const base = state()
  const A = edit(base, s => s.lists.k.reverse())
  const B = edit(base, s => s.lists.k.push(item('d')))
  assert.deepEqual(ids(mergeState(base, A, B)), ['d', 'c', 'b', 'a'].filter(x => x !== 'd').toSpliced(1, 0, 'd'))
})

test('neues Gerät mit fremdem lokalen Stand übernimmt den Raum vollständig', () => {
  const old = state({ lists: { k: [item('x1')], t: [item('x2')] } })
  const remote = state()
  assert.ok(deepEqual(mergeState(old, old, remote), remote))
})

test('Eintrag vor dem ersten Server-Stand hinzugefügt → nichts geht verloren', () => {
  const start = state({ lists: { k: [], t: [] } })
  const local = edit(start, s => s.lists.k.push(item('neu')))
  assert.deepEqual(new Set(ids(mergeState(start, local, state()))), new Set(['a', 'b', 'c', 'neu']))
})

test('Liste gelöscht, während der andere etwas einträgt → Liste samt Name bleibt', () => {
  const base = state({ listNames: { k: 'Einkauf' } })
  const A = edit(base, s => { s.listTypes = ['t']; delete s.lists.k; delete s.listNames.k })
  const B = edit(base, s => s.lists.k.push(item('neu')))
  const m = mergeState(base, A, B)
  assert.ok(m.listTypes.includes('k'))
  assert.equal(m.listNames.k, 'Einkauf')
})

test('Icons gehen nicht verloren, wenn der Server-Stand keine kennt', () => {
  const base = state({ listIcons: { k: 'plane' } })
  const remote = clone(base); delete remote.listIcons
  assert.equal(mergeState(base, base, remote).listIcons.k, 'plane')
})

test('Liste landet nie in zwei Projekten', () => {
  const base = state({ projects: [{ id: 'p1', name: 'P1', listTypes: [] }, { id: 'p2', name: 'P2', listTypes: [] }] })
  const A = edit(base, s => s.projects[0].listTypes.push('k'))
  const B = edit(base, s => s.projects[1].listTypes.push('k'))
  const m = mergeState(base, A, B)
  assert.equal(m.projects.flatMap(p => p.listTypes).filter(lt => lt === 'k').length, 1)
})

test('Verschieben in eine andere Liste + Abhaken auf dem anderen Gerät', () => {
  const base = state()
  const A = edit(base, s => { const [x] = s.lists.k.splice(0, 1); s.lists.t.push(x) })
  const B = edit(base, s => { s.lists.k[1].completed = true })
  const m = mergeState(base, A, B)
  assert.deepEqual(ids(m, 't'), ['a'])
  assert.equal(m.lists.k.find(i => i.id === 'b').completed, true)
})

test('Abgleich ist stabil: erneut angewendet ändert sich nichts', () => {
  const base = state()
  const A = edit(base, s => s.lists.k.push(item('m')))
  const B = edit(base, s => { s.lists.k[0].completed = true })
  const m = mergeState(base, A, B)
  assert.ok(deepEqual(mergeState(m, m, m), m))
  assert.ok(deepEqual(mergeState(B, m, B), m))
})

test('kaputte Daten werden repariert statt zum Absturz zu führen', () => {
  const n = normalizeState({ listTypes: ['k', 'k', null], lists: { k: [null, { id: 1, text: 'ok', priority: 'x' }, { id: 1, text: 'dopp' }, { text: 'ohne id' }] }, projects: [{ id: 'p' }, 'x'] })
  assert.deepEqual(n.listTypes, ['k'])
  assert.equal(n.lists.k.length, 1)
  assert.equal(n.lists.k[0].priority, 'low')
  assert.deepEqual(n.projects, [])
  assert.deepEqual(normalizeState(null).listTypes, [])
})

test('mergeOrder hängt Neues hinter den Vorgänger', () => {
  assert.deepEqual(mergeOrder(['1', '2'], ['1', '2', 'B'], ['1', 'A', '2'], new Set(['1', '2', 'A', 'B'])), ['1', 'A', '2', 'B'])
})

// Zufallstest: zwei Geräte ändern wild drauflos — beide müssen am Ende gleich
// sein, und kein irgendwo neu angelegter Eintrag darf fehlen.
test('Zufallstest: 500 Runden, Geräte laufen zusammen, nichts Neues geht verloren', () => {
  let seed = 42
  const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n
  let n = 0
  const mutate = s => edit(s, c => {
    for (let i = 0; i < 1 + rnd(4); i++) {
      const lt = c.listTypes[rnd(c.listTypes.length)], arr = c.lists[lt]
      const op = rnd(4)
      if (op === 0 || !arr.length) arr.push(item('n' + n++, { listType: lt }))
      else if (op === 1) arr[rnd(arr.length)].completed = !!rnd(2)
      else if (op === 2 && arr.length > 1) arr.unshift(arr.splice(rnd(arr.length), 1)[0])
      else arr[rnd(arr.length)].notes = 'x' + n++
    }
  })
  let server = state()
  for (let round = 0; round < 500; round++) {
    const base = server
    const A = mutate(base), B = mutate(base)
    server = mergeState(base, A, base)          // A synchronisiert zuerst
    server = mergeState(base, B, server)        // B war offline und kommt danach
    const aFinal = mergeState(mergeState(base, A, base), A, server)
    assert.ok(deepEqual(aFinal, server), 'Geräte laufen auseinander in Runde ' + round)
    const have = new Set(server.listTypes.flatMap(lt => ids(server, lt)))
    for (const s of [A, B]) for (const lt of s.listTypes) for (const id of ids(s, lt)) assert.ok(have.has(id), id + ' fehlt')
    for (const lt of server.listTypes) server.lists[lt] = server.lists[lt].slice(0, 12)
  }
})
