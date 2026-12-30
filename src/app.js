// The EUC Planet app as the rider sees it: same layout, colours and dial as the real one (github.com/eried/eucplanet, MIT), drawn on a canvas.
import { ICON } from './icons.js'
import { clamp } from './util.js'
import MAPS from './trackmaps.json'
import { wingFork, wheelBag, piggy } from './logos.js'
import { SONGS } from './songs.js'
import { WALLS, wall } from './walls.js'
import { FOOD, COMPANY, BANK, PRICE, PARTS, level, costOf, worth, tuned, rating } from './career.js'

export const short = n => n.replace(/^(InMotion|Begode|LeaperKim|KingSong|Nosfet) /, '')   // the maker's name left out

export const C = { bg: '#0D0D0D', tile: '#2A2A2A', off: '#1A1A1A', text: '#E0E0E0', dim: '#9E9E9E', faint: '#6E6E6E', teal: '#26C6DA', green: '#66BB6A', live: '#2ECC40', blue: '#4FC3F7', orange: '#FFA726', red: '#EF5350', line: '#3A3A3A' }
const SHEET = '#0a0c10a6', paths = {}, FONT = 'Roboto, "Segoe UI", system-ui, sans-serif'
export function icon(g, name, x, y, size, color, alpha = 1) { const p = paths[name] ||= new Path2D(ICON[name]); g.save(); g.globalAlpha *= alpha; g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24); g.fillStyle = color; g.fill(p); g.restore() }
export function text(g, s, x, y, size, color, { w = 400, a = 'left', alpha = 1 } = {}) { g.font = `${w} ${size}px ${FONT}`; g.textAlign = a; g.textBaseline = 'middle'; g.globalAlpha = alpha; g.fillStyle = color; g.fillText(s, x, y); g.globalAlpha = 1 }
export function rect(g, x, y, w, h, r, color, alpha = 1) { g.globalAlpha = alpha; g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.globalAlpha = 1 }

const CALM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** the dial: 140 to 400 degrees, like SpeedGauge in the app */
export function dial(g, cx, cy, dim, { v = 0, max = 80, color = C.green, ink = C.dim, track = C.tile }) {
  const th = dim * .07, r = dim / 2 - th - dim * .06, A = Math.PI / 180, a0 = 140 * A, sw = 260 * A, f = clamp(v / max)
  g.lineCap = 'round'; g.lineWidth = th; g.strokeStyle = track; g.beginPath(); g.arc(cx, cy, r, a0, a0 + sw); g.stroke()
  if (f > .004) { g.strokeStyle = color; g.beginPath(); g.arc(cx, cy, r, a0, a0 + sw * f); g.stroke() }
  g.lineCap = 'butt'; for (let i = 0; i <= 24; i += 4) { const a = a0 + sw * i / 24, big = i % 8 === 0; g.globalAlpha = big ? 1 : .35; g.strokeStyle = ink; g.lineWidth = big ? 1.6 : .9; g.beginPath(); g.moveTo(cx + Math.cos(a) * (r + th * .1), cy + Math.sin(a) * (r + th * .1)); g.lineTo(cx + Math.cos(a) * (r + th * .7), cy + Math.sin(a) * (r + th * .7)); g.stroke() } g.globalAlpha = 1
  const st = Math.max(5, Math.floor(max / 3)); [0, st, st * 2, Math.floor(max)].forEach((n, i) => { const a = a0 + sw * i / 3, R = r + th + dim * .08; text(g, String(n), cx + Math.cos(a) * R, cy + Math.sin(a) * R, dim * .115, ink, { a: 'center' }) })
  const s = String(Math.round(v)); text(g, s, cx, cy - dim * .02, dim * (s.length > 2 ? .34 : .42), f > .004 ? color : ink, { w: 700, a: 'center' })
}
export function tile(g, x, y, w, h, label, value, color, spark, ink) {
  rect(g, x, y, w, h, 12, C.tile); if (spark && spark.length > 1) { g.save(); g.beginPath(); g.roundRect(x, y, w, h, 12); g.clip(); g.beginPath(); spark.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](x + w * i / (spark.length - 1), y + h - 5 - clamp(v) * (h - 10))); g.strokeStyle = color; g.globalAlpha = .55; g.lineWidth = 1.2; g.stroke(); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.fillStyle = color; g.globalAlpha = .18; g.fill(); g.restore() }
  text(g, label, x + w / 2, y + h * .29, ink ? 12.5 : 11, ink || C.dim, { w: 500, a: 'center' }); text(g, value, x + w / 2, y + h * .61, 20, color, { w: 700, a: 'center' })
}

export const W = 405, H = 900
/** the rider on a track, upright, for the loading screen */
export const FACE = id => `assets/tracks/rider-${id}.jpg`
/** the way round a track over that picture, in the phone's units, from the start line on. It keeps clear of the thumb on the left edge: the painted part lies on top of everything */
export const WAY = id => { const m = MAPS[id], k = Math.min(300 / m.w, 340 / m.h); return m.p.map(q => [+(W / 2 + (q[0] - m.w / 2) * k).toFixed(1), +(300 + (q[1] - m.h / 2) * k).toFixed(1)]) }
/** the way into the career with a wheel: the street, and a round track in place of a real one. Without a wheel the screen goes dark instead (main.js, travel): nothing of the room at home is seen before the camera goes there */
export const JOB = { name: 'Career', where: 'Somebody is hungry. Take an order.', face: 'assets/tracks/career-street.jpg', way: [...Array(72)].map((_, i) => { const a = i / 36 * Math.PI; return [+(W / 2 + 4 + Math.sin(a) * 112).toFixed(1), +(300 - Math.cos(a) * 112).toFixed(1)] }) }
const AIR = id => `assets/tracks/air-${id}.jpg`
const LIST = { y: 244, h: 610, row: 78 }, SHOP = { y: 196, h: 660, row: 132 }, BOOK = { y: 300, h: 556, row: 64 }   // where the wheels are listed: from y, h high, one every row units
/** what a flat is full of. icon, name, what it says when you try to ride it, signal */
const THINGS = [
  ['tv', 'Living room TV', 'Upstairs says: please change it back.', -48], ['brush', 'Toothbrush Pro 3', 'Top speed 0 km/h. Very clean, though.', -55],
  ['local_laundry_service', 'Washing machine', '1400 rpm, and it still goes nowhere.', -61], ['headphones', 'Headphones, left one', 'The right one is on a bus somewhere.', -63],
  ['smart_toy', 'Robot vacuum “Kjell”', 'Balances well. Carries crumbs only.', -66], ['kitchen', 'Smart fridge', 'Out of milk. Would like to talk about it.', -70],
  ['monitor_weight', 'Bathroom scale', 'It has seen things. It will not connect.', -74], ['electric_scooter', 'Somebody’s e-scooter', 'Two wheels. That is one too many.', -88]
]
/** the places on the phone's home screen: three rows of four, all alike. How the apps lie at first, in the career and without; after that wherever you drag them */
const SPOTS = [...Array(12)].map((_, i) => [62 + i % 4 * 93.67, 540 + (i >> 2) * 110]), LAID = { job: ['work', 'planet', 'market', 'bank', 'songs', 'walls', 'noise', 'guide', 'exit'], free: ['planet', 'career', 'race', 'scores', 'walls', 'noise', 'guide'] }
const TUNES = 'Spotifjell'
/** the music app: a mountain of sound bars with snow on top. t: they move while it plays */
const peak = (g, x, y, d, t = null) => { const H = [.30, .56, .92, .68, .40], w = d * .13; g.save(); g.translate(x, y + d * .44); for (const [i, h0] of H.entries()) { const h = h0 * d * (t === null ? 1 : .86 + .14 * Math.sin(t * (6 + i) + i * 1.7)), a = (i - 2) * w * 1.45 - w / 2; g.fillStyle = '#5ff0b0'; g.beginPath(); g.roundRect(a, -h, w, h, w * .4); g.fill(); if (h0 > .5) { g.save(); g.clip(); g.fillStyle = '#fff'; g.fillRect(a, -h, w, d * (h0 - .38) * .62); g.restore() } } g.restore() }
const SHEET4 = 208, zl = n => n.toLocaleString('en').replace(/,/g, ' ') + ' kr'      // assets/shop.webp: four pictures in a row, in the order of wheels.json
/** on: play(), mode(id), track(id, scores), connect(id), best(), sound(), units(), quality(), steer(); get: what the tiles show */
export class App {
  constructor(specs, on, get) { this.specs = specs; this.ids = Object.keys(specs).filter(k => !specs[k].career); this.wares = Object.keys(specs).sort((a, b) => PRICE[a] - PRICE[b]); this.on = on; this.get = get; this.c = document.createElement('canvas'); this.s = 2; this.c.width = W * this.s; this.c.height = H * this.s; this.g = this.c.getContext('2d'); this.laid = {}; this.lies = {}; this.go('home') }
  /** the list of tracks. scores: to look at the laps, not to ride */
  list(scores) { this.quick = false; this.scores = !!scores; this.go('tracks'); for (const id in MAPS) this.pic(FACE(id)) }
  go(screen) {
    const was = this.screen, from = this.from, kind = screen === 'desk' ? 'shut' : was === 'desk' && this.way !== 'back' ? this.way || 'open' : this.way || 'page'; if (screen === 'help' && was !== 'help') this.asked = was; if (screen === 'desk' && was !== 'desk') this.recent = /^(home|modes|tracks|orders|shop|garage|help|career|register|bank|search|songs|walls)$/.test(was) ? was : null
    if (this.tapped && !CALM && was !== screen && !/stage|bought|link/.test(screen + was)) { const [a, b] = this.spare ||= [0, 1].map(() => Object.assign(document.createElement('canvas'), { width: this.c.width, height: this.c.height })); a.getContext('2d').drawImage(this.c, 0, 0); if (kind === 'open' && this.hot) this.from = { x: this.hot[0], y: this.hot[1] }; const o = (kind === 'shut' ? from : this.from) || { x: W / 2, y: 652 }; this.anim = { kind, a, b, x: o.x, y: o.y, t: 0, T: /open|shut/.test(kind) ? .30 : .20 } } else this.anim = null; this.way = null
    this.sale = null; this.held = null; this.lies = {}; this.screen = screen; this.t = 0; this.hits = []; this.sel = null; this.over = null; this.focus = 0; this.scroll = this.glide = 0; this.dirty = true; this.last = -1
  }
  /** at once, without a move: the picture was cut */
  still() { this.anim = null; this.recent = null }
  /** change screen, keep the wheel */
  go2(screen) { const s = this.sel; this.go(screen); this.sel = s }
  /** move the list of wheels; v: it glides on at this speed */
  drag(dy, v = 0) { const L = this.screen === 'scan' ? LIST : this.screen === 'bank' ? BOOK : this.screen === 'shop' && SHOP; if (!L || this.sel) return; this.scroll = clamp(this.scroll + dy, 0, Math.max(0, (L === SHOP ? this.wares : L === BOOK ? this.get().courier.log : this.ids).length * L.row - L.h)); this.glide = v; this.dirty = true }
  /** put the mark on a wheel and bring it into view */
  show(id) { const L = this.screen === 'shop' ? SHOP : LIST, i = (L === SHOP ? this.wares : this.ids).indexOf(id); if (i < 0) return; this.focus = i; this.drag(clamp(this.scroll, (i + 1) * L.row - L.h, i * L.row) - this.scroll) }
  /** which app lies where, 12 places. What was never moved, or is new, takes its first place or the next free one */
  lay(ids) { const k = this.get().job ? 'job' : 'free', was = Array.isArray(this.laid[k]) ? this.laid[k] : [], L = Array(12).fill(null); was.forEach((id, i) => { if (i < 12 && ids.includes(id) && !L.includes(id)) L[i] = id }); for (const id of ids) if (!L.includes(id)) { const i = LAID[k].indexOf(id); L[i >= 0 && !L[i] ? i : L.indexOf(null)] = id } return L }
  /** a finger lies on an app of the home screen */
  grab(x, y) { const h = this.screen === 'desk' && !this.busy && this.hit(x, y); if (!h?.app) return false; this.hand = { id: h.id, dx: h.at[0] - x, dy: h.at[1] - y, x: h.at[0], y: h.at[1], L: this.seats, i: this.seats.indexOf(h.id) }; return true }
  /** it comes loose, follows the finger, and changes places with what lies there */
  raise() { if (this.screen !== 'desk' || !this.hand) return false; this.held = this.hand; delete this.lies[this.held.id]; this.press = this.over = null; this.dirty = true; return true }
  carry(x, y) { const h = this.held; if (!h) return; h.x = clamp(x + h.dx, 30, W - 30); h.y = clamp(y + h.dy, 60, 830); const far = i => Math.hypot(SPOTS[i][0] - h.x, SPOTS[i][1] - h.y), n = SPOTS.reduce((b, _, i) => far(i) < far(b) ? i : b, 0), L = [...h.L]; [L[h.i], L[n]] = [L[n], L[h.i]]; this.laid = { ...this.laid, [this.get().job ? 'job' : 'free']: L }; this.dirty = true }
  drop() { if (this.held) { this.lies[this.held.id] = [this.held.x, this.held.y]; this.held = null; this.dirty = true; this.on.laid(this.laid) } this.hand = null }
  hit(x, y) { return this.hits.find(h => !h.out && x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) }
  hover(x, y) { const h = x === undefined ? null : this.hit(x, y); if (h?.id !== this.over) { this.over = h?.id ?? null; this.dirty = true } return !!h }
  tap(x, y) { return !this.busy && this.run(this.hit(x, y)) }
  run(h) { if (h) { this.press = h.id; this.pressT = 0; this.tapped = true; this.hot = h.at; try { h.f() } finally { this.tapped = false } this.dirty = true } return !!h }
  key(c) {
    if (this.busy) return
    if (this.screen === 'help' && /Enter|Space|Escape/.test(c)) return this.back()
    if (c === 'Home' && !/^(bought|stage|link|desk)$/.test(this.screen) && !this.sel) return this.go('desk')
    if (this.screen === 'bank' && /ArrowUp|ArrowDown/.test(c)) return this.drag(c === 'ArrowUp' ? -BOOK.row : BOOK.row)
    if (/^(orders|order|desk|garage|register|bank|search|exit|songs|walls|away)$/.test(this.screen)) { const l = this.hits.filter(h => h.id !== 'back' && !h.nav); if (/^Arrow/.test(c) && l.length) { this.focus = (this.focus + (/Left|Up/.test(c) ? l.length - 1 : 1)) % l.length; this.over = null; this.dirty = true } if (c === 'Enter' || c === 'Space') this.run(l[this.focus]); if (c === 'Escape') this.back(); return }
    if (this.screen === 'shop') { if (/^Arrow/.test(c)) { this.focus = clamp(this.focus + (/Left|Up/.test(c) ? -1 : 1), 0, this.wares.length - 1); this.show(this.wares[this.focus]); this.over = null; this.dirty = true } if (c === 'Enter' || c === 'Space') this.trade(this.wares[this.focus]); if (c === 'Escape') this.back(); return }
    if (this.screen === 'bought') return
    if (this.screen === 'home') { if (c === 'Enter' || c === 'Space') this.on.play(); return }
    if (/^(modes|career)$/.test(this.screen)) { if (/^Arrow/.test(c)) { this.focus += /Left|Up/.test(c) ? this.modeIds.length - 1 : 1; this.over = null; this.dirty = true } if (c === 'Enter' || c === 'Space') this.run(this.hits.find(h => h.id === this.modeIds[this.focus % this.modeIds.length])); if (c === 'Escape') this.back(); return }
    if (this.screen === 'tracks') { const l = this.trackIds; if (/^Arrow/.test(c)) { this.focus = (this.focus + (/Left|Up/.test(c) ? l.length - 1 : 1)) % l.length; this.over = null; this.dirty = true } if (c === 'Enter' || c === 'Space') this.run(this.hits.find(h => h.id === l[this.focus % l.length])); if (c === 'Escape') this.back(); return }
    if (this.screen !== 'scan' || this.sel) return; const ids = this.ids; if (/^Arrow/.test(c)) { this.focus = (this.focus + (/Left|Up/.test(c) ? ids.length - 1 : 1)) % ids.length; this.show(ids[this.focus]) } if (c === 'Enter' || c === 'Space') this.pick(ids[this.focus]); if (c === 'Escape') this.back()
  }
  pick(id) { if (this.sel) return; this.sel = id; this.selT = this.t; this.dirty = true; this.on.connect(id) }
  /** true when the picture changed */
  update(dt) { this.t += dt; if (this.screen === 'desk' && this.seats) for (const id in this.lies) { const p = this.lies[id], q = SPOTS[this.seats.indexOf(id)]; if (!q || (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < .5)) { delete this.lies[id]; this.dirty = true; continue } const k = CALM ? 1 : 1 - Math.exp(-dt * 16); p[0] += (q[0] - p[0]) * k; p[1] += (q[1] - p[1]) * k; this.dirty = true } if (this.anim) { this.anim.t += dt; this.dirty = true } if (this.glide) { this.drag(this.glide * dt, Math.abs(this.glide) < 12 ? 0 : this.glide * Math.exp(-dt * 3.5)) } if (this.press) { this.pressT += dt; this.dirty = true; if (this.pressT > .18) this.press = null } const live = /^(scan|link|search)$/.test(this.screen) || (this.screen === 'songs' && this.radio?.on), tick = Math.floor(this.t * 30); if (live && tick !== this.last) { this.last = tick; this.dirty = true } if (!this.dirty) return false; this.dirty = false; if (this.anim?.t >= this.anim?.T) this.anim = null; this.draw(); this.keys(); return true }
  /** real buttons behind the drawn ones, for Tab, Enter and screen readers */
  keys() {
    const box = document.getElementById('keys'), sig = this.hits.map(h => h.id + h.label).join(); if (!box || sig === this.sig) return; this.sig = sig; const keep = box.contains(document.activeElement) && document.activeElement.dataset.id
    box.replaceChildren(...this.hits.map(h => { const b = document.createElement('button'); b.textContent = h.label; b.dataset.id = h.id; b.onclick = () => { const n = this.hits.find(q => q.id === h.id); this.run(n) }; b.onfocus = () => { this.focused = h.id; if (this.screen === 'scan' || this.screen === 'shop') this.show(h.id); this.dirty = true }; b.onblur = () => { this.focused = null; this.dirty = true }; return b })); if (keep !== false) (box.querySelector(`[data-id="${keep}"]`) || box.firstChild)?.focus()
  }

