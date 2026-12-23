// Bakes the rider: a man from the MakeHuman base mesh (CC0), dressed in clothes and armour cut from the distance to his body. Writes public/assets/rider/rider.bin
// node tools/bake-rider.mjs <folder of a clone of github.com/makehumancommunity/makehuman>
globalThis.self ??= globalThis
import fs from 'node:fs'
const THREE = await import('three/webgpu'), { PARTS, LEN, arm, leg, SH, HU, sa, ca } = await import('../src/rider.js'), { cone, ball, box, smin, smax, surfaceNets } = await import('../src/sdf.js'), { human } = await import('./human.mjs'), { makeRig, skin: bonesOf, smoothMesh } = await import('../src/hand.js')
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sst = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }, t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + ' s', ...a)
const aR = arm(1), aL = arm(-1), lR = leg(1), lL = leg(-1), ID = Object.fromEntries(PARTS.map((p, i) => [p.n, i]))

// ---------- the man, moved onto the game's skeleton
const u = 'macrodetails/universal-male-young-', H = human(process.argv[2], { 'macrodetails/caucasian-male-young': 1, [u + 'averagemuscle-averageweight']: .52, [u + 'maxmuscle-averageweight']: .22, [u + 'averagemuscle-maxweight']: .26 })
const used = [...new Set(H.faces.flat())]; let lo = 1e9, hi = -1e9; for (const i of used) { lo = Math.min(lo, H.v[i].y); hi = Math.max(hi, H.v[i].y) }
const K = 1.80 / (hi - lo), fix = p => V(-p.x * K, (p.y - lo) * K, -p.z * K), J = n => fix(H.head(n)), S = [['R', aR, lR], ['L', aL, lL]]
const map = b => { const s = b.endsWith('.L') ? 'L' : 'R', n = b.replace(/\.[LR]$/, ''); if (/^(root|pelvis|spine05)/.test(n)) return { 0: 1 }; if (n === 'spine04') return { 0: .5, 1: .5 }; if (/^(spine|breast|clavicle)/.test(n)) return { 1: 1 }; if (n === 'shoulder01') return { 1: .75, [ID['uarm' + s]]: .25 }; if (n === 'neck01') return { 1: .6, 2: .4 }; if (/^upperarm/.test(n)) return { [ID['uarm' + s]]: 1 }; if (/^(lowerarm|wrist|finger|metacarpal)/.test(n)) return { [ID['farm' + s]]: 1 }; if (/^upperleg/.test(n)) return { [ID['thigh' + s]]: 1 }; if (/^lowerleg/.test(n)) return { [ID['shin' + s]]: 1 }; if (/^(foot|toe)/.test(n)) return { [ID['foot' + s]]: 1 }; return { 2: 1 } }
const wt = Array.from({ length: H.v.length }, () => new Float32Array(13)); for (const b in H.W) { const m = map(b); for (const [i, w] of H.W[b]) for (const k in m) wt[i][k] += w * m[k] }
const seg = (a, b, c, d) => { const A = b.clone().sub(a), B = d.clone().sub(c), q = new THREE.Quaternion().setFromUnitVectors(A.clone().normalize(), B.clone().normalize()), e = A.clone().normalize(), s = B.length() / A.length(); return p => { const r = p.clone().sub(a); r.addScaledVector(e, r.dot(e) * (s - 1)); return r.applyQuaternion(q).add(c) } }
const hipY = J('upperleg01.L').y, up = (1.435 - .935) / (J('upperarm01.L').y - hipY), torso = z => p => V(p.x, .935 + (p.y - hipY) * up, p.z + z), T = []; T[0] = torso(.008); T[1] = torso(.028); T[2] = torso(.028)
for (const [s, a, l] of S) { const j = n => J(n + '.' + s), v = q => V(...q); T[ID['uarm' + s]] = seg(j('upperarm01'), j('lowerarm01'), v(a.a), v(a.b)); T[ID['farm' + s]] = seg(j('lowerarm01'), j('wrist'), v(a.b), v(a.c)); T[ID['thigh' + s]] = seg(j('upperleg01'), j('lowerleg01'), v(l.a), v(l.b)); T[ID['shin' + s]] = seg(j('lowerleg01'), j('foot'), v(l.b), v(l.c)); T[ID['foot' + s]] = T[ID['shin' + s]] }
const X = []; for (const i of used) { const p = fix(H.v[i]), o = V(); let t = 0; for (let k = 0; k < 13; k++) if (wt[i][k] > 0) { o.addScaledVector(T[k](p), wt[i][k]); t += wt[i][k] } X[i] = o.multiplyScalar(1 / (t || 1)); if (t) for (let k = 0; k < 13; k++) wt[i][k] /= t }
log('man', used.length, 'points')

