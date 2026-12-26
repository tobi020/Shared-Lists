// Kleine Helfer, die mehrere Teile der App benutzen.

export const $ = id => document.getElementById(id)
export const isPhone = matchMedia('(max-width: 700px)')
export const isTouch = matchMedia('(hover: none) and (pointer: coarse)')
export const calmMotion = matchMedia('(prefers-reduced-motion: reduce)')
export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const uuid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { localStorage.setItem(k, v); return true } catch (e) { console.warn('[Speicher]', e.message); return false } },
}

// Android/Samsung vibriert. iOS kennt keine Vibration, gibt aber beim Umlegen
// eines nativen Schalters einen Tick ab (von Apple in neueren Versionen für
// Skripte abgeschaltet — die Checkboxen sind deshalb echte Schalter, siehe _createRow).
let tickLabel = null
export function haptic(kind = 'light') {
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

export const EASE_OUT = 'cubic-bezier(.22,.9,.28,1)'
export const setText = (el, text) => { if (el.textContent !== text) el.textContent = text }

/** Kinder eines Containers an eine Liste von Schlüsseln angleichen, ohne vorhandene Elemente neu zu bauen
 *  (so bleiben Eingaben, Fokus und Tastatur erhalten, wenn das andere Gerät etwas ändert). */
export function reconcile(container, keys, create, update) {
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
