// One closed road. Everything that needs the ground asks this file.
import { clamp, lerp, smooth, noise, fbm, ridge } from './util.js'

export const HALF = 4.1          // paved half width, m
export const LANE = 1.85         // lane centre from the middle line
export const SHOULDER = 1.7
export const WATER = 12
const TAU = Math.PI * 2

// plan: a wavy loop; the harmonics make the bends
const K = 220, ctrl = []
for (let i = 0; i < K; i++) {
  const a = i / K * TAU
  const r = 560 + 78 * Math.sin(3 * a + .6) + 52 * Math.sin(5 * a + 2.1) + 26 * Math.sin(9 * a + .3) + 13 * Math.sin(14 * a + 4)
  ctrl.push([Math.sin(a) * r, -Math.cos(a) * r * .86])
}
const cr = (p, t) => { // closed Catmull-Rom
  const i = Math.floor(t), f = t - i, [a, b, c, d] = [-1, 0, 1, 2].map(o => ctrl[(i + o + K) % K])
  return [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f))
}
const raw = [], acc = [0]
for (let i = 0; i <= K * 40; i++) { raw.push(cr(ctrl, (i / 40) % K)); if (i) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1])) }
export const LENGTH = Math.round(acc[acc.length - 1])
export const N = LENGTH                      // one sample per metre
export const X = new Float64Array(N), Y = new Float64Array(N), Z = new Float64Array(N)
export const TX = new Float64Array(N), TZ = new Float64Array(N), CURV = new Float64Array(N), BANK = new Float64Array(N), GRADE = new Float64Array(N)
for (let i = 0, j = 0; i < N; i++) {
  const s = i / N * acc[acc.length - 1]
  while (acc[j + 1] < s) j++
  const f = (s - acc[j]) / (acc[j + 1] - acc[j]); X[i] = lerp(raw[j][0], raw[j + 1][0], f); Z[i] = lerp(raw[j][1], raw[j + 1][1], f)
  const u = i / N * TAU
  Y[i] = 47 + 19 * Math.sin(2 * u + .4) + 6.8 * Math.sin(5 * u + 1.2) + 1.9 * Math.sin(11 * u + 2.6) + .45 * Math.sin(23 * u)
}
const at = i => (i % N + N) % N
for (let i = 0; i < N; i++) { const a = at(i - 1), b = at(i + 1), l = Math.hypot(X[b] - X[a], Z[b] - Z[a]); TX[i] = (X[b] - X[a]) / l; TZ[i] = (Z[b] - Z[a]) / l; GRADE[i] = (Y[b] - Y[a]) / l }
{
  const c = new Float64Array(N)
  for (let i = 0; i < N; i++) { const a = at(i - 4), b = at(i + 4); c[i] = Math.asin(clamp(TX[a] * TZ[b] - TZ[a] * TX[b], -1, 1)) / 8 } // + = bends right
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -8; k <= 8; k++) s += c[at(i + k)]; CURV[i] = s / 17 }
  for (let i = 0; i < N; i++) { let s = 0; for (let k = -14; k <= 14; k++) s += CURV[at(i + k)]; BANK[i] = clamp(-s / 29 * 5, -.07, .07) }   // + = the right side is higher; the outside of a bend must be, so a right bend (+) leans to minus
}

/** Road frame at arc length s: position, forward (tx,tz), right = (-tz, tx) */
export function frame(s, o = {}) {
  if (!(s >= 0 && s < N)) s = (s % N + N) % N; const i = Math.floor(s), j = i + 1 === N ? 0 : i + 1, f = s - i
  o.x = lerp(X[i], X[j], f); o.y = lerp(Y[i], Y[j], f); o.z = lerp(Z[i], Z[j], f)
  o.tx = lerp(TX[i], TX[j], f); o.tz = lerp(TZ[i], TZ[j], f); const l = Math.sqrt(o.tx * o.tx + o.tz * o.tz); o.tx /= l; o.tz /= l
  o.curv = lerp(CURV[i], CURV[j], f); o.bank = lerp(BANK[i], BANK[j], f); o.grade = lerp(GRADE[i], GRADE[j], f); o.s = s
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
export const LAKE = { x: -60, z: 40, r: 330 }
export function land(x, z, far) {
  const R = Math.hypot(x, z / .86)
  let w = 0, h = 0
  if (!far) { for (const p of SOFT) { const e = x - p[0], g = z - p[1], q0 = 1 / (e * e + g * g + 900), q = q0 * q0; w += q; h += q * p[2] } h /= w } else h = 47
  const n = fbm(x * .0052 + 3.1, z * .0052 + 7.7, 5) - .5, n2 = fbm(x * .02 + 40, z * .02, 4) - .5
  h += n * 66 + n2 * 12 + 5
  const out = smooth(620, 1900, R)
  if (out > 0) h += out * (40 + 330 * ridge(x * .00105 + 1.7, z * .00105 + 4.2, 6) * smooth(700, 2600, R))
  const L = Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.12) + (noise(x * .011, z * .011) - .5) * 110, bowl = 1 - smooth(LAKE.r * .62, LAKE.r * 1.35, L)
  return lerp(h, WATER - 7, bowl)
}

