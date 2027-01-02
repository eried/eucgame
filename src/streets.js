// The ground of a whole town, from open map data (tools/city/bake-town.mjs): the same questions as loop.js answers, for thousands of streets in place of one loop.
// All streets lie one after the other on one long line, s. A street here runs on over corners as long as it goes straight ahead; before and after it there is a bit of empty line, so that a look ahead never lands in another street.
// x east, z south, metres. The land is a grid of STEP metres, flat between its points: what you see (townwork.js) and what the wheel feels are the same.
import { clamp, lerp, smooth, noise } from './util.js'
import { PLACES } from './places.js'

export const TRACK = 8, PLACE = PLACES[TRACK], TOWN = true, DESERT = false, CITY = false, WINTER = !!PLACE.winter, WET = WINTER, HALF = PLACE.half, LANE = PLACE.lane, SHOULDER = 1.7, WATER = -50, PIN = { x: 0, z: 0, r: 0 }, SAND = [], LAKE = { x: 0, z: 0, r: 0 }, VAL = [1, 0]

// ---- the file: a line of JSON, then lists of whole numbers
const fetched = async FILE => {
  if (globalThis.process?.versions?.node) { const fs = 'node:fs', zlib = 'node:zlib', [f, z] = await Promise.all([import(/* @vite-ignore */ fs), import(/* @vite-ignore */ zlib)]), b = z.gunzipSync(f.readFileSync(new URL('../public/' + FILE, import.meta.url))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
  const r = await fetch(new URL(FILE, globalThis.document ? document.baseURI : self.name)); if (!r.ok) throw Error('The town did not arrive. Tap to try again'); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
const [raw, wide] = await Promise.all([fetched('assets/town/tromso.bin'), fetched('assets/town/far.bin')]), n0 = new DataView(raw).getUint32(0, true), HEAD = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n0))), part = k => { const [w, o, l] = HEAD.parts[k]; return new (w === 2 ? Int16Array : Int32Array)(raw, 4 + n0 + o, l) }
export const NAMES = HEAD.names, KINDS = HEAD.kinds, FOOD = HEAD.food, AREAS = HEAD.place, MARKS = HEAD.marks

