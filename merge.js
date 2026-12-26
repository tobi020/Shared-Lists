// Zusammenführen statt Überschreiben.
//
// Beide Geräte schreiben in dasselbe Firestore-Dokument. Damit gleichzeitige
// (oder offline gemachte) Änderungen nicht verloren gehen, wird nie der ganze
// Stand überschrieben, sondern ein Drei-Wege-Abgleich gemacht:
//
//   base   = letzter gemeinsamer Stand (was der Server zuletzt hatte)
//   local  = Stand auf diesem Gerät
//   remote = aktueller Stand auf dem Server
//
// Regeln: Wer etwas geändert hat, gewinnt gegen den, der nichts geändert hat.
// Haben beide dasselbe Feld geändert, gewinnt dieses Gerät. Bei „einer löscht,
// der andere bearbeitet" bleibt der bearbeitete Eintrag erhalten.
//
// Reine Funktionen ohne DOM/Firebase — Tests: `node --test`

import { normalizeDates } from './dates.js'

export const PRIORITIES = ['low', 'medium', 'high']

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v)

export function deepEqual(a, b) {
  if (a === b) return true
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => deepEqual(v, b[i]))
  }
  if (!isObj(a) || !isObj(b)) return false
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every(k => k in b && deepEqual(a[k], b[k]))
}

export const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))

const pick = (b, l, r) => (deepEqual(l, b) ? r : l)

/** Drei-Wege-Abgleich zweier Objekte, Schlüssel für Schlüssel. */
export function mergeMap(base, local, remote, mergeValue = pick) {
  const b = base || {}, l = local || {}, r = remote || {}
  const out = {}
  for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) {
    const inB = k in b, inL = k in l, inR = k in r
    if (inL && inR) out[k] = mergeValue(b[k], l[k], r[k])
    else if (inL) { if (!inB || !deepEqual(l[k], b[k])) out[k] = l[k] } // neu oder bearbeitet → behalten
    else if (!inB || !deepEqual(r[k], b[k])) out[k] = r[k]
  }
  return out
}

/** Reihenfolge abgleichen: geänderte Sortierung gewinnt, Neues der anderen Seite wird einsortiert. */
export function mergeOrder(base, local, remote, keep) {
  const b = base || [], l = local || [], r = remote || []
  const lChanged = !deepEqual(l, b)
  const primary = lChanged ? l : r
  const secondary = lChanged ? r : l
  const out = [...new Set(primary)].filter(id => keep.has(id))
  const have = new Set(out)
  secondary.forEach((id, i) => {
    if (!keep.has(id) || have.has(id)) return
    let at = 0
    for (let j = i - 1; j >= 0; j--) {
      const p = out.indexOf(secondary[j])
      if (p !== -1) { at = p + 1; break }
    }
    out.splice(at, 0, id)
    have.add(id)
  })
  for (const id of keep) if (!have.has(id)) out.push(id)
  return out
}

/** Listen von Objekten mit `id` abgleichen (Einträge, Projekte). */
export function mergeById(base, local, remote, mergeValue = (b, l, r) => mergeMap(b, l, r)) {
  const toMap = arr => Object.fromEntries((arr || []).map(x => [x.id, x]))
  const ids = arr => (arr || []).map(x => x.id)
  const merged = mergeMap(toMap(base), toMap(local), toMap(remote), mergeValue)
  return mergeOrder(ids(base), ids(local), ids(remote), new Set(Object.keys(merged))).map(id => merged[id])
}

const mergeIdArray = (b, l, r) => {
  const toMap = arr => Object.fromEntries((arr || []).map(x => [x, 1]))
  const keep = new Set(Object.keys(mergeMap(toMap(b), toMap(l), toMap(r))))
  return mergeOrder(b, l, r, keep)
}