/** Ground height with the road cut into the land. pr = project(x,z) */
export function height(x, z, pr = project(x, z)) {
  const a = Math.abs(pr.lat), f = pr.f, e = a - HALF
  if (e <= 0) return f.y + f.bank * pr.lat
  const edge = f.y + f.bank * Math.sign(pr.lat) * HALF
  const sh = edge - .05 * Math.min(e, SHOULDER) - .055 * smooth(1.2, SHOULDER, e) * (1 - smooth(SHOULDER, 3.6, e))
  if (e <= SHOULDER) return sh
  const o = e - SHOULDER, B = land(x, z)
  const rough = (noise(x * .35, z * .35) - .5) * .5 * smooth(0, 5, o)
  const steep = lerp(.55, 1.25, smooth(.42, .62, noise(pr.s * .009 + 11, pr.lat > 0 ? 3.3 : 8.8)))  // cut faces differ along the road
  const base = edge - .14 + rough
  const up = base + steep * Math.max(0, o - .6) + .04 * o, down = base - .5 * Math.max(0, o - 1.2) - .02 * o
  // rain cuts gullies into the faces: narrow at the top, a fan of loose stones at the foot. Not where the loop closes, the pattern does not wrap there
  const cut = smooth(0, 3, B - up), fill = smooth(0, 3, down - B), h = clamp(B + rough, down, up), k = cut + fill * .5; if (k < .01) return h
  const side = pr.lat > 0 ? 0 : 50, t = pr.s + o * .22 * (noise(pr.s * .03 + side, 4) - .5) + (noise(pr.s * .11 + side, o * .12) - .5) * 5
  const g1 = 1 - Math.abs(noise(t * .062 + side, 1.7) * 2 - 1), g2 = 1 - Math.abs(noise(t * .15 + side, 9.1) * 2 - 1), deep = g1 ** 3 * 2.4 + g2 ** 2.5 * .8, bulge = (noise(pr.s * .045 + side, o * .10 + 3) - .5) * 2.2
  return h - (deep - bulge) * k * smooth(1.2, 9, o) * smooth(0, 30, pr.s) * smooth(0, 30, N - pr.s)
}
const NR = { x: 0, y: 1, z: 0 }
export function normalAt(x, z, hint, o = NR) {
  const e = .35, h = (a, b) => height(a, b, project(a, b, hint)), dx = h(x + e, z) - h(x - e, z), dz = h(x, z + e) - h(x, z - e), l = Math.hypot(dx, 2 * e, dz)
  o.x = -dx / l; o.y = 2 * e / l; o.z = -dz / l; return o
}
export const surface = lat => { const e = Math.abs(lat) - HALF; return e <= .1 ? 'road' : e <= SHOULDER ? 'gravel' : 'grass' }
/** 0 = open meadow, 1 = forest */
export const forest = (x, z) => smooth(.43, .56, fbm(x * .0042 + 20, z * .0042 + 5, 3))
/** guard rail where the outside drops away; side = +1 right, -1 left */
export const RAIL = [new Uint8Array(N), new Uint8Array(N)]
for (let i = 0; i < N; i++) for (const k of [0, 1]) {
  const side = k ? 1 : -1, d = HALF + 9; const x = X[i] - TZ[i] * side * d, z = Z[i] + TX[i] * side * d
  if (land(x, z) < Y[i] - 3.6) RAIL[k][i] = 1
}
for (const r of RAIL) { // close small gaps, drop short bits
  const run = (v, min) => { for (let i = 0; i < N; i++) if (r[i] === v && r[at(i - 1)] !== v) { let l = 0; while (l < N && r[at(i + l)] === v) l++; if (l < min) for (let k = 0; k < l; k++) r[at(i + k)] = 1 - v } }
  run(0, 30); run(1, 45)
}
export const railAt = (s, lat) => RAIL[lat > 0 ? 1 : 0][at(Math.floor(s))] === 1
export const RAIL_LAT = HALF + 1.0