// ---- the land, one height every 8 m
const GW = HEAD.gw, GH = HEAD.gh, X0 = HEAD.x0, Z0 = HEAD.z0, G = new Float32Array(GW * GH)
{ const d = part('gd'), q = new Int32Array(GW * GH); for (let j = 0, o = 0; j < GH; j++) for (let i = 0; i < GW; i++, o++) { q[o] = d[o] + (i ? q[o - 1] : 0) + (j ? q[o - GW] : 0) - (i && j ? q[o - GW - 1] : 0); G[o] = q[o] / 20 } }
/** the country round the town: a net of lines xs, zs with a height at every crossing (tools/city/bake-far.mjs) */
export const COUNTRY = (() => { const d = new Int16Array(wide), nx = d[0], nz = d[1], H = new Float32Array(nx * nz); for (let j = 0, o = 0; j < nz; j++) for (let i = 0; i < nx; i++, o++) H[o] = d[2 + nx + nz + o] / 2 + (i ? H[o - 1] : j ? H[o - nx] : 0); return { xs: d.subarray(2, 2 + nx), zs: d.subarray(2 + nx, 2 + nx + nz), H } })()
const country = (x, z) => { const { xs, zs, H } = COUNTRY, find = (l, v) => { let a = 0, b = l.length - 1; while (b - a > 1) { const m = a + b >> 1; l[m] <= v ? a = m : b = m } return [a, clamp((v - l[a]) / (l[a + 1] - l[a]), 0, 1)] }, [i, u] = find(xs, x), [j, v] = find(zs, z), o = j * xs.length + i, w = xs.length; return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + w] * (1 - u) + H[o + w + 1] * u) * v }
/** the land before any street was built, m above the sea. Outside the map of the town it goes over into the country round it */
export function land(x, z) {
  const ex = clamp(x, X0 + HEAD.cell, X0 + (GW - 2) * HEAD.cell), ez = clamp(z, Z0 + HEAD.cell, Z0 + (GH - 2) * HEAD.cell); if (ex !== x || ez !== z) return country(x, z) + (land(ex, ez) - country(ex, ez)) * Math.exp(-Math.hypot(x - ex, z - ez) / 90)
  const u = clamp((x - X0) / HEAD.cell - .5, 0, GW - 1.001), v = clamp((z - Z0) / HEAD.cell - .5, 0, GH - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * GW + i
  const h = (G[o] * (1 - a) + G[o + 1] * a) * (1 - b) + (G[o + GW] * (1 - a) + G[o + GW + 1] * a) * b; return h < .5 ? h * 5 - 2 : h                  // the shore falls away into the water
}

// ---- streets: pieces between corners are tied together where one runs on into the other
const PRE = 24, POST = 80
const eh = part('eh'), ep = part('ep'), P = []; for (let i = 0, q = 0; i < eh.length; i += 8) { let x = 0, z = 0, y = 0; const p = []; for (let k = 0; k < eh[i]; k++, q += 3) { x += ep[q]; z += ep[q + 1]; y += ep[q + 2]; p.push([x / 8, z / 8, y / 10]) } P.push({ p, a: eh[i + 1], b: eh[i + 2], k: eh[i + 3], w: eh[i + 4] / 20, n: eh[i + 5], l: eh[i + 7], A: null, B: null }) }
{ const at = new Map(), add = (c, e, end) => { let l = at.get(c); if (!l) at.set(c, l = []); const q = e.p, i = end ? q.length - 1 : 0, o = end ? Math.max(0, i - 2) : Math.min(q.length - 1, 2), dx = q[o][0] - q[i][0], dz = q[o][1] - q[i][1], m = Math.hypot(dx, dz) || 1; l.push({ e, end, x: dx / m, z: dz / m }) }; for (const e of P) if (e.a !== e.b) { add(e.a, e, 0); add(e.b, e, 1) }
  for (const l of at.values()) { const c = []; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (l[i].e !== l[j].e) { const d = l[i].x * l[j].x + l[i].z * l[j].z; if (d < -.72) c.push([d - (l[i].e.n && l[i].e.n === l[j].e.n ? .5 : 0) - (l[i].e.k === l[j].e.k ? .1 : 0), l[i], l[j]]) } c.sort((a, b) => a[0] - b[0]); const used = new Set(); for (const [, a, b] of c) if (!used.has(a) && !used.has(b)) { used.add(a); used.add(b); a.e[a.end ? 'B' : 'A'] = [b.e, b.end]; b.e[b.end ? 'B' : 'A'] = [a.e, a.end] } } }
/** the streets: first and last real metre on the line */
export const ROADS = []
/** the crossings along each street: [number of the crossing, where on the line], first to last. Streets that meet share the number */
export const KNOTS = []
const done = new Set(), runs = []
for (const e0 of P) { if (done.has(e0)) continue; let e = e0, end = 0; for (const seen = new Set([e]); ;) { const n = end ? e.B : e.A; if (!n || seen.has(n[0])) break; seen.add(n[0]); e = n[0]; end = n[1] ? 0 : 1 }       // back to its beginning, then all the way along
  const run = []; let way = end ? 1 : 0; for (; e && !done.has(e);) { done.add(e); run.push([e, way]); const n = way ? e.A : e.B; if (!n) break; e = n[0]; way = n[1] } runs.push(run) }
let total = 0; for (const r of runs) { let l = 0; for (const [e] of r) for (let i = 1; i < e.p.length; i++) l += Math.hypot(e.p[i][0] - e.p[i - 1][0], e.p[i][1] - e.p[i - 1][1]); r.n = Math.max(3, Math.round(l) + 1); r.l = l; total += PRE + r.n + POST }
export const N = total, LENGTH = total
export const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), TX = new Float32Array(N), TZ = new Float32Array(N), CURV = new Float32Array(N), GRADE = new Float32Array(N), WIDE = new Float32Array(N).fill(3), BANK = new Uint8Array(0), PATH = new Uint8Array(N)
/** the number of the street, what kind it is, its name; level: 0 on the ground, 1 bridge, -1 tunnel */
export const ROAD = new Uint16Array(N), KIND = new Uint8Array(N), NAME = new Uint16Array(N), LEVEL = new Int8Array(N)
{ let o = 0; for (const [id, r] of runs.entries()) {
  const a = o + PRE, b = a + r.n - 1, pts = [], own = []; for (const [e, back] of r) { const q = back ? [...e.p].reverse() : e.p; q.forEach((p, i) => { if (i || !pts.length) { pts.push(p); own.push(e) } }) }
  let j = 1, d0 = 0, d1 = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]); for (let i = 0; i < r.n; i++) { const s = i / (r.n - 1) * r.l; while (d1 < s && j < pts.length - 1) { d0 = d1; j++; d1 += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]) } const f = d1 > d0 ? clamp((s - d0) / (d1 - d0)) : 0, u = pts[j - 1], v = pts[j], e = own[j], k = a + i; X[k] = lerp(u[0], v[0], f); Z[k] = lerp(u[1], v[1], f); Y[k] = e.l < 0 ? lerp(u[2], v[2], f) : Math.max(1.3, lerp(u[2], v[2], f)); WIDE[k] = e.w; KIND[k] = e.k; NAME[k] = e.n; LEVEL[k] = e.l }
  const soft = (V, n) => { for (let t = 0; t < n; t++) { let was = V[a]; for (let i = a + 1; i < b; i++) { const v = V[i]; V[i] = (was + 2 * v + V[i + 1]) / 4; was = v } } }; soft(X, 9); soft(Z, 9); soft(Y, 45); soft(WIDE, 9)      // the map has sharp corners and steps, a street has not
  for (let i = a; i <= b; i++) { const p = Math.max(a, i - 1), q = Math.min(b, i + 1), l = Math.hypot(X[q] - X[p], Z[q] - Z[p]) || 1; TX[i] = (X[q] - X[p]) / l; TZ[i] = (Z[q] - Z[p]) / l; GRADE[i] = (Y[q] - Y[p]) / l } for (let i = a; i <= b; i++) { const p = Math.max(a, i - 4), q = Math.min(b, i + 4); CURV[i] = q > p ? Math.asin(clamp(TX[p] * TZ[q] - TZ[p] * TX[q], -1, 1)) / (q - p) : 0 }
  for (const [c, from, to] of [[a, o, a], [b, b + 1, b + 1 + POST]]) for (let i = from; i < to; i++) { const d = i - c; X[i] = X[c] + TX[c] * d; Z[i] = Z[c] + TZ[c] * d; Y[i] = Y[c]; TX[i] = TX[c]; TZ[i] = TZ[c]; WIDE[i] = WIDE[c]; KIND[i] = KIND[c]; NAME[i] = NAME[c]; LEVEL[i] = LEVEL[c] }
  { const k = [], put = (id, l) => k.push([id, a + clamp(l / (r.l || 1)) * (r.n - 1)]); let l = 0; for (const [e, back] of r) { if (!k.length) put(back ? e.b : e.a, 0); for (let i = 1; i < e.p.length; i++) l += Math.hypot(e.p[i][0] - e.p[i - 1][0], e.p[i][1] - e.p[i - 1][1]); put(back ? e.a : e.b, l) } KNOTS.push(k) }
  ROADS.push({ a, b }); ROAD.fill(id, o, b + 1 + POST); o = b + 1 + POST
} }

