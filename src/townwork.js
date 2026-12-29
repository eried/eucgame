// Works beside the game: makes one square of the town at a time (town.js asks for it), so that the ride never waits.
import earcut from 'three/src/extras/lib/earcut.js'
import * as R from './streets.js'
import { clamp } from './util.js'

const T = R.TILE, S = R.STEP, NX = T / S, PX = 512, REACH = 6
/** growing lists that end as typed arrays */
const lists = () => ({ p: [], n: [], a: [], i: [] })
/** what a surface is: look in town.js */
const WALL = 0, ROOF = 1, ROAD = 2, STONE = 3, LIGHT = 4, POLE = 5, PAINT = 6, TUNNEL = 7

function solids(i0, j0) {
  const L = lists(), key = R.key(i0, j0)
  /** a flat face: corners in turn, its normal, kind, a number of its own, and for each corner how far along and how high */
  const face = (c, n, kind, seed, uv) => { const o = L.p.length / 3, m = c.length; c.forEach((q, k) => { L.p.push(q[0], q[1], q[2]); L.n.push(...n); L.a.push(uv ? uv[k][0] : 0, uv ? uv[k][1] : 0, kind, seed) }); const u = [0, 1, 2].map(k => c[1][k] - c[0][k]), v = [0, 1, 2].map(k => c[2][k] - c[0][k]), flip = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0; for (let k = 1; k < m - 1; k++) flip ? L.i.push(o, o + k + 1, o + k) : L.i.push(o, o + k, o + k + 1) }
  const box = (x, z, y0, y1, w, d, tx, tz, kind) => { const q = (a, b, y) => [x + tx * a - tz * b, y, z + tz * a + tx * b]; for (const [a, b, n] of [[1, 0, [tx, 0, tz]], [-1, 0, [-tx, 0, -tz]], [0, 1, [-tz, 0, tx]], [0, -1, [tz, 0, -tx]]]) { const c = a ? [[a * w, -d], [a * w, d]] : [[-w, b * d], [w, b * d]]; face([q(...c[0], y0), q(...c[1], y0), q(...c[1], y1), q(...c[0], y1)], n, kind, 0) } face([q(-w, -d, y1), q(w, -d, y1), q(w, d, y1), q(-w, d, y1)], [0, 1, 0], kind, 0) }
  for (const h of R.HOUSES.get(key) || []) {
    const p = h.p, n = p.length / 2, seed = h.id % 997 + (h.k === 4 ? 2000 : h.k > 4 || h.k === 3 ? 1000 : 0), P = k => [p[(k % n) * 2], p[(k % n) * 2 + 1]]; let long = 0, dx = 1, dz = 0, A = 0
    for (let k = 0; k < n; k++) { const [x, z] = P(k), [u, w] = P(k + 1), l = Math.hypot(u - x, w - z); A += x * w - u * z; if (l > long) { long = l; dx = (u - x) / l; dz = (w - z) / l } } A = Math.abs(A) / 2
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < n; k++) { const [x, z] = P(k), a = x * dx + z * dz, b = z * dx - x * dz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b) }
    const pitch = h.top - h.eave > .8 && h.k < 5 && A < 420 && A / ((a1 - a0) * (b1 - b0)) > .8, wall = pitch ? Math.max(2.1, h.eave - .25 * (h.top - h.eave)) : h.eave * .35 + h.top * .65, y0 = h.y - 1.5, y1 = h.y + wall
    let u0 = 0; for (let k = 0; k < n; k++) { const [x, z] = P(k), [u, w] = P(k + 1), l = Math.hypot(u - x, w - z); if (l < .05) continue; const m = Math.max(1, Math.round(l / 3)) * 3 / l; face([[x, y0, z], [u, y0, w], [u, y1, w], [x, y1, z]], [(w - z) / l, 0, -(u - x) / l], WALL, seed, [[u0, -1.5], [u0 + l * m, -1.5], [u0 + l * m, wall], [u0, wall]]); u0 += Math.ceil(l * m / 3) * 3 }
    if (!pitch) { const t = earcut(p), o = L.p.length / 3; for (let k = 0; k < n; k++) { L.p.push(p[k * 2], y1, p[k * 2 + 1]); L.n.push(0, 1, 0); L.a.push(0, 0, ROOF, seed) } for (let k = 0; k < t.length; k += 3) { const [a, b, c] = [t[k], t[k + 1], t[k + 2]].map(q => [p[q * 2], p[q * 2 + 1]]), up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; up ? L.i.push(o + t[k], o + t[k + 1], o + t[k + 2]) : L.i.push(o + t[k], o + t[k + 2], o + t[k + 1]) } continue }
    const turn = b1 - b0 > a1 - a0, [r0, r1, s0, s1] = turn ? [b0, b1, a0, a1] : [a0, a1, b0, b1], ax = turn ? -dz : dx, az = turn ? dx : dz, bx = turn ? dx : -dz, bz = turn ? dz : dx, mid = (s0 + s1) / 2, top = h.y + h.top, half = (s1 - s0) / 2, rise = top - y1, e = .35, drop = rise / half * e, W = (r, s, y) => [ax * r + bx * s, y, az * r + bz * s], ln = Math.hypot(rise, half)
    for (const sd of [-1, 1]) { const s = mid + sd * (half + e); face([W(r0 - e, s, y1 - drop), W(r1 + e, s, y1 - drop), W(r1 + e, mid, top), W(r0 - e, mid, top)], [bx * sd * rise / ln, half / ln, bz * sd * rise / ln], ROOF, seed); face([W(r0 - e, s, y1 - drop - .16), W(r1 + e, s, y1 - drop - .16), W(r1 + e, s, y1 - drop), W(r0 - e, s, y1 - drop)], [bx * sd, 0, bz * sd], STONE, seed) }
    for (const [r, sd] of [[r0, -1], [r1, 1]]) face([W(r, s0, y1), W(r, s1, y1), W(r, mid, top)], [ax * sd, 0, az * sd], WALL, seed, [[0, 50], [0, 50], [0, 50]])
  }
  // along the streets: lamps, dashes in the middle, bridges, tunnels. Each metre belongs to the square it lies in
  const x0 = i0 * T, z0 = j0 * T, mine = i => R.X[i] >= x0 && R.X[i] < x0 + T && R.Z[i] >= z0 && R.Z[i] < z0 + T, seen = new Set()
  for (const r of R.within(x0, z0, T)) if (!seen.has(r)) { seen.add(r); const { a, b } = R.ROADS[r]
    let run = 0; for (let i = a; i <= b; i++) {
      const lv = R.LEVEL[i]; run = i > a && lv === R.LEVEL[i - 1] ? run + 1 : 0; if (!mine(i)) continue; const x = R.X[i], z = R.Z[i], y = R.Y[i], tx = R.TX[i], tz = R.TZ[i], w = R.WIDE[i], at = (s, l, up) => { const k = Math.min(b, s); return [R.X[k] - R.TZ[k] * l, R.Y[k] + up, R.Z[k] + R.TX[k] * l] }, k = i - a
      if (R.KIND[i] < 4 && k % 9 === 0 && i + 3 < b && !R.crossing(i + 1, 4)) { const h = s => (lv ? R.Y[s] : R.ground(R.X[s], R.Z[s])) + .03, c = (s, l) => { const q = at(s, l, 0); q[1] = h(s); return q }; face([c(i, -.07), c(i, .07), c(i + 3, .07), c(i + 3, -.07)], [0, 1, 0], PAINT, 0) }
      if (lv >= 0 && R.KIND[i] < 8 && k % 34 === 17 && !R.crossing(i, 5)) { const sd = k % 68 === 17 ? 1 : -1, l = sd * (w + (lv ? 1 : .8)), p = at(i, l, 0), g = lv ? y : R.ground(p[0], p[2]); box(p[0], p[2], g - .3, g + 7.4, .07, .07, tx, tz, POLE); const q = at(i, l - sd * .9, 0); box(q[0], q[2], g + 7.35, g + 7.45, .14, 1.0, tx, tz, POLE); const e = at(i, l - sd * 1.6, 0); box(e[0], e[2], g + 7.24, g + 7.35, .13, .36, tx, tz, LIGHT) }
      if (!lv || run % 4) continue; let e = i; while (e < Math.min(b, i + 4) && R.LEVEL[e] === lv) e++; if (e === i) continue; const over = s => R.ground(R.X[s], R.Z[s]) - R.Y[s], up = [0, 1, 0]
      if (lv > 0) { const l = w + 1.3; face([at(i, -l, 0), at(i, l, 0), at(e, l, 0), at(e, -l, 0)], up, ROAD, 0, [[-l, k], [l, k], [l, k + 4], [-l, k + 4]]); for (const s of [-1, 1]) { const n = [-tz * s, 0, tx * s], m = [tz * s, 0, -tx * s]; face([at(i, l * s, -1.3), at(e, l * s, -1.3), at(e, l * s, 1), at(i, l * s, 1)], n, STONE, 0); const q = (l - .22) * s; face([at(i, q, 0), at(e, q, 0), at(e, q, 1), at(i, q, 1)], m, STONE, 0); face([at(i, q, 1), at(e, q, 1), at(e, l * s, 1), at(i, l * s, 1)], up, STONE, 0) } face([at(i, -l, -1.3), at(i, l, -1.3), at(e, l, -1.3), at(e, -l, -1.3)], [0, -1, 0], STONE, 0); if (run % 36 === 0 && over(i) < -3.5) box(x, z, Math.max(-4, y + over(i) - 1), y - 1.2, .7, w * .7, tx, tz, STONE); continue }
      const l = w + 1, deep = s => over(s) > 6.2, D = deep(i), E = deep(e); { const f = run || i === a ? i : i - 1, u = f < i ? -.03 : 0; face([at(f, -l, u), at(f, l, u), at(e, l, 0), at(e, -l, 0)], up, ROAD, 1, [[-l, k], [l, k], [l, k + 4], [-l, k + 4]]) }
      const rim = (s, sd) => { const p = at(s, l * sd, 0); return clamp(R.ground(p[0], p[2]) - p[1] + .25, .2, 9) }
      for (const s of [-1, 1]) { const m = [tz * s, 0, -tx * s]; if (D || E) { const A = [l * s, 0], B = [l * s, 3.9], C = [l * s * .62, 5.4], N = [0, 5.75]; for (const [p, q, n] of [[A, B, m], [B, C, [m[0] * .7, -.7, m[2] * .7]], [C, N, [m[0] * .2, -.97, m[2] * .2]]]) face([at(i, ...p), at(e, ...p), at(e, ...q), at(i, ...q)], n, TUNNEL, 0, [[k, p[1]], [k + 4, p[1]], [k + 4, q[1]], [k, q[1]]]) } else face([at(i, l * s, 0), at(e, l * s, 0), at(e, l * s, rim(e, s)), at(i, l * s, rim(i, s))], m, STONE, 0) }
      if (D && run % 12 === 0) face([at(i, -.2, 5.6), at(i, .2, 5.6), at(i + 2, .2, 5.6), at(i + 2, -.2, 5.6)], [0, -1, 0], LIGHT, 1)
      if (D !== E) { const s = D ? i : e, d = D ? -1 : 1, n = [R.TX[s] * d, 0, R.TZ[s] * d], o = l + 1.5, t = clamp(over(s) + 1.5, 7.2, 24); for (const q of [-1, 1]) { face([at(s, q * l, 0), at(s, q * o, 0), at(s, q * o, t), at(s, q * l, t)], n, STONE, 0); face([at(s, 0, 5.75), at(s, q * l * .62, 5.4), at(s, q * l, 3.9), at(s, q * l, t), at(s, 0, t)], n, STONE, 0) } }
    } }
  return { p: Float32Array.from(L.p), n: Float32Array.from(L.n), a: Float32Array.from(L.a), i: Uint32Array.from(L.i) }
}

