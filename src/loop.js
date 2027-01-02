// One closed road, that of the track you ride (places.js). Everything that needs the ground asks this file.
import { clamp, lerp, smooth, noise, fbm, ridge } from './util.js'

import { PLACES } from './places.js'

const asked = +(globalThis.location ? new URLSearchParams(location.search).get('track') : globalThis.process?.env.TRACK)
/** its number on the scoreboard: a new one whenever lap times change with the road */
export const TRACK = PLACES[asked] ? asked : 2
/** what kind of place this is */
export const PLACE = PLACES[TRACK], DESERT = PLACE.kind === 'desert', FIRST = TRACK === 2 /* the first track, with a hairpin of its own */
export const CITY = PLACE.kind === 'poland', WINTER = !!PLACE.winter, WET = WINTER || !!PLACE.wet
export const HALF = PLACE.half   // paved half width, m
export const LANE = PLACE.lane         // lane centre from the middle line
export const SHOULDER = 1.7
export const WATER = 12
const TAU = Math.PI * 2

// plan: a wavy loop; the harmonics make the bends
const K = FIRST ? 220 : PLACE.line.length, FINE = PLACE.line?.length < 60 ? 160 : 40, ctrl = FIRST ? [] : PLACE.line
if (FIRST) for (let i = 0; i < K; i++) {
  const a = i / K * TAU
  const r = 560 + 78 * Math.sin(3 * a + .6) + 52 * Math.sin(5 * a + 2.1) + 26 * Math.sin(9 * a + .3) + 13 * Math.sin(14 * a + 4)
  ctrl.push([Math.sin(a) * r, -Math.cos(a) * r * .86])
}
const cr = (p, t) => { // closed Catmull-Rom
  const i = Math.floor(t), f = t - i, [a, b, c, d] = [-1, 0, 1, 2].map(o => ctrl[(i + o + K) % K])
  return [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f))
}
const raw = [], acc = [0], measure = () => { acc.length = 1; for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1])) }
for (let i = 0; i <= K * FINE; i++) raw.push(cr(ctrl, (i / FINE) % K))
measure(); { const all = acc[acc.length - 1]; raw.forEach((p, i) => { const u = acc[i] / all * TAU; p.push(PLACE.rise ? PLACE.rise(u) : 47 + 19 * Math.sin(2 * u + .4) + 6.8 * Math.sin(5 * u + 1.2) + 1.9 * Math.sin(11 * u + 2.6) + .45 * Math.sin(23 * u)) }) }
// one stretch leaves the wave: over a hill in the south, then downhill into a hairpin, and back. [x, z, height] with a cubic spline through them
export const PIN = { x: 187, z: 640, r: 18 }                         // the middle of the hairpin
if (FIRST) {
  const A = acc.findIndex(a => a > 1395), B = acc.findIndex(a => a > 1850), way = (i, k) => (raw[i + 1][k] - raw[i - 1][k]) / (acc[i + 1] - acc[i - 1]), pin = [0, 30, 60, 90, 120, 150, 180].map((d, i) => [PIN.x + PIN.r * Math.cos(d / 57.3), PIN.z - PIN.r * Math.sin(d / 57.3), 47.6 - i * .22])
  const P = [raw[A], [436, 476, 33.5], [402, 546, 38.4], [416, 628, 45], [444, 702, 51], [424, 778, 56], [370, 826, 59.6], [304, 840, 61.4], [252, 800, 60.4], [228, 738, 56.4], [210, 686, 51.2], ...pin, [167, 690, 45], [140, 748, 41.8], [92, 772, 39.8], [53, 736, 39.2], [49, 676, 40.2], [56, 610, 41.7], [61, 545, 43.1], [64.2, 484, 44.3], [58.3, 450.7, 45.1], raw[B]]
  const H = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1])), M = P.map((p, i) => [0, 1, 2].map(k => i ? i === P.length - 1 ? way(B, k) : 0 : way(A, k))), out = []
  for (let n = 0; n < 80; n++) for (let i = 1; i < P.length - 1; i++) for (let k = 0; k < 3; k++) { const a = H[i - 1], b = H[i]; M[i][k] = (3 * (b * (P[i][k] - P[i - 1][k]) / a + a * (P[i + 1][k] - P[i][k]) / b) - b * M[i - 1][k] - a * M[i + 1][k]) / (2 * (a + b)) }
  H.forEach((h, i) => { const n = Math.ceil(h / .4); for (let j = 0; j < n; j++) { const t = j / n, u = 1 - t; out.push([0, 1, 2].map(k => u * u * (1 + 2 * t) * P[i][k] + t * t * (3 - 2 * t) * P[i + 1][k] + h * t * u * (u * M[i][k] - t * M[i + 1][k]))) } })
  raw.splice(A, B - A, ...out); measure()
}
export const LENGTH = Math.round(acc[acc.length - 1])
export const N = LENGTH                      // one sample per metre
export const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N)
export const TX = new Float64Array(N), TZ = new Float64Array(N), CURV = new Float64Array(N), BANK = new Float64Array(N), GRADE = new Float64Array(N)
/** half the width at every metre, and 1 where it is a gravel path through the woods */
export const WIDE = new Float64Array(N).fill(HALF), PATH = new Float64Array(N)
for (let i = 0, j = 0; i < N; i++) {
  const s = i / N * acc[acc.length - 1]
  while (acc[j + 1] < s) j++
  const f = (s - acc[j]) / (acc[j + 1] - acc[j]); if (PLACE.wide) { const w = PLACE.wide((j + f) / (raw.length - 1)); WIDE[i] = w.half; PATH[i] = w.path } [X[i], Z[i], Y[i]] = [0, 1, 2].map(k => lerp(raw[j][k], raw[j + 1][k], f))
}
const at = i => (i % N + N) % N
for (let i = 0; i < N; i++) { const a = at(i - 1), b = at(i + 1), l = Math.hypot(X[b] - X[a], Z[b] - Z[a]); TX[i] = (X[b] - X[a]) / l; TZ[i] = (Z[b] - Z[a]) / l; GRADE[i] = (Y[b] - Y[a]) / l }
{
  const c = new Float64Array(N)
  for (let i = 0; i < N; i++) { const a = at(i - 4), b = at(i + 4); c[i] = Math.asin(clamp(TX[a] * TZ[b] - TZ[a] * TX[b], -1, 1)) / 8 } // + = bends right
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -8; k <= 8; k++) s += c[at(i + k)]; CURV[i] = s / 17 }
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -14; k <= 14; k++) s += CURV[at(i + k)]; BANK[i] = clamp(-s / 29 * 5, -.07, .07) * (CITY ? .7 : 1) }   // + = the right side is higher; the outside of a bend must be, so a right bend (+) leans to minus
}