  btn(id, x, y, w, h, ic, label, f, { on, color = C.teal, off, ink: own } = {}) {
    const g = this.g, hot = this.over === id || this.press === id; rect(g, x, y, w, h, 12, on ? C.bg : off ? C.off : C.tile); if (on) rect(g, x, y, w, h, 12, color, hot ? .34 : .2); else if (hot) rect(g, x, y, w, h, 12, '#fff', .08)
    const ink = own || (on ? color : off ? C.faint : C.dim); icon(g, ic, x + w / 2, y + h * .42, on ? 38 : 27, ink); text(g, label, x + w / 2, y + h * (on ? .74 : .66), on ? 17 : 11.5, ink, { w: 500, a: 'center' }); if (this.focused === id) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, 11); g.stroke() } if (f) this.hits.push({ id, label, x, y, w, h, f })
  }
  draw() {
    const g = this.g; g.setTransform(this.s, 0, 0, this.s, 0, 0); g.fillStyle = C.bg; g.fillRect(0, 0, W, H); this.hits = []; this.clock()
    this[this.screen === 'link' ? 'home' : this.screen](); this.nav(); if (this.anim) this.blend()
  }
  /** the top line of the phone */
  clock(ink = C.dim) {
    const g = this.g, d = new Date(); text(g, `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, 30, 25, 14, ink, { w: 600 }); icon(g, 'bluetooth', 78, 24.5, 13, ink, .8); icon(g, 'music_note', 94, 24.5, 13, ink, .8)
    g.strokeStyle = ink; g.lineCap = 'round'; g.lineWidth = 2; for (const r of [4.5, 8.5, 12.5]) { g.beginPath(); g.arc(299, 30, r, -Math.PI * .74, -Math.PI * .26); g.stroke() } g.fillStyle = ink; g.beginPath(); g.arc(299, 29.6, 1.7, 0, 7); g.fill()
    for (let i = 0; i < 4; i++) rect(g, 317 + i * 4.8, 27.6 - i * 3.1, 3.4, 3.4 + i * 3.1, 1, ink); g.lineWidth = 1.3; g.globalAlpha = .75; g.beginPath(); g.roundRect(343.5, 18.5, 23, 12, 3.6); g.stroke(); g.globalAlpha = 1; rect(g, 345.4, 20.4, 15.6, 8.2, 2, ink); rect(g, 368, 22.4, 1.8, 4.4, .9, ink, .75); text(g, '78', 373, 25, 11.5, ink, { w: 600 })
  }
  /** the bar at the bottom of the phone: back, home, the app you had before */
  nav() {
    const s = this.screen; if (/^(bought|stage|link)$/.test(s) || this.sel) return; const g = this.g, light = /^(shop|bank)$/.test(s), ink = light ? '#30343a' : '#fff', y = 877, N = [['back', 101, 'Back', s === 'desk' ? null : () => { this.way = 'back'; this.back() }], ['home', W / 2, 'Phone home', s === 'desk' ? null : () => this.go('desk')], ['last', 304, 'Last app', s !== 'desk' ? () => this.go('desk') : this.recent ? () => { this.way = 'page'; this.go(this.recent) } : null]]
    if (s !== 'desk') { g.fillStyle = light ? '#f1f2f4' : C.bg; g.fillRect(0, 856, W, H - 856) }
    for (const [k, x, label, f] of N) {
      const id = 'nav-' + k; if (f && (this.over === id || this.press === id || this.focused === id)) rect(g, x - 38, y - 19, 76, 38, 19, light ? '#000' : '#fff', .14); g.globalAlpha = f ? .85 : .3; g.strokeStyle = g.fillStyle = ink; g.lineWidth = 2.4; g.lineJoin = 'round'; g.beginPath()
      if (k === 'back') { g.moveTo(x + 6, y - 8.5); g.lineTo(x - 8, y); g.lineTo(x + 6, y + 8.5); g.closePath(); g.stroke() } else if (k === 'home') { g.arc(x, y, 8.5, 0, 7); g.stroke() } else { g.roundRect(x - 7.5, y - 7.5, 15, 15, 2.5); g.stroke() } g.globalAlpha = 1
      if (f) this.hits.push({ id, nav: true, label, x: x - 50, y: 855, w: 100, h: 45, f })
    }
  }
  /** a screen that opens out of its icon, falls back into it, or slides over the last one */
  blend() {
    const a = this.anim, g = this.g, k = 1 - (1 - clamp(a.t / a.T)) ** 3, B = a.b, C2 = this.c; B.getContext('2d').drawImage(C2, 0, 0); g.setTransform(this.s, 0, 0, this.s, 0, 0); const at = (pic, k, alpha) => { const w = a.x === undefined ? W : 84 + (W - 84) * k, h = 84 + (H - 84) * k, x = (a.x - 42) * (1 - k), y = (a.y - 42) * (1 - k); g.save(); g.globalAlpha = alpha; g.beginPath(); g.roundRect(x, y, w, h, 21 + 14 * k); g.clip(); g.drawImage(pic, x, y, w, w * H / W); g.restore() }, all = (pic, x, alpha) => { g.globalAlpha = alpha; g.drawImage(pic, x, 0, W, H); g.globalAlpha = 1 }
    if (a.kind === 'open') { all(a.a, 0, 1); rect(g, 0, 0, W, H, 0, '#000', .45 * k); at(B, k, clamp(k * 3)) } else if (a.kind === 'shut') { all(B, 0, 1); rect(g, 0, 0, W, H, 0, '#000', .45 * (1 - k)); at(a.a, 1 - k, clamp((1 - k) * 3)) } else if (a.kind === 'page') { all(a.a, -40 * k, 1); all(B, 70 * (1 - k), k) } else { all(B, -40 * (1 - k), 1); all(a.a, 70 * k, 1 - k) }
  }
  home() {
    const g = this.g, q = this.get(), link = this.screen === 'link' ? this.specs[this.sel] : null
    g.fillStyle = link ? C.live : C.red; g.beginPath(); g.arc(27, 79, 5, 0, 7); g.fill(); text(g, link ? short(link.name) : 'Disconnected', 39, 80, 17, C.text, { w: 500 })
    icon(g, 'radio_button_unchecked', 235, 79, 25, C.dim); icon(g, 'battery_full', 283, 79, 24, C.dim); icon(g, 'bluetooth', 330, 79, 24, link ? C.teal : C.dim); icon(g, 'settings', 377, 79, 24, C.dim); if (!link) this.hits.push({ id: 'bt', label: 'Bluetooth', x: 308, y: 57, w: 44, h: 44, f: () => this.on.play() })
    text(g, 'P', 35, 138, 36, '#2c2c2c', { w: 700, a: 'center' }); text(g, 'D', 35, 186, 36, link ? C.green : '#2c2c2c', { w: 700, a: 'center' }); icon(g, 'my_location', 377, 135, 30, link ? C.green : C.faint); icon(g, 'map', 36, 366, 27, link ? C.green : C.faint); icon(g, 'photo_camera', 377, 367, 28, link ? C.green : C.faint)
    dial(g, 202, 257, 290, { v: 0, max: link ? Math.round(q.units === 'mph' ? link.topMph : link.topMph * 1.609) : q.units === 'mph' ? 50 : 80 }); text(g, q.units, 202, 366, 38, C.dim, { a: 'center' })
    const T = link ? [['BATTERY', '100%', C.green], ['TEMP', q.units === 'mph' ? '75°F' : '24°C', C.orange], ['VOLTAGE', (link.volts || 134.4).toFixed(1) + 'V', C.blue], ['AMPS', '0.0A', C.green], ['PWM', '0%', C.orange], ['TRIP', q.units === 'mph' ? '0.0 mi' : '0.0 km', C.green]]
      : [['BEST LAP', q.best, C.green], ['TOP SPEED', q.top, C.orange], ['LAST LAP', q.last, C.blue], ['RIDES', q.rides, C.green], ['FALLS', q.falls, C.orange], ['TRIP', q.trip, C.green]]
    T.forEach(([a, b, c], i) => tile(g, i % 2 ? 206 : 16, 408 + (i >> 1) * 70, 183, 60, a, b, c)); if (!link) { if (this.over === 'best' || this.press === 'best') rect(g, 16, 408, 183, 60, 12, '#fff', .08); icon(g, 'emoji_events', 181, 426, 17, '#ffd24a'); this.hits.push({ id: 'best', label: 'Scores', x: 16, y: 408, w: 183, h: 60, f: () => this.on.best() }) }
    if (link) { for (const [i, a, b] of [[0, 'campaign', 'Horn'], [1, 'flashlight_on', 'Light'], [2, 'record_voice_over', 'Voice'], [3, 'shield', 'Legal Mode'], [4, 'lock_open', 'Lock Wheel'], [5, 'fiber_manual_record', 'Recorder']]) this.btn('x' + i, 16 + (i % 3) * 127, 621 + (i > 2 ? 110 : 0), 119, 102, a, i === 3 ? q.legal ? 'Legal: on' : 'Legal: off' : b, i === 3 ? () => this.on.legal() : null, i === 3 ? q.legal ? { on: true, color: C.orange } : {} : i > 2 ? { off: i < 5, ink: i === 5 && C.red } : {}) }
    else { this.btn('play', 16, 621, 246, 102, 'play_arrow', 'Play', () => this.on.play(), { on: true }); this.btn('sound', 270, 621, 119, 102, ...q.sound, () => this.on.sound()); const row = [['units', 'straighten', q.units, () => this.on.units()], ['quality', 'tune', q.quality + ' quality', () => this.on.quality()], ...q.phone ? [['steer', q.steer === 'tilt' ? 'screen_rotation' : 'touch_app', q.steer === 'tilt' ? 'Tilt steering' : 'Touch steering', () => this.on.steer()]] : [], ['help', 'help', 'How to ride', () => this.go('help')]], w = (381 - row.length * 8) / row.length
      row.forEach(([id, ic, label, f], i) => this.btn(id, 16 + i * (w + 8), 731, w, 102, ic, label, f)) }
    text(g, 'ODO', 29, 846, 10, C.dim, { w: 500 }); text(g, q.odo, 52, 846, 12.5, C.text, { w: 700 }); text(g, link ? q.legal ? 'Legal Mode holds 28 mph. Tap it to turn it off' : q.practice ? 'Practice: you alone on the road' : 'One lap against a rival' : 'EUC Planet', 202, 846, link ? 13 : 11.5, link ? C.teal : C.dim, { a: 'center', w: link ? 500 : 400 }); text(g, q.nightly ? 'nightly' : 'game 0.1', 375, 846, 11, C.faint, { a: 'right' })
  }
  /** the tracks: to choose one, or (scores) to see your best on each */
  tracks() {
    const g = this.g, q = this.get(), all = this.scores; this.bar(all ? 'Scores' : 'Choose a track'); this.trackIds = q.tracks.filter(t => t.id).map(t => 't' + t.id)
    q.tracks.forEach((t, i) => this.course(t, 122 + i * 104, 94, this.trackIds, () => this.on.track(t.id, all)))
  }
  /** the courier's orders: up to three, the nearest first */
  orders() {
    const g = this.g, q = this.get(), c = q.courier, l = this.offers || []; this.bar('Deliveries'); rect(g, 16, 112, 373, 84, 14, COMPANY.color); wingFork(g, 56, 154, 62, COMPANY.ink); text(g, COMPANY.name, 94, 142, 27, COMPANY.ink, { w: 700 }); text(g, c.done ? `${c.done} ${c.done === 1 ? 'order' : 'orders'} delivered` : 'Your first order', 94, 173, 14, COMPANY.ink, { alpha: .9 }); text(g, c.money.toFixed(2) + ' kr', 372, 142, 24, COMPANY.ink, { w: 700, a: 'right' }); text(g, '★ ' + rating(c).toFixed(1), 372, 173, 15, COMPANY.ink, { w: 500, a: 'right' })
    l.forEach((o, i) => {
      const id = 'o' + i, y = 212 + i * 168, f = FOOD[o.food], hot = this.over === id || this.press === id || this.focused === id || (!this.over && this.focus === i); rect(g, 16, y, 373, 156, 14, C.tile); if (hot) { g.strokeStyle = C.teal; g.lineWidth = 2; g.beginPath(); g.roundRect(17, y + 1, 371, 154, 13); g.stroke() }
      text(g, f.name, 32, y + 28, 20, C.text, { w: 700 }); text(g, o.fixed.toFixed(2) + ' kr', 373, y + 28, 20, C.green, { w: 700, a: 'right' }); text(g, `${f.kg} kg. ${f.ride}`, 32, y + 54, 14, f.kg > 3 ? C.orange : C.dim); text(g, '+ tip', 373, y + 54, 13, C.dim, { a: 'right' })
      icon(g, 'restaurant', 42, y + 90, 19, C.orange); text(g, o.from.name, 62, y + 91, 16, C.text, { w: 500 }); text(g, q.far(o.pick), 373, y + 91, 14, C.dim, { a: 'right' }); icon(g, 'home', 42, y + 124, 20, C.teal); text(g, o.to.name, 62, y + 125, 16, C.text, { w: 500 }); text(g, q.far(o.trip), 373, y + 125, 14, C.dim, { a: 'right' }); this.hits.push({ id, label: `${f.name}, from ${o.from.name} to ${o.to.name}, ${o.fixed} kroner`, x: 16, y, w: 373, h: 156, f: () => this.on.order(o) })
    })
    if (!l.length) text(g, 'No orders here just now', W / 2, 330, 17, C.dim, { a: 'center' }); q.home ? this.btn('shop', 16, 720, 373, 104, 'home', 'Go inside: buy, choose and upgrade wheels', () => this.on.home()) : this.btn('shop', 16, 720, 373, 104, 'home', 'Ride home', () => this.on.away()); text(g, `${this.specs[c.wheel]?.name || 'Your wheel'}, battery ${Math.round(q.soc * 100)}%. Prices, pay and rules are made up`, W / 2, 846, 11.5, C.faint, { a: 'center' })
  }
  /** a web shop on the sofa at home: every wheel there is, cheap ones first */
  shop() {
    const g = this.g, q = this.get(), c = q.courier, { y: top, h: high, row } = SHOP, ink = '#16181c', dim = '#454a52', sheet = this.pic('assets/shop.webp'), names = Object.keys(this.specs); g.fillStyle = '#f1f2f4'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffd21f'; g.fillRect(0, 0, W, 108); this.clock(ink)
    icon(g, 'arrow_back', 28, 78, 24, ink); this.hits.push({ id: 'back', label: 'Back', x: 4, y: 54, w: 50, h: 48, f: () => this.back() }); wheelBag(g, 72, 77, 36, ink); text(g, 'Hjultema', 100, 79, 26, ink, { w: 700 }); text(g, zl(Math.floor(c.money)), 385, 70, 20, ink, { w: 700, a: 'right' }); text(g, 'in the bank', 385, 90, 12, ink, { a: 'right' })
    text(g, c.wheel ? 'Time for something faster?' : 'Your first wheel', 16, 138, 23, ink, { w: 700 }); text(g, c.wheel ? 'Every order brings you closer.' : 'You need one to earn money. Pick what you can pay.', 16, 168, 14, dim)
    g.save(); g.beginPath(); g.rect(0, top, W, high); g.clip()
    this.wares.forEach((id, i) => {
      const s = this.specs[id], y = top + 4 + i * row - this.scroll, own = c.own.includes(id), mine = c.wheel === id, can = own ? !mine : c.money >= PRICE[id], sure = this.sale === id, on = this.over === id || this.focused === id || (!this.over && this.focus === i), out = y > top + high - 40 || y < top - 90; if (can) this.hits.push({ id, label: (own ? sure ? 'Really sell ' : 'Sell ' : 'Buy ') + s.name, x: 16, y: Math.max(y, top), w: 373, h: y < top ? y + 120 - top : 120, out, f: () => this.trade(id) }); if (y > top + high || y < top - row) return
      rect(g, 16, y, 373, 122, 14, '#fff'); if (on) { g.strokeStyle = can ? '#0a84ff' : '#c4c8ce'; g.lineWidth = 2; g.beginPath(); g.roundRect(17, y + 1, 371, 120, 13); g.stroke() }
      const k = names.indexOf(id); if (sheet) { g.globalAlpha = can || own ? 1 : .7; g.drawImage(sheet, k % 4 * SHEET4, Math.floor(k / 4) * SHEET4, SHEET4, SHEET4, 22, y + 7, 108, 108); g.globalAlpha = 1 }
      text(g, s.name, 140, y + 25, 17, can ? ink : dim, { w: 700 }); text(g, `${q.units === 'mph' ? Math.round(s.topMph) + ' mph' : Math.round(s.topMph * 1.609) + ' km/h'} · ${s.battery} Wh · ${s.mass} kg`, 140, y + 48, 13, dim); text(g, own ? mine ? 'Yours, in use' : `Sells for ${zl(worth(c, id))}` : zl(PRICE[id]), 140, y + 91, own ? 16 : 20, can ? ink : dim, { w: 700 })
      if (can) { rect(g, 292, y + 72, 84, 38, 19, own ? sure ? '#d0342c' : '#16181c' : '#0a84ff'); text(g, own ? sure ? 'Sure?' : 'Sell' : 'Buy', 334, y + 92, 16, '#fff', { w: 700, a: 'center' }) } else if (!own) { icon(g, 'lock', 366, y + 82, 16, '#6d727a'); text(g, zl(Math.ceil(PRICE[id] - c.money)) + ' short', 376, y + 101, 12, '#6d727a', { a: 'right' }) }
    })
    const reach = this.wares.length * row - high; if (reach > 0) { const h = high * high / (high + reach); rect(g, 397, top + (high - h) * this.scroll / reach, 3, h, 1.5, '#9aa0a8', .8) } g.restore(); rect(g, W / 2 - 53, 886, 106, 4, 2, '#000', .8)
  }
  /** buy, or sell with a second tap */
  trade(id) { if (!this.get().courier.own.includes(id)) return this.on.buy(id); if (this.sale !== id) { this.sale = id; this.dirty = true; return } this.sale = null; this.on.sell(id) }
  /** the phone's own screen: what you have, and the apps. In the career they are the shop, the workshop and the work; else the way into the game */
  desk() {
    const g = this.g, q = this.get(), c = q.courier, d = new Date(), job = q.job, glyph = (n, x, y, size, color) => icon(g, n, x, y, size, color), { veil } = wall(g, this.paper, u => this.pic(u))
    { const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#1a1008a8'); f.addColorStop(.2, '#1a100870'); f.addColorStop(.34, '#1a100818'); f.addColorStop(.5, '#1a100820'); f.addColorStop(1, '#120b06c8'); g.globalAlpha = veil; g.fillStyle = f; g.fillRect(0, 0, W, H); g.globalAlpha = 1 } this.clock('#fff')
    text(g, `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, W / 2, 112, 78, '#fff', { w: 300, a: 'center' }); text(g, d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), W / 2, 168, 17, '#ffffffe0', { w: 500, a: 'center' })
    const glass = (x, y, w, h, r) => { rect(g, x, y, w, h, r, '#140e0a', .58); g.strokeStyle = '#ffffff26'; g.lineWidth = 1; g.beginPath(); g.roundRect(x + .5, y + .5, w - 1, h - 1, r); g.stroke() }; g.save(); g.translate(0, -112); glass(24, 470, 357, 106, 24)
    if (job) { const sheet = this.pic('assets/shop.webp'), k = Object.keys(this.specs).indexOf(c.wheel), sp = this.specs[c.wheel]; if (k < 0) { rect(g, 34, 480, 86, 86, 16, '#ffffff1c'); icon(g, 'help', 77, 523, 40, '#ffffff90') } if (sheet && k >= 0) { rect(g, 34, 480, 86, 86, 16, '#fff'); g.drawImage(sheet, k % 4 * SHEET4, Math.floor(k / 4) * SHEET4, SHEET4, SHEET4, 38, 484, 78, 78) } text(g, sp ? short(sp.name) : 'No vehicle', 136, 497, 18, '#fff', { w: 700 }); text(g, c.reg ? `Day ${c.day} · ${c.done} ${c.done === 1 ? 'job' : 'jobs'} · ★ ${rating(c).toFixed(1)}` : `Day ${c.day} · not registered`, 136, 522, 14, '#ffffffc0'); text(g, zl(Math.floor(c.money)), 136, 550, 21, '#8dffb2', { w: 700 }) }
    else for (const [i, [a, b]] of [['Top speed', q.top], ['Best lap', q.best], ['Trip', q.odo]].entries()) { const x = 24 + 59.5 + i * 119; text(g, b, x, 514, 20, '#fff', { w: 700, a: 'center' }); text(g, a, x, 542, 13, '#ffffffb8', { a: 'center' }) }
    g.restore()
    const box = (c0, c1) => { const f = g.createLinearGradient(0, -42, 0, 42); f.addColorStop(0, c0); f.addColorStop(1, c1); g.fillStyle = f; g.beginPath(); g.roundRect(-42, -42, 84, 84, 21); g.fill(); g.shadowColor = '#0000' }, far = s => q.inside || !c.wheel ? this.go(s) : this.on.home(s)
    const planet = ['planet', 'EUC Planet', job ? 'EUC Planet, connect, choose and upgrade your wheel' : 'EUC Planet, ride', () => !job ? this.go('home') : c.wheel ? far('garage') : this.go('search'), () => { box('#141a24', '#07090d'); const p = this.pic('icon-180.png'); if (p) { g.beginPath(); g.roundRect(-42, -42, 84, 84, 21); g.clip(); g.drawImage(p, -42, -42, 84, 84) } }]
    const market = ['market', 'Hjultema', 'Hjultema, buy and sell wheels', () => far('shop'), () => { box('#ffdb3d', '#ffc400'); wheelBag(g, 0, 0, 52, '#15171b') }]
    const music = ['songs', TUNES, TUNES + ', music', () => this.go('songs'), () => { box('#12805a', '#0a3b3f'); peak(g, 0, 0, 58, this.radio?.on ? this.t : null) }]
    const work = ['work', COMPANY.name, COMPANY.name + ', go to work', () => this.on.work(), () => { box('#ff7d2b', '#f45a00'); wingFork(g, 0, 0, 58, COMPANY.ink) }], way = ['career', 'Career', 'Career', () => this.on.mode('career'), () => { box('#ffb03a', '#d9480f'); glyph('whatshot', 0, 0, 56, '#fff') }]
    const more = [['walls', 'wallpaper', 'Wallpapers', 'Wallpapers for this phone', '#39b6e8', '#1c66c9', () => this.go('walls')], ...job ? [['bank', piggy, BANK.name, BANK.name + ', your money', '#e0527f', '#a81f4e', () => this.go('bank')], ['exit', 'logout', 'Exit career', 'Exit career mode', '#8a8f99', '#4a4e57', () => this.go('exit')]] : [['race', 'sports_score', 'Race', 'Race, time trial and practice', '#ff8a3d', '#e2511b', () => this.go('modes')], ['scores', 'emoji_events', 'Scores', 'Scores', '#ffd65c', '#e39a12', () => this.on.best()]], ['noise', q.sound[0], 'Sound', q.sound[1] + ', change', '#8f7bff', '#5b3fe0', () => this.on.sound()], ['guide', 'help', 'Help', 'How to ride', '#5fd08a', '#239a55', () => this.go('help')]].map(([id, ic, name, label, a, b, f]) => [id, name, label, f, () => { box(a, b); ic.call ? ic(g, 0, 0, 68, '#fff') : glyph(ic, 0, 0, 52, '#fff') }])
    const apps = Object.fromEntries([...job ? [work, planet, market, ...SONGS.length ? [music] : []] : [planet, ...q.career ? [way] : []], ...more].map(a => [a[0], a])), held = this.held, was = this.seats; this.seats = this.lay(Object.keys(apps)); if (held && was) was.forEach((id, i) => { if (id && id !== held.id && this.seats[i] !== id) this.lies[id] ||= [...SPOTS[i]] })
    if (held) this.seats.forEach((id, i) => { if (id && id !== held.id) return; const [x, y] = SPOTS[i]; g.strokeStyle = '#ffffff70'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x - 33, y - 33, 66, 66, 17); g.stroke() })
    const show = (id, x, y, r) => { const [, name, label, f, draw] = apps[id], up = held?.id === id, on = !held && (this.over === id || this.press === id || this.focused === id), z = up ? 1.14 : this.press === id ? .92 : 1; g.save(); g.translate(x, y); g.scale(z * r / 42, z * r / 42); g.shadowColor = '#00000070'; g.shadowBlur = up ? 34 : 14; g.shadowOffsetY = up ? 14 : 5; draw(); g.restore(); g.shadowColor = '#000000b0'; g.shadowBlur = 5 * this.s; if (on) rect(g, x - r, y - r, r * 2, r * 2, r / 2, '#fff', .18); if (!up) text(g, name, x, y + r + 16, 13.5, '#fff', { w: 500, a: 'center' }); g.shadowColor = '#0000'; g.shadowBlur = 0; this.hits.push({ id, label, app: true, at: [x, y], x: x - 46, y: y - r - 6, w: 92, h: r * 2 + 34, f }) }
    this.seats.forEach((id, i) => { if (id && id !== held?.id) show(id, ...this.lies[id] || SPOTS[i], 34) }); if (held) show(held.id, held.x, held.y, 34)
  }
  /** a new picture behind the apps, at once */
  walls() {
    const g = this.g, w = 117, h = 160; this.bar('Wallpapers'); WALLS.forEach(({ id, name }, i) => {
      const x = 16 + i % 3 * 128, y = 112 + (i / 3 | 0) * 186, mine = id === (this.paper || WALLS[0].id), on = this.over === id || this.press === id || this.focused === id; g.save(); g.beginPath(); g.roundRect(x, y, w, h, 13); g.clip(); wall(g, id, u => this.pic(u), x, y, w, h); g.restore()
      if (mine || on) { g.strokeStyle = mine ? C.teal : '#ffffffb0'; g.lineWidth = 3; g.beginPath(); g.roundRect(x - 1, y - 1, w + 2, h + 2, 14); g.stroke() } if (mine) { g.fillStyle = '#0D0D0D'; g.beginPath(); g.arc(x + w - 18, y + h - 18, 11, 0, 7); g.fill(); icon(g, 'check_circle', x + w - 18, y + h - 18, 27, C.teal) }
      text(g, name, x + w / 2, y + h + 13, 13.5, mine ? C.teal : C.text, { w: 500, a: 'center' }); this.hits.push({ id, label: `${name}${mine ? ', in use' : ''}`, x: x - 5, y: y - 5, w: w + 10, h: h + 28, f: () => { this.paper = id; this.on.wall(id) } })
    })
  }
  /** a wide button. off: it cannot be pressed */
  wide(id, y, label, f, { color = C.teal, ink = '#04181b', off, h = 56, ic, say } = {}) {
    const g = this.g, hot = this.over === id || this.press === id || this.focused === id; rect(g, 16, y, 373, h, h / 2, off ? '#ffffff14' : color); if (hot && !off) { rect(g, 16, y, 373, h, h / 2, '#fff', .14); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.roundRect(17, y + 1, 371, h - 2, h / 2); g.stroke() }
    g.font = '700 18px ' + FONT; const w = g.measureText(label).width; if (ic) icon(g, ic, W / 2 - w / 2 - 6, y + h / 2, 23, off ? C.faint : ink); text(g, label, W / 2 + (ic ? 13 : 0), y + h / 2 + 1, 18, off ? C.faint : ink, { w: 700, a: 'center' }); if (!off) this.hits.push({ id, label: say || label, x: 16, y, w: 373, h, f })
  }
  /** the company wants to know what you ride before it gives you work */
  register() {
    const g = this.g, c = this.get().courier, s = this.specs[c.wheel], k = Object.keys(this.specs).indexOf(c.wheel), sheet = this.pic('assets/shop.webp'); this.bar('New courier'); rect(g, 16, 112, 373, 84, 14, COMPANY.color); wingFork(g, 56, 154, 62, COMPANY.ink); text(g, COMPANY.name, 94, 142, 27, COMPANY.ink, { w: 700 }); text(g, 'Three things before your first order', 94, 173, 14, COMPANY.ink, { alpha: .9 })
    ;[['Phone', 'This one', 1], ['Food bag', 'On your back', 1], ['Vehicle', s ? s.name : 'None registered', s ? .5 : 0]].forEach(([a, b, ok], i) => { const y = 212 + i * 70, on = ok === 1; rect(g, 16, y, 373, 60, 12, C.tile); icon(g, on ? 'check_circle' : ok ? 'radio_button_unchecked' : 'cancel', 46, y + 30, 27, on ? C.green : ok ? C.orange : C.red); text(g, a, 74, y + 31, 18, C.text, { w: 700 }); text(g, b, 373, y + 31, 15, ok ? C.dim : C.red, { a: 'right' }) })
    rect(g, 16, 440, 373, 262, 16, C.tile); if (s) { rect(g, 112, 454, 181, 170, 14, '#fff'); if (sheet) g.drawImage(sheet, k % 4 * SHEET4, Math.floor(k / 4) * SHEET4, SHEET4, SHEET4, 121, 458, 162, 162); text(g, s.name, W / 2, 650, 20, C.text, { w: 700, a: 'center' }); text(g, 'Number plate: none. Nobody asks.', W / 2, 677, 14, C.dim, { a: 'center' }) }
    else { g.strokeStyle = C.faint; g.lineWidth = 2; g.setLineDash([7, 7]); g.beginPath(); g.roundRect(112, 456, 181, 140, 14); g.stroke(); g.setLineDash([]); icon(g, 'help', W / 2, 526, 54, C.faint); text(g, 'No vehicle found', W / 2, 628, 20, C.text, { w: 700, a: 'center' }); text(g, 'You cannot deliver on foot. We tried.', W / 2, 657, 15, C.dim, { a: 'center' }) }
    this.wide('register', 722, s ? 'Register this wheel' : 'Register vehicle', () => this.on.register(), { off: !s, color: COMPANY.color, ink: '#fff', ic: s ? 'check_circle' : 'lock' }); text(g, 'Prices, pay and rules are made up', W / 2, 816, 12.5, C.faint, { a: 'center' })
  }
  /** EUC Planet without a wheel: it finds everything in the house that has Bluetooth, only no wheel */
  search() {
    const g = this.g, t = this.t, n = THINGS.length, done = t > 1 + n * .55, y0 = 226, row = 58; this.bar('Connect to wheel'); g.lineCap = 'round'; if (!done || this.told != null) this.dirty = true
    if (!done) { const a = t * 5; g.lineWidth = 4; g.strokeStyle = C.teal; g.beginPath(); g.arc(40, 130, 17, a, a + 2.4 + Math.sin(t * 3) * .9); g.stroke(); text(g, 'Searching for wheels…', 74, 131, 17, C.text) } else { icon(g, 'cancel', 40, 130, 38, C.orange); text(g, 'No wheel found', 74, 121, 20, C.text, { w: 700 }); text(g, 'You do not have one yet', 74, 144, 14, C.dim) }
    text(g, 'Show all devices', 16, 184, 17, C.text); text(g, 'Turn on if your wheel does not appear.', 16, 206, 13, C.dim); rect(g, 338, 178, 50, 30, 15, C.teal); g.fillStyle = '#04181b'; g.beginPath(); g.arc(373, 193, 11, 0, 7); g.fill()
    THINGS.forEach(([ic, name, joke, db], i) => { const at = .6 + i * .55 + (i % 3) * .14; if (t < at) return; const k = Math.min(1, (t - at) / .2), id = 'd' + i, y = y0 + i * row + (1 - k) * 14, open = this.told === i, on = this.over === id || this.focused === id || this.press === id; rect(g, 16, y, 373, 52, 12, open ? C.tile : C.off, k); if (on) rect(g, 16, y, 373, 52, 12, '#fff', .07); icon(g, ic, 44, y + 26, 25, open ? C.orange : C.faint, k); text(g, name, 72, y + 17, 16.5, open ? C.text : C.dim, { w: 500, alpha: k }); text(g, open ? joke : 'Not a wheel', 72, y + 37, 13, open ? C.orange : C.faint, { alpha: k }); text(g, `${db - Math.floor(t * 1.3 + i * 2) % 3} dBm`, 374, y + 17, 12.5, C.faint, { a: 'right', alpha: k }); this.hits.push({ id, label: name + ', ' + joke, x: 16, y, w: 373, h: 52, f: () => { this.told = open ? null : i } }) })
    if (done) { this.wide('market', 706, 'Get a wheel at Hjultema', () => this.go('shop'), { h: 60, color: '#ffd21f', ink: '#15171b' }); this.wide('again', 776, 'Search again', () => { this.t = 0; this.told = null }, { h: 50, color: C.tile, ink: C.text, ic: 'replay' }) }
  }
  /** music for the road: it plays on when the phone is back in the pocket */
  songs() {
    const g = this.g, p = this.radio, now = p?.song, mm = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; const f = g.createLinearGradient(0, 0, 0, 420); f.addColorStop(0, '#0f5d4c'); f.addColorStop(1, '#0b1213'); g.fillStyle = f; g.fillRect(0, 0, W, H); this.clock('#fff')
    icon(g, 'arrow_back', 28, 78, 24, '#fff'); this.hits.push({ id: 'back', label: 'Back', x: 4, y: 54, w: 50, h: 48, f: () => this.back() }); peak(g, 74, 78, 40); text(g, TUNES, 102, 79, 26, '#fff', { w: 700 }); text(g, 'Songs to deliver to', 16, 138, 23, '#fff', { w: 700 }); text(g, 'They play on while you ride.', 16, 166, 14, '#ffffffb0')
    const art = (s, x, y, d) => { const q = g.createLinearGradient(x, y, x + d, y + d); q.addColorStop(0, s.c[0]); q.addColorStop(1, s.c[1]); g.fillStyle = q; g.beginPath(); g.roundRect(x, y, d, d, d * .16); g.fill(); g.save(); g.beginPath(); g.roundRect(x, y, d, d, d * .16); g.clip(); g.strokeStyle = '#ffffff48'; g.lineWidth = d * .05; for (const k of [.24, .42, .6]) { g.beginPath(); g.arc(x + d * .72, y + d * .78, d * k, 0, 7); g.stroke() } g.fillStyle = '#ffffffd0'; g.beginPath(); g.arc(x + d * .72, y + d * .78, d * .09, 0, 7); g.fill(); g.restore() }
    SONGS.forEach((s, i) => {
      const id = 's' + i, y = 192 + i * 74, on = now === s, hot = this.over === id || this.press === id || this.focused === id; if (on || hot) rect(g, 10, y, 385, 68, 12, '#fff', on ? .12 : .07); art(s, 18, y + 8, 52); if (on && p.on) { rect(g, 18, y + 8, 52, 52, 8, '#000', .45); for (let k = 0; k < 4; k++) { const h = 9 + 9 * (1 + Math.sin(this.t * (7 + k * 2.3) + k * 2)); rect(g, 29 + k * 8, y + 48 - h, 5, h, 1.5, '#fff') } }
      text(g, s.name, 84, y + 24, 18, on ? '#5ff0b0' : '#fff', { w: 700 }); text(g, s.by, 84, y + 48, 14, '#ffffffa8'); text(g, mm(s.len), 384, y + 35, 14, '#ffffffa8', { a: 'right' }); this.hits.push({ id, label: `${on && p.on ? 'Pause' : 'Play'} ${s.name}, ${s.by}`, x: 10, y, w: 385, h: 68, f: () => p.toggle(i) })
    })
    const s = now || SONGS[0], y = 664; rect(g, 10, y, 385, 184, 18, '#000', .42); art(s, 24, y + 16, 58); text(g, s.name, 96, y + 34, 19, '#fff', { w: 700 }); text(g, now ? s.by : 'Tap a song', 96, y + 59, 14.5, '#ffffffb0'); rect(g, 24, y + 92, 357, 5, 2.5, '#ffffff30'); const u = now ? p.left : 0; if (u) rect(g, 24, y + 92, Math.max(5, 357 * u), 5, 2.5, '#5ff0b0'); text(g, mm(now ? p.at : 0), 24, y + 110, 12, '#ffffffa0'); text(g, mm(s.len), 381, y + 110, 12, '#ffffffa0', { a: 'right' })
    for (const [id, x, r, ic, label, f] of [['prev', W / 2 - 84, 25, 'skip_previous', 'Previous song', () => p.play(p.i - 1)], ['pp', W / 2, 30, p?.on ? 'pause' : 'play_arrow', p?.on ? 'Pause' : 'Play', () => p.on ? p.stop() : p.play()], ['next', W / 2 + 84, 25, 'skip_next', 'Next song', () => p.play(p.i + 1)]]) { const big = id === 'pp', hot = this.over === id || this.press === id || this.focused === id; g.fillStyle = big ? '#fff' : hot ? '#ffffff30' : '#ffffff18'; g.beginPath(); g.arc(x, y + 146, r + (hot && big ? 2 : 0), 0, 7); g.fill(); icon(g, ic, x, y + 146, big ? 38 : 30, big ? '#0b1213' : '#fff'); this.hits.push({ id, label, x: x - 40, y: y + 116, w: 80, h: 62, f }) }
  }
  /** the bank: what came in and what went out, the newest first */
  bank() {
    const g = this.g, c = this.get().courier, ink = '#1d1418', dim = '#66575d', { y: top, h: high, row } = BOOK, L = [...c.log].reverse(), n = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2), sum = f => c.log.filter(e => e.d === c.day && f(e.a)).reduce((s, e) => s + e.a, 0); g.fillStyle = '#f7f2f4'; g.fillRect(0, 0, W, H); g.fillStyle = BANK.color; g.fillRect(0, 0, W, 284); this.clock('#fff')
    icon(g, 'arrow_back', 28, 78, 24, '#fff'); this.hits.push({ id: 'back', label: 'Back', x: 4, y: 54, w: 50, h: 48, f: () => this.back() }); piggy(g, 75, 78, 44, '#fff'); text(g, BANK.name, 106, 79, 26, '#fff', { w: 700 }); text(g, 'Everything you have', W / 2, 130, 15, '#fff', { a: 'center' }); text(g, c.money.toFixed(2) + ' kr', W / 2, 167, 43, '#fff', { w: 700, a: 'center' })
    for (const [x, a, v] of [[16, 'In today', sum(a => a > 0)], [206, 'Out today', sum(a => a < 0)]]) { rect(g, x, 208, 183, 60, 12, '#000', .2); text(g, a, x + 14, 226, 13, '#fff'); text(g, v ? n(v) : '0.00', x + 14, 249, 20, '#fff', { w: 700 }) }
    g.save(); g.beginPath(); g.rect(0, top - 16, W, high + 16); g.clip(); let left = c.money
    L.forEach((e, i) => {
      const y = top + i * row - this.scroll, now = left; left -= e.a; if (y > top + high || y < top - row - 16) return; const w = short(this.specs[e.n]?.name || ''), [who, what, pic] = { start: ['Savings', 'Years of not buying a wheel', 0], old: ['Balance', 'From before you counted', 0], buy: ['Hjultema', w, 1], sell: ['Hjultema', 'Sold: ' + w, 1], part: ['EUC Planet', PARTS[e.p]?.name + (e.p === 'bag' ? '' : ', ' + w), 2], job: [COMPANY.name, `${FOOD[e.n]?.name}, ${e.p}`, 3], taxi: ['Taxi', 'Battery empty', 4] }[e.k]
      rect(g, 16, y + 10, 42, 42, 13, ['#e8b7c8', '#ffd21f', '#10161f', COMPANY.color, '#2a2c30'][pic]); pic === 1 ? wheelBag(g, 37, y + 31, 28, '#15171b') : pic === 2 ? icon(g, 'build', 37, y + 31, 22, C.teal) : pic === 3 ? wingFork(g, 37, y + 31, 33, '#fff') : pic === 4 ? icon(g, 'battery_full', 37, y + 31, 26, '#ffd21f') : piggy(g, 37, y + 31, 34, '#7d1a3f')
      text(g, who, 70, y + 22, 16, ink, { w: 700 }); g.font = '400 13px ' + FONT; let s = what; while (g.measureText(s).width > 205) s = s.slice(0, -2) + '…'; text(g, s, 70, y + 43, 13, dim); text(g, n(e.a), 387, y + 22, 17, e.a < 0 ? ink : '#12743b', { w: 700, a: 'right' }); text(g, `Day ${e.d} · ${Math.max(0, now).toFixed(2)}`, 387, y + 43, 12, dim, { a: 'right' }); g.fillStyle = '#0000001a'; g.fillRect(70, y + row - 1, 317, 1)
    }); const reach = L.length * row - high; if (reach > 0) { const h = high * high / (high + reach); rect(g, 397, top + (high - h) * this.scroll / reach, 3, h, 1.5, '#9a8a90', .8) } g.restore()
  }
  /** the only way out of the career */
  exit() {
    const g = this.g, c = this.get().courier; this.bar('Exit career mode'); rect(g, W / 2 - 62, 170, 124, 124, 62, C.tile); icon(g, 'logout', W / 2 + 4, 232, 62, C.orange); text(g, 'Leave this life?', W / 2, 346, 28, C.text, { w: 700, a: 'center' }); text(g, c.wheel ? 'Your wheel, your money and your day' : 'Your money and your day', W / 2, 390, 17, C.dim, { a: 'center' }); text(g, 'are kept until you come back.', W / 2, 414, 17, C.dim, { a: 'center' })
    this.wide('stay', 480, 'Stay', () => this.go('desk')); this.wide('leave', 552, 'Exit career mode', () => this.on.quit(), { color: C.tile, ink: C.red, ic: 'logout' })
  }
  /** EUC Planet at home: the wheel you ride, and what can be better on it */
  garage() {
    const g = this.g, q = this.get(), c = q.courier, id = c.wheel, s = this.specs[id], t = this.on.tuned(id), own = this.wares.filter(k => c.own.includes(k)), at = own.indexOf(id), k = Object.keys(this.specs).indexOf(id), sheet = this.pic('assets/shop.webp'), mph = q.units === 'mph', kmh = v => mph ? v.toFixed(1) + ' mph' : (v * 1.609).toFixed(1) + ' km/h'; this.bar('My wheels'); text(g, zl(Math.floor(c.money)), 385, 81, 19, C.green, { w: 700, a: 'right' })
    rect(g, 16, 112, 373, 226, 16, C.tile); rect(g, 122, 124, 161, 150, 14, '#fff'); if (sheet) g.drawImage(sheet, k % 4 * SHEET4, Math.floor(k / 4) * SHEET4, SHEET4, SHEET4, 131, 128, 142, 142); text(g, s.name, W / 2, 297, 20, C.text, { w: 700, a: 'center' }); text(g, own.length > 1 ? `${at + 1} of ${own.length}. You ride the one you see` : 'Your only wheel. The shop has more', W / 2, 321, 13, C.dim, { a: 'center' })
    if (own.length > 1) for (const [n, x, d, w] of [['prev', 24, -1, 'Previous wheel'], ['next', 291, 1, 'Next wheel']]) { const on = this.over === n || this.press === n || this.focused === n; rect(g, x, 160, 90, 80, 14, '#fff', on ? .14 : .06); g.strokeStyle = C.teal; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 45 - d * 7, 184); g.lineTo(x + 45 + d * 8, 200); g.lineTo(x + 45 - d * 7, 216); g.stroke(); this.hits.push({ id: n, label: w, x, y: 160, w: 90, h: 80, f: () => this.on.choose(own[(at + d + own.length) % own.length]) }) }
    ;[['TOP SPEED', kmh(t.topMph), C.green], ['POWER', Math.round(t.peak) + ' W', C.orange], ['WEIGHT', s.mass + ' kg', C.blue]].forEach(([a, b, d], i) => tile(g, 16 + i * 127, 350, 119, 60, a, b, d))
    text(g, 'Workshop', 20, 442, 18, C.text, { w: 700 }); Object.entries(PARTS).forEach(([p, { name, what }], i) => {
      const y = 460 + i * 80, n = level(c, id, p), cost = costOf(c, id, p), can = cost !== null && c.money >= cost, on = this.over === p || this.press === p || this.focused === p; rect(g, 16, y, 373, 74, 14, C.tile); if (on && can) { g.strokeStyle = C.teal; g.lineWidth = 2; g.beginPath(); g.roundRect(17, y + 1, 371, 72, 13); g.stroke() }
      text(g, name, 32, y + 19, 17, C.text, { w: 700 }); text(g, what, 32, y + 40, 13, C.dim); for (let j = 0; j < 3; j++) rect(g, 32 + j * 38, y + 56, 32, 6, 3.5, j < n ? C.teal : '#ffffff22')
      rect(g, 280, y + 17, 97, 40, 20, can ? C.teal : '#ffffff10'); text(g, cost === null ? 'Best' : zl(cost), 328, y + 38, 15, can ? '#04181b' : C.faint, { w: 700, a: 'center' }); if (can) this.hits.push({ id: p, label: `${name}, ${what}, ${cost} kroner`, x: 16, y, w: 373, h: 74, f: () => this.on.improve(p) })
    }); this.wide('ride', 788, 'Connect and ride', () => this.on.ride(), { ic: 'bluetooth', say: 'Connect and ride, without an order' })
  }
  /** ordered: now it has to come */
  bought() {
    const g = this.g, s = this.specs[this.got], t = this.t, pop = clamp(t / .28), z = 1 - (1 - pop) ** 3 + .16 * Math.sin(pop * Math.PI), line = clamp((t - .16) / .22); g.fillStyle = '#1fae5a'; g.fillRect(0, 0, W, H); this.clock('#fff'); if (t < 1) this.dirty = true
    g.save(); g.translate(W / 2, 372); g.scale(z, z); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 74, 0, 7); g.fill(); g.restore(); if (line > 0) { g.strokeStyle = '#1fae5a'; g.lineWidth = 15; g.lineCap = g.lineJoin = 'round'; const P = [[-32, 3], [-9, 26], [34, -23]], k = line * 2; g.beginPath(); g.moveTo(W / 2 + P[0][0], 372 + P[0][1]); const to = (a, b, u) => g.lineTo(W / 2 + a[0] + (b[0] - a[0]) * u, 372 + a[1] + (b[1] - a[1]) * u); to(P[0], P[1], Math.min(1, k)); if (k > 1) to(P[1], P[2], k - 1); g.stroke() }
    text(g, 'Ordered', W / 2, 510, 40, '#fff', { w: 700, a: 'center' }); text(g, s.name, W / 2, 556, 20, '#ffffffd8', { w: 500, a: 'center' })
  }
  /** what is only at home, asked for in the street */
  away() {
    const g = this.g, q = this.get(); this.bar('Not here'); rect(g, W / 2 - 62, 170, 124, 124, 62, C.tile); icon(g, 'home', W / 2, 232, 66, C.teal); text(g, 'That is at home', W / 2, 346, 28, C.text, { w: 700, a: 'center' }); text(g, 'The socket, your other wheels, the workshop', W / 2, 390, 17, C.dim, { a: 'center' }); text(g, 'and the door the parcels come to.', W / 2, 414, 17, C.dim, { a: 'center' })
    this.wide('ride', 480, 'Ride home', () => this.on.away(), { ic: 'home' }); this.wide('stay', 552, 'Stay out here', () => this.go('desk'), { color: C.tile, ink: C.text }); text(g, `${this.specs[q.courier.wheel]?.name}, battery ${Math.round(q.soc * 100)}%`, W / 2, 640, 14, C.dim, { a: 'center' })
  }
  /** one order: the way on the map */
  order() {
    const g = this.g, q = this.get(), o = this.o, f = FOOD[o.food], X = 16, Y = 112, Q = 373, M = this.on.plan(o, 7), P = ([x, z]) => [X + Q * (.5 + (x - M.x) / M.half / 2), Y + Q * (.5 + (z - M.z) / M.half / 2)]; if (M.job) this.dirty = true
    this.bar(f.name); g.save(); g.beginPath(); g.roundRect(X, Y, Q, Q, 14); g.clip(); g.fillStyle = C.tile; g.fillRect(X, Y, Q, Q); g.drawImage(M.g.canvas, X, Y, Q, Q); g.lineCap = g.lineJoin = 'round'
    for (const [wide, over] of [[8, '#000000b0'], [4.5, null]]) M.lines.forEach((l, n) => { g.strokeStyle = over || [C.orange, C.teal][n]; g.lineWidth = wide; g.beginPath(); l.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](...P(p))); g.stroke() })
    const pin = (p, ic, color) => { const [x, y] = P(p); g.fillStyle = '#000000a0'; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(x, y, 12.5, 0, 7); g.fill(); icon(g, ic, x, y, 16, C.bg) }; pin(M.lines[1].at(-1), 'home', C.teal); pin(M.lines[1][0], 'restaurant', C.orange)
    { const [x, y] = P(M.me); g.fillStyle = '#1e88e5'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.stroke() } g.restore()
    const row = (y, ic, color, a, b, c) => { rect(g, 16, y, 373, 62, 12, C.tile); icon(g, ic, 44, y + 31, 24, color); text(g, a, 70, y + 21, 13, C.dim); text(g, b, 70, y + 42, 18, C.text, { w: 700 }); text(g, c, 373, y + 32, 16, C.text, { w: 500, a: 'right' }) }; row(497, 'restaurant', C.orange, 'Pick up', o.from.name, q.far(o.pick)); row(567, 'home', C.teal, 'Hand over', o.to.name, q.far(o.trip))
    const t = `${Math.floor(o.secs / 60)}:${String(o.secs % 60).padStart(2, '0')}`; [['Time', t, C.text], ['Pay', o.fixed.toFixed(2) + ' kr', C.green], ['On your back', f.kg + ' kg', f.kg > 3 ? C.orange : C.text]].forEach(([a, b, c], i) => tile(g, 16 + i * 127, 637, 119, 62, a, b, c)); text(g, 'A tip on top if it is quick and in one piece', W / 2, 722, 13.5, C.dim, { a: 'center' }); this.btn('take', 16, 744, 373, 104, 'play_arrow', 'Take the order', () => this.on.take(o), { on: true })
  }
  /** on the way to another track: the rider fills the phone, and the page loads anew meanwhile: index.html keeps this picture on the screen and paints the shape of the track over it, so far as it has loaded (WAY) */
  stage() {
    const g = this.g, t = this.to, p = this.pic(t.face || FACE(t.id)), high = 640, shade = (y0, y1, c0, c1) => { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, C.bg + c0); f.addColorStop(1, C.bg + c1); g.fillStyle = f; g.fillRect(0, y0, W, y1 - y0) }
    if (p) { g.drawImage(p, 0, 0, W, high); shade(0, 110, 'b0', '00'); shade(470, high + 1, '00', 'ff'); this.clock(C.text) }
    text(g, t.name, W / 2, 676, 31, C.text, { w: 700, a: 'center' }); g.font = '400 16px ' + FONT; const L = ['']; for (const word of (t.where || '').split(' ')) { const l = L[L.length - 1], n = l ? l + ' ' + word : word; if (g.measureText(n).width > 316) L.push(word); else L[L.length - 1] = n } L.forEach((l, i) => text(g, l, W / 2, 716 + i * 23, 16, C.dim, { a: 'center' }))
  }
  /** a small picture, drawn as soon as it is here */
  pic(url) { const p = (this.pics ||= {})[url] ||= Object.assign(new Image(), { src: url, onload: () => { this.dirty = true } }); return p.complete && p.naturalWidth ? p : null }
  /** one track in a list: its picture, how long, your best and your place */
  course(t, y, h, ids, f) {
    const g = this.g, q = this.get(), m = MAPS[t.id], id = 't' + t.id, p = t.pic && this.pic(t.pic), best = t.id && t.best, a = y + h * .36, b = y + h * .68, hot = t.id && (this.over === id || this.press === id || this.focused === id || (!this.over && ids[this.focus % ids.length] === id)); rect(g, 16, y, 373, h, 12, t.id ? C.tile : C.off)
    g.save(); g.beginPath(); g.roundRect(23, y + 7, 96, h - 14, 8); g.clip(); g.fillStyle = C.bg; g.fillRect(23, y + 7, 96, h - 14); if (p) { const k = Math.max(96 / p.naturalWidth, (h - 14) / p.naturalHeight), w = 96 / k, l = (h - 14) / k; g.globalAlpha = t.id ? 1 : .45; g.drawImage(p, (p.naturalWidth - w) / 2, (p.naturalHeight - l) / 2, w, l, 23, y + 7, 96, h - 14) } g.restore(); if (!t.id) icon(g, 'lock', 71, y + h / 2, 28, p ? C.text : C.faint)
    text(g, t.name, 133, a, 19, t.id ? C.text : C.dim, { w: 700 }); text(g, m ? `${q.far(m.km * 1000)}, ${m.corners} corners` : t.id ? 'Every street, first try' : 'Every street of the town', 133, b, 14, t.id ? C.dim : C.faint)
    if (!t.id) text(g, 'Coming soon', 375, b, 13, C.orange, { w: 700, a: 'right' }); else if (!t.free) { text(g, best || 'Not yet', 375, a, best ? 19 : 14, best ? C.green : C.dim, { w: best ? 700 : 400, a: 'right' }); if (t.place) text(g, t.place, 375, b, 14, C.dim, { a: 'right' }) }
    if (hot) { g.strokeStyle = C.teal; g.lineWidth = 2; g.beginPath(); g.roundRect(17, y + 1, 371, h - 2, 11); g.stroke() } if (t.id) this.hits.push({ id, label: `${t.name}, ${best || 'no lap yet'}`, x: 16, y, w: 373, h, f })
  }
  /** what to play: the time trials at once, with your best on each, then practice, then the career, with a little more room between them */
  modes() {
    const g = this.g, q = this.get(), c = q.courier, open = q.career, T = q.tracks.filter(t => t.id && !t.free), h = Math.min(84, 340 / T.length), end = 146 + T.length * (h + 8); this.bar('Play'); if (open) this.pic(FACE(6)); this.modeIds = [...T.map(t => 't' + t.id), 'practice', ...open ? ['career'] : []]
    icon(g, 'emoji_events', 28, 126, 20, '#ffd24a'); text(g, 'Time Trial', 46, 127, 17, C.text, { w: 700 }); text(g, 'Your best lap', 385, 127, 13, C.dim, { a: 'right' }); T.forEach((t, i) => this.course(t, 146 + i * (h + 8), h, this.modeIds, () => { this.quick = true; this.on.race(t.id) }))
    const row = (id, y, ic, a, b, off) => { const hot = !off && (this.over === id || this.press === id || this.focused === id || (!this.over && this.modeIds[this.focus % this.modeIds.length] === id)); rect(g, 16, y, 373, 88, 12, off ? C.off : C.tile); if (hot) { g.strokeStyle = C.teal; g.lineWidth = 2; g.beginPath(); g.roundRect(17, y + 1, 371, 86, 11); g.stroke() } icon(g, ic, 71, y + 44, 40, off ? C.faint : id === 'career' ? C.orange : C.teal); text(g, a, 133, y + 32, 21, off ? C.dim : C.text, { w: 700 }); text(g, b, 133, y + 60, 14.5, off ? C.orange : C.dim, { w: off ? 700 : 400 }); if (!off) this.hits.push({ id, label: a, x: 16, y, w: 373, h: 88, f: () => this.on.mode(id) }) }
    row('practice', end + 18, 'map', 'Practice', 'No cars, no rival, nothing counts'); open ? row('career', end + 132, 'whatshot', 'Career', c.wheel ? `Day ${c.day}, ${zl(Math.floor(c.money))} in the bank` : 'Earn your wheel. Own the city.') : row('career', end + 132, 'lock', 'Career', 'Coming soon', true)
  }
  /** a career has begun: ride on, or back to the empty living room */
  career() {
    const c = this.get().courier; this.bar('Career'); this.pic(FACE(6)); this.modeIds = ['ride', 'new']; const sure = this.sale === 'new', n = c.own.length
    this.rows([['ride', 'play_arrow', 'Ride on', `${c.done} ${c.done === 1 ? 'job' : 'jobs'} done, ${n} ${n === 1 ? 'wheel' : 'wheels'}.`, `Day ${c.day}, ${c.money.toFixed(2)} kr in the bank.`], ['new', 'replay', sure ? 'Really start over?' : 'Start over', sure ? 'Your wheels and money will be gone.' : 'Back home, without a wheel.', sure ? 'Tap again to begin from nothing.' : 'From nothing, once more.']], {}, id => { if (id === 'new' && !sure) { this.sale = 'new'; this.dirty = true; return } this.on.career(id === 'new') })
  }
  /** big buttons: id, icon, title and two lines */
  rows(L, { off: shut, gold }, f) {
    const g = this.g; L.forEach(([id, ic, a, b, c], i) => {
      const y = 126 + i * 158, off = id === shut, hot = !off && (this.over === id || this.press === id || this.focused === id || (!this.over && this.modeIds[this.focus % this.modeIds.length] === id)); g.globalAlpha = 1; rect(g, 16, y, 373, 144, 14, off ? C.off : C.tile); if (hot) { g.strokeStyle = C.teal; g.lineWidth = 2; g.beginPath(); g.roundRect(17, y + 1, 371, 142, 13); g.stroke() }
      icon(g, ic, 62, y + 72, 44, off ? C.faint : id === gold ? '#ffd24a' : C.teal); text(g, a, 112, y + 42, 25, off ? C.dim : C.text, { w: 700 }); text(g, b, 112, y + 76, 15.5, off ? C.faint : C.text); text(g, c, 112, y + 102, off ? 14 : 14.5, off ? C.orange : C.dim, { w: off ? 700 : 400 }); if (!off) this.hits.push({ id, label: a, x: 16, y, w: 373, h: 144, f: () => f(id) })
    })
  }
  bar(title) { const g = this.g; icon(g, 'arrow_back', 28, 80, 24, C.text); text(g, title, 56, 81, 21, C.text); if (!this.sel) this.hits.push({ id: 'back', label: 'Back', x: 4, y: 56, w: 50, h: 48, f: () => this.back() }) }
  back() { if (this.screen === 'home') return this.go('desk'); if (this.screen === 'help') return this.go(this.asked || 'home'); if (this.screen === 'desk') return this.get().job ? 0 : this.go('home'); if (/^(orders|shop|garage|register|bank|search|exit|songs|walls|away)$/.test(this.screen)) return this.go('desk'); this.go(this.screen === 'order' ? 'orders' : this.screen === 'career' ? 'modes' : this.screen === 'scan' ? this.quick ? 'modes' : 'tracks' : this.screen === 'tracks' && !this.scores ? 'modes' : 'home') }
  scan() {
    const g = this.g, t = this.t, sel = this.sel, { y: top, h: high, row } = LIST, all = this.ids.map(k => [k, this.specs[k]]); this.bar('Connect to wheel')
    const a = t * 5; g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = C.teal; g.beginPath(); g.arc(40, 146, 17, a, a + 1.2 + Math.sin(t * 3) * .9 + 1.2); g.stroke(); text(g, sel ? `Connecting to ${short(this.specs[sel].name)}…` : 'Searching…', 74, 147, 17, C.text)
    text(g, 'Show all devices', 16, 200, 17, C.text); text(g, 'Turn on if your wheel does not appear.', 16, 222, 13, C.dim); g.lineWidth = 2; g.strokeStyle = C.faint; g.beginPath(); g.roundRect(338, 194, 50, 30, 15); g.stroke(); g.fillStyle = C.faint; g.beginPath(); g.arc(353, 209, 8, 0, 7); g.fill()
    g.save(); g.beginPath(); g.rect(0, top, W, high); g.clip()
    all.forEach(([id, s], i) => {
      const at = .35 + i * .15; if (t < at) return; const k = Math.min(1, (t - at) / .2), y = top + 4 + i * row - this.scroll + (1 - k) * 14, out = y > top + high - 30 || y < top - 45; if (!sel) this.hits.push({ id, label: 'Connect ' + s.name, x: 16, y: Math.max(y, top), w: 373, h: y < top ? y + 70 - top : 70, out, f: () => this.pick(id) }); if (y > top + high || y < top - row) return; const mph = this.get().units === 'mph'; g.globalAlpha = k; const hot = this.over === id || (!this.over && this.focus === i && !sel) || sel === id
      rect(g, 16, y, 373, 70, 12, C.tile, k * (sel && sel !== id ? .4 : 1)); if (hot) { g.strokeStyle = C.teal; g.lineWidth = 2; g.globalAlpha = k * .9; g.beginPath(); g.roundRect(17, y + 1, 371, 68, 11); g.stroke() } g.globalAlpha = 1
      const al = k * (sel && sel !== id ? .4 : 1); icon(g, 'bluetooth', 44, y + 35, 26, C.teal, al); text(g, s.name, 70, y + 25, 20, C.text, { alpha: al }); text(g, `${mph ? s.topMph + ' mph' : Math.round(s.topMph * 1.609) + ' km/h'} · ${s.mass} kg · ${s.torque} N·m`, 70, y + 50, 14, C.dim, { alpha: al })
      text(g, `${-41 - i * 4 - (Math.floor(t * 1.5 + i) % 3)} dBm`, 374, y + 25, 13, C.dim, { a: 'right', alpha: al })
    })
    // more above or below: the list fades out there, and a thin bar shows where you are
    const reach = all.length * row - high; if (reach > 0 && t > 1.6) { for (const [a, y0, y1] of [[this.scroll, top, top + 34], [reach - this.scroll, top + high, top + high - 60]]) if (a > 1) { const f = g.createLinearGradient(0, y0, 0, y1); f.addColorStop(0, C.bg); f.addColorStop(1, C.bg + '00'); g.fillStyle = f; g.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0)) } const h = high * high / (high + reach); rect(g, 397, top + (high - h) * this.scroll / reach, 3, h, 1.5, C.dim, .55) }
    g.restore()
  }
  help() {
    const g = this.g; this.bar('How to ride'); const { phone: ph, steer, foot } = this.get()
    const L = ph ? [['Roll', 'Touch and hold anywhere'], ['Punch', 'Slide up'], ['Brake', 'Slide down'], ['Carve', steer === 'tilt' ? 'Tilt the phone' : 'Slide sideways']] : [['Punch', 'Up or W'], ['Brake', 'Down, S or Space'], ['Carve', 'Left and Right'], ['Restart', 'R']]; L.push(['Foot down', foot + ', tap to change'])
    const M = [['Beeps', 'PWM over 85%. Ease off.'], ['Tiltback', 'Over 94%. The wheel pushes back.'], ['Cutout', '100%. No torque left. You fall.'], ['Wobble', 'Fast and straight builds it. Carve or brake.'], ['Bends', 'The white mark is the safe speed. Brake first.'], ['Cars', 'A close pass shakes the wheel.']]
    let y = 130; for (const [h, l] of [['Controls', L], ['Limits', M]]) { text(g, h, 16, y, 21, C.dim, { w: 700 }); y += 24; for (const [a, b] of l) { const f = a === 'Foot down'; rect(g, 16, y, 373, 50, 12, C.tile); if (f) { if (this.over === 'foot' || this.focused === 'foot') rect(g, 16, y, 373, 50, 12, '#fff', .08); this.hits.push({ id: 'foot', label: `Foot down when you stop: ${foot}. Change`, x: 16, y, w: 373, h: 50, f: () => this.on.foot() }) } text(g, a, 32, y + 26, 16, C.text, { w: 500 }); text(g, b, 374, y + 26, 13, f ? C.teal : C.dim, { a: 'right' }); y += 57 } y += 22 }
  }
}

