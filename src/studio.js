// The film studio: the last seconds once more, with a camera of your own. Out of the small menu while riding, or off the card after a fall.
// Turn the camera with a finger, move it with two. A place of the camera at a time is a diamond on the line; from one to the next it glides, or cuts. Out comes a photo or an mp4.
import { clamp, lerp } from './util.js'
import { LENSES, MODES, along, half, lens, spot, turnInto } from './shotpath.js'
import { mp4 } from './mp4.js'
import { ICON } from './icons.js'
import { SONGS } from './songs.js'

const SHAPES = [['crop_portrait', 9 / 16, 'Tall'], ['crop_16_9', 16 / 9, 'Wide'], ['crop_cinema', 2.39, 'Cinema'], ['crop_square', 1, 'Square']], RATES = [1, .5, .25], FPS = 30, UNDER = .7 /* the song, while the ride is heard too */, LONG = 1920, EPS = .045, PAD = 16
const SPEED = { 1: '1×', .5: '½×', .25: '¼×' }
const WAYS = { ride: ['directions_run', 'Rides along'], still: ['push_pin', 'Stands still'], watch: ['visibility', 'Turns along'] }
const svg = (n, s = 24) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path fill="currentColor" d="${ICON[n]}"/></svg>`
const bt = (id, icon, name) => `<button data-do="${id}" aria-label="${name}" title="${name}">${svg(icon)}</button>`
/** the songs made for this game: they may go into anybody's film */
const TUNES = SONGS.filter(s => /^(battery10|pierogi|nordlys|extracheese|tiltback|sidewalk|lastorder|polarnight|headwind|eightmin|homelights)$/.test(s.id))

export class Studio {
  /** g: what the game lends. canvas, tape, name, enter(), leave(), scene(t, dt, rate, jump), draw(dt, jump), put({pos, dir, mm, dist}, aspect), fit(w, h, film), floor(x, z), hidden(a, b), base */
  constructor(g) {
    this.g = g; this.on = false; this.old = []; const o = this.o = document.createElement('section'); o.id = 'studio'; o.hidden = true; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Film studio')
    o.innerHTML = `<div class="view" tabindex="-1"></div><div class="top">${bt('close', 'close', 'Close')}<span></span>${bt('photo', 'photo_camera', 'Photo')}${bt('film', 'movie', 'Film')}</div><div class="side">${bt('direct', 'auto_awesome', 'Make a film')}${bt('shapes', 'crop_portrait', 'Shape')}<button data-do="tune" aria-label="Sound" title="Sound">${svg('music_note')}</button><button data-do="way" aria-label="Camera" title="Camera">${svg('directions_run')}</button><button data-do="lens" aria-label="Lens" title="Lens"><b></b></button></div><canvas class="line" tabindex="0" role="slider" aria-label="Time"></canvas><div class="foot">${bt('play', 'play_arrow', 'Play')}${bt('undo', 'undo', 'Undo')}${bt('drop', 'delete', 'Remove')}${bt('cut', 'content_cut', 'Cut')}<button data-do="pace" aria-label="Speed" title="Speed"><b></b></button>${bt('add', 'add', 'Add')}</div><div class="pick" hidden></div><div class="done" hidden></div>`
    document.body.append(o); this.view = o.querySelector('.view'); this.line = o.querySelector('.line'); this.foot = o.querySelector('.foot'); this.out = o.querySelector('.done'); this.pick = o.querySelector('.pick'); this.pick.onclick = e => e.target === this.pick && this.shut(); this.b = Object.fromEntries([...o.querySelectorAll('[data-do]')].map(e => [e.dataset.do, e]))
    for (const [k, e] of Object.entries(this.b)) e.onclick = () => this.busy ? k === 'film' && (this.stop = true) : this[k](); this.hold(this.b.drop, () => this.clear())
    this.fingers(); this.scrub(); addEventListener('keydown', e => this.key(e), true); addEventListener('keyup', e => { if (this.on && e.key === ' ' && this.out.hidden) e.preventDefault() }, true); addEventListener('resize', () => this.on && !this.busy && this.fit())
  }
  /** something else when a button is held down for a moment; a ring fills up meanwhile */
  hold(b, f) { let late = 0, did = false; const go = b.onclick, end = () => { clearTimeout(late); b.classList.remove('held') }; b.onpointerdown = () => { did = false; if (this.busy || b.disabled) return; b.classList.add('held'); late = setTimeout(() => { end(); did = true; navigator.vibrate?.(25); f() }, 600) }; b.onpointerup = b.onpointerleave = b.onpointercancel = end; b.oncontextmenu = e => e.preventDefault(); b.onclick = e => { if (did) did = false; else go(e) } }
  // ---- the small menus: everything a button can be, beside it
  menu(id, rows) {
    const box = document.createElement('div'); box.className = 'box ' + id; box.setAttribute('role', 'menu'); box.setAttribute('aria-label', this.b[id].title); this.from = this.b[id]
    const live = typeof rows === 'function', list = live ? rows() : rows; for (const [n, r] of list.entries()) { const b = document.createElement('button'); b.setAttribute('role', r.tick ? 'menuitemcheckbox' : 'menuitemradio'); if (r.tick) b.className = 'tick'; b.setAttribute('aria-checked', !!r.on); b.innerHTML = (r.pic || '') + '<span></span>'; b.lastChild.textContent = r.name; if (r.by) { const s = document.createElement('small'); s.textContent = r.by; b.lastChild.append(s) } b.onclick = () => { if (!live) { r.f(); return this.shut() } rows()[n].f(); this.again9() }; box.append(b) }
    /* a list one plays with stays as it is: only what has changed is painted */ this.again9 = () => live && rows().forEach((r, n) => { const b = box.children[n], i = b.firstChild; b.setAttribute('aria-checked', !!r.on); if (b.pic9 !== r.pic) { if (b.pic9) i.outerHTML = r.pic; b.pic9 = r.pic } }); this.again9()
    this.pick.replaceChildren(box); this.pick.hidden = false; const a = this.from.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, W = innerWidth, H = innerHeight, p = this.from.parentElement, side = p.className === 'side' && p.offsetHeight > p.offsetWidth
    const x = side ? a.left - w - 10 : clamp(a.left + a.width / 2 - w / 2, 10, W - w - 10), y = clamp(side ? a.top + a.height / 2 - h / 2 : a.top - h - 10, 10, H - h - 10); box.style.left = x + 'px'; box.style.top = y + 'px'; const on = (live ? null : box.querySelector('[aria-checked=true]')) || box.firstChild; on.scrollIntoView({ block: 'nearest' }); on.focus({ preventScroll: true })
  }
  shut() { if (this.pick.hidden) return; this.pick.hidden = true; this.pick.replaceChildren(); this.from?.focus({ preventScroll: true }); const q = this.trial; this.trial = null; if (q && this.playing) { this.play(false); this.loose = q.loose; this.go(q.t); this.paint() } }
  // ---- in and out
  open() {
    if (this.on || this.g.tape.count < 20) return; const { tape } = this.g; this.g.enter(); this.on = true; this.o.hidden = false; document.body.classList.add('studio'); this.first = tape.first; this.last = tape.to; this.down = tape.down
    const same = this.sign === (this.sign = tape.first.toFixed(3) + '/' + tape.to.toFixed(3) + '/' + tape.hits.length); if (!same) { this.keys = []; this.old = []; this.cam = null; this.a = this.down ? Math.max(this.first, -6) : Math.max(this.first, this.last - 10); this.b2 = this.down ? Math.min(this.last, 4) : this.last; this.t = this.down ? Math.max(this.a, -2.5) : lerp(this.a, this.b2, .6); this.base = 1; this.shot = 0; this.see(this.first, this.last) }
    this.fx ??= this.env ??= !this.g.mute(); this.form ??= innerWidth >= innerHeight ? 1 : 0; this.playing = false; this.loose = false; this.sel = null; for (const e of Object.values(this.b)) e.classList.remove('told'); this.memo = new Map(); this.cam ||= { mode: 'ride', at: [0, 0, 0], yaw: .62, pitch: -.16, dist: 5.2, mm: 35 }; this.cut9 = 2; this.fit(); this.paint(); this.view.focus({ preventScroll: true })
  }
  close() { if (!this.on) return; if (this.busy) { this.stop = true; return } if (!this.out.hidden) return this.back(); if (!this.pick.hidden) return this.shut(); this.hush(); this.ac?.close(); this.ac = null; this.on = false; this.playing = false; this.o.hidden = true; document.body.classList.remove('studio'); this.g.leave() }
  fit() { const a = SHAPES[this.form][1], h0 = innerHeight, w0 = innerWidth, w = Math.min(w0, h0 * a), h = w / a; this.aspect = a; this.box = [w, h]; this.g.fit(w, h); const tall = h0 - h; document.documentElement.style.setProperty('--lift', innerWidth < innerHeight && tall > 120 ? Math.round(-Math.min(tall / 2 - 64, tall * .22)) + 'px' : '0px'); this.o.classList.toggle('low', innerWidth < innerHeight && h0 / 2 + Math.round(-Math.min(tall / 2 - 64, tall * .22)) + h / 2 < h0 - 235); this.stale = 2 }
  // ---- who the camera thinks of: his middle and where he is heading, both evened out over the moments before and after
  who(t) {
    const at = t * 60, k = Math.floor(at), f = at - k, A = this.spot9(k); if (f < 1e-6) return A; const B = this.spot9(k + 1), d = Math.atan2(Math.sin(B.h - A.h), Math.cos(B.h - A.h)); return { c: A.c.map((v, i) => lerp(v, B.c[i], f)), h: A.h + d * f, low: lerp(A.low, B.low, f) }    /* rounded to the nearest one, the picture trembled in slow motion */
  }
  spot9(k) {
    let m = this.memo.get(k); if (m) return m; const t = k / 60, { tape } = this.g, c = [0, 0, 0], gap = clamp(Math.min(t - this.first, this.last - t) / 4, 1e-4, .07) /* or the camera lags behind him in the last moments */; let n = 0, s = 0, q = 0
    for (let i = -4; i <= 4; i++) { const u = clamp(t + i * gap, this.first, this.last), w = 5 - Math.abs(i), [j, f] = tape.find(u), [a, x] = tape.hub(j), [b, y] = tape.hub(Math.min(j + 1, tape.count - 1)); for (let l = 0; l < 3; l++) c[l] += w * lerp(a[x + l], b[y + l], f); n += w; const h = this.g.turn(Math.min(u + i * .05, this.down ? -.04 : this.last)); s += w * Math.sin(h); q += w * Math.cos(h) }
    const p = c.map(v => v / n); m = { c: p, h: Math.atan2(s, q), low: this.down ? clamp((p[1] - this.g.floor(p[0], p[2])) / .9, .12, 1) : 1 }; if (this.memo.size > 6000) this.memo.clear(); this.memo.set(k, m); return m
  }
  // ---- the way of the camera
  get sorted() { return this.keys.sort((a, b) => a.t - b.t) }
  get here() { return this.keys.find(k => Math.abs(k.t - this.t) < EPS) }
  /** the seven numbers of the camera now */
  now(t = this.t) { const w = this.who(t); if (!this.keys.length || this.loose) return { v: spot(this.cam, w), piece: -1 }; return along(this.sorted, t, w, u => this.who(u)) }
  rate(t = this.t) { let r = this.base; for (const k of this.sorted) if (k.t <= t + 1e-4) r = k.rate ?? r; return r }
  /** how long the film is when it is played */
  long() { let s = 0; const l = [this.a, ...this.sorted.map(k => k.t).filter(t => t > this.a && t < this.b2), this.b2]; for (let i = 1; i < l.length; i++) s += (l[i] - l[i - 1]) / this.rate((l[i] + l[i - 1]) / 2); return s }
  /** a change by hand: of the diamond you stand on, or of the free camera */
  change(f) {
    const w = this.who(this.t), v = this.now().v, k = this.sel || this.here; f(v); v[4] = clamp(v[4], -1.5, 1.1); v[5] = clamp(v[5], Math.log(.7), Math.log(90)); v[6] = clamp(v[6], Math.log(LENSES[0]), Math.log(LENSES.at(-1)))
    if (k) { const q = turnInto(k.mode, v, w, k.t); delete k.from; Object.assign(k, q) } else { const mode = this.cam?.mode && (this.loose || !this.keys.length) ? this.cam.mode : this.at()?.mode || 'ride'; this.cam = turnInto(mode, v, w, this.t); this.loose = true } this.stale = 2; this.tell()
  }
  /** the diamond before this moment */
  at() { let b = null; for (const k of this.sorted) if (k.t <= this.t + EPS) b = k; return b || this.keys[0] }
  save() { this.old.push(JSON.stringify([this.keys, this.a, this.b2, this.base, this.cam, this.loose, this.t])); if (this.old.length > 60) this.old.shift() }
  undo() { const s = this.old.pop(); if (!s) return; let t; [this.keys, this.a, this.b2, this.base, this.cam, this.loose, t] = JSON.parse(s); if (this.loose && this.keys.length) this.t = t; this.jump = true; this.sel = null; this.paint() }
  add() { if (this.here) return; this.save(); const k = { ...turnInto(this.loose || !this.keys.length ? this.cam.mode : this.at().mode, this.now().v, this.who(this.t), this.t) }; this.keys.push(k); this.sel = k; this.loose = false; this.paint() }
  drop() { const k = this.sel || this.here; if (!k) return; this.save(); this.cam = turnInto(k.mode, spot(k, this.who(k.t)), this.who(k.t), k.t); this.keys = this.keys.filter(q => q !== k); this.sel = null; this.loose = !this.keys.length; this.paint() }
  /** every diamond at once. Undo brings them back */
  clear() { if (!this.keys.length) return; this.save(); this.cam = turnInto(this.now().v ? this.at()?.mode || 'ride' : 'ride', this.now().v, this.who(this.t), this.t); this.keys = []; this.sel = null; this.loose = true; this.name('drop', 'All removed'); this.paint() }
  cut() { const k = this.sel || this.here; if (!k || k === this.sorted[0]) return; this.save(); k.cut = !k.cut; this.name('cut', k.cut ? 'Cut' : 'Glide'); this.paint() }
  /** how fast it runs from this diamond to the next; without one, the whole film */
  pace() { const r = this.rateOf(); this.menu('pace', RATES.map(v => ({ name: SPEED[v], on: v === r, f: () => this.run(v) }))) }
  run(r) { const k = this.sel || this.here; this.save(); if (k) { const l = this.sorted, n = l[l.indexOf(k) + 1], was = this.rate(k.t); if (n && n.rate === undefined) n.rate = was; k.rate = r } else { this.base = r; for (const q of this.keys) delete q.rate } this.paint() }
  rateOf() { const k = this.sel || this.here; return k ? k.rate ?? this.rate(k.t) : this.rate() }
  mode() { const k = this.sel || this.here; return k?.mode || (this.loose || !this.keys.length ? this.cam.mode : this.at().mode) }
  way() { const m = this.mode(); this.menu('way', MODES.map(k => ({ name: WAYS[k][1], pic: svg(WAYS[k][0]), on: k === m, f: () => k !== m && this.turn9(k) }))) }
  turn9(to) { const v = this.now().v, k = this.sel || this.here; this.save(); const w9 = this.who(k ? k.t : this.t), L9 = lens(v), o9 = [0, 1, 2].map(i => w9.c[i] - L9.pos[i]), l9 = Math.hypot(...o9), lost = (o9[0] * L9.dir[0] + o9[1] * L9.dir[1] + o9[2] * L9.dir[2]) / l9 < Math.cos(Math.atan(.9 * 12 / L9.mm)); if (to === 'watch' && lost) v.splice(0, 6, ...w9.c, Math.atan2(o9[0], -o9[2]), Math.asin(clamp(o9[1] / l9, -1, 1)), Math.log(l9)); if (to === 'ride' && (lost || l9 > 16)) v.splice(0, 7, ...spot({ mode: 'ride', at: [0, 0, 0], yaw: .62, pitch: -.16, dist: 6, mm: 35 }, this.who(k ? k.t : this.t))) /* to ride along means near him */; if (k) { const q = turnInto(to, v, this.who(k.t), k.t); delete k.from; Object.assign(k, q) } else { this.cam = turnInto(to, v, this.who(this.t), this.t); this.loose = true } this.paint() }
  lens() { const mm = Math.exp(this.now().v[6]), near = LENSES.reduce((a, b) => Math.abs(Math.log(b / mm)) < Math.abs(Math.log(a / mm)) ? b : a); this.menu('lens', LENSES.map(l => ({ name: l + ' mm', on: l === near, f: () => { this.save(); this.change(v => { v[6] = Math.log(l) }); this.paint() } }))) }
  shapes() { this.menu('shapes', SHAPES.map((s, i) => ({ name: s[2], pic: svg(s[0]), on: i === this.form, f: () => this.shape(i) }))) }
  shape(i) { const was = half(1, this.aspect); this.form = i; const r = half(1, SHAPES[this.form][1]) / was; for (const k of this.cam ? [...this.keys, this.cam] : this.keys) k.mm = clamp(k.mm * r, 10, 200); this.fit(); this.paint() }
  /** the film runs with the song one taps, again and again until the menu is closed */
  tune() {
    const t0 = { t: this.t, loose: this.loose }, has = !!this.g.tape.noise, tick = (name, icon, on, f) => ({ tick: true, name, pic: '<i>' + svg(icon, 20) + '</i>', on, f })
    this.menu('tune', () => [...has ? [tick('Effects', 'volume_up', this.fx, () => { this.fx = !this.fx; this.level() }), tick('Surroundings', 'air', this.env, () => { this.env = !this.env; this.level() })] : [], tick('Music', 'music_note', this.song >= 0, () => { const on = this.song >= 0; if (on) this.last9 = this.song; this.song = on ? -1 : this.last9 ?? 0; this.el?.pause(); this.el = null; if (this.playing && !on) this.music(); this.paint() }), ...TUNES.map((s, i) => { const on = this.song === i, runs = on && this.playing; return { name: s.name, by: s.by, on, pic: `<i style="background:linear-gradient(135deg,${s.c[0]},${s.c[1]})">${svg(runs ? 'pause' : 'play_arrow', 20)}</i>`, f: () => { this.song = i; if (runs) return this.play(false); this.trial ||= t0; this.playing = false; this.t = this.a; this.jump = true; this.play(true) } } })])
  }
  level() { if (this.el) this.el.volume = this.ride9 ? UNDER : 1 }
  music() { const s = TUNES[this.song]; if (!s) return; this.el = new Audio(this.g.base + 'assets/songs/' + s.id + '.mp3'); this.el.currentTime = this.filmed || 0; this.level(); this.el.play().catch(() => {}) }
  hush() { this.el?.pause(); this.el = null; this.ear?.end(); this.ear = null; this.ac?.suspend() }
  /** the ride itself is heard: what he does (fx), or what is round him (env) */
  get ride9() { return (this.fx || this.env) && !!this.g.tape.noise }
  /** is there anything to hear in the film? */
  get aloud() { return this.song >= 0 || this.ride9 }
  /** what one heard on the ride, from a to b of the tape */
  hear(ear, a, b, rate) { const { tape } = this.g, slow = this.fx && rate < .6 && tape.down && b > 0 && !(this.song >= 0); if (slow !== !!ear.drone) ear.film(slow); tape.play(b, ear, rate, this.fx, this.env); for (const e of tape.loud(a, b)) if (e.k === 'pass' ? this.env : this.fx) ear[e.k](...e.a) }
  listen() { if (!this.g.tape.noise) return; try { this.ac ||= new (window.AudioContext || window.webkitAudioContext)(); this.ac.resume(); this.ear = this.g.twin(this.ac) } catch { this.ear = null } }
  play(v = !this.playing) { this.sel = null; if (v && (this.t >= this.b2 - .02 || this.t < this.a)) { this.t = this.a; this.jump = true } if (v) this.loose = this.loose && !this.keys.length; this.playing = v; this.hush(); if (v) { this.filmed = this.gone(this.t); this.music(); this.listen() } this.paint() }
  /** how much of the film has been played at t */
  gone(t) { const b = this.b2; this.b2 = clamp(t, this.a, b); const s = this.long(); this.b2 = b; return s }
  // ---- a film without work: shots that fit what happens, another choice each time
  direct() {
    this.save(); this.seen9 = null; let sun9 = 0; const n = this.shot++, a = this.a, b = this.b2, keys = [], PI = Math.PI, A = this.aspect, w = t => this.who(t), ride = (t, yaw, pitch, dist, mm, at = [0, 0, 0], more) => ({ t, mode: 'ride', yaw, pitch, dist, mm, at, ...more }), sun = this.g.sun?.()
    /** how far away he fills this part of the height, standing; or lying, of the width */
    const up = (f, mm) => .95 / (f * half(mm, A)), flat = (f, mm) => .9 / (f * half(mm, A) * A)
    /** somebody at the side of the road: he comes, fills the picture, and is gone */
    const pass = (p, q, s, out, high, late = .62) => { const o = w(lerp(p, q, late)), x = o.c[0] + Math.cos(o.h) * s * out, z = o.c[2] + Math.sin(o.h) * s * out, y = this.g.floor(x, z) + high, K = half(1, A); return [0, .3, .48, late, 1].map(u => { const t = lerp(p, q, u), c = w(t).c, d = Math.hypot(c[0] - x, c[1] - y, c[2] - z), f = clamp(1.5 / d, .26, .8); return { t, mode: 'watch', at: [0, 0, 0], from: [x, y, z], mm: clamp(K * d * f / .95, 20, 135), yaw: 0, pitch: 0, dist: d } }) }
    /* yaw 0 looks the way he goes, PI looks him in the face. r turns the whole shot a little, to get the light or a free view */
    const SHOT = {
      pass: (p, q, s) => pass(p, q, s, 2.1, .5), far: (p, q, s) => pass(p, q, s, 4.5, 1.0, .7),
      chase: (p, q, s, r) => [ride(p, s * .42 + r, .02, up(.50, 30), 30, [0, -.1, 0]), ride(q, s * .12 + r, .03, up(.64, 30), 30, [0, -.05, 0])],
      front: (p, q, s, r) => [ride(p, PI - s * .55 + r, .07, up(.52, 50), 50), ride(q, PI - s * .2 + r, .05, up(.68, 50), 50)],
      side: (p, q, s, r) => [ride(p, s * 1.75 + r, .03, up(.56, 85), 85, [0, 0, .5]), ride(q, s * 1.35 + r, .03, up(.68, 85), 85, [0, 0, .5])],
      wheel: (p, q, s, r) => [ride(p, s * (n % 2 ? .5 : 1.2) + r, .02, up(1.9, 35), 35, [0, -.62, 0]), ride(q, s * (n % 2 ? .8 : 1.6) + r, .02, up(1.8, 35), 35, [0, -.6, 0])],
      reveal: (p, q, s, r) => [ride(p, s * 1.0 + r, .02, up(1.9, 35), 35, [0, -.62, 0]), ride(lerp(p, q, .35), s * 1.25 + r, .02, up(1.7, 35), 35, [0, -.55, 0]), ride(q, s * 1.8 + r, .03, up(.66, 35), 35)],
      face: (p, q, s, r) => [ride(p, PI - s * .8 + r, -.02, up(1.35, 85), 85, [0, .55, 0]), ride(q, PI - s * .45 + r, -.02, up(1.6, 85), 85, [0, .58, 0])],
      crane: (p, q, s, r) => [ride(p, s * .35 + r, -.12, up(.55, 28), 28), ride(q, s * .1 + r, -.42, up(.30, 28), 28, [0, 0, .6])],
      last: (p, q, s, r) => [ride(p, PI - s * .9 + r, .10, up(.50, 40), 40), ride(q, PI - s * .5 + r, .08, up(.78, 40), 40)],
      // the fall: it comes, it happens, he slides, he lies there
      tip: (p, q, s, r) => [ride(p, PI - s * .75 + r, .12, up(.55, 50), 50), ride(q, PI - s * .95 + r, .10, up(.66, 50), 50)],
      hit: (p, q, s, r) => [ride(p, s * 1.75 + r, .03, up(.60, 50), 50, [0, -.1, 0]), ride(q, s * 1.45 + r, -.02, up(.66, 50), 50, [0, -.1, 0])],
      slide: (p, q, s, r) => [ride(p, PI - s * .35 + r, -.13, flat(.50, 40), 40, [0, .1, 0]), ride(q, PI - s * .75 + r, -.19, flat(.62, 40), 40, [0, .1, 0])],
      rest: (p, q, s, r) => [ride(p, s * 1.0 + r, -.24, flat(.50, 40), 40, [0, .15, 0]), ride(q, s * 1.5 + r, -.20, flat(.72, 40), 40, [0, .15, 0])],
      over: (p, q, s, r) => [ride(p, s * .7 + r, -.26, flat(.55, 35), 35, [0, .15, 0]), ride(q, s * 1.15 + r, -.36, flat(.40, 35), 35, [0, .15, 0])]
    }
    /** every shot is tried from both sides and turned a little: he must be seen, big enough, and best against the light */
    const put = (names, p, q, rate = 1, more) => {
      let best = null, least = 1e9, side9 = 0, lit9 = 0; names.forEach((name, j) => { for (const s of (n + keys.length) % 2 ? [1, -1] : [-1, 1]) for (const r of /pass|far/.test(name) ? [0] : p > .3 && this.down ? [0, .4, -.4, .9, -.9, 1.5, 2.2] /* where he lies a tree or a log may be on any side */ : [0, .4, -.4]) {
        const c = SHOT[name](p, q, s, r); let bad = j * .5 + Math.abs(r) * .2, lit = 0; if (bad - .8 > least) continue; const low = p > -.2 && this.down
        for (let i = 0; i <= 9; i++) { const t = lerp(p, q, i / 9), h = w(t), L = lens(along(c, t, h).v), P = L.pos; P[1] = Math.max(P[1], this.g.floor(P[0], P[2]) + .22); if (this.g.hidden(P, h.c)) bad += .7; else if (low && i % 3 === 0 && [-.6, .6].some(k => this.g.hidden(P, [h.c[0] - L.dir[2] * k, h.c[1], h.c[2] + L.dir[0] * k]))) bad += .6 /* lying he is long: half of him was behind a trunk */; else if (this.g.blocked(t, P, h.c)) bad += .6; else if (P[1] < this.g.floor(P[0], P[2]) + .85 && this.g.meadow(P[0], P[2])) bad += low ? .45 : .2 /* blades before the lens */; if (!low && .95 / (Math.hypot(h.c[0] - P[0], h.c[1] - P[1], h.c[2] - P[2]) * half(L.mm, A)) < .2) bad += .2
          if (sun && sun[1] < .6) { const l = Math.hypot(L.dir[0], L.dir[2]) * Math.hypot(sun[0], sun[2]) || 1, k = (L.dir[0] * sun[0] + L.dir[2] * sun[2]) / l; lit += clamp((k - .6) / .3) / 10 } }
        /* against the light is the best look, but once: a whole film of it is only haze and a dark back */ bad += lit * (sun9 > 1 ? 1.1 : sun9 ? .25 : -.35)
        /* another side than the shot before */ const mid = lerp(p, q, .5), h9 = w(mid), y9 = along(c, mid, h9).v[3] - h9.h; if (this.seen9 !== null) { const d = Math.abs(Math.atan2(Math.sin(y9 - this.seen9), Math.cos(y9 - this.seen9))); bad += .7 * clamp(1.3 - d) }
        if (bad < least) { least = bad; best = c; side9 = y9; lit9 = lit } } }); this.seen9 = side9; sun9 = lit9 > .5 ? sun9 + 1 : Math.max(0, sun9 - .5)
      best[0].cut = keys.length > 0; best[0].rate = rate; if (more) more(best); keys.push(...best) }
    const LONG9 = { pass: 1.9, far: 2, chase: 1.6, front: 1.7, side: 1.6, wheel: .9, reveal: 2.1, face: 1.3, crane: 2 }, ORDER = [['pass', 'wheel', 'side', 'chase', 'front', 'face'], ['front', 'side', 'pass', 'wheel', 'chase', 'face'], ['reveal', 'pass', 'face', 'chase', 'side'], ['chase', 'wheel', 'pass', 'front', 'crane', 'side']][n % 4]; let k9 = 0
    /** a quiet stretch in shots of different length */
    const fill = (p, q) => { while (q - p > .5) { const name = ORDER[k9++ % ORDER.length]; let l = LONG9[name]; if (q - p - l < .8) l = q - p; put(l > 1.2 && name === 'wheel' ? ['reveal', 'front', 'side'] : [name, 'front', 'chase', 'side', 'far'], p, p + l - .02); p += l } }
    if (this.down && a < -.6 && b > .6) {
      const hit = this.g.tape.hits.find(h => h.part !== 'wheel' && h.v > 2 && h.t > .08)?.t ?? .5, t0 = Math.max(a, -1.0), t1 = clamp(hit * .5, .1, .4), t2 = Math.min(b - .1, Math.max(t1 + .45, hit + .3)), t3 = Math.min(b, t2 + 1.1); fill(a, t0)
      put(['tip', 'front', 'hit'], t0, t1 - .01, 1, c => { const t = Math.max(t0 + .1, -.15); if (t < t1 - .15) c.splice(1, 0, { ...c[0], ...turnInto('ride', along(c, t, w(t)).v, w(t), t), rate: .5 }); delete c[1].cut }); put(['hit', 'tip', 'over', 'pass'], t1, t2 - .01, .25)
      const end = b - t3 > .7; put(['slide', 'rest', 'over'], t2, end ? t3 - .01 : b, 1); if (end) put([['rest', 'over', 'slide'], ['over', 'rest', 'slide']][n % 2], t3, b, 1)
    } else {
      // the deepest lean in slow motion
      const last = Math.min(2, (b - a) * .3); let tp = 0, most = 0; for (let t = a + 1.2; t < b - last - .6; t += .05) { const v = Math.abs(this.g.tape.num(t, 104)); if (v > most) { most = v; tp = t } }
      if (most > .16 && b - a > 4.5) { fill(a, tp - .5); put(n % 2 ? ['front', 'side', 'chase'] : ['chase', 'front', 'side'], tp - .5, tp + .5 - .02, .5); fill(tp + .5, b - last) } else fill(a, b - last); put(n % 2 ? ['last', 'front', 'chase'] : ['last', 'chase', 'front'], keys.length ? Math.max(b - last, keys.at(-1).t + .02) : a, b)
    }
    this.keys = keys; this.sel = null; this.loose = false; this.t = a; this.jump = true; this.paint(); this.play(true)
  }
  // ---- fingers, mouse and keys
  fingers() {
    const e = this.view, P = new Map(); let had = null; const mid = () => { const l = [...P.values()]; return [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length, l.length > 1 ? Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]) : 0] }
    const turn = (dx, dy) => {
      const sees = () => { const w = this.who(this.t), L = lens(this.now().v), p = L.pos; p[1] = Math.max(p[1], this.g.floor(p[0], p[2]) + .22); return !this.g.hidden(p, w.c) }; if (this.wish === null) { this.wish = this.now().v[5]; this.free = !sees() }
      this.change(v => { v[5] = this.wish; const k = Math.min(1, 14 / Math.exp(v[5])); v[3] -= dx * .0062 * k; v[4] -= dy * .0046 * k }); if (!this.free) for (let i = 0; i < 9 && Math.exp(this.now().v[5]) > 1.3 && !sees(); i++) this.change(v => { v[5] += Math.log(.8) })
    }
    const shift = (dx, dy) => this.change(v => { const k = Math.exp(v[5]) * 2 * half(Math.exp(v[6]), this.aspect) / this.box[1], s = Math.sin(v[3]), c = Math.cos(v[3]); v[0] -= dx * k * c; v[2] -= dx * k * s; v[1] += dy * k })
    e.addEventListener('pointerdown', q => { if (this.busy || !this.out.hidden) return; e.setPointerCapture(q.pointerId); P.set(q.pointerId, [q.clientX, q.clientY]); had = mid(); if (this.playing) this.play(false); this.saved = false; this.wish = null; this.side9 = q.button > 0 || q.shiftKey })
    e.addEventListener('pointermove', q => { if (!P.has(q.pointerId)) return; P.set(q.pointerId, [q.clientX, q.clientY]); const m = mid(), dx = m[0] - had[0], dy = m[1] - had[1]; if (!dx && !dy && m[2] === had[2]) return; if (!this.saved) { if (P.size < 2 && Math.hypot(dx, dy) < 3) return; this.saved = true; this.o.classList.add('move'); this.save() }
      if (P.size > 1) { this.wish = null; shift(dx, dy); if (had[2] > 20 && m[2] > 20) this.change(v => { v[5] += Math.log(had[2] / m[2]) }) } else if (this.side9) shift(dx, dy); else turn(dx, dy); had = m })
    for (const n of ['pointerup', 'pointercancel']) e.addEventListener(n, q => { P.delete(q.pointerId); this.wish = null; if (P.size) { had = mid(); return } this.o.classList.remove('move'); this.draw9(); if (this.saved || n !== 'pointerup') { this.tap9 = 0; return } const now = performance.now(); if (now - (this.tap9 || 0) < 350) { this.tap9 = 0; this.find() } else this.tap9 = now }); e.addEventListener('contextmenu', q => q.preventDefault())
    e.addEventListener('wheel', q => { q.preventDefault(); if (this.busy) return; if (performance.now() - (this.spun || 0) > 700) this.save(); this.spun = performance.now(); this.change(v => { v[q.altKey ? 6 : 5] += (q.altKey ? -1 : 1) * clamp(q.deltaY, -120, 120) * .0012 }) }, { passive: false })
  }
  /** back to him, at a good distance */
  find() { const w = this.who(this.t), to = spot({ mode: 'ride', at: [0, 0, 0], yaw: .62, pitch: -.16, dist: 5.2, mm: 35 }, w); this.save(); this.change(v => { for (let i = 0; i < 7; i++) v[i] = to[i] }); this.jump = true; this.paint() }
  /** the part of the time that the line shows */
  see(a, b) { const long = Math.min(this.last - this.first, Math.max(1.5, b - a)); a = clamp(a, this.first, this.last - long); this.v0 = a; this.v1 = a + long }
  X(t) { const w = this.line.clientWidth; return PAD + (w - PAD * 2) * (t - this.v0) / (this.v1 - this.v0) }
  T(x) { const w = this.line.clientWidth; return clamp(this.v0 + (x - PAD) / (w - PAD * 2) * (this.v1 - this.v0), this.first, this.last) }
  zoom(k, x) { const t = this.T(x), u = (x - PAD) / (this.line.clientWidth - PAD * 2), l = (this.v1 - this.v0) * k; this.see(t - l * u, t - l * u + l); this.draw9() }
  scrub() {
    const e = this.line, F = new Map(); let got = null, had = null, x0 = 0, gap = 0; const wide = () => { const [a, b] = [...F.values()]; return Math.max(24, Math.abs(a - b)) }; e.addEventListener('wheel', q => { q.preventDefault(); if (!this.busy) this.zoom(Math.exp(clamp(q.deltaY, -120, 120) * .002), q.offsetX) }, { passive: false })
    /* a finger held at the edge pulls the line along */
    this.edge = raw => { if (!got || F.size > 1 || !got.x) return; const w = e.clientWidth, d = got.x < 22 ? got.x - 22 : got.x > w - 22 ? got.x - w + 22 : 0; if (!d) return; const k = clamp(d / 22, -1, 1) * raw * (this.v1 - this.v0) * .7, v = this.v0; this.see(this.v0 + k, this.v1 + k); if (v !== this.v0) got.move(got.x) }; const pos = q => { const r = e.getBoundingClientRect(); return [q.clientX - r.left, q.clientY - r.top] }
    e.addEventListener('pointerdown', q => { if (this.busy) return; e.setPointerCapture(q.pointerId); if (this.playing) this.play(false); const [x, y] = pos(q); F.set(q.pointerId, x); if (F.size > 1) { gap = wide(); if (got && !got.on && had) { Object.assign(this, had); this.jump = true; this.stale = 2; this.paint() } got = null; return } had = { t: this.t, loose: this.loose, sel: this.sel, cam: this.cam }; x0 = x; got = { k: 'time' }; if (y < 34) { let d = 17; for (const k of this.keys) { const l = Math.abs(this.X(k.t) - x); if (l < d) { d = l; got = { k: 'key', key: k } } } } else if (Math.abs(x - this.X(this.a)) < 13 && Math.abs(this.X(this.t) - x) > 9) got = { k: 'a' }; else if (Math.abs(x - this.X(this.b2)) < 13 && Math.abs(this.X(this.t) - x) > 9) got = { k: 'b2' }
      if (got.k === 'key') { this.loose = false; this.sel = got.key; this.go(got.key.t, true) } else if (got.k === 'time') { this.sel = null; if (this.loose && this.keys.length) this.save(); this.loose = this.loose && !this.keys.length; this.go(this.T(x)) } this.paint() })
    e.addEventListener('pointermove', q => { if (!F.has(q.pointerId)) return; const [x] = pos(q); F.set(q.pointerId, x); if (F.size > 1) { const n = wide(), m = [...F.values()].slice(0, 2).reduce((s, v) => s + v / 2, 0); this.zoom(gap / n, m); gap = n; return } if (got) { got.move = move; got.x = Math.abs(x - x0) > 5 || got.x ? x : 0; move(x) } })
    const move = x => { if (got.k === 'time') return this.go(this.T(x)); if (!got.on) { if (Math.abs(x - x0) < 5) return; got.on = true; this.save() } const t = this.T(x); if (got.k === 'key') { const l = this.sorted, i = l.indexOf(got.key); got.key.t = clamp(t, i ? l[i - 1].t + .1 : this.first, i < l.length - 1 ? l[i + 1].t - .1 : this.last); this.go(got.key.t, true) } else { this[got.k] = got.k === 'a' ? Math.min(t, this.b2 - .5) : Math.max(t, this.a + .5); this.go(this[got.k]) } }
    for (const n of ['pointerup', 'pointercancel']) e.addEventListener(n, q => { F.delete(q.pointerId); if (F.size) return; if (got && !got.on && (got.k === 'a' || got.k === 'b2')) this.go(this[got.k]); got = null; const k = this.here; if (k && !this.sel) { this.sel = k; this.t = k.t } this.paint() })
  }
  go(t, keep) { this.t = clamp(t, this.first, this.last); if (!keep) this.sel = null; this.jump = true; this.stale = 2; this.draw9(); this.tell() }
  key(e) {
    if (!this.on) return; if (!this.pick.hidden) { e.stopPropagation(); const l = [...this.pick.querySelectorAll('button')], d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (e.type !== 'keydown') return; if (e.key === 'Escape') { e.preventDefault(); this.shut() } else if (d) { e.preventDefault(); l[(l.indexOf(document.activeElement) + d + l.length) % l.length].focus() } return } const k = e.key, f = { ' ': () => this.play(), k: () => this.add(), Delete: () => e.shiftKey ? this.clear() : this.drop(), Backspace: () => this.drop(), c: () => this.cut(), z: () => this.undo(), p: () => this.photo(), Escape: () => this.close(), ArrowLeft: () => this.go(this.t - 1 / 30), ArrowRight: () => this.go(this.t + 1 / 30) }[k.length === 1 ? k.toLowerCase() : k]; e.stopPropagation(); if (!f || (this.busy && k !== 'Escape') || (!this.out.hidden && k !== 'Escape')) return; e.preventDefault(); if (e.type === 'keydown' && !(e.repeat && k.length === 1)) f()
  }
  // ---- what the buttons and the line show
  name(id, t) { const e = this.b[id]; e.dataset.now = t; e.classList.remove('told'); void e.offsetWidth; e.classList.add('told') }
  paint() { const S = SHAPES[this.form]; this.o.classList.toggle('run', this.playing); this.b.shapes.innerHTML = svg(S[0]); this.b.play.innerHTML = svg(this.playing ? 'pause' : 'play_arrow'); this.b.play.setAttribute('aria-label', this.playing ? 'Pause' : 'Play'); this.b.tune.classList.toggle('lit', this.song >= 0); this.b.tune.hidden = !TUNES.length; this.stale = 2; this.tell(); this.draw9() }
  tell() {
    const k = this.sel || this.here, v = this.now().v, m = k?.mode || (this.loose || !this.keys.length ? this.cam.mode : this.at().mode), B = this.b; B.lens.firstChild.textContent = Math.round(Math.exp(v[6])); if (B.way.m !== m) { B.way.m = m; B.way.innerHTML = svg(WAYS[m][0]); B.way.setAttribute('aria-label', 'Camera: ' + WAYS[m][1]) } const r = this.rateOf(); B.pace.firstChild.textContent = SPEED[r]
    B.undo.disabled = !this.old.length; B.drop.disabled = !this.keys.length; B.drop.classList.toggle('dim', !k); B.cut.disabled = !k || k === this.sorted[0]; B.cut.classList.toggle('lit', !!k?.cut); B.add.disabled = !!k; B.add.classList.toggle('want', !k && (this.loose || !this.keys.length))
  }
  draw9() {
    const e = this.line, w = e.clientWidth, h = e.clientHeight, { tape } = this.g; if (!w || !h) return; if (this.playing && (this.t > this.v1 || this.t < this.v0)) { const l = this.v1 - this.v0; this.see(this.t - l * .1, this.t + l * .9) } const q = Math.min(3, devicePixelRatio || 1); if (e.width !== Math.round(w * q) || e.height !== Math.round(h * q)) { e.width = Math.round(w * q); e.height = Math.round(h * q) } const g = e.getContext('2d'), X = t => this.X(t), LANE = 17, top = 36, bot = h - 8; g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, w, h)
    g.save(); g.beginPath(); g.roundRect(0, 0, w, h, 12); g.fillStyle = '#0c1019c8'; g.fill(); g.clip(); const a = X(this.a), b = X(this.b2); g.fillStyle = '#26c6da14'; g.fillRect(a, 0, b - a, h); const l = this.sorted
    for (let i = -1; i < l.length; i++) { const t0 = Math.max(this.a, l[i]?.t ?? this.a), t1 = Math.min(this.b2, l[i + 1]?.t ?? this.b2), r = this.rate((t0 + t1) / 2); if (r < 1 && t1 > t0) { g.fillStyle = r < .5 ? '#ffa72640' : '#ffa72624'; g.fillRect(X(t0), top - 4, X(t1) - X(t0), h) } }
    let m = 6; const V = []; const sec = (this.v1 - this.v0) / (w - PAD * 2), x0 = Math.max(0, X(this.first)), x1 = Math.min(w, X(this.last)); for (let x = x0; x < x1 + 3; x += 3) { const u = Math.min(x, x1), v = this.g.pace(clamp(this.v0 + (u - PAD) * sec, this.first, this.last)); V.push([u, v]); m = Math.max(m, v) } g.beginPath(); V.forEach(([x, v], i) => g[i ? 'lineTo' : 'moveTo'](x, bot - (bot - top) * v / m / 1.05)); g.strokeStyle = '#26c6da'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); g.lineTo(x1, h); g.lineTo(x0, h); g.globalAlpha = .16; g.fillStyle = '#26c6da'; g.fill(); g.globalAlpha = 1
    for (const k of tape.hits) if (k.v > 1.5 && this.down) { g.fillStyle = k.v > 5 ? '#ef5350' : '#ffa726'; g.fillRect(X(k.t) - 1, bot - 2 - Math.min(20, k.v * 2), 2, 10 + k.v * 2) }
    g.fillStyle = '#070a11b0'; g.fillRect(0, 0, a, h); g.fillRect(b, 0, w - b, h); g.fillStyle = '#dfe5f1'; for (const x of [a, b]) { g.beginPath(); g.roundRect(x - 2, top + 2, 4, bot - top, 2); g.fill() }
    g.lineCap = 'round'; for (let i = 1; i < l.length; i++) if (!l[i].cut) { g.strokeStyle = '#ffffff8c'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(l[i - 1].t) + 9, LANE); g.lineTo(X(l[i].t) - 9, LANE); g.stroke() }
    const sel9 = this.sel || this.here; for (const k of sel9 ? [...l.filter(k => k !== sel9), sel9] : l) { const x = X(k.t), on = k === sel9, r = on ? 9 : 7; if (k.cut) { g.fillStyle = '#ffffff70'; g.fillRect(x - .75, 2, 1.5, h) } g.beginPath(); g.moveTo(x, LANE - r); g.lineTo(x + r, LANE); g.lineTo(x, LANE + r); g.lineTo(x - r, LANE); g.closePath(); g.fillStyle = on ? '#26c6da' : '#fff'; g.fill(); g.strokeStyle = '#0c1019'; g.lineWidth = 2; g.stroke() } g.restore()
    const x = X(this.t); g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 2, h); g.beginPath(); g.arc(x, bot - (bot - top) * this.g.pace(this.t) / m / 1.05, 5.5, 0, 7); g.fill(); e.setAttribute('aria-valuemin', this.first.toFixed(1)); e.setAttribute('aria-valuemax', this.last.toFixed(1)); e.setAttribute('aria-valuenow', this.t.toFixed(1)); const s = this.long(), n = `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`; if (this.len !== n) this.b.film.dataset.len = this.len = n
  }
  // ---- pictures
  /** one picture of the film at this.t. dt: seconds of film since the last one */
  shoot(dt, fresh) {
    const w = this.now(), L = lens(w.v), r = this.rate(), cut = fresh || this.piece !== w.piece; this.piece = w.piece; const low = this.g.floor(L.pos[0], L.pos[2]) + .22; if (L.pos[1] < low) { L.pos[1] = low; const c = w.v, d = [c[0] - L.pos[0], c[1] - low, c[2] - L.pos[2]], l = Math.hypot(...d) || 1; L.dir = d.map(v => v / l) }
    this.g.scene(this.t, dt * r, r, cut); { const h = this.who(this.t).c, o = h.map((v, i) => v - L.pos[i]), l = Math.hypot(...o); if ((o[0] * L.dir[0] + o[1] * L.dir[1] + o[2] * L.dir[2]) / l > Math.cos(Math.atan(1.6 * 12 / L.mm))) L.dist = l } this.g.put(L, this.aspect); this.g.draw(dt, cut); return cut
  }
  frame(raw) {
    if (this.busy) return; if (this.playing) { const dt = Math.min(raw, .05); this.filmed = (this.filmed || 0) + dt; const t0 = this.t, r0 = this.rate(); this.t += dt * r0; if (this.ear) this.hear(this.ear, t0, this.t, r0); if (this.t >= this.b2) { this.t = this.b2; this.play(false); if (this.trial) this.play(true) } this.shoot(dt, this.jump); this.jump = false; this.draw9(); this.tell(); return }
    this.edge(Math.min(raw, .05)); if (this.stale > 0) { this.stale--; this.shoot(1 / 60, this.jump || this.stale === 1); this.jump = false }
  }
  /** the unseen pictures before this one: two moments on, in the same shot, and back. The blur and the wet road need them */
  async ahead(dt) { const t = this.t, h = dt * this.rate(), p = this.now().piece, s = t + 2 * h <= this.last ? 1 : -1; for (const n of [2, 1]) { this.t = t + s * n * h; if (this.now().piece !== p) this.t = t; this.shoot(dt, n === 2); await new Promise(requestAnimationFrame) } this.t = t }
  // ---- out of the studio
  async photo() {
    if (this.busy || !this.out.hidden) return; this.play(false); const a = this.aspect, w = a >= 1 ? 2560 : Math.round(2560 * a), h = a >= 1 ? Math.round(2560 / a) : 2560; this.busy = true; this.o.classList.add('work')
    try { this.g.fit(w & ~1, h & ~1, true); let b; await new Promise(requestAnimationFrame); await this.ahead(1 / FPS); this.shoot(1 / FPS); b = new Promise(r => this.g.canvas.toBlob(r, 'image/jpeg', .94)); this.show(await b, 'jpg') } finally { this.busy = false; this.o.classList.remove('work'); this.fit() }
  }
  async film() {
    if (this.busy) return; if (!this.out.hidden) return; this.play(false); this.busy = true; this.stop = false; const t0 = this.t, a = this.aspect, w = a >= 1 ? Math.min(LONG, 1080 * a) : 1080, h = Math.round(w / a), W = Math.round(w) & ~1, H = h & ~1; this.o.classList.add('work'); let blob = null, kind = 'mp4'
    try { this.g.fit(W, H, true); const c = await this.codec(W, H); this.error = ''; if (c) blob = await this.pack(W, H, c).catch(e => { if (!e.stuck || this.stop) throw e; return this.pack(W, H, { ...c, hardwareAcceleration: 'prefer-software' }) }); else { const r = await this.record(); blob = r?.[0]; kind = r?.[1] } } catch (e) { this.error = String(e?.message || e); console.warn('film: ' + this.error) } finally { this.busy = false; this.o.classList.remove('work'); this.o.style.removeProperty('--done'); this.t = t0; this.jump = true; this.fit(); this.paint() }
    if (blob) this.show(blob, kind); else if (this.error) this.name('film', 'Did not work')
  }
  async codec(width, height) { if (typeof VideoEncoder === 'undefined') return null; for (const codec of ['avc1.640028', 'avc1.64002a', 'avc1.4d0028', 'avc1.42e028']) for (const hardwareAcceleration of ['no-preference', 'prefer-software']) { const c = { codec, width, height, bitrate: Math.round(width * height * 4.3) /* 9 million for a full picture: 15 s are 17 MB and can be sent in a chat */, framerate: FPS, hardwareAcceleration, avc: { format: 'avc' } }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c } catch { /* the next one */ } } return null }
  /** every picture in its own time, however long it takes to draw */
  async pack(w, h, config) {
    const samples = []; let desc = null, bad = null; const enc = new VideoEncoder({ output: (c, m) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); samples.push({ data: d, dur: 1, key: c.type === 'key' }); if (m?.decoderConfig?.description) { const q = m.decoderConfig.description; desc = new Uint8Array(ArrayBuffer.isView(q) ? q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength) : q.slice(0)) } }, error: e => { bad = e } }); enc.configure(config)
    const all = Math.max(1, Math.round(this.long() * FPS)), sound = this.aloud ? this.sound(all / FPS).catch(e => { console.warn('film sound: ' + e); return null }) : null; this.t = this.a; this.piece = null
    for (let i = 0; i < all && !this.stop && !bad; i++) { await new Promise(requestAnimationFrame); const first = i === 0, next = this.now().piece; if (first || next !== this.piece) await this.ahead(1 / FPS); this.g.clock(i / FPS); this.shoot(1 / FPS); const f = new VideoFrame(this.g.canvas, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) }); enc.encode(f, { keyFrame: i % (FPS * 2) === 0 }); f.close(); for (let n = 0; enc.encodeQueueSize > 3 && !bad && !this.stop; n++) { await new Promise(r => setTimeout(r, 4)); if (n > 1500) throw Object.assign(Error('the video encoder does not answer'), { stuck: true }) } this.t = Math.min(this.b2, this.t + this.rate() / FPS); this.o.style.setProperty('--done', (i + 1) / all) }
    this.g.clock(null); if (bad) throw bad; if (this.stop) { enc.close(); return null } await Promise.race([enc.flush(), new Promise((r, j) => setTimeout(() => j(Object.assign(Error('the video encoder does not finish'), { stuck: true })), 12000))]); enc.close(); if (!desc) throw Error('no video description'); const s = await sound; return mp4([{ kind: 'video', w, h, scale: FPS, config: desc, samples }, ...s ? [s] : []])
  }
  /** all that is heard in the film: the ride as it was, and the song under it from its beginning. It fades out with the last second */
  async mix(secs, rate) {
    const c = new OfflineAudioContext(2, Math.max(1, Math.round(secs * rate)), rate), ear = this.ride9 ? this.g.twin(c) : null, fade = (g, l, from) => { g.gain.setValueAtTime(l, Math.max(0, secs - from)); g.gain.linearRampToValueAtTime(0, secs) }
    if (ear) { let t = this.a; for (let i = 0; i < secs * FPS; i++) { ear.at9 = i / FPS; const r = this.rate(t), u = Math.min(this.b2, t + r / FPS); this.hear(ear, t, u, r); t = u } fade(ear.master, 1, .5) }
    if (this.song >= 0) { const s = c.createBufferSource(), g = c.createGain(), l = ear ? UNDER : 1; s.buffer = await c.decodeAudioData(await (await fetch(this.g.base + 'assets/songs/' + TUNES[this.song].id + '.mp3')).arrayBuffer()); g.gain.value = l; fade(g, l, 1.2); s.connect(g).connect(c.destination); s.start() }
    return c.startRendering()
  }
  async sound(secs) {
    if (typeof AudioEncoder === 'undefined') return null; const channels = 2, fits = async (codec, rate) => { const c = { codec, sampleRate: rate, numberOfChannels: channels, bitrate: 160000 }; return (await AudioEncoder.isConfigSupported(c).catch(() => null))?.supported ? c : null }, c = await fits('mp4a.40.2', 44100) || await fits('opus', 48000) /* where the browser may not write AAC */; if (!c) return null; const rate = c.sampleRate, opus = c.codec === 'opus'
    const b = await this.mix(secs, rate), n = b.length, samples = []; let desc = null, bad = null
    const enc = new AudioEncoder({ output: (k, m) => { const d = new Uint8Array(k.byteLength); k.copyTo(d); samples.push({ data: d, dur: opus ? Math.round((k.duration || 20000) * rate / 1e6) : 1024, key: true }); if (m?.decoderConfig?.description) { const q = m.decoderConfig.description; desc = new Uint8Array(ArrayBuffer.isView(q) ? q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength) : q.slice(0)) } }, error: e => { bad = e } }); enc.configure(c); const L = b.getChannelData(0), R = b.getChannelData(b.numberOfChannels > 1 ? 1 : 0)
    for (let i = 0; i < n; i += 4096) { const k = Math.min(4096, n - i), d = new Float32Array(k * 2); d.set(L.subarray(i, i + k)); d.set(R.subarray(i, i + k), k); const a = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(i / rate * 1e6), data: d }); enc.encode(a); a.close() }
    await enc.flush(); enc.close(); if (bad || !desc) return null; return { kind: 'sound', opus, rate, channels, scale: rate, config: desc, samples }
  }
  /** a browser that cannot pack pictures itself: played once in real time and recorded */
  async record() {
    if (typeof MediaRecorder === 'undefined') throw Error('no video in this browser'); const type = ['video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)), s = this.g.canvas.captureStream(FPS); let ctx = null, song = null; if (this.aloud) try { ctx = new AudioContext(); const out = ctx.createMediaStreamDestination(); const soon = p => Promise.race([p, new Promise((_, no) => setTimeout(no, 1500))]) /* without a fresh touch a browser lets one wait for ever */; await soon(ctx.resume()); song = ctx.createBufferSource(); song.buffer = await this.mix(this.long(), ctx.sampleRate); song.connect(out); s.addTrack(out.stream.getAudioTracks()[0]) } catch { ctx?.close(); ctx = null /* then without a sound */ }
    const r = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 9e6, audioBitsPerSecond: 160000 }), l = [], all = this.long(); r.ondataavailable = e => e.data.size && l.push(e.data); const done = new Promise(k => { r.onstop = k }); this.t = this.a; this.shoot(1 / 30, true); r.start(); if (ctx) song.start(); let last = performance.now(), gone = 0
    while (this.t < this.b2 && !this.stop) { await new Promise(requestAnimationFrame); const n = performance.now(), dt = Math.min(.1, (n - last) / 1000); last = n; gone += dt; this.t = Math.min(this.b2, this.t + dt * this.rate()); this.shoot(Math.max(dt, .008)); this.o.style.setProperty('--done', clamp(gone / all)) } r.stop(); await done; ctx?.close(); for (const t of s.getTracks()) t.stop(); return this.stop ? null : [new Blob(l, { type }), type.includes('mp4') ? 'mp4' : 'webm']
  }
  /** the finished piece, to look at, keep and send */
  show(blob, ext) {
    const url = this.url = URL.createObjectURL(blob), d = new Date(), two = n => String(n).padStart(2, '0'), name = this.file = `euc-${this.g.name}-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${ext}`, file = new File([blob], name, { type: blob.type.split(';')[0] }), can = !!navigator.canShare?.({ files: [file] }); this.blob = blob
    this.out.innerHTML = `${ext === 'jpg' ? `<img src="${url}" alt="">` : `<video src="${url}" autoplay loop playsinline ${this.aloud ? '' : 'muted'}></video>`}<div class="row"><button class="ghost">Back</button>${can ? `<button class="round" aria-label="Share" title="Share">${svg('share')}</button>` : ''}<a class="get" href="${url}" download="${name}">Save</a></div>`; this.out.hidden = false; this.out.querySelector('.ghost').onclick = () => this.back(); const s = this.out.querySelector('.round'); if (s) s.onclick = () => navigator.share({ files: [file] }).catch(() => {}); this.out.querySelector('.get').focus({ preventScroll: true })
  }
  back() { this.out.hidden = true; this.out.innerHTML = ''; URL.revokeObjectURL(this.url); this.blob = null; this.stale = 2; this.view.focus({ preventScroll: true }) }
}
