// Alle Icons der App im selben Stil (24×24, Linie, runde Kappen).
// Größe und Strichstärke kommen aus dem CSS (.icon).

const filled = body => `<g fill="currentColor" stroke="none">${body}</g>`

const PATHS = {
  todo: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>',
  kochliste: '<path d="M3 2v7c0 1.1.9 2 2 2s2-.9 2-2V2M7 2v20M21 15V2a5 5 0 00-5 5v6c0 1.1.9 2 2 2h3v7"/>',
  watchlist: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  pencil: '<path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  note: '<path d="M5 3h14a2 2 0 012 2v9l-7 7H5a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M14 21v-5a2 2 0 012-2h5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 010 11H11"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  camera: '<path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/>',
  folder: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6"/>',
  gift: '<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  car: '<path d="M5 17h14a2 2 0 002-2v-3l-2.5-5h-13L3 12v3a2 2 0 002 2z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  medical: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 010-4h14v4"/><path d="M3 5v14a2 2 0 002 2h16v-5"/><path d="M18 12a2 2 0 000 4h4v-4z"/>',
  gamepad: '<line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><circle cx="15" cy="13" r="1"/><circle cx="18" cy="11" r="1"/><rect x="2" y="6" width="20" height="12" rx="6"/>',
  palette: '<path d="M12 22a10 10 0 110-20 8 8 0 018 8c0 2-2 3-4 3h-2a2 2 0 00-1 3.5c.5.8 0 2-1 2.5-1 .5-2 .5-2 3z"/><circle cx="7" cy="10" r="1"/><circle cx="10.5" cy="6.5" r="1"/><circle cx="16" cy="7.5" r="1"/>',
  coffee: '<path d="M18 8h1a4 4 0 010 8h-1"/><path d="M2 8h16v6a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"/><line x1="6" y1="2" x2="6" y2="4"/><line x1="10" y1="2" x2="10" y2="4"/><line x1="14" y1="2" x2="14" y2="4"/>',
  pizza: '<path d="M12 22L3.2 6.6a1.6 1.6 0 01.7-2.2C6.3 3.2 9 2.5 12 2.5s5.7.7 8.1 1.9a1.6 1.6 0 01.7 2.2z"/><path d="M4.6 9.2c2.2-1.2 4.7-1.8 7.4-1.8s5.2.6 7.4 1.8"/><circle cx="10" cy="11.8" r=".9"/><circle cx="14" cy="13.3" r=".9"/><circle cx="11.8" cy="16.6" r=".9"/>',
  smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>',
  paw: '<ellipse cx="5" cy="11" rx="1.9" ry="2.4"/><ellipse cx="9.3" cy="5.8" rx="1.9" ry="2.5"/><ellipse cx="14.7" cy="5.8" rx="1.9" ry="2.5"/><ellipse cx="19" cy="11" rx="1.9" ry="2.4"/><path d="M12 12.2c-3 0-5.6 3.3-5.6 5.7 0 1.8 1.3 2.7 2.8 2.7 1.2 0 1.8-.6 2.8-.6s1.6.6 2.8.6c1.5 0 2.8-.9 2.8-2.7 0-2.4-2.6-5.7-5.6-5.7z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  mapPin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/>',
  phone: '<path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z"/>',
  laptop: '<rect x="4" y="4" width="16" height="11" rx="1"/><line x1="2" y1="19" x2="22" y2="19"/>',
  lightbulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7c.5.4.8 1 .8 1.7v.6h6.4v-.6c0-.7.3-1.3.8-1.7A7 7 0 0012 2z"/>',
  tag: '<path d="M20.59 13.41L11 3.83A2 2 0 009.59 3H4a1 1 0 00-1 1v5.59a2 2 0 00.59 1.41l9.58 9.58a2 2 0 002.83 0l5.59-5.59a2 2 0 000-2.83z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  leaf: '<path d="M11 20A7 7 0 019 6c0-1.5 1-3 3-4 3 4 6 5 6 10a7 7 0 01-7 8z"/><path d="M9 20c0-6 3-9 6-11"/>',
  sparkles: '<path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z"/><path d="M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z"/>',
  bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 012-2h10a2 2 0 012 2z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 010 20M12 2a15.3 15.3 0 000 20"/>',
  plane: filled('<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 00-3 0V9l-8 5v2l8-2.5V19l-2.5 1.5V22l4-1 4 1v-1.5L13 19v-5.5z"/>'),
  suitcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2"/><line x1="3" y1="13" x2="21" y2="13"/>',
  bus: '<rect x="3" y="5" width="18" height="12" rx="2"/><line x1="3" y1="11" x2="21" y2="11"/><circle cx="7.5" cy="20" r="1.5"/><circle cx="16.5" cy="20" r="1.5"/>',
  train: '<rect x="4" y="3" width="16" height="13" rx="3"/><line x1="4" y1="11" x2="20" y2="11"/><line x1="8" y1="16" x2="6" y2="21"/><line x1="16" y1="16" x2="18" y2="21"/><circle cx="8.5" cy="13.5" r="1"/><circle cx="15.5" cy="13.5" r="1"/>',
  ship: '<path d="M2.5 15.5h19l-2.2 5a1.5 1.5 0 01-1.4.9H6.1a1.5 1.5 0 01-1.4-.9z"/><path d="M12 15.5V2.5L4.8 12.2H12"/><path d="M12 5.5c3.6 1.2 5.7 3.5 6.5 6.7H12"/>',
  tent: '<path d="M12 4L2 20h20z"/><line x1="12" y1="4" x2="12" y2="20"/>',
  mountain: '<path d="M2 20L9.2 6.5l4 7.3 2.3-3.6L22 20z"/><path d="M6.9 10.9l2.3 1.7 2.2-1.4"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16 8 14 14 8 16 10 10"/>',
  cake: '<path d="M4 21v-6a2 2 0 012-2h12a2 2 0 012 2v6z"/><path d="M4 15c1-1 2-1 3 0s2 1 3 0 2-1 3 0 2 1 3 0 2-1 3 0"/><line x1="12" y1="7" x2="12" y2="11"/><circle cx="12" cy="5" r="1.5"/>',
  burger: '<path d="M4 8a8 4 0 0116 0z"/><line x1="3" y1="12" x2="21" y2="12"/><path d="M4 16h16a2 2 0 01-2 3H6a2 2 0 01-2-3z"/>',
  wine: '<path d="M6 2h12l-1 8a5 5 0 01-10 0z"/><line x1="12" y1="14" x2="12" y2="22"/><line x1="8" y1="22" x2="16" y2="22"/>',
  apple: '<path d="M12 8c-4-4-9-1-9 5 0 5 4 9 7 9 1 0 1-.5 2-.5s1 .5 2 .5c3 0 7-4 7-9 0-3-2-5-4-5-2 0-3 1-5 0z"/><path d="M11 8c0-2 1-4 2-5"/>',
  bed: '<path d="M3 18v-7a2 2 0 012-2h14a2 2 0 012 2v7"/><line x1="3" y1="14" x2="21" y2="14"/><path d="M7 14V9a1 1 0 011-1h3a1 1 0 011 1v1"/><line x1="3" y1="18" x2="3" y2="20"/><line x1="21" y1="18" x2="21" y2="20"/>',
  lamp: '<path d="M6 4h12l3 7H3z"/><line x1="12" y1="11" x2="12" y2="20"/><line x1="8" y1="20" x2="16" y2="20"/>',
  key: '<circle cx="7.8" cy="16.2" r="4.8"/><path d="M11.2 12.8L21 3"/><path d="M16.5 7.5l3 3M19 5l2 2"/>',
  umbrella: '<path d="M12 2a10 10 0 00-10 10h4a2 2 0 014 0 2 2 0 004 0 2 2 0 014 0h4A10 10 0 0012 2z"/><path d="M12 12v7a2 2 0 01-4 0"/>',
  graduationCap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/><line x1="22" y1="9" x2="22" y2="16"/>',
  printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  calculator: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="11" x2="8" y2="11.01"/><line x1="12" y1="11" x2="12" y2="11.01"/><line x1="16" y1="11" x2="16" y2="11.01"/><line x1="8" y1="15" x2="8" y2="15.01"/><line x1="12" y1="15" x2="12" y2="15.01"/><line x1="16" y1="15" x2="16" y2="19"/><line x1="8" y1="19" x2="12" y2="19"/>',
  creditCard: '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>',
  coin: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="7" x2="12" y2="17"/><path d="M15 9.5c0-1-1.5-1.5-3-1.5s-3 .5-3 1.5 1.5 1.5 3 2 3 1 3 2-1.5 1.5-3 1.5-3-.5-3-1.5"/>',
  headphones: '<path d="M3 18v-6a9 9 0 0118 0v6"/><path d="M21 19a2 2 0 01-2 2h-1a2 2 0 01-2-2v-3a2 2 0 012-2h3zM3 19a2 2 0 002 2h1a2 2 0 002-2v-3a2 2 0 00-2-2H3z"/>',
  bike: '<circle cx="5.5" cy="16.5" r="3.8"/><circle cx="18.5" cy="16.5" r="3.8"/><path d="M5.5 16.5L9 8.5h6.2l3.3 8"/><path d="M9 8.5l3.3 8 2.9-8"/><path d="M7.3 8.5h3.2M15.2 8.5L14 5.5h2.8"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0V4z"/><path d="M17 5h3a2 2 0 01-2 4h-1M7 5H4a2 2 0 002 4h1"/>',
  football: '<circle cx="12" cy="12" r="10"/><polygon points="12 7 15.5 9.5 14 13.5 10 13.5 8.5 9.5"/><path d="M12 7V3M15.5 9.5l3.5-1.5M14 13.5l2 4M10 13.5l-2 4M8.5 9.5L5 8"/>',
  basketball: '<circle cx="12" cy="12" r="10"/><path d="M12 2v20M2 12h20M4.5 4.5c3 3 3 12 0 15M19.5 4.5c-3 3-3 12 0 15"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  tree: '<path d="M12 2L6 11h3l-4 6h5v5h4v-5h5l-4-6h3z"/>',
  flower: '<circle cx="12" cy="12" r="3"/><path d="M12 2a3 3 0 013 3 3 3 0 01-3 3 3 3 0 01-3-3 3 3 0 013-3zM12 16a3 3 0 013 3 3 3 0 01-3 3 3 3 0 01-3-3 3 3 0 013-3zM2 12a3 3 0 013-3 3 3 0 013 3 3 3 0 01-3 3 3 3 0 01-3-3zM16 12a3 3 0 013-3 3 3 0 013 3 3 3 0 01-3 3 3 3 0 01-3-3z"/>',
  fish: '<path d="M2.5 12c2.3-4 5.6-6 9.4-6 3.1 0 5.3 1.9 6.9 4.3L22 7.5v9l-3.2-2.8c-1.6 2.4-3.8 4.3-6.9 4.3-3.8 0-7.1-2-9.4-6z"/><circle cx="8" cy="11" r=".6"/><path d="M12.5 9.3c.9 1.8.9 3.6 0 5.4"/>',
  bird: '<path d="M16.5 7.2h.01"/><path d="M3 19h8.5a8.5 8.5 0 008.5-8.5V7.8a4.8 4.8 0 00-8.7-2.8L3 16.5z"/><path d="M20 7.5l2.2.8L20 9.3"/><path d="M10 19v2.5M14 18.5v3"/><path d="M7.5 19a6.5 6.5 0 005-6.3"/>',
  bug: '<rect x="8" y="9" width="8" height="10" rx="4"/><path d="M12 9V6M9 6L7 4M15 6l2-2M4 12h4M16 12h4M5 17l3-1M19 17l-3-1"/>',
  users: '<path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/>',
  thumbsUp: '<path d="M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-2.3z"/><path d="M7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="3"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/>',
  wifi: '<path d="M5 13a10 10 0 0114 0M8.5 16.5a5 5 0 017 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  battery: '<rect x="1" y="7" width="18" height="10" rx="2"/><line x1="23" y1="11" x2="23" y2="13"/><line x1="5" y1="11" x2="5" y2="13"/><line x1="9" y1="11" x2="9" y2="13"/><line x1="13" y1="11" x2="13" y2="13"/>',
  more: filled('<circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/>'),
  prio: '<path d="M5 3.5v18"/><path class="prio-fill" d="M5 4.5c4-2.5 7 2.5 13.5 0v9c-6.5 2.5-9.5-2.5-13.5 0z"/>',
  arrowUp: '<path d="M12 19V5"/><path d="M5.5 11.5L12 5l6.5 6.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/>',
  exit: '<path d="M9 21H6a2 2 0 01-2-2V5a2 2 0 012-2h3"/><path d="M16 16l4-4-4-4M20 12H9"/>',
  inbox: '<path d="M21.5 12.5H16l-1.8 2.7H9.8L8 12.5H2.5"/><path d="M5.7 5.3L2.5 12.5V18a2 2 0 002 2h15a2 2 0 002-2v-5.5l-3.2-7.2A2 2 0 0016.5 4h-9a2 2 0 00-1.8 1.3z"/>',
}