/** the dial while riding, laid out like the EUC Planet watch face with PWM first (wear/.../SpeedGauge.kt): speed ring, PWM bar, battery. 236 units across */
const WHEEL = ['M4.5 14.5V10a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v4.5a7.5 7.5 0 0 1-15 0zM12 9.5a5 5 0 1 0 0 10a5 5 0 1 0 0-10z', 'M8.1 14.9a3.9 3.9 0 0 1 7.8 0zM6.5 14.5h11a1 1 0 0 1 0 2h-11a1 1 0 0 1 0-2zM8 7.4q4-2.4 8 0v.4a.6 .6 0 0 1-.6 .6h-6.8a.6 .6 0 0 1-.6-.6z']; let wheelP
export function drawHud(g, w, h, s) {
  const c = w / 2, A = Math.PI / 180, a0 = 140 * A, sw = 260 * A, r = 102, th = 12, tint = v => v > .9 ? C.red : v > .8 ? C.orange : C.green, col = tint(s.load), soc = s.soc <= .15 ? C.red : s.soc <= .30 ? C.orange : C.green, f = clamp(s.v / s.max), W = (t, f) => { g.font = f + ' ' + FONT; return g.measureText(t).width }
  g.clearRect(0, 0, w, h); g.fillStyle = SHEET; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill()
  g.lineCap = 'round'; g.lineWidth = th; g.strokeStyle = '#ffffff2b'; g.beginPath(); g.arc(c, c, r, a0, a0 + sw); g.stroke(); if (f > .004) { g.strokeStyle = col; g.beginPath(); g.arc(c, c, r, a0, a0 + sw * f); g.stroke() }
  if (s.safe) { const a = a0 + sw * clamp(s.safe / s.max); g.lineCap = 'butt'; g.lineWidth = 4; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(c + Math.cos(a) * (r - th * .8), c + Math.sin(a) * (r - th * .8)); g.lineTo(c + Math.cos(a) * (r + th * .8), c + Math.sin(a) * (r + th * .8)); g.stroke() } // the next bend's speed
  const n = String(Math.round(s.v)); text(g, n, c, 87, n.length > 2 ? 62 : 74, col, { w: 700, a: 'center' }); text(g, s.units, c, 124, 19, '#fff', { w: 500, a: 'center' })
  icon(g, 'map', c, 221, 17, '#fff', .62)                                                                                   // a tap turns the dial into the map
  const p = String(Math.round(clamp(s.load, 0, 1) * 100)), pw = W(p, '700 25px'), px = c - (76 + 8 + pw) / 2; rect(g, px, 145, 76, 10, 5, '#ffffff2b'); if (s.load > .02) rect(g, px, 145, Math.max(10, 76 * clamp(s.load)), 10, 5, col); text(g, p, px + 84, 151, 25, col, { w: 700 })
  const b = String(Math.round(s.soc * 100)), bw = W(b, '700 23px'), bx = c - (22 + 6 + bw) / 2; wheelP ||= WHEEL.map(d => new Path2D(d)); g.save(); g.translate(bx, 179); g.scale(22 / 24, 22 / 24); g.fillStyle = '#e0e0e0'; wheelP.forEach((q, i) => g.fill(q, i ? 'nonzero' : 'evenodd')); g.restore(); text(g, b, bx + 28, 191.5, 23, soc, { w: 700 })
}

