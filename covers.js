// Gezeichnete Titelbilder für Projekte. Jede Szene ist ein eigenständiges SVG
// (als data:-URL in <img> eingebettet, dadurch kollidieren Verlaufs-IDs nicht).
// Format 400×200; Wichtiges liegt zwischen y=25 und y=150, weil die Karte je
// nach Breite oben/unten etwas abschneidet und unten der Projektname steht.
//
// Die Schlüssel (cover-default-N) stehen in gespeicherten Projekten — nicht umbenennen.

const stops = cs => cs.map((c, i) => `<stop offset="${(i / (cs.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')

function scene(sky, body, defs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" width="800" height="400">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">${stops(sky)}</linearGradient>
<radialGradient id="g"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>${defs}</defs>
<rect width="400" height="200" fill="url(#s)"/>${body}</svg>`
}

const grad = (id, cs) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(cs)}</linearGradient>`
const orb = (x, y, r, color, glow = 3) => `<circle cx="${x}" cy="${y}" r="${r * glow}" fill="url(#g)" opacity=".45"/><circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
const ridge = (d, fill, o = 1) => `<path d="${d} V200 H0 Z" fill="${fill}" opacity="${o}"/>`
const cloud = (x, y, s, o = .5, c = '#fff') => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}" opacity="${o}"><rect x="-30" y="-5" width="60" height="12" rx="6"/><circle cx="-10" cy="-6" r="10"/><circle cx="8" cy="-9" r="13"/></g>`

// Feste „Zufalls"-Sterne, damit das Bild bei jedem Laden gleich aussieht
const stars = (n, maxY, seed = 7) => {
  let v = seed
  const rnd = () => (v = (v * 16807) % 2147483647) / 2147483647
  return Array.from({ length: n }, () => `<circle cx="${(rnd() * 400).toFixed(1)}" cy="${(rnd() * maxY).toFixed(1)}" r="${(.5 + rnd() * .9).toFixed(2)}" fill="#fff" opacity="${(.35 + rnd() * .6).toFixed(2)}"/>`).join('')
}

const pine = (x, y, h, c) => `<path d="M${x} ${y - h}l${h * .2} ${h * .36}h-${h * .09}l${h * .17} ${h * .32}h-${h * .1}l${h * .15} ${h * .32}h-${h * .66}l${h * .15}-${h * .32}h-${h * .1}l${h * .17}-${h * .32}h-${h * .09}z" fill="${c}"/>`

const palm = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C-3-30-2-55 8-82" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/><g fill="${c}"><path d="M8-82C-8-100-32-100-46-84-28-88-10-86 8-80z"/><path d="M8-82C-6-112-26-120-42-114-22-108-6-98 9-80z"/><path d="M8-82C10-112 26-126 44-122 28-112 16-100 11-80z"/><path d="M8-82C28-102 52-98 62-82 44-88 26-86 9-79z"/><path d="M8-82C26-84 44-72 48-54 36-68 22-76 8-78z"/><path d="M8-82C-10-82-26-70-30-54-18-68-6-76 8-78z"/></g></g>`

const house = (x, w, h, c, lit) => {
  let win = ''
  for (let i = 0; i < Math.floor(w / 9); i++) for (let j = 0; j < Math.floor(h / 13); j++) {
    if ((i * 7 + j * 5 + x) % 3 === 0) win += `<rect x="${x + 4 + i * 9}" y="${200 - h + 7 + j * 13}" width="4" height="6" rx=".8" fill="${lit}"/>`
  }
  return `<rect x="${x}" y="${200 - h}" width="${w}" height="${h}" fill="${c}"/>${win}`
}