export const ICONS = Object.fromEntries(Object.entries(PATHS).map(([k, body]) =>
  [k, `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`]))

// Icon der vorinstallierten Listen, solange keins gewählt wurde
export const DEFAULT_LIST_ICONS = { todo: 'todo', kochliste: 'kochliste', watchlist: 'watchlist', 'date-ideen': 'heart' }

// Anzeigenamen im Icon-Picker
export const ICON_NAMES = {
  list: 'Liste', todo: 'Checkliste', heart: 'Herz', star: 'Favorit', calendar: 'Termine',
  tag: 'Etikett', clock: 'Zeit', bookmark: 'Merkzettel', sparkles: 'Besonderes',
  plane: 'Flugzeug', suitcase: 'Koffer', car: 'Auto', bus: 'Bus', train: 'Zug', ship: 'Schiff',
  tent: 'Camping', mountain: 'Berge', compass: 'Kompass', mapPin: 'Ort', globe: 'Welt', send: 'Reisen',
  kochliste: 'Kochen', pizza: 'Pizza', coffee: 'Kaffee', cake: 'Kuchen', burger: 'Burger', wine: 'Wein', apple: 'Obst',
  home: 'Zuhause', bed: 'Schlafzimmer', lamp: 'Lampe', key: 'Schlüssel', umbrella: 'Regenschirm',
  briefcase: 'Arbeit', book: 'Bücher', graduationCap: 'Studium', laptop: 'Laptop', printer: 'Drucker', calculator: 'Rechner',
  medical: 'Gesundheit', activity: 'Fitness',
  wallet: 'Finanzen', creditCard: 'Kreditkarte', coin: 'Geld',
  gamepad: 'Gaming', music: 'Musik', palette: 'Kunst', camera: 'Fotografie', headphones: 'Kopfhörer', bike: 'Fahrrad', watchlist: 'Fernsehen',
  trophy: 'Pokal', football: 'Fußball', basketball: 'Basketball', target: 'Ziel',
  leaf: 'Pflanzen', paw: 'Haustier', tree: 'Baum', flower: 'Blumen', fish: 'Fisch', bird: 'Vogel', bug: 'Insekt',
  smile: 'Spaß', users: 'Freunde', thumbsUp: 'Gefällt mir',
  flag: 'Flagge', lightbulb: 'Idee', lock: 'Sicherheit', folder: 'Ordner', gift: 'Geschenke', cart: 'Einkaufen',
  phone: 'Telefon', wifi: 'WLAN', battery: 'Akku',
}

