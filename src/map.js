// The map in place of the dial while you ride, like the live map of EUC Planet: the way you face is up, streets by their size, water, the way to go in teal, you as the blue mark.
// The ground is drawn once into a picture with north up, a bit larger than what is seen, a few milliseconds at a time; each frame only turns that picture.
import { C, text, icon, rect } from './app.js'
import { clamp, lerp } from './util.js'
import * as R from './road.js'

/** how the streets of the town look: [width in pixels at least, colour, how much the name matters]. In the order of R.KINDS */
const BIG = [2.6, '#f0a184', 5], MID = [2.2, '#e8c2a4', 4], SMALL = [1.5, '#a9b0b8', 3], LANE = [1, '#6d757e', 1], FOOT = [.9, '#66806f', 0]
const LOOK = [BIG, BIG, MID, MID, SMALL, SMALL, SMALL, SMALL, LANE, BIG, BIG, FOOT]
const LAND = '#1d2126', WATER = '#143a52', HOUSE = '#2d333a'
/** metres from the middle to the rim, and pixels of the picture: small map, large map */
const VIEW = [null, { far: 170, px: 1100, names: 4 }, { far: 620, px: 1400, names: 9 }]

export class RoadMap {
  constructor(phone) { this.phone = phone; this.at = [null, null, null] }
  /** the ground around x, z: a generator, so that it can be done in small steps. The land first, then houses, streets small to large, places to eat */
  * paint(P, V) {
    const { g, half, x, z } = P, W = g.canvas.width, k = W / (2 * half), near = V === VIEW[1], X = a => (a - x + half) * k, Z = a => (a - z + half) * k
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = LAND; g.fillRect(0, 0, W, W); g.lineCap = g.lineJoin = 'round'; P.names = []
    if (!R.TOWN) {
      const L = R.PLACE.lake; if (L?.r) { g.fillStyle = WATER; g.beginPath(); g.arc(X(L.x), Z(L.z), L.r * k, 0, 7); g.fill() }
      g.beginPath(); for (let i = 0; i <= R.N; i += 3) g[i ? 'lineTo' : 'moveTo'](X(R.X[i % R.N]), Z(R.Z[i % R.N])); g.closePath(); g.strokeStyle = '#000'; g.lineWidth = Math.max(5, R.HALF * 2 * k) + 4; g.stroke(); g.strokeStyle = MID[1]; g.lineWidth = Math.max(4, R.HALF * 2 * k); g.stroke(); return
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
    const V = VIEW[mode], A = this.at[mode] ||= {}, px = this.phone ? Math.round(V.px * .75) : V.px, off = A.now ? Math.max(Math.abs(A.now.x - x), Math.abs(A.now.z - z)) : 1e9
    if (off > V.far * .45 && (!A.next || Math.max(Math.abs(A.next.x - x), Math.abs(A.next.z - z)) > V.far * .8)) { const c = A.spare || document.createElement('canvas'); A.spare = null; if (c.width !== px) c.width = c.height = px; const P = { g: c.getContext('2d'), half: V.far * 2.3, x, z }; P.work = this.paint(P, V); A.next = P }
    if (A.next) { const t0 = performance.now(); let d; do d = A.next.work.next().done; while (!d && performance.now() - t0 < ms); if (d) { if (A.now) A.spare = A.now.g.canvas; A.now = A.next; A.next = null } }
    return A.now
  }
  /** a still picture with the whole way of an order in it. ways: [to the shop, from there to the door] as stretches of streets */
  plan(x, z, ways) {
    let x0 = x, x1 = x, z0 = z, z1 = z; const lines = ways.map(w => { const l = []; for (const [a, b] of w) { const h = Math.sign(b - a) || 1; for (let i = a; ; i += h * 12) { const q = Math.round(h * (b - i) > 0 ? i : b), p = [R.X[q], R.Z[q]]; l.push(p); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); if (h * (b - i) <= 0) break } } return l })
    const half = Math.max(160, x1 - x0, z1 - z0) * .5 * 1.22 + 25, c = document.createElement('canvas'), P = { g: null, half, x: (x0 + x1) / 2, z: (z0 + z1) / 2, lines, me: [x, z] }; c.width = c.height = this.phone ? 746 : 1119; P.g = c.getContext('2d'); P.job = this.paint(P, half < 330 ? VIEW[1] : VIEW[2]); return P
  }
  /** goes on with it for ms milliseconds; done when there is no job left */
  work(P, ms) { const t0 = performance.now(); while (P.job && performance.now() - t0 < ms) if (P.job.next().done) P.job = null; return P }
  /** w: units across. s: { x, z, h heading, v speed to show, units, load, soc, way: stretches of streets to ride, [[from, to], ...], here: s on the first of them, pins: [[s, icon, colour]], foe: {x, z}, name } */
  draw(g, w, mode, s) {
    const c = w / 2, V = VIEW[mode], k = c / V.far, cy = c + c * .20, P = this.ground(mode, s.x, s.z, 2.5), tint = s.load > .9 ? C.red : s.load > .8 ? C.orange : C.green, cos = Math.cos(-s.h), sin = Math.sin(-s.h), at = (x, z) => { const a = (x - s.x) * k, b = (z - s.z) * k; return [c + a * cos - b * sin, cy + a * sin + b * cos] }
    g.clearRect(0, 0, w, w); g.save(); g.beginPath(); g.arc(c, c, c - 1, 0, 7); g.clip(); g.fillStyle = LAND; g.fillRect(0, 0, w, w)
    if (P) { g.save(); g.translate(c, cy); g.rotate(-s.h); g.scale(k, k); g.imageSmoothingQuality = 'high'; g.drawImage(P.g.canvas, P.x - P.half - s.x, P.z - P.half - s.z, 2 * P.half, 2 * P.half); g.restore() }
    if (s.way) { g.beginPath(); g.moveTo(c, cy); let left = V.far * 3; for (const [n, [a, b]] of s.way.entries()) { const h = Math.sign(b - a), from = n || h * (s.here - a) < 0 || h * (b - s.here) < 0 ? a : s.here; if (!n && h * (b - s.here) < 0) continue; for (let i = from + h * (n ? 0 : 5); h * (b - i) > 0; i += h * 5) g.lineTo(...at(R.X[Math.round(i)], R.Z[Math.round(i)])); g.lineTo(...at(R.X[Math.round(b)], R.Z[Math.round(b)])); if ((left -= Math.abs(b - from)) < 0) break } g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0b3f46'; g.lineWidth = 9; g.stroke(); g.strokeStyle = C.teal; g.lineWidth = 6; g.stroke() }
    const rim = (x, y, m) => { const a = x - c, b = y - c, l = Math.hypot(a, b), r = c - m; return l > r ? [c + a / l * r, c + b / l * r] : [x, y] }                                    // what is too far away waits at the edge
    const taken = [[c - 16, cy - 16, 32, 32], [c - 48, w - 50, 96, 50]]; if (P) { g.lineJoin = 'round'; const seen = new Set(); for (const n of P.names) { if (seen.size >= V.names) break; if (seen.has(n.n)) continue; const [x, y] = at(n.x, n.z), e = n.w > 8; g.font = `500 ${e ? 13 : 11}px Roboto, "Segoe UI", system-ui, sans-serif`; const l = g.measureText(n.n).width, b = [x - l / 2 - 3, y - 8, l + 6, 16]; if (Math.max(Math.hypot(b[0] - c, y - c), Math.hypot(b[0] + b[2] - c, y - c)) > c - 12 || taken.some(q => q[0] < b[0] + b[2] && b[0] < q[0] + q[2] && q[1] < b[1] + b[3] && b[1] < q[1] + q[3])) continue; taken.push(b); seen.add(n.n); g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#0c0e10'; g.lineWidth = 3.5; g.strokeText(n.n, x, y); g.fillStyle = e ? '#9fd8b4' : '#fff'; g.fillText(n.n, x, y) } }
    if (s.foe) { const [x, y] = rim(...at(s.foe.x, s.foe.z), 20); g.fillStyle = C.orange; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke() }
    for (const [q, ic, color] of s.pins || []) { const i = Math.floor(q), [x, y] = rim(...at(R.X[i], R.Z[i]), 24); g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(x, y, 11, 0, 7); g.fill(); icon(g, ic, x, y, 15, C.bg) }
    // you: the blue mark of the app, with its nose the way you ride
    g.fillStyle = '#1e88e5'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(c, cy - 17); g.lineTo(c + 8, cy - 5); g.lineTo(c - 8, cy - 5); g.closePath(); g.fill(); g.beginPath(); g.arc(c, cy, 9, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#8fd0ff'; g.beginPath(); g.arc(c - 2, cy - 2.5, 3, 0, 7); g.fill()
    { const [x, y] = rim(...at(s.x, s.z - 9999), 17); g.fillStyle = '#000000a0'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); text(g, 'N', x, y + .5, 11, '#ff8a80', { w: 700, a: 'center' }) }
    // the rim is the load of the motor, the plate below your speed and battery: what the dial tells you may not be lost
    g.lineCap = 'butt'; g.lineWidth = 7; g.strokeStyle = '#000000b0'; g.beginPath(); g.arc(c, c, c - 4, 0, 7); g.stroke(); const A = Math.PI / 180, a0 = 125 * A, sw = 290 * A; g.lineCap = 'round'; g.lineWidth = 5; g.strokeStyle = '#ffffff24'; g.beginPath(); g.arc(c, c, c - 4, a0, a0 + sw); g.stroke(); if (s.load > .02) { g.strokeStyle = tint; g.beginPath(); g.arc(c, c, c - 4, a0, a0 + sw * clamp(s.load)); g.stroke() }
    rect(g, c - 46, w - 47, 92, 34, 17, '#0b0d10', .92); text(g, String(Math.round(s.v)), c - 6, w - 29.5, 25, tint, { w: 700, a: 'right' }); text(g, s.units, c - 1, w - 36, 10, '#d0d0d0', { w: 500 }); text(g, Math.round(s.soc * 100) + '%', c - 1, w - 23, 11, s.soc <= .15 ? C.red : s.soc <= .3 ? C.orange : '#d0d0d0', { w: 700 }); g.restore()
  }
}
