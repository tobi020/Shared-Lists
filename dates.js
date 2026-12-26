// Termine, Geburtstage, Jahrestage, Countdown. Reine Funktionen — benutzt von der App
// und von der Erinnerungs-Funktion auf dem Server (netlify/functions/reminders.mjs).
//
// Termin = { id, kind, title, date: 'JJJJ-MM-TT', end: 'JJJJ-MM-TT' | null, time: 'HH:MM' | null,
//            icon, note, projectId | null,
//            noYear: Jahr unbekannt → kein Alter, mute: keine Erinnerungen }
// kind: 'event' (einmalig) | 'birthday' | 'anniversary' (jedes Jahr) | 'project' (Zeitraum eines Projekts)

export const KINDS = ['event', 'birthday', 'anniversary', 'project']
export const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
export const isYearly = d => d.kind === 'birthday' || d.kind === 'anniversary'

// An diesen Tagen wird erinnert. Jährliches ohne die ganz frühen, sonst wird es zu viel.
const MILESTONES = [100, 50, 30, 10, 2, 1, 0]
const MILESTONES_YEARLY = [30, 10, 2, 1, 0]

const pad = n => String(n).padStart(2, '0')
const toUTC = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) }

/** Heutiges Datum als 'JJJJ-MM-TT', in der Zeitzone des Geräts oder der angegebenen. */
export function today(now = new Date(), timeZone) {
  if (!timeZone) return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 86400000)

/** Nächster Tag, an dem der Termin stattfindet. Der 29. Februar wird sonst am 28. gefeiert. */
export function nextDate(d, from) {
  if (!isYearly(d)) return d.date
  const [, m, day] = d.date.split('-')
  const inYear = y => (m === '02' && day === '29' && new Date(Date.UTC(y, 1, 29)).getUTCMonth() !== 1 ? `${y}-02-28` : `${y}-${m}-${day}`)
  const y = Number(from.slice(0, 4))
  return inYear(y) >= from ? inYear(y) : inYear(y + 1)
}

/** { date, days, years, day, of, past } — `day`/`of` während eines laufenden Zeitraums, `years` = Alter/Jahre. */
export function statusOf(d, from) {
  const date = nextDate(d, from), days = daysBetween(from, date)
  const years = isYearly(d) && !d.noYear ? Number(date.slice(0, 4)) - Number(d.date.slice(0, 4)) : 0
  const end = d.end && d.end >= date ? d.end : date
  const running = days < 0 && end >= from
  return {
    date, days, years: years > 0 ? years : 0, past: end < from,
    ...((running || (days === 0 && end > date)) && { day: 1 - days, of: daysBetween(date, end) + 1 }),
  }
}

export const inDays = n => (n === 0 ? 'heute' : n === 1 ? 'morgen' : n === 2 ? 'übermorgen' : `in ${n} Tagen`)
/** Countdown in zwei Zeilen: ['23', 'Tage'], ['Morgen', ''], ['Tag 3', 'von 8']. Vorbei → null. */
export function countdown(st) {
  if (st.past) return null
  if (st.days < 0) return [`Tag ${st.day}`, `von ${st.of}`]
  return st.days === 0 ? ['Heute', ''] : st.days === 1 ? ['Morgen', ''] : [String(st.days), 'Tage']
}
const cap = s => s[0].toUpperCase() + s.slice(1)

const fmt = opt => { const f = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...opt }); return s => f.format(new Date(toUTC(s))) }
export const dayMonth = fmt({ day: 'numeric', month: 'long' })
export const monthYear = fmt({ month: 'long', year: 'numeric' })
export const longDate = fmt({ day: 'numeric', month: 'long', year: 'numeric' })
export const shortWeekday = fmt({ weekday: 'short' })

/** „14.–21. Juni", „28. Mai – 3. Juni" */
export function rangeText(d) {
  if (!d.end || d.end <= d.date) return dayMonth(d.date)
  return d.date.slice(0, 7) === d.end.slice(0, 7) ? `${Number(d.date.slice(8))}.–${dayMonth(d.end)}` : `${dayMonth(d.date)} – ${dayMonth(d.end)}`
}

/** Text der Push-Mitteilung für heute, oder null, wenn heute nicht erinnert wird. */
export function reminderText(d, from) {
  const { days, years } = statusOf(d, from)
  if (!(isYearly(d) ? MILESTONES_YEARLY : MILESTONES).includes(days)) return null
  const when = cap(inDays(days))
  if (d.kind === 'birthday') return `${when} hat ${d.title} Geburtstag${years ? ` und wird ${years}` : ''}.`
  if (d.kind === 'anniversary') return `${when}: ${d.title}${years ? ` (${years === 1 ? '1 Jahr' : `${years} Jahre`})` : ''}`
  if (d.kind === 'project') return days > 2 ? `Noch ${days} Tage bis ${d.title}` : `${when} geht’s los: ${d.title}`
  return `${when}${d.time ? `, ${d.time} Uhr` : ''}: ${d.title}`
}

export function normalizeDates(raw) {
  const seen = new Set()
  return (Array.isArray(raw) ? raw : [])
    .filter(d => d && d.id && isDate(d.date) && !seen.has(String(d.id)) && seen.add(String(d.id)))
    .map(d => ({
      ...d, id: String(d.id), kind: KINDS.includes(d.kind) ? d.kind : 'event', title: String(d.title || ''),
      date: d.date, end: isDate(d.end) && d.end > d.date && !isYearly(d) ? d.end : null, time: /^\d{2}:\d{2}$/.test(d.time || '') ? d.time : null,
      icon: String(d.icon || ''), note: String(d.note || ''),
      projectId: d.projectId ? String(d.projectId) : null, noYear: !!d.noYear, mute: !!d.mute,
    }))
}