/** Road frame at arc length s: position, forward (tx,tz), right = (-tz, tx) */
export function frame(s, o = {}) {
  if (!(s >= 0 && s < N)) s = (s % N + N) % N; const i = Math.floor(s), j = i + 1 === N ? 0 : i + 1, f = s - i
  o.x = lerp(X[i], X[j], f); o.y = lerp(Y[i], Y[j], f); o.z = lerp(Z[i], Z[j], f)
  o.tx = lerp(TX[i], TX[j], f); o.tz = lerp(TZ[i], TZ[j], f); const l = Math.sqrt(o.tx * o.tx + o.tz * o.tz); o.tx /= l; o.tz /= l
  o.curv = lerp(CURV[i], CURV[j], f); o.bank = lerp(BANK[i], BANK[j], f); o.grade = lerp(GRADE[i], GRADE[j], f); o.half = lerp(WIDE[i], WIDE[j], f); o.path = lerp(PATH[i], PATH[j], f); o.s = s
  return o
}
export const heading = s => { const f = frame(s); return Math.atan2(f.tx, -f.tz) }

// nearest sample: coarse grid for cold look-ups, local walk with a hint
const CELL = 40, OFF = 2000, W = 100, grid = new Map()
for (let i = 0; i < N; i += 4) { const k = Math.floor((X[i] + OFF) / CELL) * W + Math.floor((Z[i] + OFF) / CELL); (grid.get(k) || grid.set(k, []).get(k)).push(i) }
function nearest(x, z, hint) {
  const d2 = i => (X[i] - x) ** 2 + (Z[i] - z) ** 2
  let b = -1, bd = 1e18
  if (hint !== undefined) { let i = at(Math.round(hint) - 14); for (let k = 0; k < 29; k++) { const a = X[i] - x, c = Z[i] - z, d = a * a + c * c; if (d < bd) { bd = d; b = i } if (++i === N) i = 0 } return b }
  const cx = Math.floor((x + OFF) / CELL), cz = Math.floor((z + OFF) / CELL)
  for (let r = 0; r <= 5; r++) {
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const c = grid.get((cx + i) * W + cz + j); if (c) for (const q of c) { const d = d2(q); if (d < bd) { bd = d; b = q } } }
    if (b >= 0 && bd < (r * CELL) ** 2) break
  }
  if (b < 0) for (let i = 0; i < N; i += 16) { const d = d2(i); if (d < bd) { bd = d; b = i } }
  for (let go = true; go;) { go = false; for (const q of [at(b - 1), at(b + 1), at(b - 3), at(b + 3)]) { const d = d2(q); if (d < bd) { bd = d; b = q; go = true } } }
  return b
}
/** Project a point on the road: arc length s, lateral offset lat (+ = right) */
export function project(x, z, hint) {
  const i = nearest(x, z, hint), dx = x - X[i], dz = z - Z[i], along = clamp(dx * TX[i] + dz * TZ[i], -1, 1)
  const s = i + along, f = frame(s), ex = x - f.x, ez = z - f.z
  const lat = ex * -f.tz + ez * f.tx, d = Math.hypot(ex, ez)
  return { s: f.s, lat: d > Math.abs(lat) + .5 ? Math.sign(lat || 1) * d : lat, f }
}