// a street that runs right over the mouth of a tunnel is a bridge there, also when the map does not say so
// a bridge never dives into the water it crosses: it runs at least as high as the line between its two banks. It starts to rise up to 14 m before, but not where another street joins
for (const { a, b } of ROADS) for (let i = a; i <= b; i++) if (LEVEL[i] > 0) {
  let j = i; while (j < b && LEVEL[j + 1] > 0) j++; let s = Math.max(a, i - 14), e = Math.min(b, j + 14); const over = k => Y[s] + (Y[e] - Y[s]) * (k - s) / Math.max(1, e - s) - Y[k], dip = () => { let d = 0; for (let k = i; k <= j; k++) d = Math.max(d, over(k)); return d }
  if (dip() > .7) {
    const met = []; for (const q of ROADS) if (q.a !== a) for (let k = q.a; k <= q.b; k += 6) if (Math.min(Math.abs(X[k] - X[s]), Math.abs(X[k] - X[e])) < 45 && Math.min(Math.abs(Z[k] - Z[s]), Math.abs(Z[k] - Z[e])) < 45) for (let m = Math.max(q.a, k - 3); m <= Math.min(q.b, k + 3); m++) met.push(m)
    const joins = k => met.some(m => Math.hypot(X[m] - X[k], Z[m] - Z[k]) < 5 && Math.abs(Y[m] - Y[k]) < .6); for (let k = i; k >= s; k--) if (joins(k)) { s = k; break } for (let k = j; k <= e; k++) if (joins(k)) { e = k; break }
    if (e - s > 6 && dip() > .5) { const up = []; for (let k = s; k <= e; k++) up.push(Math.max(0, over(k))); up.forEach((d, n) => Y[s + n] += d); for (let k = Math.max(a, s - 1); k <= Math.min(b, e + 1); k++) { const p = Math.max(a, k - 1), q = Math.min(b, k + 1); GRADE[k] = (Y[q] - Y[p]) / (Math.hypot(X[q] - X[p], Z[q] - Z[p]) || 1) } }
  } i = j }
for (const { a, b } of ROADS) for (let s = a + 1; s <= b; s++) if (LEVEL[s] < 0 !== LEVEL[s - 1] < 0) for (const q of ROADS) if (q.a !== a) for (let i = q.a; i <= q.b; i += 6) if (Math.abs(X[i] - X[s]) < 16 && Math.abs(Z[i] - Z[s]) < 16 && Y[i] - Y[s] > 5) for (let k = Math.max(q.a, i - 6); k <= Math.min(q.b, i + 6); k++) if (!LEVEL[k] && Math.hypot(X[k] - X[s], Z[k] - Z[s]) < 13) LEVEL[k] = 1

/** a bridge that starts in the middle of a street begins at its edge; and under every bridge there is room for a van and for a rider who stands: the path over it climbs, and where it is too short for that the street below dips */
{ const ROOM = 5.2, C = 16, x0 = -9000, W = 1200, cell = (x, z) => clamp(Math.floor((x - x0) / C), 0, W - 1) * W + clamp(Math.floor((z - x0) / C), 0, W - 1), ups = new Map(), mark = new Uint8Array(W * W)
  for (const { a, b } of ROADS) for (let i = a; i <= b; i++) if (LEVEL[i] > 0) { const k = cell(X[i], Z[i]); ups.has(k) ? ups.get(k).push(i) : ups.set(k, [i]); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) mark[clamp(k + u * W + v, 0, W * W - 1)] = 1 }
  const low = new Map(), near = (i, f) => { const k = cell(X[i], Z[i]); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const j of ups.get(k + u * W + v) || []) if (ROAD[j] !== ROAD[i]) f(j, Math.hypot(X[j] - X[i], Z[j] - Z[i])) }
  for (const { a, b } of ROADS) for (let m = a; m <= b; m += 8) if (mark[cell(X[m], Z[m])]) for (let i = m, e = Math.min(b, m + 7); i <= e; i++) if (LEVEL[i] <= 0) near(i, (j, d) => { const g = Y[j] - Y[i]; if (g < 1.1 && d < WIDE[i] + WIDE[j] + 1.4 && Math.abs(g) < 1.1 && !LEVEL[i]) low.set(j, -1); else if (g > 0 && g < ROOM && d < 1.2 && !(low.get(j)?.g < g)) low.set(j, { i, g }) })
  const of = i => ROADS[ROAD[i]], bend = (at, by, steep) => { const { a, b } = of(at), K = KNOTS[ROAD[at]].map(k => k[1]), lo = Math.max(a, ...K.filter(k => k < at - 1)), hi = Math.min(b, ...K.filter(k => k > at + 1)), T = 4, most = steep * Math.max(0, Math.min(at - lo, hi - at) - T) / 1.57, h = Math.sign(by) * Math.min(Math.abs(by), most); if (Math.abs(h) < .05) return 0
    const far = Math.min(90, Math.max(12, Math.abs(h) / steep * 1.57 * 1.25)); for (const [end, d] of [[lo, -1], [hi, 1]]) { const l = Math.min(far, Math.abs(end - at) - T); for (let k = d < 0 ? 0 : 1; k <= l + T; k++) { const u = clamp((k - T) / l); Y[at + d * k] += h * (.5 + .5 * Math.cos(Math.PI * u)) } } for (let i = Math.max(a, at - 100); i <= Math.min(b, at + 100); i++) { const p = Math.max(a, i - 1), q = Math.min(b, i + 1); GRADE[i] = (Y[q] - Y[p]) / (Math.hypot(X[q] - X[p], Z[q] - Z[p]) || 1) } return h }
  for (const [j, o] of low) if (o === -1) LEVEL[j] = 0
  for (const [j, o] of [...low].filter(q => q[1] !== -1).sort((p, q) => p[1].g - q[1].g)) { let need = ROOM - (Y[j] - Y[o.i]); if (need < .1 || !LEVEL[j]) continue; need -= bend(j, need, KIND[j] >= 7 ? .16 : .07); if (need > .1) bend(o.i, -need, KIND[o.i] >= 7 ? .14 : .08) }
}