const blossom = (x, y, r, c, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`

const SCENES = {
  // Ozean: Sonne überm Meer, Segelboot
  'cover-default-1': () => scene(['#1d6fa5', '#54a9cf', '#c9e4e4'],
    `${orb(300, 62, 17, '#fff6d8')}${cloud(95, 50, 1, .75)}${cloud(185, 34, .6, .5)}
     <rect y="104" width="400" height="96" fill="url(#w)"/>
     <path d="M284 108h32M278 115h44M288 122h28M281 130h36" stroke="#fff6d8" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>
     <g transform="translate(128 108)"><path d="M-22 0h44l-7 10h-30z" fill="#f4f1ea"/><path d="M-1-4V-44L-20-4z" fill="#fff"/><path d="M3-4V-38L20-4z" fill="#e2574c"/></g>
     ${ridge('M0 150Q50 141 100 150T200 150T300 150T400 150', '#0d5470', .55)}${ridge('M0 170Q50 160 100 170T200 170T300 170T400 170', '#093f57', .7)}`,
    grad('w', ['#2d8bb0', '#0d5470'])),

  // Weinberge: Hügel mit Rebzeilen, Zypressen, Haus
  'cover-default-2': () => scene(['#f0a868', '#f6c98f', '#fbe6c3'],
    `${orb(316, 66, 18, '#fff4d6')}${ridge('M0 104Q70 76 150 98T290 88T400 100', '#b98a6b', .7)}
     ${ridge('M0 128Q90 92 190 120T400 108', '#8a9a4d')}
     <g transform="translate(236 102)"><rect x="-16" y="-14" width="32" height="20" fill="#f3dfc1"/><path d="M-20-14L0-26 20-14z" fill="#b5533c"/><rect x="-4" y="-6" width="8" height="12" fill="#8a4a35"/></g>
     ${[204, 214, 272, 283].map((x, i) => `<path d="M${x} ${116 - i % 2 * 3}c-5-12-4-26 0-34 4 8 5 22 0 34z" fill="#3f5a34"/>`).join('')}
     ${ridge('M0 152Q110 112 220 146T400 134', '#6b7f3a')}
     <g fill="none" stroke="#4c5f2a" stroke-width="3.500" opacity=".75">${[0, 26, 52, 78, 104, 130].map(o => `<path d="M${-20 + o * 1.5} 200Q${50 + o} 150 ${108 + o * .55} 131"/>`).join('')}</g>
     ${ridge('M170 200Q290 150 400 164', '#50652d')}`),

  // Skyline: Stadt bei Nacht
  'cover-default-3': () => scene(['#1a1440', '#4a2c78', '#c25a86', '#f2a07c'],
    `${stars(34, 70)}${orb(86, 48, 13, '#fdeec9')}
     ${[[0, 40, 78], [36, 30, 104], [70, 44, 66], [118, 26, 118], [148, 40, 84], [196, 30, 128], [230, 46, 72], [280, 28, 110], [312, 40, 88], [356, 44, 100]].map(([x, w, h]) => `<rect x="${x}" y="${200 - h}" width="${w}" height="${h}" fill="#5b3576" opacity=".75"/>`).join('')}
     <path d="M211 72V54" stroke="#5b3576" stroke-width="2"/>
     ${[[0, 48, 54], [52, 34, 84], [90, 40, 48], [134, 32, 96], [170, 44, 60], [218, 30, 88], [252, 46, 52], [302, 34, 92], [340, 60, 58]].map(([x, w, h]) => house(x, w, h, '#241643', '#ffd27a')).join('')}`),

  // Wald: Nebel und Kiefern
  'cover-default-4': () => scene(['#7fb7a5', '#b9d9c4', '#eef3dc'],
    `${orb(286, 56, 16, '#fffbe6')}${ridge('M0 96L60 62 110 88 170 50 236 92 300 66 400 100', '#7fae9b', .75)}
     <g opacity=".75">${[14, 44, 78, 108, 142, 176, 210, 246, 280, 316, 350, 384].map((x, i) => pine(x, 142, 44 + (i * 13) % 20, '#4f8a72')).join('')}</g>${ridge('M0 138Q100 128 200 138T400 134', '#4f8a72')}
     <rect y="112" width="400" height="34" fill="#eef3dc" opacity=".25"/>
     ${[-4, 34, 74, 122, 236, 290, 330, 372, 404].map((x, i) => pine(x, 188, 72 + (i * 17) % 30, '#1f4d3c')).join('')}${ridge('M0 178Q100 166 210 178T400 172', '#173b2e')}`),

  // Sonnenuntergang: Berge wie im Entwurf
  'cover-default-5': () => scene(['#2b5a74', '#58819a', '#e9a36b', '#f7c98b'],
    `${orb(292, 74, 24, '#ffb347', 2.6)}<path d="M40 52h70M84 62h52M196 40h46" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".28"/>
     ${ridge('M0 118L46 88 84 108 140 66 188 104 236 80 292 114 346 84 400 112', '#7a6f86', .85)}
     <path d="M140 66l17 14-9-1-7 6-8-7-9 3z" fill="#fbe4cf" opacity=".85"/>
     ${ridge('M0 142L70 104 128 138 196 98 262 140 330 110 400 144', '#34566a')}
     ${ridge('M0 166Q60 140 130 158T270 154T400 162', '#1c3a4b')}${ridge('M0 184Q100 166 200 182T400 178', '#10262f')}`),

  // Kirschblüte: Fuji und Zweig
  'cover-default-6': () => scene(['#8fb8de', '#d9c7e6', '#fbdce4'],
    `<path d="M96 160L188 62q12-9 24 0l92 98z" fill="#7f87b5"/><path d="M168 83l20-21q12-9 24 0l20 21-10-2-9 9-11-8-9 9-9-9-7 4z" fill="#fff"/>
     ${ridge('M0 152Q100 136 210 150T400 144', '#a99cc4', .8)}${ridge('M0 172Q120 154 240 170T400 164', '#7d6fa0')}
     <path d="M400 18C350 26 318 40 286 74M352 28c-6 20-4 34 6 50M318 46c-20-8-36-6-52 2" fill="none" stroke="#5b3a3f" stroke-width="4.500" stroke-linecap="round"/>
     ${[[286, 74, 11], [298, 62, 9], [274, 64, 8], [358, 78, 12], [348, 66, 9], [370, 68, 9], [266, 48, 9], [280, 42, 7], [318, 46, 11], [330, 34, 9], [306, 38, 7], [352, 26, 11], [372, 20, 12], [392, 28, 10], [336, 54, 7], [384, 42, 8]].map(([x, y, r], i) => blossom(x, y, r, i % 3 ? '#f7a8c0' : '#ffd3df', .96)).join('')}
     ${[[60, 60], [112, 40], [150, 104], [232, 116], [90, 112], [262, 96], [38, 104], [206, 36]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="3.600" ry="2" transform="rotate(${i * 40} ${x} ${y})" fill="#f7a8c0" opacity=".9"/>`).join('')}`),

  // Dünen: Wüste mit Kamelen
  'cover-default-7': () => scene(['#e07b4c', '#f3b562', '#fde3a7'],
    `${orb(108, 66, 21, '#fff5cf')}${ridge('M0 112Q80 92 160 108T300 96T400 108', '#e8a855', .8)}
     <path d="M0 200V136Q110 84 214 128 300 160 400 118V200z" fill="#d98d3d"/><path d="M214 128Q300 160 400 118V200H150Q210 170 214 128z" fill="#b96f2c"/>
     ${[[318, 142], [340, 138], [362, 132]].map(([x, y]) => `<g transform="translate(${x} ${y})" fill="#5a3216"><path d="M-8 0c0-7 3-9 5-9 2-5 5-5 6-1 2-4 5-3 6 1 2 0 3-3 3-8 0-2 4-3 5-1l-2 2c0 7-2 11-5 12v4z"/><path d="M-7 0v7M-3 0v7M5 0v7M9 0v7" stroke="#5a3216" stroke-width="1.500"/></g>`).join('')}
     <path d="M0 200V172Q90 138 190 168T400 162V200z" fill="#8f4f22"/>`),

  // Mitternacht: Mond, Milchstraße, See
  'cover-default-8': () => scene(['#070b26', '#141d52', '#34407f'],
    `<path d="M-20 120C90 70 210 60 420-10V40C240 100 110 110-20 160z" fill="#8c93e0" opacity=".16"/>${stars(90, 120, 11)}
     <circle cx="292" cy="58" r="52" fill="url(#g)" opacity=".35"/><path d="M302 34a26 26 0 1016 40 22 22 0 01-16-40z" fill="#fdf3d0"/>
     <path d="M70 38l38 17" stroke="#fff" stroke-width="1.800" stroke-linecap="round" opacity=".8"/>
     ${ridge('M0 128L54 102 100 122 158 92 214 126 276 104 340 128 400 108', '#10173f')}<rect y="140" width="400" height="60" fill="#0b1030"/>
     <path d="M270 146h44M262 154h60M276 162h32M268 171h46" stroke="#fdf3d0" stroke-width="2.200" stroke-linecap="round" opacity=".38"/>
     ${[8, 26, 46, 350, 370, 392].map((x, i) => pine(x, 150, 34 + (i * 11) % 18, '#070a20')).join('')}`),

  // Palme: Strand
  'cover-default-9': () => scene(['#17a2b8', '#6fd0cf', '#fdf0c4'],
    `${orb(120, 60, 19, '#fff7d6')}${cloud(212, 40, .75, .7)}<rect y="102" width="400" height="60" fill="#1597a5"/><path d="M0 116h400M0 128h400" stroke="#fff" stroke-width="1.500" stroke-dasharray="26 34" opacity=".3"/>
     <path d="M34 104q26-18 54 0z" fill="#2f7f6b"/><path d="M0 200V150Q110 128 230 146T400 138V200z" fill="#f6dda0"/><path d="M0 152Q110 130 230 148T400 140" fill="none" stroke="#fff" stroke-width="4" opacity=".75"/>
     ${palm(318, 156, 1.05, '#1f5b46')}${palm(362, 162, .78, '#2a6f56')}
     <g transform="translate(206 154)"><path d="M0 4V-26" stroke="#8a5a3c" stroke-width="2.500"/><path d="M-24-20a24 17 0 0148 0z" fill="#e2574c"/><path d="M-9-20a9 17 0 0118 0z" fill="#fff"/></g>`),

  // Polarlicht
  'cover-default-10': () => scene(['#071428', '#0e2f4a', '#1d5560'],
    `${stars(60, 110, 5)}<g filter="url(#b)"><path d="M-10 96C60 30 120 108 200 54S340 20 420 66V20C330-20 280 40 200 14S60 0-10 40z" fill="#4ff0a8" opacity=".5"/><path d="M-10 70C80 10 150 80 230 36S350 10 420 36V0H-10z" fill="#8a6cf0" opacity=".4"/></g>
     ${Array.from({ length: 22 }, (_, i) => `<path d="M${8 + i * 18} ${82 - (i * 17) % 34}V${34 - (i * 11) % 22}" stroke="#a6ffd6" stroke-width="5" opacity=".10"/>`).join('')}
     ${ridge('M0 134L50 100 92 124 148 86 206 130 262 98 318 128 360 104 400 124', '#dbeaf2', .9)}${ridge('M0 142L50 116 92 134 148 106 206 140 262 114 318 138 360 118 400 134', '#7fa3b8')}
     ${ridge('M0 160Q110 140 220 158T400 150', '#e9f2f6')}
     <g transform="translate(284 156)"><path d="M-20 0v-16L0-32 20-16V0z" fill="#3b2a2a"/><path d="M-25-14L0-35 25-14l-3 4L0-28-22-10z" fill="#fff"/><rect x="-6" y="-14" width="12" height="9" fill="#ffc86b"/></g>
     ${[22, 48, 356, 382].map((x, i) => pine(x, 172, 46 + i * 5, '#0c2432')).join('')}`,
    '<filter id="b" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="9"/></filter>'),

  // Lagerfeuer
  'cover-default-11': () => scene(['#141233', '#3b2350', '#a4493f'],
    `${stars(60, 90, 23)}${orb(330, 44, 11, '#fdeec9')}${ridge('M0 120L70 84 130 116 210 74 280 114 350 88 400 116', '#4a2744', .9)}
     ${[6, 34, 60, 338, 364, 392].map((x, i) => pine(x, 164, 62 + (i * 13) % 26, '#1a1230')).join('')}${ridge('M0 156Q200 138 400 156', '#1f1430')}
     <ellipse cx="216" cy="162" rx="120" ry="26" fill="#ff9a3d" opacity=".22"/>
     <path d="M88 164L132 98l44 66z" fill="#e0803a"/><path d="M132 98l44 66h-26z" fill="#b85c2a"/><path d="M118 164l14-40 14 40z" fill="#3a1d1a"/>
     <path d="M216 164c-20-8-14-26-3-40 1 8 5 9 7 5 3-6 1-14-2-21 16 9 28 28 22 44-2 7-9 11-14 12z" fill="#ff8a2a"/><path d="M219 164c-10-5-8-15 0-24 1 7 11 9 10 17 0 4-3 6-6 7z" fill="#ffe08a"/>
     <path d="M196 169l46-8M196 161l46 8" stroke="#5a3322" stroke-width="5.500" stroke-linecap="round"/>
     ${[[210, 92], [230, 80], [222, 62], [240, 100]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.600" fill="#ffc86b"/>`).join('')}`),

  // Minimal: ruhige Formen
  'cover-default-12': () => scene(['#d8d2c8', '#e9e4db', '#f3efe8'],
    `<circle cx="268" cy="82" r="38" fill="#d9674f"/><path d="M0 200V132Q90 78 190 124T400 116V200z" fill="#8d9a94"/><path d="M0 200V160Q130 112 250 150T400 144V200z" fill="#5f6f6b"/><path d="M0 200V180Q120 150 230 176T400 170V200z" fill="#36423f"/>`),
}

export const COVER_PRESETS = [
  { key: 'cover-default-5', name: 'Sonnenuntergang' },
  { key: 'cover-default-1', name: 'Ozean' },
  { key: 'cover-default-9', name: 'Palme' },
  { key: 'cover-default-2', name: 'Weinberge' },
  { key: 'cover-default-3', name: 'Skyline' },
  { key: 'cover-default-4', name: 'Wald' },
  { key: 'cover-default-6', name: 'Kirschblüte' },
  { key: 'cover-default-7', name: 'Dünen' },
  { key: 'cover-default-8', name: 'Mitternacht' },
  { key: 'cover-default-10', name: 'Polarlicht' },
  { key: 'cover-default-11', name: 'Lagerfeuer' },
  { key: 'cover-default-12', name: 'Minimal' },
]

const cache = {}
export function coverSrc(key) {
  const k = SCENES[key] ? key : 'cover-default-5'
  return (cache[k] ??= 'data:image/svg+xml,' + encodeURIComponent(SCENES[k]().replace(/\s*\n\s*/g, '')))
}

/** Projekte ohne gewähltes Titelbild bekommen immer dieselbe Szene (aus der ID abgeleitet). */
export function defaultCover(id) {
  const n = [...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0)
  return `cover-default-${(n % 12) + 1}`
}