// Weitere Suchbegriffe — auch für den Icon-Vorschlag bei neuen Listen
export const ICON_KEYWORDS = {
  plane: 'flug urlaub reise neapel italien ferien trip flughafen',
  suitcase: 'packliste gepäck urlaub reise packen',
  car: 'fahrt werkstatt roadtrip',
  bus: 'öpnv fahrt',
  train: 'bahn db interrail fahrt',
  ship: 'boot segeln kreuzfahrt',
  tent: 'zelt festival outdoor',
  mountain: 'wandern ski alpen',
  compass: 'sehenswürdigkeiten abenteuer ausflug entdecken',
  mapPin: 'adresse restaurant orte',
  globe: 'länder bucketlist sprache',
  send: 'nachricht schicken',
  kochliste: 'rezept essen restaurant kochen besteck',
  pizza: 'italienisch bestellen',
  coffee: 'café frühstück tee',
  cake: 'geburtstag backen party',
  burger: 'grillen fastfood',
  wine: 'getränke bar alkohol',
  apple: 'gesund lebensmittel gemüse',
  home: 'haus haushalt wohnung',
  bed: 'schlafen möbel',
  lamp: 'licht einrichtung möbel',
  key: 'umzug',
  umbrella: 'versicherung wetter regen',
  briefcase: 'job büro',
  book: 'lesen lernen',
  graduationCap: 'uni schule lernen prüfung',
  laptop: 'computer software',
  printer: 'dokumente',
  calculator: 'steuer budget mathe',
  medical: 'arzt apotheke medikamente',
  activity: 'sport training gym puls',
  wallet: 'geld budget ausgaben',
  creditCard: 'abo bezahlen',
  coin: 'sparen ausgaben',
  cart: 'einkauf supermarkt rewe edeka aldi lidl lebensmittel shopping',
  gift: 'geburtstag weihnachten wunschliste geschenk',
  gamepad: 'spiele zocken',
  music: 'songs playlist konzert',
  palette: 'malen basteln kreativ',
  camera: 'fotos bilder',
  headphones: 'podcast',
  bike: 'radtour rad',
  watchlist: 'filme film serien netflix kino',
  trophy: 'wettkampf',
  football: 'bundesliga verein',
  target: 'ziele vorsätze',
  leaf: 'garten natur',
  paw: 'hund katze tier',
  tree: 'garten wald',
  flower: 'garten blumen',
  users: 'familie gäste team',
  smile: 'freizeit',
  lightbulb: 'ideen',
  heart: 'liebe date beziehung',
  tag: 'angebote',
  calendar: 'planung woche',
  clock: 'später erinnerung',
  bookmark: 'notizen',
  lock: 'passwörter',
  phone: 'anrufen kontakte',
  todo: 'aufgaben erledigen',
  list: 'allgemein',
  sparkles: 'putzen putzplan sauber',
  star: 'wichtig wünsche',
  battery: 'laden',
  wifi: 'internet',
  folder: 'ablage',
}