/** lamps like on a car's dashboard: a hint of grey, lit when it matters */
const LAMPS = {
  tilt(g) { g.beginPath(); g.arc(12, 15.5, 5, 0, 7); g.stroke(); g.beginPath(); g.moveTo(2, 18); g.lineTo(22, 11); g.moveTo(17.5, 3); g.lineTo(21.5, 6.5); g.lineTo(17, 8.5); g.moveTo(21, 6.4); g.quadraticCurveTo(13, 3, 6, 7.5); g.stroke() },     // the pedals come up
  wobble(g) { for (const x of [5, 19]) { g.beginPath(); g.moveTo(x, 4); g.bezierCurveTo(x - 4.5, 8, x + 4.5, 10, x, 14); g.bezierCurveTo(x - 3, 17, x + 1, 19, x, 21); g.stroke() } g.beginPath(); g.ellipse(12, 12.5, 3, 7, 0, 0, 7); g.stroke() },
  slip(g) { g.beginPath(); g.roundRect(8.5, 2, 7, 9.5, 3); g.stroke(); for (const x of [6, 14]) { g.beginPath(); g.moveTo(x + 2, 14); g.bezierCurveTo(x - 2.5, 16, x + 6, 19, x, 22); g.stroke() } }
}
/** the strip at the top: next bend with its safe speed, time, rival, three lamps. The lap runs along its lower edge */
export function drawTop(g, w, h, s) {
  g.clearRect(0, 0, w, h); const mid = w > 560 ? w / 2 - 82 : 104, t0 = s.turn, b = s.bend || (t0 ? { dir: Math.sign(t0.a), a: Math.abs(t0.a), far: t0.d } : null), col = !b ? C.dim : b.a ? C.teal : b.over > 1.18 ? C.red : b.over > 1.02 ? C.orange : '#fff'
  g.save(); g.translate(24, 25); g.scale((b ? b.dir : 1) * .46, .46); g.globalAlpha = b ? 1 : .4; g.strokeStyle = col; g.lineWidth = 6.5; g.lineCap = g.lineJoin = 'round'; const k = b ? clamp((60 - b.kmh) / 45) : 0, a = b ? b.a ? Math.min(Math.PI, Math.max(.7, b.a)) : .5 + k : 0, r = b?.a > 2.4 ? 13 : 22, x0 = b ? -9 : 0; g.beginPath(); g.moveTo(x0, 22); g.lineTo(x0, b ? 6 : -14); let ex = x0, ey = -14
  if (b) { const cx = x0 + r; ex = cx - Math.cos(a) * r; ey = 6 - Math.sin(a) * r; g.arc(cx, 6, r, Math.PI, Math.PI + a) } g.stroke(); g.translate(ex, ey); g.rotate(a); g.beginPath(); g.moveTo(-9, 1); g.lineTo(0, -8); g.lineTo(9, 1); g.stroke(); g.restore()
  if (b?.a) { const f = Math.round(b.far / 10) * 10; if (f > 20) text(g, f > 999 ? (f / 1000).toFixed(1) + 'k' : String(f), 42, 26, 15, col, { w: 700 }) } else if (b) text(g, String(b.v), 41, 26, 21, col, { w: 700 })
  const m = Math.floor(s.t / 60), t = `${m}:${String(Math.floor(s.t % 60)).padStart(2, '0')}`, n = Math.abs(s.gap | 0), cell = (x, l, v, c1, c2) => { text(g, l, x, 13.5, 10.5, c2 || '#c4c4c4', { w: 500 }); text(g, v, x, 32.5, 21, c1, { w: 700 }) }
  const late = s.split, own = s.note ? [s.note.text, s.note.color] : late === null ? ['TIME'] : [`BEST ${late > 0 ? '+' : '−'}${Math.abs(late).toFixed(1)}`, late > 0 ? C.orange : C.green]
  if (s.job) { const j = s.job, l = Math.abs(j.left), late = j.left < 0, far = Math.max(0, Math.round(Math.abs(j.d) / 5) * 5); if (j.home) cell(mid, s.note ? s.note.text : 'HOMEWARD', `${m}:${String(Math.floor(s.t % 60)).padStart(2, '0')}`, '#fff', s.note?.color); else cell(mid, s.note ? s.note.text : late ? 'LATE' : 'TIME LEFT', `${late ? '+' : ''}${Math.floor(l / 60)}:${String(Math.floor(l % 60)).padStart(2, '0')}`, late ? C.orange : '#fff', s.note?.color); cell(mid + 92, j.name.toUpperCase().slice(0, 15), far > 999 ? s.du === 'm' ? (far / 1000).toFixed(1) + ' km' : (far / 1760).toFixed(1) + ' mi' : far + ' ' + s.du, C.teal) } else cell(mid, own[0], t, '#fff', own[1]); if (s.job); else if (s.alone) { let l = String(s.left); g.font = '700 21px ' + FONT; const room = Math.max(80, w - mid - 92 - 112); while (l.length > 4 && g.measureText(l).width > room) l = l.replace(/.…?$/, '') + '…'; cell(mid + 92, 'PRACTICE', l, C.teal) } else cell(mid + 92, s.rival + (s.gap > 0 ? ' AHEAD' : ' BEHIND'), n > 999 ? (n / 1000).toFixed(1) + ' k' : n + ' ' + s.du, s.gap > 0 ? C.orange : C.green)
  let x = w - 100; for (const id of ['tilt', 'wobble', 'slip']) { const on = s.lamps[id]; g.save(); g.translate(x, 12); g.scale(1.05, 1.05); g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = on ? on > 1 ? C.red : C.orange : '#fff'; g.globalAlpha = on ? .72 + .28 * Math.cos(s.now * 14) : .22; LAMPS[id](g); g.restore(); x += 31 }
  g.fillStyle = '#ffffff26'; g.fillRect(0, h - 3, w, 3); g.fillStyle = C.teal; g.fillRect(0, h - 3, w * clamp(s.job ? s.job.me : s.me), 3); if (s.alone) return; g.fillStyle = C.orange; g.fillRect(clamp(w * clamp(s.foe), 2, w - 2) - 2, h - 7, 4, 7)   // the lap along the lower edge; the orange mark is Gio
}
/** speed and PWM of the last seconds, like the app's trip chart */
export function drawTrip(g, w, h, a, top, end) {
  g.clearRect(0, 0, w, h); rect(g, 0, 0, w, h, 12, C.tile); if (a.length < 2) return; const x = i => 12 + (w - 24) * i / (a.length - 1), y = v => h - 12 - clamp(v) * (h - 44)
  g.strokeStyle = C.red; g.globalAlpha = .5; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(12, y(1)); g.lineTo(w - 12, y(1)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1
  for (const [k, col, m] of [[0, C.teal, top], [1, C.orange, 1]]) { g.beginPath(); a.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](x(i), y(v[k] / m))); g.strokeStyle = col; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); g.lineTo(x(a.length - 1), h - 12); g.lineTo(12, h - 12); g.globalAlpha = .12; g.fillStyle = col; g.fill(); g.globalAlpha = 1 }
  text(g, 'SPEED', 12, 15, 11, C.teal, { w: 500 }); text(g, 'PWM', 62, 15, 11, C.orange, { w: 500 }); text(g, '100%', w - 12, 15, 11, C.red, { w: 500, a: 'right' }); if (end) { const l = a[a.length - 1]; for (const [v, col] of [[l[0] / top, C.teal], [l[1], end]]) { g.fillStyle = col; g.beginPath(); g.arc(w - 12, y(v), 4.5, 0, 7); g.fill() } }
}