/** 1 where the land is laid level with the street: on the ground, and the first metres into a bridge or a tunnel, or the wheel meets a step there */
/** 1 where a tunnel lies just under another street: the land stays closed above it and the tunnel gets a flat ceiling. Open to the sky, the cut went right through the asphalt */
export const LID = new Uint8Array(N); { const C = 24, G = new Map(), cell = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C), hit = new Map(); for (const { a, b } of ROADS) for (let i = a; i <= b; i++) if (LEVEL[i] < 0) { const k = cell(X[i], Z[i]); G.has(k) ? G.get(k).push(i) : G.set(k, [i]) }
  for (const { a, b } of ROADS) for (let k = a; k <= b; k++) if (!LEVEL[k]) { const c = cell(X[k], Z[k]); for (const u of [0, -4096, 4096]) for (const v of [0, -1, 1]) for (const i of G.get(c + u + v) || []) { const d = Y[k] - Y[i]; if (d > 2.4 && d < 6.6 && ROAD[i] !== ROAD[k] && Math.hypot(X[i] - X[k], Z[i] - Z[k]) < WIDE[k] + 1.1) { LID[i] = 1; hit.set(ROAD[i], 1) } } }
  for (const r of hit.keys()) { const { a, b } = ROADS[r]; let was = -99; for (let i = a; i <= b; i++) if (LID[i]) { if (i - was > 1 && i - was < 7) for (let k = was + 1; k < i; k++) if (LEVEL[k] < 0) LID[k] = 1; was = i } } }
const FLAT = new Uint8Array(N), MOUTH = new Uint8Array(N); { const M = 5; for (const { a, b } of ROADS) for (let i = a; i <= b; i++) if (!LEVEL[i]) for (let k = Math.max(a, i - M); k <= Math.min(b, i + M); k++) if (LEVEL[k] >= 0 || !LID[k] && !LID[k - 1] && !LID[k - 2] && !LID[k - 3] && !LID[k + 1] && !LID[k + 2] && !LID[k + 3]) FLAT[k] = 1; for (const { a, b } of ROADS) for (let i = a + 1; i <= b; i++) if (!LEVEL[i] !== !LEVEL[i - 1]) for (let k = 0; k < 7; k++) { const o = LEVEL[i] ? i - 1 - k : i + k; if (o >= a && o <= b) MOUTH[o] = Math.max(MOUTH[o], 7 - k) } }      // MOUTH: 7 beside a bridge or a tunnel, 0 from 7 m on

/** Road frame at s: position, forward (tx,tz), right = (-tz, tx) */
export function frame(s, o = {}) {
  s = clamp(s, 0, N - 2); const i = Math.floor(s), j = ROAD[i + 1] === ROAD[i] ? i + 1 : i, f = s - i
  o.x = lerp(X[i], X[j], f); o.y = lerp(Y[i], Y[j], f); o.z = lerp(Z[i], Z[j], f); o.tx = lerp(TX[i], TX[j], f); o.tz = lerp(TZ[i], TZ[j], f); const l = Math.sqrt(o.tx * o.tx + o.tz * o.tz) || 1; o.tx /= l; o.tz /= l
  o.curv = lerp(CURV[i], CURV[j], f); o.bank = 0; o.grade = lerp(GRADE[i], GRADE[j], f); o.half = lerp(WIDE[i], WIDE[j], f); o.path = 0; o.level = LEVEL[i]; o.s = s; return o
}
export const heading = s => { const f = frame(s); return Math.atan2(f.tx, -f.tz) }
/** d metres on along the same street, not past its end */
export const along = (s, d) => { const r = ROADS[ROAD[Math.floor(clamp(s, 0, N - 1))]]; return clamp(s + d, r.a, r.b) }

