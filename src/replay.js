// The fall once more: the last seconds before it and the whole tumble are kept while you ride, about 200 kB. On the card after a crash you drag through them and look from above, see where it hurt, and how your line used the grip.
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { clamp, lerp, wrapAngle } from './util.js'
import { drawBody } from './hurt.js'

const HZ = 30, BEFORE = 6 * HZ, END = 5, AFTER = END * HZ, F = 106, BODY = 13, TWO = 99, NEAR = 30
/** where the numbers of a moment stand: its time (0 = the fall begins), 13 parts of the body, the wheel, then speed, PWM, asked grip / grip there is, road metre, metres beside the middle, lean, the grip of the ground */
const WHEEL = 92, V = 99, LOAD = 100, GRIP = 101, S0 = 102, LAT = 103, ROLL = 104, HOLD = 105
/** what a thing beside him remembers of itself: place, turn, and for an animal its step */
const KEEP = 9, note9 = (o, w) => o.o ? w.push(o, o.o.position.x, o.o.position.y, o.o.position.z, o.h, o.o.rotation.x, o.o.rotation.z, 0, 0) : w.push(o, o.x, o.y, o.z, o.a, o.slope || 0, o.sink || 0, o.f, o.clip)
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3()

export class Tape {
  constructor() { this.ride = new Float32Array(BEFORE * F); this.fall = new Float32Array(AFTER * F); this.two = new Float32Array((BEFORE + AFTER) * TWO); this.by = Array.from({ length: BEFORE + AFTER }, () => []); this.part = new Set(); this.clear() }
  clear() { this.n = this.k = this.m = 0; this.wait = 0; this.hits = []; this.down = false; this.last = -1; this.part.clear() }
  /** while riding and while falling, every tick. t: seconds since the fall began, things: cars and animals, of which the near ones are kept */
  put(dt, pose, root, r, t, things) {
    this.last = -1
    if (this.down && r.crash === null) this.clear()
    this.wait += dt; if (this.wait < 1 / HZ) return; this.wait = Math.min(this.wait - 1 / HZ, 1 / HZ); if (this.down && (this.m >= AFTER || t > END)) return
    const a = this.down ? this.fall : this.ride; let i = this.down ? this.m++ * F : this.k * F; const at = this.last = this.down ? BEFORE + this.m - 1 : this.k; if (!this.down) { this.k = (this.k + 1) % BEFORE; this.n = Math.min(BEFORE, this.n + 1) }
    a[i++] = t; for (let b = 0; b < BODY; b++) { const p = pose.p[b], q = pose.q[b]; a[i++] = p.x; a[i++] = p.y; a[i++] = p.z; a[i++] = q.x; a[i++] = q.y; a[i++] = q.z; a[i++] = q.w }
    const p = root.position, q = root.quaternion; a[i++] = p.x; a[i++] = p.y; a[i++] = p.z; a[i++] = q.x; a[i++] = q.y; a[i++] = q.z; a[i++] = q.w
    a[i++] = r.v; a[i++] = r.load; a[i++] = r.grip; a[i++] = r.s; a[i++] = r.lat; a[i++] = r.roll; a[i++] = r.have
    this.two[at * TWO] = 0; const w = this.by[at]; w.length = 0; for (const l of things) for (const o of l) if (Math.abs(o.x - p.x) < NEAR && Math.abs(o.z - p.z) < NEAR && (!o.o || o.o.visible) && (!this.down || this.part.has(o))) note9(o, w)
  }
  /** the second rider in the same moment, when he is close */
  mate(pose, root) {
    if (this.last < 0) return; const a = this.two; let i = this.last * TWO; this.last = -1; a[i++] = 1
    for (let b = 0; b <= BODY; b++) { const p = b < BODY ? pose.p[b] : root.position, q = b < BODY ? pose.q[b] : root.quaternion; a[i++] = p.x; a[i++] = p.y; a[i++] = p.z; a[i++] = q.x; a[i++] = q.y; a[i++] = q.z; a[i++] = q.w }
  }
  spot(j) { return j < this.n ? this.at(j) / F : BEFORE + j - this.n }
  /** puts the second rider where he was. false: he was not there */
  showMate(t, pose, root) {
    const [j, f] = this.find(t), a = this.two, i = this.spot(j) * TWO, l = this.spot(Math.min(j + 1, this.count - 1)) * TWO; if (!a[i]) return false; const g = a[l] ? f : 0
    for (let b = 0; b <= BODY; b++) { const k = 1 + b * 7, p = b < BODY ? pose.p[b] : root.position, q = b < BODY ? pose.q[b] : root.quaternion; p.set(lerp(a[i + k], a[l + k], g), lerp(a[i + k + 1], a[l + k + 1], g), lerp(a[i + k + 2], a[l + k + 2], g)); qa.fromArray(a, i + k + 3); qb.fromArray(a, l + k + 3); q.copy(qa).slerp(qb, g) } return true
  }
  /** the cars and animals that belong to this fall, where they were: [thing, x, y, z, heading, two tilts, step, movement] */
  beside(t) {
    const out = []; if (!this.part.size) return out; const [j, f] = this.find(t), a = this.by[this.spot(j)], b = this.by[this.spot(Math.min(j + 1, this.count - 1))]
    for (let i = 0; i < a.length; i += KEEP) { if (!this.part.has(a[i])) continue; const l = b.indexOf(a[i]), v = a.slice(i, i + KEEP); if (l >= 0 && Math.abs(b[l + 1] - v[1]) + Math.abs(b[l + 3] - v[3]) < 6) for (let k = 1; k < 7; k++) v[k] = k === 4 ? v[4] + wrapAngle(b[l + 4] - v[4]) * f : lerp(v[k], b[l + k], f); out.push(v) } return out
  }
  /** he falls: from here on the other half fills */
  crash(info) { this.down = true; this.m = 0; this.wait = 1; this.hits = []; this.info = info; for (let j = 0; j < this.n; j++) { const i = this.at(j); this.ride[i] = (j - this.n) / HZ } }
  at(j) { return ((this.k - this.n + j + BEFORE * 2) % BEFORE) * F }
  /** a part meets the ground or a car. n: the side of the part that was hit, in its own axes; z is his back */
  hit(part, t, v, n) { this.hits.push({ part, t, v, n, back: n ? clamp(.5 + n.z * .8) : .5 }) }
  get count() { return this.n + this.m }
  /** [array, where] of moment j */
  row(j) { return j < this.n ? [this.ride, this.at(j)] : [this.fall, (j - this.n) * F] }
  time(j) { const [a, i] = this.row(j); return a[i] }
  get from() { return this.count ? this.time(0) : 0 }
  get to() { return this.count ? this.time(this.count - 1) : 0 }
  /** where the line of time ends: always the same place. It ended at the newest moment, and while he still lay there breathing the whole line shrank under the finger */
  get end() { return Math.max(END, this.to) }
  /** the two moments round a time: [j, how far to the next] */
  find(t) { let a = 0, b = this.count - 1; while (b - a > 1) { const m = (a + b) >> 1; this.time(m) <= t ? a = m : b = m } const t0 = this.time(a), t1 = this.time(b); return [a, t1 > t0 ? clamp((t - t0) / (t1 - t0)) : 0] }
  /** speed, PWM and so on at a time */
  num(t, k) { const [j, f] = this.find(t), [a, i] = this.row(j), [b, l] = this.row(Math.min(j + 1, this.count - 1)); return lerp(a[i + k], b[l + k], f) }
  /** where the body and the wheel lie now, and back to it after looking at the fall */
  keep(doll) { this.now = [...doll.b, doll.wheel].map(o => [o.p.clone(), o.q.clone(), o.v.clone(), o.w.clone()]) }
  give(doll) { if (this.now) [...doll.b, doll.wheel].forEach((o, i) => { const [p, q, v, w] = this.now[i]; o.p.copy(p); o.q.copy(q); o.v.copy(v); o.w.copy(w) }); this.now = null }
  /** puts the ragdoll back to where everything was at that time */
  show(t, doll) {
    const [j, f] = this.find(t), [a, i] = this.row(j), [b, l] = this.row(Math.min(j + 1, this.count - 1)), set = (o, k, off) => { qa.fromArray(a, i + k + 3); qb.fromArray(b, l + k + 3); o.q.copy(qa).slerp(qb, f); va.copy(off).applyQuaternion(o.q); o.p.set(lerp(a[i + k], b[l + k], f), lerp(a[i + k + 1], b[l + k + 1], f), lerp(a[i + k + 2], b[l + k + 2], f)).sub(va); o.v.set(0, 0, 0); o.w.set(0, 0, 0) }
    for (let k = 0; k < BODY; k++) set(doll.b[k], 1 + k * 7, va0.copy(doll.b[k].s0)); set(doll.wheel, WHEEL, va0.copy(doll.wheel.com).negate())
  }
}
const va0 = new THREE.Vector3()