// ---------- distance to his skin on a grid
const h = .009, L0 = [-.72, -.02, -.27], n3 = [161, 212, 60], at = (i, j, k) => (k * n3[1] + j) * n3[0] + i, BAND = .055, D0 = new Float32Array(n3[0] * n3[1] * n3[2]).fill(BAND), flip = new Uint8Array(D0.length)
{ const a = V(), b = V(), c = V(), p = V(), tri = new THREE.Triangle(a, b, c), q = V(), tris = H.faces.flatMap(f => f.length === 4 ? [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] : [f])
  for (const f of tris) { a.copy(X[f[0]]); b.copy(X[f[1]]); c.copy(X[f[2]]); const mn = [0, 1, 2].map(k => Math.max(0, Math.floor((Math.min(a.getComponent(k), b.getComponent(k), c.getComponent(k)) - BAND - L0[k]) / h))), mx = [0, 1, 2].map(k => Math.min(n3[k] - 1, Math.ceil((Math.max(a.getComponent(k), b.getComponent(k), c.getComponent(k)) + BAND - L0[k]) / h)))
    for (let k = mn[2]; k <= mx[2]; k++) for (let j = mn[1]; j <= mx[1]; j++) for (let i = mn[0]; i <= mx[0]; i++) { p.set(L0[0] + i * h, L0[1] + j * h, L0[2] + k * h); tri.closestPointToPoint(p, q); const d = q.distanceTo(p), e = at(i, j, k); if (d < D0[e]) D0[e] = d }
    // crossings of rays along x: odd = inside
    const y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y), z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z), A2 = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y); if (Math.abs(A2) < 1e-14) continue
    for (let k = Math.max(0, Math.ceil((z0 - L0[2]) / h - 1)); k <= (z1 - L0[2]) / h + 1 && k < n3[2]; k++) for (let j = Math.max(0, Math.ceil((y0 - L0[1]) / h - 1)); j <= (y1 - L0[1]) / h + 1 && j < n3[1]; j++) { const y = L0[1] + j * h + 1.37e-6, z = L0[2] + k * h + 2.11e-6, s = ((y - a.y) * (c.z - a.z) - (z - a.z) * (c.y - a.y)) / A2, t = ((b.y - a.y) * (z - a.z) - (b.z - a.z) * (y - a.y)) / A2; if (s < 0 || t < 0 || s + t > 1) continue; const x = a.x + (b.x - a.x) * s + (c.x - a.x) * t, i = Math.ceil((x - L0[0]) / h); if (i >= 0 && i < n3[0]) flip[at(i, j, k)] ^= 1 } } }