// ---- which streets are near: every second metre of them in squares of 16 m
const CELL = 16, CW = Math.ceil(GW * HEAD.cell / CELL) + 1, CH = Math.ceil(GH * HEAD.cell / CELL) + 1, first = new Uint32Array(CW * CH + 1), cellOf = i => Math.floor((Z[i] - Z0) / CELL) * CW + Math.floor((X[i] - X0) / CELL), eachReal = f => { for (const r of ROADS) for (let i = r.a; i <= r.b; i += 2) f(i) }
eachReal(i => first[cellOf(i) + 1]++); for (let i = 1; i < first.length; i++) first[i] += first[i - 1]; const list = new Uint32Array(first[CW * CH]); { const at = first.slice(); eachReal(i => { list[at[cellOf(i)]++] = i }) }
const F = { n: 0, i: new Int32Array(48), d: new Float64Array(48) }
/** the nearest metre of every street within reach (16 m or more), in F. up: only those on this level, or 'flat': only those the land is laid level with */
function gather(x, z, up, ring = 1) {
  F.n = 0; const cx = Math.floor((x - X0) / CELL), cz = Math.floor((z - Z0) / CELL)
  for (let j = Math.max(0, cz - ring); j <= Math.min(CH - 1, cz + ring); j++) for (let c = Math.max(0, cx - ring), e = Math.min(CW - 1, cx + ring); c <= e; c++) for (let q = first[j * CW + c], end = first[j * CW + c + 1]; q < end; q++) {
    const i = list[q]; if (up !== undefined && (up === 'flat' ? !FLAT[i] : LEVEL[i] !== up)) continue; const dx = X[i] - x, dz = Z[i] - z, d = dx * dx + dz * dz, r = ROAD[i]; let k = 0; while (k < F.n && ROAD[F.i[k]] !== r) k++
    if (k === F.n) { if (k === 48) continue; F.n++; F.d[k] = 1e18 } if (d < F.d[k]) { F.d[k] = d; F.i[k] = i }
  }
  return F
}
/** how high the rider is, so that a question without a street finds the right one of two that cross */
let here = 0, still = false
/** for who builds the town and rides nowhere: a question without a street is asked from the ground at that place. It was asked from sea level, and above 5 m a path 20 m off was nearer than the street one stood on: fences and garages stood in the road */
export const onLand = () => { still = true }
/** the nearest point of the streets: s, how far to the right of it, lat, and its frame f. hint: the s of a moment ago */
export function project(x, z, hint) {
  const from = hint === undefined ? -1 : clamp(Math.round(hint), 0, N - 1), mine = from < 0 ? -1 : ROAD[from], y = from < 0 ? still ? land(x, z) : here : here = Y[from]; let b = -1, best = 1e9
  gather(x, z); for (let k = 0; k < F.n; k++) { const i = F.i[k], up = Math.abs(Y[i] - y); if (from >= 0 && ROAD[i] !== mine && up > (LEVEL[i] === LEVEL[from] ? 3.5 : 1.2)) continue; const v = Math.sqrt(F.d[k]) - WIDE[i] + (up > 5 ? 30 : 0) - (ROAD[i] === mine && Math.abs(i - from) < 40 ? 1.2 : 0); if (v < best) { best = v; b = i } }
  if (b < 0 && from >= 0) { const r = ROADS[mine]; b = clamp(from, r.a, r.b); let bd = 1e18; for (let i = Math.max(r.a, b - 20); i <= Math.min(r.b, b + 20); i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; b = i } } }
  for (let ring = 3; b < 0 && ring < 80; ring *= 3) { gather(x, z, undefined, ring); for (let k = 0; k < F.n; k++) if (F.d[k] < best || b < 0) { best = F.d[k]; b = F.i[k] } } if (b < 0) b = ROADS[0].a
  const r = ROADS[ROAD[b]], s = clamp(b + clamp((x - X[b]) * TX[b] + (z - Z[b]) * TZ[b], -2, 2), r.a, r.b), f = frame(s), ex = x - f.x, ez = z - f.z, lat = ex * -f.tz + ez * f.tx, d = Math.hypot(ex, ez); return { s, lat: d > Math.abs(lat) + .5 ? Math.sign(lat || 1) * d : lat, f }
}

