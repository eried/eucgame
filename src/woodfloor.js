// What lies on the floor of a wood: fallen trunks with the stubs of their branches, stumps, dead branches, young spruces. Close to the road only; the shapes are made here, no files.
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { rng, noise, clamp } from './util.js'

/** tubes along lines of points [x, y, z, radius], closed at both ends */
function tubes(lines, sides) {
  const P = [], N = [], U = [], I = [], a = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3()
  for (const [pts, k = sides] of lines) { const o = P.length / 3, m = pts.length
    pts.forEach((p, i) => { const q = pts[Math.min(m - 1, i + 1)], w = pts[Math.max(0, i - 1)]; d.set(q[0] - w[0], q[1] - w[1], q[2] - w[2]).normalize(); u.set(.13, .31, .94).cross(d).normalize(); v.crossVectors(d, u)
      for (let j = 0; j < k; j++) { const t = j / k * 6.28318; n.copy(u).multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)); a.set(p[0], p[1], p[2]).addScaledVector(n, p[3]); P.push(a.x, a.y, a.z); N.push(n.x, n.y, n.z); U.push(0, i / m) } })
    for (let i = 0; i + 1 < m; i++) for (let j = 0; j < k; j++) { const p = o + i * k + j, q = o + i * k + (j + 1) % k; I.push(p, p + k, q, q, p + k, q + k) }
    for (const e of [0, m - 1]) { const c = P.length / 3, p = pts[e], q = pts[e ? m - 2 : 1]; d.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize(); for (let j = 0; j < k; j++) { const s = (o + e * k + j) * 3; P.push(P[s], P[s + 1], P[s + 2]); N.push(d.x, d.y, d.z); U.push(1, 0) } for (let j = 1; j + 1 < k; j++) e ? I.push(c, c + j, c + j + 1) : I.push(c, c + j + 1, c + j) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g
}
/** a trunk that fell years ago, 6 m along x */
const log = seed => { const r = rng(seed), pts = Array.from({ length: 11 }, (_, i) => { const k = i * .6; return [-3 + k, .07 + r() * .012, Math.sin(k * .5 + seed) * .07 + r() * .015, .185 - k * .019 + r() * .012] /* a trunk is stiff: only a slight bow */ }), l = [[pts, 9]]
  for (let i = 0; i < 8; i++) { const k = .8 + r() * 8.6, p = pts[Math.floor(k)], a = r() * 3.6 - .25, L = .10 + r() * r() * .42 /* broken off short: long ones stood up like a tent of sticks */; l.push([[[p[0], p[1], p[2], .022], [p[0] + .1 * L, p[1] + Math.sin(a) * L * .6 + .06, p[2] + Math.cos(a) * L * .6, .014], [p[0] + .3 * L, Math.max(.01, p[1] + Math.sin(a) * L), p[2] + Math.cos(a) * L, .005]], 3]) } return tubes(l) }
/** a stump with its roots */
const stump = seed => { const r = rng(seed), l = [[[[0, -.25, 0, .30], [0, .02, 0, .27], [0, .14, 0, .205], [.01, .30 + r() * .12, 0, .185]], 11]]; for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * .5, L = .42 + r() * .35, c = Math.cos(a), s = Math.sin(a); l.push([[[c * .13, .06, s * .13, .085], [c * L * .55, -.03, s * L * .55, .058], [c * L * .95, -.16, s * L * .95, .03]], 5]) } return tubes(l) }
/** the roots of a standing spruce, in widths of its foot: they leave the bark as ridges, bend, fork and go under */
const roots = (seed, few) => { const r = rng(seed), l = [], n = few ? 5 : 7; for (let i = 0; i < n; i++) { const a = (i + (r() - .5) * .7) / n * 6.283, L = 1.3 + r() * r() * 3.2, b = (r() - .5) * .9, w = .20 + r() * .13, at = (d, t, y, q) => [Math.cos(a + b * t * t) * d, y, Math.sin(a + b * t * t) * d, q]
    l.push([[at(.10, 0, 1.0, w * .7), at(.58, .1, .40, w * 1.05), at(.98, .3, .05, w), at(1.0 + L * .34, .55, -.07 + r() * .07, w * .74), at(1.0 + L * .66, .8, -.10 + r() * .07, w * .5), at(1.0 + L, 1, -.26, w * .28)], few ? 4 : 6])
    if (!few && r() < .75) { const m = r() < .5 ? 1 : -1, p = at(1.0 + L * .30, .5, -.06, w * .5), c = a + b * .25 + m * (.5 + r() * .4), q = .5 + r() * .7; l.push([[p, [p[0] + Math.cos(c) * q * .5, -.07, p[2] + Math.sin(c) * q * .5, w * .36], [p[0] + Math.cos(c) * q, -.20, p[2] + Math.sin(c) * q, w * .2]], 4]) } } return tubes(l) }
