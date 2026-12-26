// Gesten auf Einträgen und Listen — ein Code für Finger (iPhone/Samsung) und Maus.
//
//   Eintrag nach links wischen  → „Löschen" erscheint, weit wischen löscht direkt
//   Eintrag gedrückt halten     → anheben und umsortieren, auch in eine andere Liste
//   Listenkopf gedrückt halten  → Liste umsortieren oder auf ein Projekt ziehen
//   Mit der Maus                → einfach ziehen
//
// Das Modul verschiebt nur DOM-Elemente; was das für die Daten bedeutet,
// entscheiden die übergebenen Callbacks.

const LONG_PRESS = 340      // ms bis zum Anheben
const REVEAL = 88           // px, die der Löschen-Knopf breit ist
const EDGE = 70             // px Randzone für automatisches Scrollen (oben zusätzlich zur Kopfleiste)
const SPRING = 'cubic-bezier(.2,.9,.25,1.1)'

/** Führt eine DOM-Änderung aus und lässt verschobene Elemente an ihren neuen Platz gleiten. */
export function flip(elements, change, duration = 320) {
  const els = [...elements], tops = () => els.map(el => el.getBoundingClientRect().top)
  const before = tops()
  change()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const after = tops()
  els.forEach((el, i) => {
    const dy = before[i] - after[i]
    if (el.isConnected && Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration, easing: SPRING })
  })
}