// natural land: a smooth sheet through the road heights, plus hills, a lake inside, mountains outside
const SOFT = []; for (let i = 0; i < N; i += Math.floor(N / 64)) SOFT.push([X[i], Z[i], Y[i]])
export const LAKE = PLACE.lake || { x: 0, z: 0, r: 0 }, VAL = (([a, b]) => { const l = Math.hypot(a, b); return [a / l, b / l] })([LAKE.x - PIN.x, LAKE.z - PIN.z])
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
/** rough distance to the road */
const away = (x, z) => { let d = 1e9; for (const p of SOFT) d = Math.min(d, (x - p[0]) ** 2 + (z - p[1]) ** 2); return Math.sqrt(d) }
export function land(x, z, far) {
  const R = Math.hypot(x, z / .86)
  let w = 0, h = 0
  if (!far) { for (const p of SOFT) { const e = x - p[0], g = z - p[1], q0 = 1 / (e * e + g * g + 900), q = q0 * q0; w += q; h += q * p[2] } h /= w } else h = PLACE.base
  const n = fbm(x * .0052 + 3.1, z * .0052 + 7.7, 5) - .5, n2 = fbm(x * .02 + 40, z * .02, 4) - .5
  const calm = !FIRST ? PLACE.hills * (far ? 1 : .15 + .85 * smooth(25, 160, away(x, z))) : far ? 1 : .12 + .88 * smooth(30, 150, Math.hypot(x - PIN.x, z - PIN.z - 20))        // an even slope between the legs of the hairpin, so you see the way out
  h += (n * 66 + n2 * 12 + 5) * calm
  // from the hairpin a valley runs down to the lake: the bend stands above it, with the view ahead
  if (FIRST && !far) { const a = (x - PIN.x) * VAL[0] + (z - PIN.z) * VAL[1]; if (a > 8 && a < 520) { const v = ((x - PIN.x) * VAL[1] - (z - PIN.z) * VAL[0] + (n2 * 30 + 14 * Math.sin(a * .017)) * smooth(40, 160, a)) / (58 + a * .18), b = Math.max(33 - a * .05, 60 - a * .60) + 27 * v * v + n2 * 4, t = clamp(.5 + (b - h) / 14); h = lerp(b, h, t) - 7 * t * (1 - t) } }
  const out = smooth(620, 1900, R)
  if (out > 0) h += out * PLACE.peaks * (40 + 330 * ridge(x * .00105 + 1.7, z * .00105 + 4.2, 6) * smooth(700, 2600, R))
  if (PLACE.alps && far) { // snowy mountains all round, lower where the sun stands
    const a = Math.atan2(z, x), sun = Math.exp(-((wrap(a - .172) / .34) ** 2)), d = smooth(1500, 3300, R), big0 = ridge(x * .00040 + 5.3, z * .00040 + 2.9, 4), big = (big0 < .62 ? big0 : .62 + .38 * (1 - Math.exp(-(big0 - .62) / .38 * .9)) * .62) + (ridge(x * .0019 + 1.1, z * .0019 + 6.4, 3) - .45) * .20 * smooth(.25, .6, big0) /* broad shoulders and broken crests, no single horn */, long = .62 + .38 * Math.sin(a * 3 + 1.1) * Math.sin(a * 2 + 4); h += d * (120 + (1240 * big * (.35 + .65 * big) + 90 * (noise(x * .0031, z * .0031) - .5)) * long) * (1 - .62 * sun) }
  if (!LAKE.r) return h
  const L = Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.12) + (noise(x * .011, z * .011) - .5) * (LAKE.wild ?? 110), bowl = 1 - smooth(LAKE.r * (LAKE.deep ?? .62), LAKE.r * (LAKE.shore ?? 1.35), L)
  return lerp(h, WATER - 7, bowl)
}