// ------------------------------------------------------------------ what the card shows
const INK = { teal: '#26c6da', orange: '#ffa726', red: '#ef5350', soft: '#ffe082', dim: '#aeb8cf', tile: '#ffffff0d', body: '#56617a' }
const heat = v => v > 5 ? INK.red : v > 3.2 ? INK.orange : INK.soft
const SPOT = { head: 'Helmet', chest: 'Chest', pelvis: 'Hip', uarmR: 'Right shoulder', farmR: 'Right forearm', uarmL: 'Left shoulder', farmL: 'Left forearm', thighR: 'Right thigh', thighL: 'Left thigh', shinR: 'Right knee', shinL: 'Left knee', footR: 'Right foot', footL: 'Left foot' }
const say = (g, t, x, y, size, color, a = 'left', w = 500) => { g.font = `${w} ${size}px Roboto, sans-serif`; g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(t, x, y) }
const tile = (g, x, y, w, h) => { g.fillStyle = INK.tile; g.beginPath(); g.roundRect(x, y, w, h, 12); g.fill() }
/** the hardest hit of every part up to a time */
const worst = (tape, t) => { const o = {}; for (const h of tape.hits) if (SPOT[h.part] && h.t <= t && !(o[h.part]?.v >= h.v)) o[h.part] = h; return o }