for (let k = 0; k < n3[2]; k++) for (let j = 0; j < n3[1]; j++) { let s = 0; for (let i = 0; i < n3[0]; i++) { s ^= flip[at(i, j, k)]; if (s) D0[at(i, j, k)] *= -1 } }
const blur = (A, r) => { let F = A; for (let q = 0; q < r; q++) for (const st of [1, n3[0], n3[0] * n3[1]]) { const O = F.slice(); for (let e = st; e < O.length - st; e++) O[e] = F[e] * .5 + (F[e - st] + F[e + st]) * .25; F = O } return F }
const field = F => (x, y, z) => { const a = clamp((x - L0[0]) / h, 0, n3[0] - 1.001), b = clamp((y - L0[1]) / h, 0, n3[1] - 1.001), c = clamp((z - L0[2]) / h, 0, n3[2] - 1.001), i = a | 0, j = b | 0, k = c | 0, u = a - i, v = b - j, w = c - k, e = at(i, j, k), Y = n3[0], Z = n3[0] * n3[1], m = (p, q, t) => p + (q - p) * t; return m(m(m(F[e], F[e + 1], u), m(F[e + Y], F[e + Y + 1], u), v), m(m(F[e + Z], F[e + Z + 1], u), m(F[e + Z + Y], F[e + Z + Y + 1], u), v), w) }
const nude = field(blur(D0, 1)), under = field(blur(D0, 7)), worn = field(blur(D0, 14)); log('distances')

// ---------- skin weights: from the man for cloth, by part for hard pieces
const cell = new Map(), CS = .05, key = (x, y, z) => Math.floor(x / CS) + ',' + Math.floor(y / CS) + ',' + Math.floor(z / CS); for (const i of used) { const p = X[i], k = key(p.x, p.y, p.z); (cell.get(k) || cell.set(k, []).get(k)).push(i) }
const put = (geo, f) => { const P = geo.attributes.position, n = P.count, I = new Uint8Array(n * 4), W = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { const w = f(P.getX(i), P.getY(i), P.getZ(i)), o = [...w].map((x, k) => [k, x]).sort((a, b) => b[1] - a[1]).slice(0, 4), t = o.reduce((s, e) => s + e[1], 0); let left = 255; o.forEach((e, k) => { const v = k === 3 ? 0 : Math.round(e[1] / t * 255); I[i * 4 + k] = e[0]; W[i * 4 + k] = v; left -= v }); W[i * 4] += left } geo.I = I; geo.W = W; return geo }
const flesh = only => (x, y, z) => { const w = new Float32Array(13), a = Math.floor(x / CS), b = Math.floor(y / CS), c = Math.floor(z / CS); let t = 0; for (let r = 1; r < 4 && !t; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) for (const e of cell.get((a + i) + ',' + (b + j) + ',' + (c + k)) || []) { const p = X[e], d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (d > .0036) continue; const g = 1 / (d + .00012) ** 2; for (let q = 0; q < 13; q++) if (!only || only.includes(q)) { w[q] += wt[e][q] * g; t += wt[e][q] * g } } if (!t) w[only ? only[0] : 1] = 1; return w }
const segD = (p, x, y, z) => { const [ax, ay, az] = p.a, dx = p.b[0] - ax, dy = p.b[1] - ay, dz = p.b[2] - az, l = dx * dx + dy * dy + dz * dz, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l); return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - p.r }
const hard = (bones, power) => (x, y, z) => { const w = new Float32Array(13); for (const b of bones) w[b] = 1 / Math.pow(Math.max(segD(PARTS[b], x, y, z) + .05, .012), power); return w }