/** branches on the ground, dry and grey */
const litter = seed => { const r = rng(seed), l = []; for (let i = 0; i < 9; i++) { const a = r() * 6.283, x = r() * 1.7 - .85, z = r() * 1.7 - .85, L = .35 + r() * .8, c = Math.cos(a), s = Math.sin(a), at = (k, y, w) => [x + c * L * k - s * w * L, y, z + s * L * k + c * w * L, .012 * (1.15 - k) + .003]; l.push([[at(0, .004, 0), at(.5, .012, .07), at(1, .003, -.05)], 3]); for (const k of [.35, .65]) { const m = r() < .5 ? -1 : 1; l.push([[[...at(k, .012, .05).slice(0, 3), .005], [...at(k + .25, .006, .05 + m * .22).slice(0, 3), .002]], 3]) } } return tubes(l) }

/** kinds: young = [geometry, material] of a small spruce; bark: a function that gives the material of old wood; drawn: height of the ground as drawn. Gives lists for cells() */
export function woodFloor({ trees = [], feet = [], young, berries, bark, drawn, slope, taken, paved, clear, lean, few }) {
  /* what lies on a slope leans with it: level, one half of it hung in the air */ const lie = (x, z, a) => { const q = lean(x, z, a); return { r: q.r, ...q.extra } }
  const r = rng(77), logs = [[], []], stumps = [], twigs = [[], []], low = [], small = [], o = {}, thin = few ? .5 : 1
  for (let s = 0; s < R.N; s += .14) for (const side of [-1, 1]) { R.frame(s, o); const u = r(), v = r(), w = r(), t = r(), e = 1.9 + v ** 1.5 * 27, l = side * (o.half + e), x = o.x - o.tz * l, z = o.z + o.tx * l; if (u > .62 * thin) continue; const f = R.forest(x, z); if (f < .35) continue
    const p = R.project(x, z), d = Math.abs(p.lat) - p.f.half; if (d < 1.7 || paved(x, z) || taken(x, z, 2)) continue; const y = drawn(x, z, p), st = slope(x, z); if (y < R.WATER + .4 || st > .36) continue; const k = u / thin
    if (k < .019) { if (d < 4 || st > .3) continue; const a = Math.atan2(-o.tz, o.tx) + (r() - .5) * 1.9 + (r() < .5 ? Math.PI : 0) /* more along the path than towards it: seen from its end a trunk was a brown spike */, h = .7 + r() * .5, X = Math.cos(a) * 3 * h, Z = -Math.sin(a) * 3 * h, ends = [1, -1].map(q => { const g = R.project(x + X * q, z + Z * q, s); return [drawn(x + X * q, z + Z * q, g), Math.abs(g.lat) - g.f.half] }); if ([-1, -.66, -.33, 0, .33, .66, 1].some(q => !clear(x + X * q, z + Z * q, .75)) /* it does not run through a standing tree */ || ends.some(q => q[1] < 2.6) || Math.abs(ends[0][0] + ends[1][0] - 2 * y) > .5) continue; logs[w * 2 | 0].push({ x, z, y: (ends[0][0] + ends[1][0]) / 2 - .02, r: a, rz: Math.asin(clamp((ends[0][0] - ends[1][0]) / (6 * h), -.5, .5)), s: h }) }
    else if (k < .032) { if (d < 2.4 || st > .20 /* on a slope its roots hung down like a tail */ || !clear(x, z, 1.1)) continue; stumps.push({ x, z, y: y - .07 - st * .3, r: t * 6.283, s: .65 + w * .6 }) }
    else if (k < .15) { if (st > .34) continue; /* only where the ground is even: over the brow of a bank half of them stood up in the air like a tent */ const at9 = (a, b) => drawn(x + a, z + b, R.project(x + a, z + b, s)), even = Math.max(Math.abs(at9(.8, 0) + at9(-.8, 0) - 2 * y), Math.abs(at9(0, .8) + at9(0, -.8) - 2 * y)); if (even > .09) continue; twigs[w * 2 | 0].push({ x, z, y: y - .006, ...lie(x, z, t * 6.283), s: .7 + w * .8 }) }
    else if (k < .48) { if (d < 2.2 || noise(x * .17 + 70, z * .17 + 2) < .42) continue; for (let i = 0; i < 4; i++) { const a = t * 6.283 + i * 2.1, q = i * .42, X = x + Math.cos(a) * q, Z = z + Math.sin(a) * q, g = R.project(X, Z, s); if (Math.abs(g.lat) - g.f.half > 1.8) low.push({ x: X, z: Z, y: drawn(X, Z, g) - .05 - st * .12, ...lie(X, Z, a), s: .55 + r() * .8, sy: .7 + r() * .4 }) } }
    else { if (d < 3 || noise(x * .13 + 4, z * .13 + 9) < .56 || !clear(x, z, .9)) continue; small.push({ x, z, y: y - .03 - st * .1, r: t * 6.283, s: .45 + w * w * .85, sy: .85 + t * .4 }) } }
  // round the foot of a big tree young shoots and blueberry: where the bark met bare moss it was a pillar set down on a carpet
  if (!few) for (const t of trees) { const n = 2 + (r() * 3 | 0), a0 = r() * 6.283; for (let i = 0; i < n; i++) { const a = a0 + i * 6.283 / n * (.5 + r() * .5), q = t.r * 1.35 + .10 + r() * .16, X = t.x + Math.cos(a) * q, Z = t.z + Math.sin(a) * q, g = R.project(X, Z); if (Math.abs(g.lat) - g.f.half < 1.6 || paved(X, Z)) continue; low.push({ x: X, z: Z, y: drawn(X, Z, g) - .05 - slope(X, Z) * .14, ...lie(X, Z, a), s: .38 + r() * .50, sy: .65 + r() * .5 }) } }
  const foot = [[], []]; for (const [x, z, , s, w] of feet) { const p = R.project(x, z, s); if (paved(x, z)) continue; foot[r() * 2 | 0].push({ x, z, y: drawn(x, z, p), ...lie(x, z, r() * 6.283), s: w, sy: .8 + r() * .5 }) }
  const wood = bark([.185, .125, .076]), dry = bark([.19, .150, .110]), out = []
  logs.forEach((l, i) => l.length && out.push([l, [{ geo: log(5 + i * 8), mat: wood }], { reach: 130 }])); if (stumps.length) out.push([stumps, [{ geo: stump(4), mat: wood }], { reach: 90 }])
  twigs.forEach((l, i) => l.length && out.push([l, [{ geo: litter(3 + i * 6), mat: dry }], { reach: 34, cast: false }])); if (small.length) out.push([small, young, { reach: 110 }])
  foot.forEach((l, i) => l.length && out.push([l, [{ geo: roots(21 + i * 5, few), mat: bark([.155, .116, .088]) }], { reach: few ? 20 : 40, cast: false }])) /* a trunk that only widened was a pillar with a clean cut */
  if (low.length) out.push([low, berries, { reach: few ? 36 : 62, cast: false }])
  return out
}