// ---- the ground: the land, flattened under the streets
/** halfway between two streets both say the same, at the edge of one the other says nothing: where they changed over at once, the bank between them had teeth */
const between = (i, e, most) => { const o = LEVEL[i] ? Math.max(-.01, e + .6) : e; return smooth(0, 1, (o - most) / Math.max(.5, o + most)) }
/** land with the streets laid into it, worked out anew */
export function shape(x, z) {
  gather(x, z, 'flat'); let free = 1, w = 0, h = 0, own = -1, most = 5.5, yo = 0
  // under its own asphalt a street has the say; one that runs by higher up or lower down has none there, and the first metres of a tunnel below a street neither
  for (let k = 0; k < F.n; k++) { const i = F.i[k], e = Math.sqrt(F.d[k]) - WIDE[i], o = LEVEL[i] ? Math.max(-.01, e + .6) : e; if (o < most) { most = o; own = k; yo = Y[i] } }
  const say = .999 * (1 - smooth(1.8, 5.5, most))      // beside it the slope to a street above begins by degrees: with a sharp edge it stood there in teeth
  for (let k = 0; k < F.n; k++) { const i = F.i[k], dx = x - X[i], dz = z - Z[i], a = clamp(dx * TX[i] + dz * TZ[i], -1.5, 1.5), d = Math.hypot(dx - TX[i] * a, dz - TZ[i] * a), q = 1 - smooth(WIDE[i] + 2.2, WIDE[i] + 9, d); if (q <= 0) continue; free *= 1 - q; const u = q * q / (1 + Math.max(0, d - WIDE[i])) * (own < 0 || k === own ? 1 : 1 - say * between(i, Math.sqrt(F.d[k]) - WIDE[i], most) * smooth(.4, 1.2, Math.abs(Y[i] - yo))); w += u; h += u * (Y[i] + GRADE[i] * a) }
  const l = land(x, z), g = w ? l * free + h / w * (1 - free) : l
  // the land never comes up through the deck of a bridge. It goes down by degrees where the deck begins, so there is no step
  let cap = 1e9; gather(x, z, 1); for (let k = 0; k < F.n; k++) { const i = F.i[k], a = (x - X[i]) * TX[i] + (z - Z[i]) * TZ[i], d = Math.sqrt(F.d[k]) - WIDE[i], r = ROADS[ROAD[i]]; if (Math.abs(a) > 1.2 || d > 3.6) continue; let m = 0; while (m < 6 && i - m > r.a && i + m < r.b && LEVEL[i - m] > 0 && LEVEL[i + m] > 0) m++; const c = Y[i] - .02 - .09 * m + Math.max(0, d - 1.3) * .5; if (g > c && g < Y[i] + 2.5) cap = Math.min(cap, c) }
  return Math.min(g, cap)
}
export const STEP = 2.5
const CELLS = new Map(), BLOCK = 32, corner = (i, j) => { const key = (i >> 5) * 65536 + (j >> 5); let c = CELLS.get(key); if (!c) { if (CELLS.size > 400) CELLS.clear(); CELLS.set(key, c = new Float32Array(BLOCK * BLOCK).fill(NaN)) } const o = (j & 31) * BLOCK + (i & 31), v = c[o]; return v === v ? v : c[o] = shape(i * STEP, j * STEP) }
export { corner }
export function ground(x, z) { const u = x / STEP, v = z / STEP, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = corner(i + 1, j), q = corner(i, j + 1); if (a + b <= 1) { const o = corner(i, j); return o + (p - o) * a + (q - o) * b } const e = corner(i + 1, j + 1); return e + (q - e) * (1 - a) + (p - e) * (1 - b) }
for (let i = 0; i < N; i++) if (LID[i] && !LID[i - 1]) { let e = i; while (LID[e + 1]) e++; const low = k => ground(X[k], Z[k]) - Y[k] < 2.3; let a = i, b = e; while (a <= b && low(a)) LID[a++] = 0; while (b > a && low(b)) LID[b--] = 0; const r = ROADS[ROAD[i]], buried = k => [-.7, 0, .7].some(f => ground(X[k] - TZ[k] * WIDE[k] * f, Z[k] + TX[k] * WIDE[k] * f) - Y[k] > .22); for (const d of [-1, 1]) { let k = d < 0 ? a : b; while (k > r.a && k < r.b && LEVEL[k] < 0) k += d; let n = 0; while (n < 7 && k - d * 4 > r.a && k + d * 4 < r.b && k + d * 4 > r.a && !LEVEL[k] && buried(k)) { LEVEL[k] = -1; n++; k += d } if (d < 0 ? LID[k + n + 1] || n : n) for (let m = 0; m < 3 && !LEVEL[k]; m++, k += d) LEVEL[k] = -1 } i = e }      // its mouth is where there is room to ride in
/** Ground height. pr = project(x,z): on a bridge or in a tunnel its own floor counts */
export function height(x, z, pr = project(x, z)) { const f = pr.f; if (f.level && (f.level < 0 || Math.abs(pr.lat) < f.half + 1.5)) return f.y; const g = ground(x, z), m = MOUTH[Math.floor(f.s)]; return m && Math.abs(pr.lat) < f.half ? g + (f.y - g) * m / 7 : g }
const NR = { x: 0, y: 1, z: 0 }
export function normalAt(x, z, hint, o = NR) { const e = .9, h = (a, b) => height(a, b, project(a, b, hint)), dx = h(x + e, z) - h(x - e, z), dz = h(x, z + e) - h(x, z - e), l = Math.hypot(dx, 2 * e, dz); o.x = -dx / l; o.y = 2 * e / l; o.z = -dz / l; return o }
export const sand = () => 0, sandy = () => false, forest = () => 0
export const surface = (lat, s = 0) => { const i = Math.round(clamp(s, 0, N - 1)), e = Math.abs(lat) - WIDE[i]; return e <= .1 || LEVEL[i] ? 'road' : e <= 2.2 ? 'gravel' : 'grass' }
/** walls of a tunnel, railings of a bridge */
export const RAIL = [LEVEL, LEVEL], railPost = () => false, railAt = s => LEVEL[clamp(Math.floor(s), 0, N - 1)] !== 0, railLat = s => WIDE[clamp(Math.floor(s), 0, N - 1)] + 1, RAIL_LAT = HALF + 1

// ---- houses: corners, ground, eaves and top. In squares of 200 m
export const TILE = 200, HOUSES = new Map(), LAMPS = new Map(), TREES = new Map(), key = (i, j) => i + ',' + j
const into = (m, x, z, v) => { const k = key(Math.floor(x / TILE), Math.floor(z / TILE)); m.has(k) ? m.get(k).push(v) : m.set(k, [v]) }
/** thirteen outlines of the map cross themselves, and one of their walls was seen from behind, so it was not there: the corners are put in an order that does not */
const TANGLED = new Set([8473, 11079, 2218, 2530, 1578, 3637, 7957, 7719, 4739, 7960, 7961, 10336, 11245]), untangle = p => { const n = p.length / 2, q = Array.from({ length: n }, (_, i) => [p[i * 2], p[i * 2 + 1]]), o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), area = l => l.reduce((s, a, i) => s + a[0] * l[(i + 1) % n][1] - l[(i + 1) % n][0] * a[1], 0)
  again: for (let t = 0; t < 40; t++) { for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = q[i], b = q[i + 1], c = q[j], d = q[(j + 1) % n]; if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) { q.splice(i + 1, j - i, ...q.slice(i + 1, j + 1).reverse()); continue again } } break }
  return Float32Array.from((area(q) * WAY < 0 ? q.reverse() : q).flat()) }, WAY = 1