// Kategorien im Icon-Picker
export const ICON_CATEGORIES = [
  { name: 'Häufig',               icons: ['list', 'todo', 'heart', 'star', 'calendar', 'tag', 'clock', 'bookmark'] },
  { name: 'Reisen & Orte',        icons: ['plane', 'suitcase', 'car', 'bus', 'train', 'ship', 'tent', 'mountain', 'compass', 'mapPin', 'globe', 'send'] },
  { name: 'Essen & Trinken',      icons: ['kochliste', 'pizza', 'coffee', 'cake', 'burger', 'wine', 'apple'] },
  { name: 'Zuhause & Alltag',     icons: ['home', 'bed', 'lamp', 'key', 'umbrella'] },
  { name: 'Arbeit & Bildung',     icons: ['briefcase', 'book', 'graduationCap', 'laptop', 'printer', 'calculator'] },
  { name: 'Gesundheit & Fitness', icons: ['medical', 'activity'] },
  { name: 'Finanzen',             icons: ['wallet', 'creditCard', 'coin', 'cart'] },
  { name: 'Freizeit & Hobbys',    icons: ['gamepad', 'music', 'palette', 'camera', 'headphones', 'bike', 'watchlist'] },
  { name: 'Sport',                icons: ['trophy', 'football', 'basketball', 'target'] },
  { name: 'Natur & Tiere',        icons: ['leaf', 'paw', 'tree', 'flower', 'fish', 'bird', 'bug'] },
  { name: 'Personen & Gefühle',   icons: ['smile', 'users', 'thumbsUp'] },
  { name: 'Symbole',              icons: ['flag', 'lightbulb', 'lock', 'folder', 'gift', 'sparkles'] },
  { name: 'Technik',              icons: ['phone', 'wifi', 'battery'] },
]

const termsOf = key => `${ICON_NAMES[key]} ${ICON_KEYWORDS[key] || ''}`.toLowerCase().split(' ').filter(Boolean)

/** Icons, deren Name oder Suchbegriffe zur Eingabe passen. */
export function searchIcons(query) {
  const q = query.trim().toLowerCase()
  return Object.keys(ICON_NAMES).filter(key => termsOf(key).some(t => t.includes(q)))
}

/** Passendes Icon zu einem Listennamen („Packliste Neapel" → Koffer), sonst null. */
export function suggestIcon(name) {
  const words = name.toLowerCase().split(/[^\p{L}]+/u).filter(w => w.length > 2)
  let best = null, bestScore = 0
  for (const key of Object.keys(ICON_NAMES)) {
    for (const t of termsOf(key)) for (const w of words) {
      const score = w === t ? 100 + t.length
        : t.length > 3 && w.includes(t) ? 50 + t.length
        : w.length > 4 && t.startsWith(w) ? 30 + w.length : 0
      if (score > bestScore) { bestScore = score; best = key }
    }
  }
  return best
}