// ---------- clothes
const near = (c, r) => (x, y, z) => { const d = Math.hypot(x - c[0], y - c[1], z - c[2]) / r; return d < 1 ? (1 - d * d) ** 2 : 0 }, on = (l, t) => [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t, l.a[2]]
const side = x => x > 0 ? 0 : 1, alongArm = (x, y, z) => { const q = x > 0 ? 1 : -1, l = q > 0 ? aR : aL; return [(x - l.a[0]) * q * sa - (y - l.a[1]) * ca, (x - l.a[0]) * q * ca + (y - l.a[1]) * sa, z - l.a[2], q] }
// a crease: sharp valley, soft ridge
const crease = t => { const s = .5 + .5 * Math.sin(t); return s * s * (3 - 2 * s) - .5 }, warp = (x, y, z) => Math.sin(19 * x + 7 * z + 3) * .6 + Math.sin(13 * y - 9 * z) * .5 + Math.sin(23 * z + 11 * x - 5 * y) * .4
const el = [near(aR.b, .115), near(aL.b, .115)], pit = [near([aR.a[0] - .035, aR.a[1] - .085, 0], .12), near([aL.a[0] + .035, aL.a[1] - .085, 0], .12)]
const jacket = (x, y, z) => {
  const s = side(x), [u, o, w] = alongArm(x, y, z), w0 = warp(x, y, z), arm1 = sst(-.02, .06, u) * sst(.17, .22, Math.abs(x)), waist = sst(1.17, 1.02, y) * (1 - arm1), hem = sst(1.0, .90, y) * (1 - arm1)
  let d = under(x, y, z) * (1 - .35 * (1 - arm1)) + worn(x, y, z) * .35 * (1 - arm1) - .0075 - .006 * hem - .0045 * arm1
  d += crease(u * 150 + w0 * 1.6 + Math.atan2(w, o) * .8) * .0058 * el[s](x, y, z)                                                 // rings at the elbow
  d += crease(u * 74 + w0 * 2.4 + Math.atan2(w, o) * 1.6) * .0022 * arm1                                                           // slack along the sleeve
  d += crease((x * (s ? -1 : 1) * 62 + y * 84) + w0 * 1.5) * .0046 * pit[s](x, y, z)                                                // pull at the armpit
  d += crease(y * 96 + Math.abs(x) * 26 + w0 * 2.2) * .0042 * waist * (.55 + .45 * Math.sin(x * 21 + z * 17))                      // slump above the belt
  d += crease(y * 41 + x * 33 + w0 * 2.0) * .0013 * (1 - arm1)
  const band = y < .945 && arm1 < .5 ? -.0022 : 0, cuff = u > .505 && u < .528 ? -.002 : 0
  const zip = z < 0 && y < 1.53 ? .0022 * Math.exp(-((x / .0055) ** 2)) - .0016 * Math.exp(-(((Math.abs(x) - .014) / .004) ** 2)) : 0, coll = y > 1.47 ? .003 * Math.exp(-(((y - 1.492 - z * .25) / .005) ** 2)) : 0
  d = smin(d, smax(nude(x, y, z) - .0125, 1.47 - y, .02), .02) + zip * (1 - arm1) + coll                                            // zip, and a collar that stands up
  return smax(smax(smax(d - band * -1 + cuff, .905 - y, .010), y - 1.549 - z * .30, .006), u - .534, .006)
}
const kn = [lR, lL].map(l => near([l.b[0], .50, .02], .13)), an = [lR, lL].map(l => near([l.c[0], .175, .01], .12)), cr = [lR, lL].map(l => near([l.a[0] * .8, .885, -.03], .13)), seat = [lR, lL].map(l => near([l.a[0], .845, .075], .10))
const pants = (x, y, z) => {
  const s = side(x), w0 = warp(x * 1.1, y, z), l = s ? lL : lR, ang = Math.atan2(z, x - l.b[0]); let d = under(x, y, z) * .5 + worn(x, y, z) * .5 - .0065 - .004 * sst(.62, .30, y) - .004 * sst(.90, .80, y) * sst(.70, .80, y)
  d += crease(y * 118 + ang * 1.2 + w0 * 1.8) * .0056 * kn[s](x, y, z); d += crease(y * 128 + ang * .7 + w0 * 2.2) * .0068 * an[s](x, y, z); d += crease(y * 80 - Math.abs(x) * 74 + w0 * 1.6) * .0042 * cr[s](x, y, z); d += crease(y * 104 + Math.abs(x) * 30 + w0 * 1.8) * .0044 * seat[s](x, y, z); d += crease(y * 36 + ang * 1.3 + w0 * 2.4) * .0018
  return smax(smax(d, .115 - y, .012), y - 1.03, .01)
}
const neck = (x, y, z) => smax(smax(nude(x, y, z), 1.455 - y, .004), y - 1.665, .004)
// armour: thick plates that follow the body underneath
const rb = (x, y, cx, cy, hx, hy, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r }
const shell2 = (x, y, z) => under(x, y, z) * .4 + worn(x, y, z) * .6
const plate = (x, y, z) => {
  const ax = Math.abs(x), d = shell2(x, y, z); if (d > .05) return d
  const front = Math.min(rb(ax, y, .078, 1.338 - ax * .10, .070, .066, .030), rb(ax, y, .050, 1.226, .043, .026, .012), rb(ax, y, .052, 1.162, .045, .026, .012), rb(ax, y, .050, 1.098, .043, .026, .014))
  const back = Math.min(rb(ax, y, .086, 1.358, .056, .070, .028), ...[1.436, 1.379, 1.322, 1.265, 1.208, 1.151, 1.094].map((q, i) => rb(ax, y, 0, q, .024 + (i > 2 ? .026 - (i - 3) * .003 : 0), .0250, .010)))
  return smax(d - .0185, z < 0 ? Math.max(front, z + .030) : Math.max(back, .030 - z), .009)
}
const cap = (x, y, z) => { const [u, o, w] = alongArm(x, y, z), d = shell2(x, y, z); if (d > .05 || u < -.12 || u > .2) return .05; let m = 1; for (const [t, k, e] of [[-.004, .044, .0175], [.060, .026, .0150], [.103, .023, .0128]]) m = Math.min(m, smax(d - e, Math.max(Math.abs(u - t - .10 * w * w / .05) - k, -o + .014 + Math.abs(w) * .22), .009)); return m }
const bracer = (x, y, z) => { const [u, o, w] = alongArm(x, y, z), d = under(x, y, z), out = o * .80 + w * .60, e = u - LEN.ua; if (d > .06) return d; return Math.min(smax(d - .0240 + e * e * 2.2, Math.max(Math.abs(e) - .040, -out + .016), .010), smax(d - .0190, Math.max(Math.abs(e - .135) - .080, -out + .002), .010)) }
const guard = (x, y, z) => { const c = (x > 0 ? lR : lL).b[0], d = under(x, y, z); if (d > .07) return d; const cup = smax(d - .0265 + ((y - .505) ** 2) * 2.2, Math.max(rb(x, y, c, .515, .054, .066, .046), z + .008), .014), ridge = smax(d - .0315 + ((y - .505) ** 2) * 3.4, Math.max(rb(x, y, c, .508, .026, .046, .022), z + .012), .010), shin = smax(d - .023, Math.max(rb(x, y, c, .322, .046, .112, .030), z + .004), .010); return Math.min(cup, ridge, shin) }
const thigh = (x, y, z) => { const q = x > 0 ? 1 : -1, l = q > 0 ? lR : lL, d = under(x, y, z); return smax(d - .0205, Math.max(rb(x, y, l.a[0] + q * .022, .738, .056, .088, .030), z + .014 - (x - l.a[0]) * q * .5), .010) }
const boot = (x, y, z) => { const s = x > 0 ? 1 : -1, l = s > 0 ? lR : lL, c = l.c[0] + s * .004
  let d = smin(cone([c, .10, .025], [c, .200, .020], .050, .056)(x, y, z), cone([c, .066, .02], [c + s * .006, .044, -.140], .045, .035)(x, y, z), .05); d = smin(d, ball([c + s * .004, .050, -.125], [.047, .040, .050])(x, y, z), .02)
  d += crease(z * 120 + y * 60) * .0018 * near([c, .075, -.055], .06)(x, y, z); d = Math.min(d, smax(cone([c, .118, .022], [c, .134, .021], .060, .060)(x, y, z), Math.abs(y - .126) - .011, .004)); d = smin(d, box([c + s * .003, .016, -.056], [.047, .016, .131], .014)(x, y, z), .008)
  return smax(smax(d, y - .205, .008), -y + .001, .004) }
