// The map on the phone, like the live map of EUC Planet: streets by their size, water, the way to go in teal, you as the blue mark. A still one for the offers, and one that rides along, turned the way you face.
// The ground is drawn once into a picture with north up, a bit larger than what is seen, a few milliseconds at a time; each frame only turns that picture.
import { C, icon } from './app.js'
import { clamp, lerp } from './util.js'
import * as R from './road.js'

/** how the streets of the town look: [width in pixels at least, colour, how much the name matters]. In the order of R.KINDS */
const BIG = [2.6, '#f0a184', 5], MID = [2.2, '#e8c2a4', 4], SMALL = [1.5, '#a9b0b8', 3], LANE = [1, '#6d757e', 1], FOOT = [.9, '#66806f', 0]
const LOOK = [BIG, BIG, MID, MID, SMALL, SMALL, SMALL, SMALL, LANE, BIG, BIG, FOOT]
const LAND = '#1d2126', WATER = '#143a52', HOUSE = '#2d333a'
/** metres from the middle to the edge, and pixels of the picture: near, far */
const VIEW = [null, { far: 170, px: 1100, names: 4 }, { far: 620, px: 1400, names: 9 }]
/** on a track the next bends count, not the houses */
const TRACK = [null, { far: 430, px: 1500, names: 0 }, { far: 1150, px: 1600, names: 0 }]