/** red: how far from the edge of the nearest street, -2 to 6 m; green: the same for the cut that leads down to a tunnel */
function edges(i0, j0) {
  const d = new Uint8Array(PX * PX * 2).fill(255), x0 = i0 * T, z0 = j0 * T, m = T / PX, put = (i, e, w, ch, reach) => {
    const ax = R.X[i], az = R.Z[i], bx = R.X[e] - ax, bz = R.Z[e] - az, l2 = bx * bx + bz * bz || 1, g = w + reach, u0 = Math.max(0, Math.floor((Math.min(ax, ax + bx) - g - x0) / m)), u1 = Math.min(PX - 1, Math.ceil((Math.max(ax, ax + bx) + g - x0) / m)), v0 = Math.max(0, Math.floor((Math.min(az, az + bz) - g - z0) / m)), v1 = Math.min(PX - 1, Math.ceil((Math.max(az, az + bz) + g - z0) / m))
    for (let v = v0; v <= v1; v++) { const pz = z0 + (v + .5) * m - az; for (let u = u0, o = (v * PX + u) * 2 + ch; u <= u1; u++, o += 2) { const px = x0 + (u + .5) * m - ax; let t = (px * bx + pz * bz) / l2; if (ch && (t < 0 || t > 1.1)) continue; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px - bx * t, ez = pz - bz * t, q = (Math.sqrt(ex * ex + ez * ez) - w + 2) * 31.875; if (q < d[o]) d[o] = q < 0 ? 0 : q } } }
  for (const r of R.within(x0, z0, T, 14)) { const { a, b } = R.ROADS[r]; for (let i = a; i < b; i += 2) { const x = R.X[i], z = R.Z[i]; if (x < x0 - 16 || x > x0 + T + 16 || z < z0 - 16 || z > z0 + T + 16) continue; const e = Math.min(b, i + 2), lv = R.LEVEL[i]; if (!lv) put(i, e, R.WIDE[i], 0, REACH); else if (lv < 0 && R.ground(x, z) - R.Y[i] < 6.2) put(i, e, R.WIDE[i] + 1, 1, 1) } }
  return d
}