/** sand on the road: the middle s, half its length l, and the side it was blown in from */
export const SAND = FIRST ? [{ s: 1240, l: 18, side: 1 }, { s: 4062, l: 16, side: -1 }] : DESERT ? [[.36, 1], [.78, -1]].map(([t, side]) => { let s = Math.round(t * N), b = 1e9; for (let i = s - 140; i < s + 140; i += 10) { let c = 0; for (let k = -40; k <= 40; k += 8) c += Math.abs(CURV[at(i + k)]); if (c < b) { b = c; s = at(i) } } return { s, l: 16, side } }) /* where the road is straightest */ : []
export const sandy = s => SAND.some(q => Math.abs(s - q.s) < q.l * 1.15)
/** how deep it lies here, 0 to 1. Thin on the far side, and thin in the ruts of the cars */
export function sand(s, lat) {
  for (const q of SAND) {
    const a = (s - q.s) / q.l; if (a < -1.6 || a > 1.6) continue; const al = Math.abs(lat), n = noise(s * .21, lat * .33 + q.s) - .5, n2 = noise(s * .9, lat * .8 + q.s) - .5
    return smooth(1.22, .34, Math.abs(a + (noise(lat * .37 + 5, q.s) - .5) * .8) + n * .42 + n2 * .2) * smooth(-4.8, 1.2, lat * q.side + n * 3 + n2) * (1 - .34 * Math.exp(-(((Math.abs(al - LANE + n * .5) - .78) / .30) ** 2))) * smooth(HALF + 1.65, HALF + .7, al)
  }
  return 0
}