export class RoadMap {
  constructor(phone) { this.phone = phone; this.at = [null, null, null] }
  /** the ground around x, z: a generator, so that it can be done in small steps. The land first, then houses, streets small to large, places to eat */
  * paint(P, V) {
    const { g, half, x, z } = P, W = g.canvas.width, k = W / (2 * half), near = V === VIEW[1], X = a => (a - x + half) * k, Z = a => (a - z + half) * k
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = LAND; g.fillRect(0, 0, W, W); g.lineCap = g.lineJoin = 'round'; P.names = []
    if (!R.TOWN) {
      const L = R.PLACE.lake; if (L?.r) { g.fillStyle = WATER; g.beginPath(); g.arc(X(L.x), Z(L.z), L.r * k, 0, 7); g.fill() }
      g.beginPath(); for (let i = 0; i <= R.N; i += 3) g[i ? 'lineTo' : 'moveTo'](X(R.X[i % R.N]), Z(R.Z[i % R.N])); g.closePath(); g.strokeStyle = '#000'; g.lineWidth = Math.max(10, R.HALF * 2 * k) + 5; g.stroke(); g.strokeStyle = MID[1]; g.lineWidth = Math.max(9, R.HALF * 2 * k); g.stroke(); return
    }
    const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const q = c.getContext('2d'), I = q.createImageData(n, n), wet = [0x14, 0x3a, 0x52], dry = [0x1d, 0x21, 0x26]
    for (let j = 0, o = 0; j < n; j++) { for (let i = 0; i < n; i++, o += 4) { const f = clamp(.5 - R.land(x - half + (i + .5) / n * 2 * half, z - half + (j + .5) / n * 2 * half) / 3); for (let m = 0; m < 3; m++) I.data[o + m] = lerp(dry[m], wet[m], f); I.data[o + 3] = 255 } if (j % 16 === 15) yield } q.putImageData(I, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(c, 0, 0, W, W); yield
    if (near) { g.fillStyle = HOUSE; const a = Math.floor((x - half) / R.TILE), b = Math.floor((x + half) / R.TILE), d = Math.floor((z - half) / R.TILE), e = Math.floor((z + half) / R.TILE); for (let j = d; j <= e; j++) for (let i = a; i <= b; i++) { g.beginPath(); for (const { p } of R.HOUSES.get(R.key(i, j)) || []) { g.moveTo(X(p[0]), Z(p[1])); for (let m = 2; m < p.length; m += 2) g.lineTo(X(p[m]), Z(p[m + 1])); g.closePath() } g.fill(); yield } }
    // streets, in pieces of one kind and level
    const S = [], step = near ? 2 : 5, inside = i => Math.abs(R.X[i] - x) < half + 20 && Math.abs(R.Z[i] - z) < half + 20
    for (const id of R.within(x - half, z - half, 2 * half, 10)) { const { a, b } = R.ROADS[id]; let from = -1; for (let i = a; ; i = Math.min(b, i + step)) { const go = inside(i), cut = from >= 0 && (R.KIND[i] !== R.KIND[from] || R.LEVEL[i] !== R.LEVEL[from]); if (from >= 0 && (!go || cut || i === b)) { S.push([from, i]); from = go && cut && i < b ? i : -1 } else if (from < 0 && go) from = i; if (i >= b) break } } yield
    const wide = s => Math.max(LOOK[R.KIND[s[0]]][0] * (near ? 2.2 : 1.6), R.WIDE[s[0]] * 2 * k), way = ([a, b]) => { g.beginPath(); g.moveTo(X(R.X[a]), Z(R.Z[a])); for (let i = a + step; i < b; i += step) g.lineTo(X(R.X[i]), Z(R.Z[i])); g.lineTo(X(R.X[b]), Z(R.Z[b])) }
    S.sort((a, b) => LOOK[R.KIND[a[0]]][2] - LOOK[R.KIND[b[0]]][2])
    for (const level of [-1, 0, 1]) { const L = S.filter(s => Math.sign(R.LEVEL[s[0]]) === level), foot = s => R.KIND[s[0]] === 11; if (!near) for (let i = L.length - 1; i >= 0; i--) if (foot(L[i]) || R.KIND[L[i][0]] === 8 && L[i][1] - L[i][0] < 60) L.splice(i, 1)
      g.strokeStyle = level > 0 ? '#0a0c0e' : '#14171b'; g.setLineDash(level < 0 ? [8, 7] : []); let m = 0; if (level >= 0) for (const s of L) if (!foot(s)) { way(s); g.lineWidth = wide(s) + (level ? 7 : 3.5); g.stroke(); if (++m % 60 === 0) yield }
      for (const s of L) { way(s); g.globalAlpha = level < 0 ? .55 : 1; g.strokeStyle = LOOK[R.KIND[s[0]]][1]; g.lineWidth = foot(s) ? LOOK[11][0] * 2.2 : wide(s); g.stroke(); if (++m % 60 === 0) yield } g.globalAlpha = 1; g.setLineDash([]) }
    g.fillStyle = C.orange; g.strokeStyle = LAND; g.lineWidth = 2; for (const [a, b] of R.FOOD) if (Math.abs(a - x) < half && Math.abs(b - z) < half) { g.beginPath(); g.arc(X(a), Z(b), near ? 7 : 4.5, 0, 7); g.fill(); g.stroke() } yield
    // names: the large streets first, each one every now and then along its way
    const every = near ? 130 : 420, N = new Map(); for (const [a, b] of S) { const n = R.NAME[a], w = LOOK[R.KIND[a]][2]; if (!n || !R.NAMES[n] || w < (near ? 1 : 3)) continue; for (let i = a + Math.min(every, b - a) / 2; i < b; i += every) { const j = Math.floor(i), v = { x: R.X[j], z: R.Z[j], n: R.NAMES[n], w }; const l = N.get(n) || []; if (l.every(q => Math.hypot(q.x - v.x, q.z - v.z) > every * .6)) { l.push(v); N.set(n, l) } } }
    if (!near) for (const [a, b, n] of R.AREAS) if (Math.abs(a - x) < half && Math.abs(b - z) < half) N.set('area ' + n, [{ x: a, z: b, n, w: 9 }])
    P.names = [...N.values()].flat().sort((a, b) => b.w - a.w)
  }
  /** the picture under the rider; a new one is begun well before the old one ends. ms: how long this frame may work on it */
  ground(mode, x, z, ms) {
    const V = (R.TOWN ? VIEW : TRACK)[mode], A = this.at[mode] ||= {}, px = this.phone ? Math.round(V.px * .75) : V.px, off = A.now ? Math.max(Math.abs(A.now.x - x), Math.abs(A.now.z - z)) : 1e9
    if (off > V.far * .45 && (!A.next || Math.max(Math.abs(A.next.x - x), Math.abs(A.next.z - z)) > V.far * .8)) { const c = A.spare || document.createElement('canvas'); A.spare = null; if (c.width !== px) c.width = c.height = px; const P = { g: c.getContext('2d'), half: V.far * 2.3, x, z }; P.work = this.paint(P, V); A.next = P }
    if (A.next) { const t0 = performance.now(); let d; do d = A.next.work.next().done; while (!d && performance.now() - t0 < ms); if (d) { if (A.now) A.spare = A.now.g.canvas; A.now = A.next; A.next = null } }
    return A.now
  }
  /** a still picture of the ground with all these points in it. l: [[x, z], ...] */
  still(l) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of l) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z) }
    const view = Math.max(170, (x1 - x0) * .5 * 1.34, (z1 - z0) * .5 * 1.24) + 25, c = document.createElement('canvas'), P = { g: null, view, half: view * 1.32, x: (x0 + x1) / 2, z: (z0 + z1) / 2 }; c.width = c.height = this.phone ? 940 : 1300; P.g = c.getContext('2d'); P.job = this.paint(P, view < 420 ? VIEW[1] : VIEW[2]); return P
  }
  /** a way, stretches of streets, as points */
  line(w) { const l = []; for (const [a, b] of w) { const h = Math.sign(b - a) || 1; for (let i = a; ; i += h * 12) { const q = Math.round(h * (b - i) > 0 ? i : b); l.push([R.X[q], R.Z[q]]); if (h * (b - i) <= 0) break } } return l }
  /** goes on with it for ms milliseconds; done when there is no job left */
  work(P, ms) { const t0 = performance.now(); while (P.job && performance.now() - t0 < ms) if (P.job.next().done) P.job = null; return P }
  /** the map that rides along, in a box w by h with its corner at x0, y0: the way you face is up. mode 1 near, 2 far. s: { x, z, h heading, way: stretches of streets to ride, [[from, to], ...], here: s on the first of them, pins: [[s, icon, colour]], foe: {x, z} }. top, foot: what lies over its edges */
  live(g, x0, y0, w, h, mode, s, top = 0, foot = 0) {
    const V = (R.TOWN ? VIEW : TRACK)[mode], k = w / 2 / V.far * (mode === 1 ? 1.12 : 1), c = x0 + w / 2, cy = y0 + top + (h - top - foot) * .66, P = this.ground(mode, s.x, s.z, 4), cos = Math.cos(-s.h), sin = Math.sin(-s.h), at = (x, z) => { const a = (x - s.x) * k, b = (z - s.z) * k; return [c + a * cos - b * sin, cy + a * sin + b * cos] }
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = LAND; g.fillRect(x0, y0, w, h)
    if (P) { g.save(); g.translate(c, cy); g.rotate(-s.h); g.scale(k, k); g.imageSmoothingQuality = 'medium'; g.drawImage(P.g.canvas, P.x - P.half - s.x, P.z - P.half - s.z, 2 * P.half, 2 * P.half); g.restore() }
    if (s.way) { g.beginPath(); g.moveTo(c, cy); let left = V.far * 4; for (const [n, [a, b]] of s.way.entries()) { const h = Math.sign(b - a), from = n || h * (s.here - a) < 0 || h * (b - s.here) < 0 ? a : s.here; if (!n && h * (b - s.here) < 0) continue; for (let i = from + h * (n ? 0 : 5); h * (b - i) > 0; i += h * 5) g.lineTo(...at(R.X[Math.round(i)], R.Z[Math.round(i)])); g.lineTo(...at(R.X[Math.round(b)], R.Z[Math.round(b)])); if ((left -= Math.abs(b - from)) < 0) break } g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0b3f46'; g.lineWidth = 13; g.stroke(); g.strokeStyle = s.color || C.teal; g.lineWidth = 8.5; g.stroke() }
    const box = [x0 + 26, y0 + top + 26, x0 + w - 26, y0 + h - foot - 26], rim = (x, y) => { const a = x - c, b = y - cy, q = Math.min(1, a > 0 ? (box[2] - c) / a : a < 0 ? (box[0] - c) / a : 9, b > 0 ? (box[3] - cy) / b : b < 0 ? (box[1] - cy) / b : 9); return [c + a * q, cy + b * q] }      // what is too far away waits at the edge
    const taken = [[c - 20, cy - 20, 40, 40]]; if (P) { g.lineJoin = 'round'; const seen = new Set(); for (const n of P.names) { if (seen.size >= V.names + 3) break; if (seen.has(n.n)) continue; const [x, y] = at(n.x, n.z), e = n.w > 8; if (x < x0 || x > x0 + w || y < box[1] - 10 || y > box[3] + 10) continue; g.font = `500 ${e ? 17 : 15}px Roboto, "Segoe UI", system-ui, sans-serif`; const l = g.measureText(n.n).width, b = [x - l / 2 - 4, y - 11, l + 8, 22]; if (b[0] < x0 + 4 || b[0] + b[2] > x0 + w - 4 || taken.some(q => q[0] < b[0] + b[2] && b[0] < q[0] + q[2] && q[1] < b[1] + b[3] && b[1] < q[1] + q[3])) continue; taken.push(b); seen.add(n.n); g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#0c0e10'; g.lineWidth = 4.5; g.strokeText(n.n, x, y); g.fillStyle = e ? '#9fd8b4' : '#fff'; g.fillText(n.n, x, y) } }
    if (s.foe) { const [x, y] = rim(...at(s.foe.x, s.foe.z)); g.fillStyle = C.orange; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.stroke() }
    for (const [q, ic, color] of s.pins || []) { const i = Math.floor(q), [x, y] = rim(...at(R.X[i], R.Z[i])); g.fillStyle = '#000000b0'; g.beginPath(); g.arc(x, y, 20, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill(); icon(g, ic, x, y, 23, C.bg) }
    // you: the blue mark of the app, with its nose the way you ride
    g.fillStyle = '#1e88e5'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(c, cy - 25); g.lineTo(c + 12, cy - 8); g.lineTo(c - 12, cy - 8); g.closePath(); g.fill(); g.beginPath(); g.arc(c, cy, 13, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#8fd0ff'; g.beginPath(); g.arc(c - 3, cy - 4, 4, 0, 7); g.fill(); g.restore()
  }
}