/** four parts of the map that stand for the most part inside a bigger house: their roofs came out of its walls */
const INSIDE = new Set([3641, 17369, 926, 1673])
{ const bh = part('bh'), bp = part('bp'), twice = new Set(); for (let i = 0, q = 0, x = 0, z = 0; i < bh.length; i += 5) { const p = new Float32Array(bh[i] * 2); for (let k = 0; k < p.length; k += 2, q += 2) { x += bp[q]; z += bp[q + 1]; p[k] = x / 4; p[k + 1] = z / 4 } let A = 0; for (let k = 0, n = p.length; k < n; k += 2) A += p[k] * p[(k + 3) % n] - p[(k + 2) % n] * p[k + 1]; if (Math.abs(A) < 28 && bh[i + 4] !== 4) continue /* a kiosk or a stairway of the map, smaller than 14 square metres: with a door, windows and a chimney it was a doll's house on the pavement */; const less = Math.abs(A) < 60 ? Math.max(0, bh[i + 2] / 10 - 3) : 0 /* so small a house has one floor: with two it stood in the field like a slice of bread */; const same = bh[i + 4] + ':' + p.join(); if (twice.has(same) || INSIDE.has(i / 5)) continue /* the hospital is in the map twice: two walls in one place tore each other into stripes */; twice.add(same); if (p.length) into(HOUSES, p[0], p[1], { p: TANGLED.has(i / 5) ? untangle(p) : p, y: bh[i + 1] / 10, eave: bh[i + 2] / 10 - less, top: bh[i + 3] / 10 - less, k: bh[i + 4], id: i / 5 }) }
  for (const [k, m] of [['la', LAMPS], ['tr', TREES]]) { const a = part(k); for (let i = 0; i < a.length; i += 2) into(m, a[i] / 4, a[i + 1] / 4, [a[i] / 4, a[i + 1] / 4]) } }