/** 1 on the levelled ground of the pits, places.js: pad = [from x, to x, from z, to z] */
const padded = (x, z) => { const p = PLACE.pad; return p ? smooth(p[0] - 14, p[0], x) * smooth(p[1] + 14, p[1], x) * smooth(p[2] - 14, p[2], z) * smooth(p[3] + 3, p[3], z) : 0 }
/** Ground height with the road cut into the land. pr = project(x,z) */
export function height(x, z, pr = project(x, z)) {
  const a = Math.abs(pr.lat), f = pr.f, e = a - f.half
  const heap = e <= SHOULDER ? .06 * sand(pr.s, pr.lat) : 0; if (e <= 0) return f.y + f.bank * pr.lat + heap - (f.path ? f.path * .10 * f.half * (1 - (a / f.half) ** 2) : 0)          // a path is worn hollow by everyone who took it
  const edge = f.y + f.bank * Math.sign(pr.lat) * f.half + (f.path ? f.path * .16 * smooth(0, 1.3, e) : 0)          // and its banks stand a little higher
  if (CITY) { const kerb = edge + .07 * smooth(0, .07, e) + .012 * Math.min(6, e); if (PLACE.square && pr.lat > 0 && pr.s > 3640 && pr.s < 3940) return lerp(kerb, 37.56, smooth(6, 26, e))      // the square of the Old Town (oldtown.js) is level, whichever street is nearer
    return lerp(kerb, land(x, z), smooth(44, 66, e)) }          // the kerb, then level ground under the houses and car parks
  const sh = edge - .05 * Math.min(e, SHOULDER) - .055 * smooth(1.2, SHOULDER, e) * (1 - smooth(SHOULDER, 3.6, e))
  if (e <= SHOULDER) return sh + heap
  const o = e - SHOULDER, pad = padded(x, z), B = lerp(land(x, z), edge - .14, pad)
  const rough = (noise(x * .35, z * .35) - .5) * .5 * smooth(0, 5, o) * (1 - pad)
  const steep = lerp(.55, 1.25, smooth(.42, .62, noise(pr.s * .009 + 11, pr.lat > 0 ? 3.3 : 8.8))) * (1 - .5 * f.path)  // cut faces differ along the road
  const base = edge - .14 + rough, foot = .6 + (noise(pr.s * .045 + 3, pr.lat > 0 ? 21.7 : 34.1) * 1.9 + noise(pr.s * .21 + 5, pr.lat > 0 ? 7.3 : 2.9) * .5 - .5) * (1 - pad) * (1 - .6 * f.path) /* the verge is wide here and narrow there: a bank that began at the same step all along the road looked cast */, low = DESERT ? 1 : lerp(.40, 1, smooth(1.0, 4.5, Math.abs(B - base))) /* where there is little to climb nobody cut a wall into it */
  const up = base + steep * low * Math.max(0, o - Math.max(.2, foot)) + .04 * o, down = base - .5 * Math.max(0, o - 1.2) - .02 * o
  // rain cuts gullies into the faces: narrow at the top, a fan of loose stones at the foot. Not where the loop closes, the pattern does not wrap there
  const cut = smooth(0, 3, B - up), fill = smooth(0, 3, down - B), K = DESERT ? 3 * smooth(3, 9, o) : 1.1 * smooth(.4, 2.4, o) + 1.9 * smooth(3, 9, o), D = Math.max(0, K - Math.abs(B + rough - up)), h = clamp(B + rough, down, up) - (D ? D * D / (4 * K) : 0) /* rain has rounded the upper edge; drawn sharp it was a saw */, k = cut + fill * .5; if (k < .01) return h
  const side = pr.lat > 0 ? 0 : 50, t = pr.s + o * .22 * (noise(pr.s * .03 + side, 4) - .5) + (noise(pr.s * .11 + side, o * .12) - .5) * 5
  const g1 = 1 - Math.abs(noise(t * .062 + side, 1.7) * 2 - 1), g2 = 1 - Math.abs(noise(t * .15 + side, 9.1) * 2 - 1), deep = g1 ** 3 * 2.4 + g2 ** 2.5 * .8, bulge = (noise(pr.s * .045 + side, o * .10 + 3) - .5) * 2.2
  const close = smooth(0, 30, pr.s) * smooth(0, 30, N - pr.s), h2 = h - (deep - bulge) * (1 - .75 * f.path) * k * smooth(1.2, 9, o) * close; if (!DESERT || cut < .05) return h2
  const P = 7.4, q = (h2 - f.y) / P + noise(pr.s * .021 + side, 6) * 1.7 + noise(pr.s * .09 + side, 2.2) * .35, w = q - Math.floor(q); return h2 + (smooth(.28, .72, w) - w) * P * lerp(.45, 1.05, smooth(.3, .7, noise(pr.s * .05 + side, h2 * .1))) * cut * smooth(3, 10, o) * close      // hard layers stand out as ledges: one even ramp had an edge against the sky like a ruler
}
const NR = { x: 0, y: 1, z: 0 }
export function normalAt(x, z, hint, o = NR) {
  const e = .35, h = (a, b) => height(a, b, project(a, b, hint)), dx = h(x + e, z) - h(x - e, z), dz = h(x, z + e) - h(x, z - e), l = Math.hypot(dx, 2 * e, dz)
  o.x = -dx / l; o.y = 2 * e / l; o.z = -dz / l; return o
}
export const surface = (lat, s = 0) => { const i = at(Math.round(s)), e = Math.abs(lat) - WIDE[i]; if (PATH[i] > .5) return e <= .1 ? 'gravel' : 'grass'; return sand(s, lat) > .22 ? 'sand' : e <= (CITY ? 9 : .1) /* the slabs of a pavement hold like the road: they were gravel */ ? 'road' : e <= SHOULDER ? 'gravel' : 'grass' }
/** 0 = open meadow, 1 = forest */
const COPSE = new Map(); for (let i = 0; i < N; i += 6) if (PATH[i] > .5) { const k = Math.floor(X[i] / 50) + ',' + Math.floor(Z[i] / 50); COPSE.has(k) ? COPSE.get(k).push(i) : COPSE.set(k, [i]) }
/** how far away the nearest gravel path is, up to 50 m */
const toPath = (x, z) => { let d = 50; if (COPSE.size) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const i of COPSE.get((Math.floor(x / 50) + a) + ',' + (Math.floor(z / 50) + b)) || []) d = Math.min(d, Math.hypot(X[i] - x, Z[i] - z)); return d }
export const forest = (x, z) => Math.max(PLACE.woods * smooth(.43, .56, fbm(x * .0042 + 20, z * .0042 + 5, 3)), smooth(46, 20, toPath(x, z)))
/** guard rail where the outside drops away; side = +1 right, -1 left */
export const RAIL = [new Uint8Array(N), new Uint8Array(N)]
for (let i = 0; i < N; i++) for (const k of [0, 1]) {
  const side = k ? 1 : -1, d = HALF + 9; if (PATH[i] > 0) continue; const x = X[i] - TZ[i] * side * d, z = Z[i] + TX[i] * side * d
  if (land(x, z) < Y[i] - 3.6) RAIL[k][i] = 1
}
for (const r of RAIL) { // close small gaps, drop short bits
  const run = (v, min) => { for (let i = 0; i < N; i++) if (r[i] === v && r[at(i - 1)] !== v) { let l = 0; while (l < N && r[at(i + l)] === v) l++; if (l < min) for (let k = 0; k < l; k++) r[at(i + k)] = 1 - v } }
  run(0, 30); run(1, 45)
}
if (FIRST) for (let i = 0; i < N; i++) if (Math.hypot(X[i] - PIN.x, Z[i] - PIN.z) < PIN.r + 4) RAIL[1][i] = 1            // the hairpin always has one outside
for (const [a, b, k] of PLACE.rails || []) for (let i = a; i < b; i++) RAIL[k][at(i)] = 1
for (let i = 0; i < N; i++) if (PATH[i] > 0) RAIL[0][i] = RAIL[1][i] = 0            // no steel in the woods
export const railAt = (s, lat) => RAIL[lat > 0 ? 1 : 0][at(Math.floor(s))] === 1
export const RAIL_LAT = HALF + 1.0
/** where a ride begins */
export const START = 60
/** how far from the middle the rail stands at s: over its first and last eight metres it bends away from the road */
const OUT9 = RAIL.map(r => { const o = new Float32Array(N); for (let i = 0; i < N; i++) if (r[i]) { let e = 8; for (let k = 1; k <= 8; k++) if (!r[at(i - k)] || !r[at(i + k)]) { e = k - .5; break } o[i] = (1 - Math.min(1, e / 8)) ** 2 * .55 } return o })
const ROW9 = RAIL.map(r => { const o = new Uint8Array(N); let n = 0; const a = Math.max(0, r.findIndex((v, i) => v && !r[at(i - 1)])); for (let k = 0; k < N; k++) { const i = at(a + k); if (r[i]) o[i] = n++ % 4; else n = 0 } return o })
/** a wooden post of the rail is right here: one every four metres, on the side away from the road */
export const railPost = (s, lat) => { const i = Math.round(s), k = ROW9[lat > 0 ? 1 : 0][at(i)]; return Math.abs(s - i) < .22 && k === 0 }
export const railLat = (s, lat = 0) => RAIL_LAT + (lat ? OUT9[lat > 0 ? 1 : 0][at(Math.floor(s))] : 0)
/** d metres on along the road */
export const along = (s, d) => ((s + d) % N + N) % N