/** the land: a net with a skirt, every `by` steps */
function net(i0, j0, by) {
  const n = NX / by, V = n + 1, p = new Float32Array((V * V + V * 4) * 3), q = new Int8Array((V * V + V * 4) * 4), h = (i, j) => R.corner(i0 * NX + i * by, j0 * NX + j * by), s = S * by; let o = 0
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++, o++) { p[o * 3] = (i0 * NX + i * by) * S; p[o * 3 + 1] = h(i, j); p[o * 3 + 2] = (j0 * NX + j * by) * S; const x = h(i - 1, j) - h(i + 1, j), z = h(i, j - 1) - h(i, j + 1), l = Math.hypot(x, 2 * s, z); q[o * 4] = x / l * 127; q[o * 4 + 1] = 2 * s / l * 127; q[o * 4 + 2] = z / l * 127 }
  for (const f of [k => k, k => n * V + k, k => k * V, k => k * V + n]) for (let k = 0; k <= n; k++, o++) { const a = f(k); p[o * 3] = p[a * 3]; p[o * 3 + 1] = p[a * 3 + 1] - 1.2; p[o * 3 + 2] = p[a * 3 + 2]; for (let c = 0; c < 4; c++) q[o * 4 + c] = q[a * 4 + c] } return { p, q }
}
/** the water: squares of 10 m, only where the land lies below it, or it would run into the tunnels */
function water(i0, j0) { const l = [], s = 4; for (let j = 0; j < NX; j += s) for (let i = 0; i < NX; i += s) { const a = i0 * NX + i, b = j0 * NX + j; if (Math.min(R.corner(a, b), R.corner(a + s, b), R.corner(a, b + s), R.corner(a + s, b + s)) > .15) continue; const x = a * S, z = b * S, e = s * S; l.push(x, 0, z, x, 0, z + e, x + e, 0, z, x + e, 0, z, x, 0, z + e, x + e, 0, z + e) } return Float32Array.from(l) }
globalThis.onmessage = ({ data: { i, j, by, old } }) => { const t = performance.now(), g = net(i, j, by), s = old ? null : solids(i, j), e = old ? null : edges(i, j), w = old ? null : water(i, j), away = [g.p.buffer, g.q.buffer]; if (s) away.push(s.p.buffer, s.n.buffer, s.a.buffer, s.i.buffer, e.buffer, w.buffer); postMessage({ i, j, by, g, s, e, w, ms: performance.now() - t }, away) }
postMessage({ ready: true })