/** the trees of a square: those of the map, and a birch in every second garden. [x, z, how big, 0 to 1] */
const onPath = (x, z) => { for (const n of within(x - 4, z - 4, 8)) for (let i = ROADS[n].a; i <= ROADS[n].b; i++) if (!LEVEL[i] && Math.abs(X[i] - x) < 6 && Math.hypot(X[i] - x, Z[i] - z) < WIDE[i] + .5) return true; return false }      // the path right under it too, not only the street next to it: a birch grew in the middle of one
export const trunks = key => { const l = (TREES.get(key) || []).filter(([x, z]) => { const q = project(x, z); if (Math.abs(q.lat) <= WIDE[clamp(Math.round(q.s), 0, N - 1)] + .9) return false; return !onPath(x, z) }).map(([x, z]) => [x, z, Math.abs(x * 7.3 + z * 3.1) % 1]); for (const h of HOUSES.get(key) || []) if (h.k < 3 && h.id % 5 < 2) { const [x, z, u, w] = h.p, d = Math.hypot(u - x, w - z) || 1, X1 = x - (u - x) / d * 2.6 + (w - z) / d * 2.6, Z1 = z - (w - z) / d * 2.6 - (u - x) / d * 2.6, q = project(X1, Z1); if (Math.abs(q.lat) > WIDE[clamp(Math.round(q.s), 0, N - 1)] + 2.8 && !onPath(X1, Z1)) l.push([X1, Z1, h.id % 10 / 10]) } return l }
/** does a street lamp stand at metre i of the long line, k metres into its street? How far beside the middle, or 0 */
const onDeck = (i, l) => { gather(X[i] - TZ[i] * l, Z[i] + TX[i] * l, LEVEL[i]); for (let k = 0; k < F.n; k++) if (ROAD[F.i[k]] !== ROAD[i] && Math.sqrt(F.d[k]) < WIDE[F.i[k]] + .25) return false; return true }
/** may a lamp stand l beside metre i? Not in the way of another street or path, and not under a bridge: it came up through the deck */
const place = (i, l) => { const x = X[i] - TZ[i] * l, z = Z[i] + TX[i] * l; for (const n of within(x - 6, z - 6, 12)) { const { a, b } = ROADS[n]; if (n === ROAD[i]) continue; for (let e = a; e <= b; e++) { const d = Math.hypot(X[e] - x, Z[e] - z); if (LEVEL[e] > 0 ? Y[e] > Y[i] + 2 && d < WIDE[e] + 1.9 : !LEVEL[e] && d < WIDE[e] + (KIND[e] < 8 ? 3.4 : 2.55) /* so narrow a strip between two ways is tarmac too, and the corner is rounded off: some stood in the middle of the roadway */) return false } } return true }, spots = new Map()
/** is there a garage right behind this spot? A lamp stood before its doors */
const blocks = (i, l) => { const x = X[i] - TZ[i] * l, z = Z[i] + TX[i] * l, a = Math.floor(x / TILE), b = Math.floor(z / TILE); for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) for (const { k, p } of HOUSES.get(key(a + u, b + v)) || []) if (k === 4 && Math.abs(p[0] - x) < 25 && Math.abs(p[1] - z) < 25) for (let j = 0, n = p.length; j < n; j += 2) { const ax = p[j], az = p[j + 1], bx = p[(j + 2) % n] - ax, bz = p[(j + 3) % n] - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1); if (Math.hypot(ax + bx * t - x, az + bz * t - z) < 6) return true } return false }
const street = (i, l) => { let q = spots.get(i); if (q === undefined) spots.set(i, q = place(i, l) && !blocks(i, l) ? l : place(i, -l) && !blocks(i, -l) ? -l : 0); return q }
export const lampAt = (i, k) => k % 34 !== 17 || KIND[i] >= 8 || LEVEL[i] ? high(i, k) : crossing(i, 5) ? 0 : street(i, (k % 68 === 17 ? 1 : -1) * (WIDE[i] + .4))
const high = (i, k) => LEVEL[i] > 0 && KIND[i] < 8 && k % 34 === 17 ? (l => onDeck(i, l) ? l : onDeck(i, -l) ? -l : 0)((k % 68 === 17 ? 1 : -1) * (WIDE[i] + 1.46)) /* on a bracket outside the wall, not on the roadway.*/ /* a cycle bridge beside it does not put its lamps out */ : LEVEL[i] >= 0 && KIND[i] < 8 && k % 34 === 17 && !crossing(i, 5) ? (k % 68 === 17 ? 1 : -1) * (WIDE[i] + (LEVEL[i] ? 1.46 : .4)) : 0
/** the metre of a street with this name that is nearest to a place */
export function find(name, x = 0, z = 0) { const n = NAMES.indexOf(name); let b = -1, d = 1e18; for (const r of ROADS) for (let i = r.a; i <= r.b; i += 3) if (NAME[i] === n) { const q = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (q < d) { d = q; b = i } } return b }
export const START = (() => { const p = FOOD.find(f => /Stortorget/.test(f[2])); return Math.max(0, find('Storgata', p?.[0], p?.[1])) })()
/** the streets that come within m metres of a square */
export function within(x0, z0, size, m = 0) { const l = new Set(); for (let j = Math.max(0, Math.floor((z0 - m - Z0) / CELL)); j <= Math.min(CH - 1, Math.floor((z0 + size + m - Z0) / CELL)); j++) for (let i = Math.max(0, Math.floor((x0 - m - X0) / CELL)); i <= Math.min(CW - 1, Math.floor((x0 + size + m - X0) / CELL)); i++) for (let q = first[j * CW + i], e = first[j * CW + i + 1]; q < e; q++) l.add(ROAD[list[q]]); return l }
/** the other half of a wide road that runs beside this one the other way: [how far to the right of metre i its middle lies, which road], or null */
const TWINS = new Map(), twin = i => { let q = TWINS.get(i); if (q !== undefined) return q; q = null; gather(X[i], Z[i], LEVEL[i]); let best = 1e9; for (let k = 0; k < F.n; k++) { const e = F.i[k], d = F.d[k]; if (ROAD[e] === ROAD[i] || KIND[e] >= 6 || d > best || d > (WIDE[i] + WIDE[e] + .6) ** 2 || d < 4 || TX[e] * TX[i] + TZ[e] * TZ[i] > -.97) continue; best = d; q = [(X[e] - X[i]) * -TZ[i] + (Z[e] - Z[i]) * TX[i], ROAD[e]] } TWINS.set(i, q); return q }
export const beside = i => twin(i)?.[0] || 0, twinOf = i => twin(i)?.[1] ?? -1
/** like crossing, but what runs along beside it does not count */
export function meets(i, m) { gather(X[i], Z[i], LEVEL[i]); for (let k = 0; k < F.n; k++) { const e = F.i[k]; if (ROAD[e] !== ROAD[i] && Math.sqrt(F.d[k]) < WIDE[e] + m && !(Math.abs(TX[e] * TX[i] + TZ[e] * TZ[i]) > .97 && KIND[e] < 6)) return true } return false }
/** does another street on the same level come within m metres of the edge here? */
export function crossing(i, m) { gather(X[i], Z[i], LEVEL[i]); for (let k = 0; k < F.n; k++) if (ROAD[F.i[k]] !== ROAD[i] && Math.sqrt(F.d[k]) < WIDE[F.i[k]] + m) return true; return false }

/* A long house on a steep hill climbs it in steps, as those houses do. From one single floor its upper end lay buried to the roof and the slope cut its walls into wedges */
{ for (const l of [...HOUSES.values()]) for (const h of [...l]) { const p = h.p; if (p.length !== 8 || h.k > 2) continue; const a = Math.hypot(p[2] - p[0], p[3] - p[1]), b = Math.hypot(p[4] - p[2], p[5] - p[3]), long = Math.max(a, b); if (long < 17) continue
    const g = [0, 2, 4, 6].map(k => ground(p[k], p[k + 1])), lo = Math.min(...g); if (Math.max(...g) - lo < 4.5) continue; const q = a >= b ? [0, 1, 2, 3] : [1, 2, 3, 0], rise = Math.abs((g[q[0]] + g[q[3]] - g[q[1]] - g[q[2]]) / 2); if (rise < 3.5) continue      // across the slope it is one house with a tall side
    const n = Math.max(2, Math.min(6, Math.round(long / 10.5), Math.round(rise / 2) + 1)); l.splice(l.indexOf(h), 1)
    for (let j = 0; j < n; j++) { const mid = (k, t, f) => [0, 1].map(e => p[q[k] * 2 + e] + (p[q[t] * 2 + e] - p[q[k] * 2 + e]) * f), P = new Float32Array([...mid(0, 1, j / n), ...mid(0, 1, (j + 1) / n), ...mid(3, 2, (j + 1) / n), ...mid(3, 2, j / n)]); let y = 1e9; for (let k = 0; k < 8; k += 2) y = Math.min(y, ground(P[k], P[k + 1])); into(HOUSES, P[0], P[1], { ...h, p: P, y: y + Math.min(0, h.y - lo), id: h.id + j * 20000 }) } } }