export function mergeState(base, local, remote) {
  if (!remote) return normalizeState(local)
  if (!local) return normalizeState(remote)
  const b = base || {}

  const lists = mergeMap(b.lists, local.lists, remote.lists, (bi, li, ri) => mergeById(bi, li, ri))
  const listTypes = mergeOrder(b.listTypes, local.listTypes, remote.listTypes, new Set(Object.keys(lists)))
  // Name einer Liste nie verlieren, die durch eine Bearbeitung wieder auftaucht
  const listNames = mergeMap(b.listNames, local.listNames, remote.listNames)
  const listIcons = mergeMap(b.listIcons, local.listIcons, remote.listIcons ?? b.listIcons)
  for (const lt of listTypes) {
    listNames[lt] ??= local.listNames?.[lt] ?? remote.listNames?.[lt] ?? b.listNames?.[lt]
    listIcons[lt] ??= local.listIcons?.[lt] ?? remote.listIcons?.[lt]
  }
  const projects = mergeById(b.projects, local.projects, remote.projects, (bp, lp, rp) => ({
    ...mergeMap(bp, lp, rp),
    listTypes: mergeIdArray(bp?.listTypes, lp.listTypes, rp.listTypes),
  }))
  const dates = mergeById(b.dates, local.dates, remote.dates)
  const notes = mergeById(b.notes, local.notes, remote.notes)
  return normalizeState({ listTypes, listNames, listIcons, lists, projects, dates, notes })
}

/** Rohdaten (localStorage/Firestore) in eine garantiert gültige Form bringen. */
export function normalizeState(raw) {
  const src = isObj(raw) ? raw : {}
  const rawLists = isObj(src.lists) ? src.lists : {}
  const listTypes = [...new Set((Array.isArray(src.listTypes) ? src.listTypes : Object.keys(rawLists)).filter(lt => typeof lt === 'string' && lt))]
  const lists = {}, listNames = {}, listIcons = {}

  for (const lt of listTypes) {
    const seen = new Set()
    lists[lt] = (Array.isArray(rawLists[lt]) ? rawLists[lt] : [])
      .filter(i => isObj(i) && i.id && typeof i.text === 'string' && !seen.has(String(i.id)) && seen.add(String(i.id)))
      .map(i => ({
        ...i,
        id: String(i.id),
        listType: lt,
        completed: !!i.completed,
        priority: PRIORITIES.includes(i.priority) ? i.priority : 'low',
        tags: Array.isArray(i.tags) ? i.tags.map(String) : [],
        notes: typeof i.notes === 'string' ? i.notes : '',
        image: typeof i.image === 'string' ? i.image : null,
      }))
    if (typeof src.listNames?.[lt] === 'string') listNames[lt] = src.listNames[lt]
    if (typeof src.listIcons?.[lt] === 'string') listIcons[lt] = src.listIcons[lt]
  }

  // Jede Liste gehört zu höchstens einem Projekt
  const taken = new Set()
  const projects = (Array.isArray(src.projects) ? src.projects : [])
    .filter(p => isObj(p) && p.id && p.name)
    .map(p => ({
      ...p,   // unbekannte Felder neuerer App-Versionen behalten
      id: String(p.id),
      name: String(p.name),
      image: typeof p.image === 'string' ? p.image : null,
      coverPreset: typeof p.coverPreset === 'string' ? p.coverPreset : null,
      listTypes: (Array.isArray(p.listTypes) ? p.listTypes : []).filter(lt => lt in lists && !taken.has(lt) && taken.add(lt)),
    }))

  // Der Zeitraum eines gelöschten Projekts verschwindet mit ihm
  const dates = normalizeDates(src.dates).filter(d => d.kind !== 'project' || projects.some(p => p.id === d.projectId))
  const notes = (Array.isArray(src.notes) ? src.notes : [])
    .filter(n => isObj(n) && n.id && n.from)
    .map(n => ({ id: String(n.id), from: String(n.from), name: String(n.name || 'Jemand'), paper: String(n.paper || ''), createdAt: Number(n.createdAt) || 0 }))

  return { listTypes, listNames, listIcons, lists, projects, dates, notes }
}

/** Server-Dokument → State. Was eine ältere App-Version nicht kennt, fehlt im Dokument: dann das Bekannte behalten. */
export function fromRemote(raw, base) {
  const s = normalizeState(raw)
  if (!isObj(raw?.listIcons)) s.listIcons = clone(base?.listIcons) || {}
  if (!Array.isArray(raw?.dates)) s.dates = clone(base?.dates) || []
  if (!Array.isArray(raw?.notes)) s.notes = clone(base?.notes) || []
  return s
}