/** the line of time: speed and PWM, the hits, and where you are. Returned: x of a time, for the finger */
function strip(g, x0, y0, w, h, tape, t, thin, grip) {
  const n = tape.count, a = tape.from, b = tape.end, x = s => x0 + 10 + (w - 20) * (s - a) / Math.max(.1, b - a), bot = y0 + h - 7, high = h - (thin ? 14 : 34); let top = 8; for (let j = 0; j < tape.n; j += 3) top = Math.max(top, tape.num(tape.time(j), V)); top *= 1.06
  tile(g, x0, y0, w, h); g.save(); g.beginPath(); g.roundRect(x0, y0, w, h, 12); g.clip(); g.fillStyle = '#ef535018'; g.fillRect(x(0), y0, w, h)
  for (const [k, col, m] of grip ? [[GRIP, '#66bb6a', 1.12]] : thin ? [[V, INK.teal, top]] : [[V, INK.teal, top], [LOAD, INK.orange, 1]]) { g.beginPath(); let last = 0; for (let j = 0; j < n; j++) { const s = tape.time(j); if (k !== V && s > 0) break; const [q, i] = tape.row(j); last = x(s); g[j ? 'lineTo' : 'moveTo'](last, bot - high * clamp((s > 0 ? speedOf(tape, j) : q[i + k]) / m)) } g.strokeStyle = col; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); g.lineTo(last, bot + 9); g.lineTo(x(a), bot + 9); g.globalAlpha = k === LOAD ? .05 : .15; g.fillStyle = col; g.fill(); g.globalAlpha = 1 } if (grip) { g.strokeStyle = INK.red; g.globalAlpha = .7; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(x(a), bot - high / 1.12); g.lineTo(x(0), bot - high / 1.12); g.stroke(); g.setLineDash([]); g.globalAlpha = 1 }
  for (const q of tape.hits) if (SPOT[q.part] && q.v > 1.5) { g.fillStyle = heat(q.v); g.fillRect(x(q.t) - 1, bot - 3 - Math.min(high * .7, q.v * 2.4), 2, 10 + q.v * 2.4) }
  g.restore(); const X = x(clamp(t, a, tape.to)); g.fillStyle = '#fff'; g.fillRect(X - 1, y0 + (thin ? 3 : 24), 2, h - (thin ? 6 : 27)); g.beginPath(); g.arc(X, bot - high * clamp(grip ? t > 0 ? 0 : tape.num(t, GRIP) / 1.12 : at(tape, t) / top), 5.5, 0, 7); g.fill()
}
/** how fast the body goes, m/s: in the fall from where it was */
const speedOf = (tape, j) => { const l = Math.min(j + 2, tape.count - 1), k = Math.max(tape.n, j - 2); if (l <= k) return 0; const [a, i] = tape.row(k), [b, q] = tape.row(l), dt = b[q] - a[i]; return dt > 0 ? Math.hypot(b[q + 1] - a[i + 1], b[q + 2] - a[i + 2], b[q + 3] - a[i + 3]) / dt : 0 }
/** for the glow on the rider himself while you look back: call(part, side, how strong) */
export const marks = (tape, t, call) => { for (const q of Object.values(worst(tape, t))) if (q.v > 1.2) call(q.part, q.n, clamp(q.v / 8.5) * (.55 + .8 * Math.exp((q.t - t) / .4))) }
const at = (tape, t) => t > 0 ? speedOf(tape, tape.find(t)[0]) : tape.num(t, V)
/** the road from above, your line coloured by how much of the grip it asked for */
function drawLine(g, x0, y0, w, h, tape, t) {
  const i0 = tape.find(-3.2)[0], n = tape.count, A = tape.row(i0), M = tape.row(Math.max(0, tape.n - 1)), B = tape.row(n - 1), X = q => q[0][q[1] + 1], Z = q => q[0][q[1] + 3], an = Math.atan2(Z(M) - Z(A), X(M) - X(A)), c = Math.cos(-an - .0), s = Math.sin(-an), P0 = (x, z) => [x * c - z * s, x * s + z * c]
  let a = [1e9, 1e9, -1e9, -1e9]; for (let j = i0; j < n; j += 2) { const q = tape.row(j), p = P0(X(q), Z(q)); a = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.max(a[2], p[0]), Math.max(a[3], p[1])] }
  const k = Math.min(w / (a[2] - a[0] + 10), h / (a[3] - a[1] + 13)), mx = (a[0] + a[2]) / 2, my = (a[1] + a[3]) / 2, P = (x, z) => { const p = P0(x, z); return [x0 + w / 2 + (p[0] - mx) * k, y0 + h / 2 + (p[1] - my) * k] }
  g.save(); g.beginPath(); g.roundRect(x0, y0, w, h, 12); g.clip(); g.fillStyle = R.WINTER ? '#7f8a99' : R.CITY ? '#4a4d50' : R.PLACE.green > .5 ? '#3d4a2c' : '#6b5b3c'; g.fillRect(x0, y0, w, h)
  const s0 = tape.num(0, S0), f = {}, edge = (l, from, to) => { for (let q = from; q <= to; q += 2) { R.frame(s0 + q, f); const e = l * f.half; g.lineTo(...P(f.x - f.tz * e, f.z + f.tx * e)) } }, far = Math.min(R.N / 2 - 4, Math.max(a[2] - a[0], w / k) + 50)
  if (!R.TOWN) { g.beginPath(); edge(-1, -far, far); g.strokeStyle = '#e8e4da'; g.lineWidth = 3; g.stroke(); g.beginPath(); edge(1, -far, far); g.stroke(); g.beginPath(); for (let q = -far; q < far; q += 4) { const p = [-1, 1].map(l => { R.frame(s0 + q, f); return P(f.x - f.tz * l * f.half, f.z + f.tx * l * f.half) }), u = [-1, 1].map(l => { R.frame(s0 + q + 4.3, f); return P(f.x - f.tz * l * f.half, f.z + f.tx * l * f.half) }); g.moveTo(...p[0]); g.lineTo(...u[0]); g.lineTo(...u[1]); g.lineTo(...p[1]); g.closePath() } g.fillStyle = R.frame(s0, f).path > .4 ? '#7a6a52' : '#34363a'; g.fill() }
  g.lineCap = 'round'; for (let j = i0 + 1; j < n; j++) { const q = tape.row(j - 1), r = tape.row(j), u = q[0][q[1] + GRIP]; g.beginPath(); g.moveTo(...P(X(q), Z(q))); g.lineTo(...P(X(r), Z(r))); g.strokeStyle = j > tape.n ? '#ffffff90' : u > .97 ? INK.red : u > .72 ? INK.orange : '#66bb6a'; g.lineWidth = j > tape.n ? 2.5 : 4.5; g.stroke() }
  for (const q of tape.hits) if (SPOT[q.part] && q.v > 2.5) { const r = tape.row(tape.find(q.t)[0]); g.fillStyle = heat(q.v); g.beginPath(); g.arc(...P(X(r), Z(r)), 3, 0, 7); g.fill() }
  const now = tape.row(tape.find(t)[0]); g.fillStyle = '#fff'; g.beginPath(); g.arc(...P(X(now), Z(now)), 6.5, 0, 7); g.fill(); g.restore()
}
const GROUND = { road: 'Tarmac', gravel: 'Gravel', grass: 'Grass', sand: 'Sand' }
/** the line of time under the picture. u: { show: a speed as you read it, units, safe: what the bend holds, m/s, limit: the lean at which the pedal touches, surf } */
export function drawTime(g, w, h, tape, t, u) {
  g.clearRect(0, 0, w, h); g.fillStyle = '#0c1019c0'; g.beginPath(); g.roundRect(0, 0, w, h, 12); g.fill(); strip(g, 0, 0, w, h, tape, t); const kmh = v => Math.round(u.show(v))
  say(g, kmh(at(tape, t)) + ' ' + u.units, 12, 14, 14, INK.teal, 'left', 700); if (t < .02) say(g, 'PWM ' + Math.round(clamp(tape.num(t, LOAD)) * 100) + '%', 92, 14, 14, INK.orange, 'left', 700); say(g, Math.abs(t) < .05 ? 'the fall begins' : Math.abs(t).toFixed(1) + (t < 0 ? ' s before' : ' s after'), w - 12, 14, 13, '#c4cbdc', 'right')
}
/** what stands over the picture. tab 1: where it hurt, 2: your line with its grip */
export function drawPane(g, w, h, tab, tape, t, u) {
  g.clearRect(0, 0, w, h); if (!tab) return; const kmh = v => Math.round(u.show(v))
  if (tab === 1) { const all = worst(tape, t), l = Object.values(all).filter(q => q.v > 1.2).sort((a, b) => b.v - a.v), hb = Math.min(h - 4, (w - 118) * 460 / 320), y0 = h - hb - 2, x = hb * 320 / 460 + 14, n = Math.min(5, Math.floor(hb / 42)), gap = hb / Math.max(n, 1); drawBody(g, 0, y0, hb, l.map(q => ({ ...q, age: t - q.t })))
    g.shadowColor = '#000c'; g.shadowBlur = 5; if (!l.length) say(g, t < 0 ? 'Still in one piece' : 'Nothing yet', x, y0 + hb / 2, 14, '#fff'); l.slice(0, n).forEach((q, i) => { const y = y0 + gap * (i + .5) - 9; say(g, SPOT[q.part], x, y, 14, '#eef1fb', 'left', 400); say(g, kmh(q.v) + ' ' + u.units, x, y + 18, 16, heat(q.v), 'left', 700) }); g.shadowBlur = 0; return }
  const H = Math.min(h, 196), y0 = h - H; g.fillStyle = '#0c1019c8'; g.beginPath(); g.roundRect(0, y0, w, H, 14); g.fill(); drawLine(g, 8, y0 + 8, w - 16, H - 60, tape, t); const y = h - 36, use = t > 0 ? 0 : tape.num(t, GRIP), have = tape.num(Math.min(t, 0), HOLD) || 1
  if (t > .02) { const a = tape.row(tape.n), b = tape.row(tape.find(t)[0]), m = Math.hypot(b[0][b[1] + 1] - a[0][a[1] + 1], b[0][b[1] + 3] - a[0][a[1] + 3]); say(g, 'Slid ' + (u.units === 'mph' ? Math.round(m * 3.281) + ' ft' : m.toFixed(0) + ' m'), 12, y, 14, '#fff', 'left', 700) } else say(g, `Asks ${(use * have).toFixed(2)} g`, 12, y, 14, use > .97 ? INK.red : use > .72 ? INK.orange : '#66bb6a', 'left', 700)
  say(g, `${GROUND[u.surf] || 'Ground'} holds ${have.toFixed(2)} g`, w - 12, y, 13, '#c4cbdc', 'right'); const lean = Math.abs(tape.num(Math.min(t, 0), ROLL)), fast = u.safe && u.safe < tape.num(-.1, V); say(g, fast ? `Bend holds ${kmh(u.safe)} ${u.units}` : `Lean ${Math.round(lean * 57.3)}° of ${Math.round(u.limit * 57.3)}°`, 12, y + 20, 13, fast ? INK.orange : lean > u.limit * .95 ? INK.red : '#c4cbdc')
}