export function initGestures({ root, scroller, topInset, haptic, onSwipeDelete, onItemDrop, onListDrop, onDragState }) {
  let g = null            // laufende Geste
  let openRow = null      // Zeile mit aufgezogenem Löschen-Knopf
  let suppressUntil = 0   // Klick nach einer Geste schlucken

  const fg = row => row.querySelector('.row-fg')

  const closeRow = () => {
    if (!openRow) return
    const row = openRow
    openRow = null
    row.classList.remove('swiped')
    fg(row).style.transform = ''
  }

  // ── Start ──
  root.addEventListener('pointerdown', e => {
    if (openRow && !e.target.closest('.row-delete')) {
      if (openRow.contains(e.target)) suppressUntil = Date.now() + 500
      closeRow()
    }
    if (g || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return
    if (e.target.closest('.no-drag, .row-delete, input, textarea')) return
    const row = e.target.closest('.row')
    const head = e.target.closest('.card-head')
    const el = row || head?.closest('.card')
    if (!el) return

    g = { el, kind: row ? 'row' : 'card', id: e.pointerId, touch: e.pointerType !== 'mouse', x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, down: e.timeStamp, state: 'pending' }
    if (g.touch) g.timer = setTimeout(lift, LONG_PRESS)
  })

  addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return
    g.x = e.clientX; g.y = e.clientY
    const dx = g.x - g.x0, dy = g.y - g.y0

    // Hakt das Handy kurz, läuft die Zeit fürs Gedrückthalten ab, bevor die Bewegung
    // ankommt. Ihr Zeitstempel verrät, dass der Finger längst unterwegs war → kein Anheben.
    if (g.state === 'sort' && g.touch && !g.moved && e.timeStamp - g.down < LONG_PRESS) dropLift()
    g.moved = true

    if (g.state === 'pending') {
      if (!g.touch) { if (Math.hypot(dx, dy) > 5) lift(); return }
      if (g.kind === 'row' && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        clearTimeout(g.timer)
        g.state = 'swipe'; g.t0 = e.timeStamp
        g.el.classList.add('swiping')
        try { g.el.setPointerCapture(g.id) } catch { /* Finger schon weg */ }
      } else if (Math.hypot(dx, dy) > 9) { reset(); return } // normales Scrollen
    }
    if (g.state === 'swipe') moveSwipe(dx)
    if (g.state === 'sort') moveSort()
  })

  const end = e => {
    if (!g || e.pointerId !== g.id) return
    if (g.state === 'swipe') endSwipe(e)
    else if (g.state === 'sort') endSort(e.type === 'pointercancel')
    else reset()
  }
  addEventListener('pointerup', end)
  addEventListener('pointercancel', end)

  // Während des Verschiebens darf die Seite nicht mitscrollen. Muss am Dokument hängen:
  // An einem einzelnen Bereich stuft Chrome Berührungen zeitweise als „nicht aufhaltbar" ein.
  document.addEventListener('touchmove', e => { if (g?.state === 'sort' && e.cancelable) e.preventDefault() }, { passive: false })
  // Android zeigt beim langen Drücken sonst ein Kontextmenü
  root.addEventListener('contextmenu', e => { if (g?.touch || g?.state === 'sort') e.preventDefault() })
  root.addEventListener('dragstart', e => e.preventDefault())
  document.addEventListener('click', e => {
    if (Date.now() < suppressUntil && root.contains(e.target)) { e.preventDefault(); e.stopPropagation() }
    suppressUntil = 0
  }, true)

  function reset() { clearTimeout(g?.timer); g = null }

  // ── Wischen ──
  function moveSwipe(dx) {
    const w = g.el.offsetWidth
    const x = dx > 0 ? dx * .12 : Math.max(dx, -w)
    const far = -x > w * .52
    if (far !== !!g.far) { g.far = far; haptic('light') }
    g.el.classList.toggle('swipe-far', far)
    fg(g.el).style.transform = `translateX(${x}px)`
  }

  function endSwipe(e) {
    const { el, far } = g
    const dx = g.x - g.x0
    const fast = dx / Math.max(1, e.timeStamp - g.t0) < -.9
    el.classList.remove('swiping', 'swipe-far')
    suppressUntil = Date.now() + 400
    reset()
    if (e.type !== 'pointercancel' && (far || (fast && -dx > 120))) {
      fg(el).style.transform = 'translateX(-105%)'
      setTimeout(() => onSwipeDelete(el), 170)
    } else if (-dx > REVEAL / 2) {
      openRow = el
      el.classList.add('swiped')
      fg(el).style.transform = `translateX(-${REVEAL}px)`
    } else fg(el).style.transform = ''
  }

  // ── Verschieben ──
  function lift() {
    if (!g) return
    clearTimeout(g.timer)
    const { el } = g
    // Erledigte Einträge haben keine eigene Reihenfolge
    if (g.kind === 'row' && el.classList.contains('done')) { if (g.touch) reset(); return }
    g.state = 'sort'
    haptic('medium')
    onDragState(true)
    document.body.classList.add('sorting')

    const handle = g.kind === 'card' ? el.querySelector('.card-head') : el
    const r = handle.getBoundingClientRect()
    const ghost = handle.cloneNode(true)
    ghost.className = `ghost ghost-${g.kind} ${handle.className}`
    ghost.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`
    document.body.appendChild(ghost)
    requestAnimationFrame(() => ghost.classList.add('up'))
    g.ghost = ghost
    g.fromList = el.closest('.card')?.dataset.key
    g.home = { parent: el.parentElement, next: el.nextElementSibling }
    el.classList.add('placeholder')
    if (g.kind === 'card') { g.wasOpen = el.classList.contains('open'); el.classList.remove('open') }
    g.raf = requestAnimationFrame(autoScroll)
  }

  function dropLift() {
    cancelAnimationFrame(g.raf)
    g.ghost.remove()
    g.el.classList.remove('placeholder')
    if (g.wasOpen) g.el.classList.add('open')
    document.body.classList.remove('sorting')
    onDragState(false)
    g.state = 'pending'
  }

  function moveSort() {
    g.ghost.style.translate = `${g.kind === 'row' ? (g.x - g.x0) * .35 : g.x - g.x0}px ${g.y - g.y0}px`
    const hit = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(1, g.x)), g.y)
    if (!hit || !root.contains(hit)) return

    if (g.kind === 'card') {
      const tile = hit.closest('.tile')
      setTarget(tile)
      if (tile) return
      const card = hit.closest('.card')
      if (card && card !== g.el) swap(card, g.el.parentElement)
      return
    }
    // Über einer anderen Liste leuchtet diese nur auf. Der Eintrag bleibt solange an
    // seinem Platz, sonst schrumpft die eigene Liste und das Ziel rutscht unterm Finger weg.
    const card = hit.closest('.card')
    if (!card) return
    if (card.dataset.key !== g.fromList) { setTarget(card); return }
    setTarget(null)
    const row = hit.closest('.row')
    if (row && row !== g.el && !row.classList.contains('done')) swap(row, row.parentElement)
  }

  function setTarget(el) {
    if (g.target === el) return
    g.target?.classList.remove('drop-target')
    g.target = el || null
    if (el) { el.classList.add('drop-target'); haptic('light') }
  }

  // Platz tauschen, sobald der Zeiger die Mitte des Nachbarn überquert
  function swap(other, parent) {
    const r = other.getBoundingClientRect()
    const sameParent = g.el.parentElement === parent
    const isBefore = sameParent && !!(g.el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING)
    const sideBySide = g.kind === 'card' && Math.abs(r.top - g.el.getBoundingClientRect().top) < 8
    const past = sideBySide ? g.x > r.left + r.width / 2 : g.y > r.top + r.height / 2
    if (sameParent && isBefore !== past) return
    flip(parent.children, () => parent.insertBefore(g.el, past ? other.nextElementSibling : other), 220)
    haptic('light')
  }

  function autoScroll() {
    if (g?.state !== 'sort') return
    const r = scroller.getBoundingClientRect()
    const up = r.top + topInset() + EDGE - g.y, down = g.y - (r.bottom - EDGE)
    const v = up > 0 ? -up / 7 : down > 0 ? down / 7 : 0
    if (v) { scroller.scrollBy(0, v); moveSort() }
    g.raf = requestAnimationFrame(autoScroll)
  }

  function endSort(cancelled) {
    const { el, ghost, kind, target, fromList, wasOpen, home } = g
    // Nur angehoben und wieder losgelassen → nichts ändern, nichts speichern
    if (!target && el.parentElement === home.parent && el.nextElementSibling === home.next) cancelled = true
    cancelAnimationFrame(g.raf)
    suppressUntil = Date.now() + 400
    reset()
    target?.classList.remove('drop-target')
    if (cancelled) home.parent.insertBefore(el, home.next?.isConnected ? home.next : null)

    const into = !cancelled && target   // auf ein Projekt bzw. in eine andere Liste gefallen
    const to = (into ? target : el).getBoundingClientRect()
    const from = ghost.getBoundingClientRect()
    ghost.classList.remove('up')
    const anim = ghost.animate(
      [{}, { transform: `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${into ? .4 : 1})`, opacity: into ? 0 : 1 }],
      { duration: 210, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' })

    let done = false
    const finish = () => {
      if (done) return
      done = true
      ghost.remove()
      el.classList.remove('placeholder')
      if (wasOpen) el.classList.add('open')
      document.body.classList.remove('sorting')
      onDragState(false)
      if (cancelled) return
      haptic('light')
      if (kind === 'card') {
        const key = el.dataset.key
        if (into) onListDrop({ lt: key, projectId: target.dataset.key })
        else onListDrop({ lt: key, order: [...el.parentElement.children].map(c => c.dataset.key) })
      } else {
        const rows = into ? target.querySelector('.rows') : el.parentElement
        onItemDrop({ id: el.dataset.key, fromList, toList: into ? target.dataset.key : fromList, order: [...rows.children].map(c => c.dataset.key) })
      }
    }
    anim.finished.then(finish, finish)
    setTimeout(finish, 320) // falls die Animation (verdecktes Fenster) nie endet
  }

  return { closeRow }
}

/** Bottom-Sheet am Griff/Kopf nach unten ziehen, um es zu schließen. */
export function initSheetDrag(panel, onClose) {
  let s = null
  const head = panel.querySelector('.sheet-head')
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || e.pointerType === 'mouse') return
    s = { y0: e.clientY, t0: e.timeStamp, dy: 0 }
    head.setPointerCapture(e.pointerId)
    panel.style.transition = 'none'
  })
  head.addEventListener('pointermove', e => {
    if (!s) return
    s.dy = Math.max(-12, e.clientY - s.y0)
    panel.style.translate = `0 ${s.dy}px`
  })
  const end = e => {
    if (!s) return
    const { dy, t0 } = s
    s = null
    panel.style.transition = ''
    if (dy > 110 || (dy > 40 && dy / (e.timeStamp - t0) > .6)) onClose()
    else panel.style.translate = ''
  }
  head.addEventListener('pointerup', end)
  head.addEventListener('pointercancel', end)
}
