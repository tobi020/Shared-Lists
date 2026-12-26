import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { ICONS, ICON_NAMES, ICON_CATEGORIES, ICON_KEYWORDS, DEFAULT_LIST_ICONS, searchIcons, suggestIcon } from '../icons.js'
import { COVER_PRESETS, coverSrc, defaultCover } from '../covers.js'

test('jedes im Picker genannte Icon existiert', () => {
  const used = [...ICON_CATEGORIES.flatMap(c => c.icons), ...Object.keys(ICON_NAMES), ...Object.keys(ICON_KEYWORDS), ...Object.values(DEFAULT_LIST_ICONS)]
  assert.deepEqual(used.filter(k => !ICONS[k]), [])
})

const read = f => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const CODE = ['app.js', 'dates-ui.js', 'notes-ui.js', 'util.js', 'merge.js', 'gestures.js', 'dates.js']

test('jedes im Code benutzte Icon existiert', () => {
  const src = CODE.map(read).join('\n')
  const used = [...src.matchAll(/ICONS\.(\w+)|icon: '(\w+)'/g)].map(m => m[1] || m[2])
  assert.deepEqual([...new Set(used)].filter(k => !ICONS[k]), [])
})

test('Suche findet auch Begriffe wie Urlaub', () => {
  assert.ok(searchIcons('Urlaub').includes('plane'))
  assert.ok(searchIcons('flug').includes('plane'))
})

test('Icon-Vorschläge', () => {
  const want = { Einkaufsliste: 'cart', Packliste: 'suitcase', Neapel: 'plane', Filme: 'watchlist', Hundefutter: 'paw', xyz: null }
  for (const [name, icon] of Object.entries(want)) assert.equal(suggestIcon(name), icon, name)
})

test('alle Titelbilder sind gültige Bilder, jede ID bekommt eins', () => {
  assert.equal(new Set(COVER_PRESETS.map(p => p.key)).size, 12)
  for (const p of COVER_PRESETS) {
    const svg = decodeURIComponent(coverSrc(p.key).split(',').slice(1).join(','))
    assert.match(svg, /^<svg[\s\S]*<\/svg>$/)
    assert.doesNotMatch(svg, /undefined|NaN/, p.name)
  }
  for (let i = 0; i < 50; i++) assert.ok(COVER_PRESETS.some(p => p.key === defaultCover('proj-' + i)))
})

test('Service Worker hält alle Dateien der App für offline bereit', () => {
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8')
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const files = [
    ...[...html.matchAll(/(?:src|href)="\.?\/?([\w-]+\.(?:json|js|css|png|ico))/g)].map(m => m[1]),
    ...[...CODE.map(read).join('\n').matchAll(/from '\.\/([\w-]+\.js)'/g)].map(m => m[1]),
  ]
  assert.deepEqual([...new Set(files)].filter(f => f !== 'sw.js' && !sw.includes(`/${f}`)), [])
})