const shell = (x, y0, z) => { const y = y0 - HU; let d = smin(ball([0, 1.672, .004], [.121, .138, .146])(x, y, z), ball([0, 1.600, -.075], [.080, .060, .090])(x, y, z), .05); d = smin(d, ball([0, 1.73, .10], [.07, .018, .075])(x, y, z), .035); return smax(d, 1.556 + .12 * (z + .05) * (z > -.05 ? 1 : 0) - y, .02) }
const visorCut = (x, y, z) => Math.max(z + .035, Math.abs(y - HU - (1.672 + (z + .1) * .10)) - .043), helmet = (x, y, z) => smax(shell(x, y, z), -Math.max(visorCut(x, y, z), -(shell(x, y, z) + .010)), .004), visor = (x, y, z) => Math.max(shell(x, y, z) - .0005, z + .030, Math.abs(y - HU - (1.672 + (z + .1) * .10)) - .0445)

// ---------- hands: the detailed one from tools/hand.mjs, relaxed, on both arms
const hands = () => {
  const hd = JSON.parse(fs.readFileSync(new URL('../public/assets/hand/hand.json', import.meta.url))), M = {}, n = hd.p.length / 3, nb = hd.bones.length, ch = 3 + nb; makeRig(hd)([0, 0, 0, 0, 0, 0, .30, .42, .22, .03, .36, .50, .26, 0, .42, .56, .28, -.02, .48, .60, .30, -.05, .10, -.05, .15, .15, .30], M)
  const Sk = bonesOf(hd, M), data = new Float32Array(n * 4), v = V(), w = V(); const fr = ['thumb', 'index', 'middle', 'ring', 'pinky'].map(f => ({ f, J: hd.j[f].map(p => V(...p)), out: hd.bones.map((b, i) => b.slice(0, -1) === f && !b.includes('-') && b !== 'thumb0' ? i : -1).filter(i => i >= 0) }))
  for (let i = 0; i < n; i++) { v.set(hd.p[i * 3], hd.p[i * 3 + 1], hd.p[i * 3 + 2]); w.set(0, 0, 0); let t = 0; const q = V(); for (const [b, k] of hd.w[i]) { w.addScaledVector(q.copy(v).applyMatrix4(Sk[b]), k); t += k } w.multiplyScalar(1 / t); let bw = -1, own = fr[0]; for (const f of fr) { const s = f.out.reduce((a, b) => a + (hd.w[i].find(e => e[0] === b)?.[1] || 0), 0); if (s > bw) { bw = s; own = f } } const th = own.f === 'thumb', a = th ? own.J[1] : own.J[0], b = th ? own.J[2] : own.J[1], d = b.clone().sub(a), L = d.length(); data.set([w.x, w.y, w.z, (th ? .16 : .56) * L - v.sub(a).dot(d.normalize()) + .02 * sst(.5, .1, bw)], i * 4) }
  const m = smoothMesh({ n, ch: 4, data, quads: hd.q, tag: hd.q.map(() => 0) }), P = [], B = [], I = []
  for (const [s, a] of [[1, aR], [-1, aL]]) { const d = V(s * sa, -ca, 0), nrm = V(-s * ca, -sa, 0), base = V(...a.c).addScaledVector(d, .004), o = P.length / 3; for (let i = 0; i < m.n; i++) { const [x, y, z] = m.data.subarray(i * 4, i * 4 + 3), q = base.clone().addScaledVector(nrm, x).addScaledVector(d, -y); q.z += z; P.push(q.x, q.y, q.z); B.push(m.data[i * 4 + 3]) } for (const q of m.quads) { const [e, f, g, k] = q.map(c => c + o); s < 0 ? I.push(e, f, g, e, g, k) : I.push(e, g, f, e, k, g) } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(I); geo.computeVertexNormals(); const N = geo.attributes.normal; for (let i = 0; i < B.length; i++) { const k = .0016 * sst(-.0006, .0010, B[i]) + .0006 * Math.exp(-(((B[i] - .0014) / .0014) ** 2)); P[i * 3] += N.getX(i) * k; P[i * 3 + 1] += N.getY(i) * k; P[i * 3 + 2] += N.getZ(i) * k } geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.computeVertexNormals(); geo.B = Uint8Array.from(B, b => clamp(b / .004 * .5 + .5) * 255); return geo
}

const G = {}, t = (n, f, lo2, hi2, cell2, w) => { G[n] = put(surfaceNets(f, lo2, hi2, cell2), w); log(n, G[n].attributes.position.count) }, q = +(process.argv[3] || 1)
t('jacket', jacket, [-.68, .87, -.26], [.68, 1.62, .24], .0085 * q, flesh([0, 1, 3, 4, 5, 6])); t('pants', pants, [-.27, .08, -.22], [.27, 1.06, .22], .0085 * q, flesh([0, 7, 8, 10, 11])); t('boots', boot, [-.18, -.01, -.22], [.18, .22, .11], .0075 * q, hard([8, 9, 11, 12], 8))
G.gloves = put(hands(), hard([4, 6], 4)); log('gloves', G.gloves.attributes.position.count)
t('helmet', helmet, [-.16, 1.52 + HU, -.20], [.16, 1.84 + HU, .20], .0060 * q, hard([2], 1)); t('visor', visor, [-.16, 1.58 + HU, -.20], [.16, 1.76 + HU, .0], .0060 * q, hard([2], 1)); t('neck', neck, [-.12, 1.44, -.12], [.12, 1.68, .12], .0065 * q, flesh([1, 2]))
t('plates', plate, [-.19, 1.04, -.26], [.19, 1.49, .22], .0068 * q, hard([0, 1], 9)); t('caps', cap, [-.42, 1.20, -.14], [.42, 1.56, .15], .0066 * q, hard([3, 5], 4)); t('bracers', bracer, [-.64, .96, -.12], [.64, 1.30, .13], .0068 * q, hard([4, 6], 4)); t('guards', guard, [-.20, .18, -.16], [.20, .65, .03], .0070 * q, hard([8, 11], 4)); t('thighs', thigh, [-.24, .62, -.18], [.24, .85, .04], .0070 * q, hard([7, 10], 4))

// ---------- one file: JSON header, then positions 16 bit, normals 8 bit, bones, weights, triangles
const head = {}, buf = []; let off = 0; const add = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; buf.push(b, Buffer.alloc(pad)); const o = off; off += b.length + pad; return o }
for (const k in G) { const g = G[k], P = g.attributes.position, N = g.attributes.normal, n = P.count; g.computeBoundingBox(); const bb = g.boundingBox, mn = bb.min.toArray(), sc = bb.max.clone().sub(bb.min).toArray(), p = new Uint16Array(n * 4), m = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { p[i * 4 + c] = Math.round((P.array[i * 3 + c] - mn[c]) / sc[c] * 65535); m[i * 4 + c] = Math.round(N.array[i * 3 + c] * 127) } if (g.B) for (let i = 0; i < n; i++) m[i * 4 + 3] = g.B[i] >> 1
  const idx = g.index.array, big = n > 65535; head[k] = { n, t: idx.length, mn, sc, big, p: add(p), m: add(m), I: add(g.I), W: add(g.W), i: add(big ? Uint32Array.from(idx) : Uint16Array.from(idx)) } }
const hj = Buffer.from(JSON.stringify(head)), hp = Buffer.alloc((4 - hj.length % 4) % 4, 32), out = Buffer.concat([Buffer.from(Uint32Array.of(hj.length + hp.length).buffer), hj, hp, ...buf]); fs.mkdirSync(new URL('../public/assets/rider/', import.meta.url), { recursive: true }); fs.writeFileSync(new URL('../public/assets/rider/rider.bin', import.meta.url), out); log((out.length / 1024 | 0) + ' KB')
