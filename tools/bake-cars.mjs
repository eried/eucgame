// Packs the traffic cars, one small set of files for each: node tools/bake-cars.mjs <folder with name/name.glb> [name ...] -> public/assets/car/<name>.bin and its pictures. node tools/bake-cars.mjs --list writes src/carkinds.js from all of them. Recipes: tools/cars-new.mjs. All cars get about the same number of triangles, see BUDGET. Authors and licences: README. Badges are left out.
import fs from 'node:fs'
import sharp from 'sharp'
import { MeshoptSimplifier as S, MeshoptEncoder as E } from 'meshoptimizer'
import { surfaceNets, smin, smax, cone, ball } from '../src/sdf.js'
import { CAR, gather } from './cars-new.mjs'
import { clear } from './cars-auto.mjs'
const OUT = new URL('../public/assets/car/', import.meta.url), file = n => decodeURI(new URL(n, OUT).pathname.slice(1)); fs.mkdirSync(OUT, { recursive: true })
if (process.argv[2] === '--list') {
  const names = fs.readdirSync(OUT).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)), info = names.map(k => { const b = fs.readFileSync(file(k + '.bin')), n = b.readUInt32LE(0); return [k, JSON.parse(b.subarray(4, 4 + n)).info] })
  fs.writeFileSync(new URL('../src/carkinds.js', import.meta.url), '// Written by tools/bake-cars.mjs --list: size of every car in metres. hw, hl half width and length, hh height, wr wheel radius; top: side outline from nose to tail, glass: which pieces of it are windows; belt, cab: where the cabin starts and how wide it is; lamp: right headlight\nexport const KINDS = {\n' + info.map(([k, v]) => '  ' + k + ': ' + JSON.stringify(v).replace(/"(\w+)":/g, '$1: ').replace(/,(?=\w+: )/g, ', ')).join(',\n') + '\n}\n')
  for (const [k, us] of [['plates-us', 0], ['plates-pl', 1], ['plates-no', 2], ['plates-ru', 3]]) await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#111214' } }).composite([{ input: plateArt(us) }]).webp({ quality: 84 }).toFile(file(k + '.webp'))
  console.log(names.length + ' cars'); process.exit()
}
await S.ready; await E.ready
const SRC = process.argv[2], WANT = process.argv.slice(3)
// triangles near by, for the body without its driver and for one wheel. From 45 m a car has about a third of that, from 130 m a fourteenth
const BUDGET = 14500, WHEEL = 1100
// what a corner takes its look from: 0 the colour of the car, 1 number plates, 2 the car's own picture, 3 its second picture, 4 plain colours
const slot = n => { const i = ['', 'lights', 'x', 'y', 'plain'].indexOf(n); if (i < 1) throw Error('no picture ' + n); return i }
// plain colours: 8 x 8 fields, [r, g, b as light, roughness, metal]
let FIELDS = []; const field = v => { const k = v.map(q => +q.toFixed(3)).join(); let i = FIELDS.findIndex(f => f.join() === k); if (i < 0) i = FIELDS.push(v.map(q => +q.toFixed(3))) - 1; if (i > 63) throw Error('more than 64 plain colours'); return [(i % 8 + .5) / 8, ((i >> 3) + .5) / 8] }
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }
const trs = n => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + w * z) * s[0], 2 * (x * z - w * y) * s[0], 0, 2 * (x * y - w * z) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + w * x) * s[1], 0, 2 * (x * z + w * y) * s[2], 2 * (y * z - w * x) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1] }
function open(name) {
  const b = fs.readFileSync(`${SRC}/${name}/${name}.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n)
  const read = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], w = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType], z = T.BYTES_PER_ELEMENT, st = v.byteStride || w * z, o = new T(a.count * w), at = (v.byteOffset || 0) + (a.byteOffset || 0), dv = new DataView(bin.buffer, bin.byteOffset); for (let i = 0; i < a.count; i++) for (let c = 0; c < w; c++) { const p = at + i * st + c * z; o[i * w + c] = z === 1 ? dv.getUint8(p) : z === 2 ? dv.getUint16(p, true) : a.componentType === 5126 ? dv.getFloat32(p, true) : dv.getUint32(p, true) } return o }
  const img = i => { const v = j.bufferViews[j.images[i].bufferView]; return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength) }
  const parts = [], walk = (i, m, par) => { const o = j.nodes[i], w = mul(m, trs(o)); if (o.mesh != null) for (const p of j.meshes[o.mesh].primitives) if ((p.mode ?? 4) === 4) { const P = read(p.attributes.POSITION), N = read(p.attributes.NORMAL), U = p.attributes.TEXCOORD_0 != null ? read(p.attributes.TEXCOORD_0) : new Float32Array(P.length / 3 * 2), I = p.indices != null ? Uint32Array.from(read(p.indices)) : Uint32Array.from({ length: P.length / 3 }, (_, i) => i); const det = w[0] * (w[5] * w[10] - w[6] * w[9]) - w[4] * (w[1] * w[10] - w[2] * w[9]) + w[8] * (w[1] * w[6] - w[2] * w[5])
    for (let k = 0; k < P.length; k += 3) { const [x, y, z] = P.subarray(k, k + 3), [a, b, c] = N.subarray(k, k + 3), X = w[0] * x + w[4] * y + w[8] * z + w[12], Y = w[1] * x + w[5] * y + w[9] * z + w[13], Z = w[2] * x + w[6] * y + w[10] * z + w[14]; let A = w[0] * a + w[4] * b + w[8] * c, B = w[1] * a + w[5] * b + w[9] * c, C = w[2] * a + w[6] * b + w[10] * c; const l = Math.hypot(A, B, C) || 1; P[k] = Z; P[k + 1] = Y; P[k + 2] = -X; N[k] = C / l; N[k + 1] = B / l; N[k + 2] = -A / l }  // front to -z
    if (det < 0) for (let k = 0; k < I.length; k += 3) [I[k + 1], I[k + 2]] = [I[k + 2], I[k + 1]]
    parts.push({ name: par, mat: (j.materials[p.material].name || '').trim(), P, N, U, I }) } for (const c of o.children || []) walk(c, w, /^Object_/.test(o.name) ? par : o.name) }
  walk(j.scenes[0].nodes[0], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], ''); return { parts, img, j }
}
const box = P => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { a[i % 3] = Math.min(a[i % 3], P[i]); b[i % 3] = Math.max(b[i % 3], P[i]) } return [a, b] }
// how much open sky each corner sees: rays against a grid of triangles
function shade(tris, P, N, far = 1.6, rays = 56) {
  const c = .08, [lo, hi] = box(tris), nx = Math.ceil((hi[0] - lo[0]) / c) + 1, ny = Math.ceil((hi[1] - lo[1]) / c) + 1, nz = Math.ceil((hi[2] - lo[2]) / c) + 1, grid = new Map()
  for (let t = 0; t < tris.length; t += 9) { const [a, b] = box(tris.subarray(t, t + 9)), A = a.map((v, k) => Math.floor((v - lo[k]) / c)), B = b.map((v, k) => Math.floor((v - lo[k]) / c)); for (let x = A[0]; x <= B[0]; x++) for (let y = A[1]; y <= B[1]; y++) for (let z = A[2]; z <= B[2]; z++) { const k = x + nx * (y + ny * z); let g = grid.get(k); if (!g) grid.set(k, g = []); g.push(t) } }
  const cut = (o, d, t) => { const T = tris, ax = T[t], ay = T[t + 1], az = T[t + 2], e1x = T[t + 3] - ax, e1y = T[t + 4] - ay, e1z = T[t + 5] - az, e2x = T[t + 6] - ax, e2y = T[t + 7] - ay, e2z = T[t + 8] - az, px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) return 9; const f = 1 / det, sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az, u = f * (sx * px + sy * py + sz * pz); if (u < 0 || u > 1) return 9; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (d[0] * qx + d[1] * qy + d[2] * qz); if (v < 0 || u + v > 1) return 9; const h = f * (e2x * qx + e2y * qy + e2z * qz); return h > 1e-4 ? h : 9 }
  const dirs = Array.from({ length: rays }, (_, i) => { const z = 1 - (i + .5) / rays * 2, r = Math.sqrt(1 - z * z), a = i * 2.39996; return [r * Math.cos(a), z, r * Math.sin(a)] }), out = new Float32Array(P.length / 3)
  for (let i = 0; i < out.length; i++) {
    const n = N.subarray(i * 3, i * 3 + 3), o = [0, 1, 2].map(k => P[i * 3 + k] + n[k] * .012); let s = 0, w = 0
    for (const d of dirs) {
      const f = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (f < .05) continue; w += f; let hit = 9
      if (d[1] < -.05) { const g = -o[1] / d[1]; if (g > 0 && g < far) hit = g + .35 }                                       // the road under it
      const p = o.map((v, k) => (v - lo[k]) / c), q = p.map(Math.floor), st = d.map(Math.sign), dt = d.map(v => Math.abs(1 / v)), tm = d.map((v, k) => v > 0 ? (q[k] + 1 - p[k]) * dt[k] : (p[k] - q[k]) * dt[k])
      for (let k = 0; k < 90; k++) { if (q[0] < 0 || q[1] < 0 || q[2] < 0 || q[0] >= nx || q[1] >= ny || q[2] >= nz) break; const g = grid.get(q[0] + nx * (q[1] + ny * q[2])); if (g) for (const t of g) { const h = cut(o, d, t); if (h < hit) hit = h } const m = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : (tm[1] < tm[2] ? 1 : 2); if (Math.min(hit, far) < tm[m] * c) break; q[m] += st[m]; tm[m] += dt[m] }
      s += f * Math.min(1, hit / far) ** .6
    }
    out[i] = w ? s / w : 1
  }
  return out
}
const buf = []; let off = 0
const add = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; buf.push(b, Buffer.alloc(pad)); const o = off; off += b.length + pad; return [o, b.length] }
/** joins parts, works out their shade, makes two lighter versions for far away that use the same corners, and squeezes everything */
function pack(parts, at = [0, 0, 0], ao = true, occ, keep = 1) {
  let n = 0, t = 0; for (const p of parts) { n += p.P.length / 3; t += p.I.length } const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), K = new Uint8Array(n * 3), I = new Uint32Array(t); let a = 0, b = 0
  for (const p of parts) { P.set(p.P, a * 3); N.set(p.N, a * 3); U.set(p.U, a * 2); const m = p.P.length / 3; for (let i = 0; i < m; i++) { K[(a + i) * 3] = p.layer; K[(a + i) * 3 + 1] = p.glow } for (let i = 0; i < p.I.length; i++) I[b + i] = p.I[i] + a; a += m; b += p.I.length }
  const s = ao ? shade(occ, P, N) : null; for (let i = 0; i < n; i++) K[i * 3 + 2] = s ? Math.round((K[i * 3] ? s[i] : Math.max(s[i], .34)) * 255) : 255   // a hinge hides the paint under it: do not let that smear over the door
  for (let i = 0; i < P.length; i++) P[i] -= at[i % 3]
  const [mn, mx] = box(P), sc = mx.map((v, i) => v - mn[i] || 1), ua = [1e9, 1e9], ub = [-1e9, -1e9]; for (let i = 0; i < U.length; i++) { ua[i % 2] = Math.min(ua[i % 2], U[i]); ub[i % 2] = Math.max(ub[i % 2], U[i]) } const us = ub.map((v, i) => v - ua[i] || 1)
  const A = new Float32Array(n * 6); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) A[i * 6 + c] = N[i * 3 + c]; A[i * 6 + 3] = K[i * 3 + 2] / 255; A[i * 6 + 4] = U[i * 2]; A[i * 6 + 5] = U[i * 2 + 1] }
  const scale = S.getScale(P, 3), groups = new Map(); for (let i = 0; i < t; i += 3) { const g = K[I[i] * 3] * 16 + K[I[i] * 3 + 1]; let q = groups.get(g); if (!q) groups.set(g, q = []); q.push(I[i], I[i + 1], I[i + 2]) }
  const man = [...groups].filter(([g]) => (g & 15) > 4 && (g & 15) < 8).reduce((q, [, v]) => q + v.length / 3, 0)                  // the driver
  const lod = (r, cm, dn) => { const out = []; for (const [g, v] of groups) { const drv = (g & 15) > 4; if (r === 1 && !drv) { for (const q of v) out.push(q); continue } const [x] = S.simplifyWithAttributes(Uint32Array.from(v), P, 3, A, 6, [.25, .25, .25, .1, .6, .6], null, Math.floor(v.length * (drv ? Math.min(1, dn / man) : r) / 3) * 3, (drv ? 6 : cm * 1.8) / 100 / scale, ['Prune', 'Permissive']); for (const q of x) out.push(q) } return Uint32Array.from(out) }
  const tidy = l => { const c = l.slice(), [re] = E.reorderMesh(c, true, true), back = new Uint32Array(n); re.forEach((r, i) => { if (r !== 0xffffffff) back[r] = i }); return c.map(v => back[v]) }, lods = [lod(keep, .8, 1200), lod(.30 * keep, 2, 500), lod(.07 * keep, 8, 120)].map(tidy), all = new Uint32Array(lods.reduce((q, l) => q + l.length, 0)); let e = 0; for (const l of lods) { all.set(l, e); e += l.length }
  const re = new Uint32Array(n).fill(0xffffffff); let m = 0; for (let i = 0; i < all.length; i++) { if (re[all[i]] === 0xffffffff) re[all[i]] = m++; all[i] = re[all[i]] } const W = new Uint8Array(m * 20), dv = new DataView(W.buffer), q16 = (v, lo, w) => Math.round((v - lo) / w * 65535)
  for (let i = 0; i < n; i++) { const r = re[i] * 20; if (re[i] === 0xffffffff) continue; for (let c = 0; c < 3; c++) { dv.setUint16(r + c * 2, q16(P[i * 3 + c], mn[c], sc[c]), true); dv.setInt8(r + 8 + c, Math.round(N[i * 3 + c] * 127)); W[r + 16 + c] = K[i * 3 + c] } for (let c = 0; c < 2; c++) dv.setUint16(r + 12 + c * 2, q16(U[i * 2 + c], ua[c], us[c]), true) }
  return { n: m, t: lods.map(l => l.length), mn, sc, ua, us, v: add(E.encodeVertexBuffer(W, m, 20)), i: add(E.encodeIndexBuffer(new Uint8Array(all.buffer), all.length, 4)) }
}
// our own number plates: a flat piece where the model had one, pictures drawn into the empty corner of the lamp sheet
function plateArt(where) {
  const TEXT = [['EUC 1408', 'WHL 6042', 'RYD 8713', 'GYR 2395'], ['WE 1408K', 'WX 6042G', 'EK 87130', 'YE 23954'], ['HJUL 1', 'NORDLYS', 'MATADØR', 'SNØFALL'], ['Х404ОХ', 'О080ЙО', 'А000АХ', 'Е777ЕЕ']][where]
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${TEXT.map((t, i) => { const [u, v, w, h] = PL(i).map(q => q * 1024); if (where) return `<rect x="${u}" y="${v}" width="${w}" height="${h}" fill="#e9eae8"/><rect x="${u}" y="${v}" width="${w * .085}" height="${h}" fill="#1d3f94"/><rect x="${u + 2}" y="${v + 2}" width="${w - 4}" height="${h - 4}" rx="6" fill="none" stroke="#15171a" stroke-width="2.5"/><text x="${u + w * .545}" y="${v + h * (t.length > 6 ? .69 : .76)}" text-anchor="middle" font-family="Bahnschrift, Arial Narrow, Arial" font-weight="600" font-size="${h * (t.length > 6 ? .52 : .70)}" textLength="${w * .78}" lengthAdjust="spacingAndGlyphs" fill="#15171a">${t}</text>`; const [bg, fg] = i % 2 ? ['#d8c98a', '#2b2418'] : ['#d9dad4', '#1d2a4d']; return `<rect x="${u}" y="${v}" width="${w}" height="${h}" fill="${bg}"/><rect x="${u + 3}" y="${v + 3}" width="${w - 6}" height="${h - 6}" rx="6" fill="none" stroke="${fg}" stroke-width="2"/><text x="${u + w / 2}" y="${v + h * .70}" text-anchor="middle" font-family="Arial Narrow, Arial" font-weight="700" font-size="${h * .56}" fill="${fg}">${t}</text>` }).join('')}</svg>`)
}
function PL(i) { return [.515 + (i % 2) * .243, .81 + (i >> 1) * .095, .235, .088] }
let plates = 0
function plate(p) {
  const [a, b] = box(p.P), back = a[2] > 0 ? 1 : -1, n = [0, 0, 0]; for (let i = 0; i < p.N.length; i++) n[i % 3] += p.N[i]; const nl = Math.hypot(...n), lean = Math.min(.12, b[2] - a[2]) * .8, up = (n[1] / nl > 0 ? -1 : 1) * back, z = back > 0 ? b[2] + .004 : a[2] - .004, [u, v, w, h] = PL(plates++ % 4), P = [], U = []
  for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(back > 0 ? a[0] + (b[0] - a[0]) * x : b[0] - (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * y, z + (n[1] / nl > .03 ? -back * lean * y : n[1] / nl < -.03 ? -back * lean * (1 - y) : 0)); U.push(u + w * x, v + h * (1 - y)) }
  return { name: 'plate', P: Float32Array.from(P), N: Float32Array.from([1, 2, 3, 4].flatMap(() => [0, 0, back])), U: Float32Array.from(U), I: Uint32Array.of(0, 1, 2, 0, 2, 3), layer: slot('lights'), glow: 0 }
}
// someone at the wheel: glow 5 skin, 6 shirt, 7 hair or cap
function driver(st, roof, cap) {
  const x0 = st[0], hy = Math.min(st[1] + .40, roof - .19), hz = st[2] + .50, H = (x, y, z) => [x0 + x, hy + y, hz + z], out = [], put = (f, lo, hi, h, glow) => { const g = surfaceNets(f, H(...lo), H(...hi), h), n = g.attributes.position.count; out.push({ name: 'driver', P: Float32Array.from(g.attributes.position.array), N: Float32Array.from(g.attributes.normal.array), U: new Float32Array(n * 2), I: Uint32Array.from(g.index.array), layer: 1, glow }) }
  const hand = [st[0] - .15, st[1] + .05, st[2] + .01], hand2 = [st[0] + .16, st[1] - .02, st[2] + .03], skull = ball(H(0, .02, 0), [.077, .108, .096]), jaw = ball(H(0, -.05, -.028), [.063, .072, .070]), nose = ball(H(0, -.018, -.100), [.013, .024, .020]), neck = cone(H(0, -.06, .02), H(0, -.18, .035), .055, .062), ears = [-1, 1].map(s => ball(H(s * .078, -.008, .008), [.011, .028, .018]))
  const face = (x, y, z) => { let d = smin(smin(smin(skull(x, y, z), jaw(x, y, z), .05), nose(x, y, z), .02), neck(x, y, z), .03); for (const e of ears) d = smin(d, e(x, y, z), .008); return d }, paws = [hand, hand2].map(h => ball(h, [.036, .046, .050]))
  put((x, y, z) => Math.min(face(x, y, z), paws[0](x, y, z), paws[1](x, y, z)), [-.30, -.55, -.62], [.30, .16, .16], .017, 5)
  const specs = (x, y, z) => smax(skull(x, y, z) - .015, Math.max(Math.abs(y - hy - .008) - .021 + Math.max(0, z - hz + .045) * .5, z - hz - .02), .004)   // sunglasses all round
  put(cap ? (x, y, z) => { const d = smax(skull(x, y, z) - .013, hy + .038 - y, .01), b = ball(H(0, .044, -.125), [.074, .012, .080])(x, y, z); return Math.min(smin(d, b, .02), specs(x, y, z)) } : (x, y, z) => Math.min(smax(skull(x, y, z) - .016, Math.max((hy + .040 - y) * .8 - Math.max(0, z - hz + .035) * 1.6, -(z - hz + .088)), .012), specs(x, y, z)), [-.12, -.12, -.22], [.12, .17, .14], .0125, 7)
  const chest = cone(H(0, -.33, .06), H(0, -.66, .10), .135, .150), sh = cone(H(-.155, -.235, .055), H(.155, -.235, .055), .068, .068), arm = [[-1, hand], [1, hand2]].map(([s, h]) => { const a = H(s * .185, -.255, .045), e = H(s * .255, -.47, -.10), w = [h[0], h[1] - .01, h[2] + .055]; return [cone(a, e, .056, .046), cone(e, w, .045, .033)] })
  put((x, y, z) => { let d = smin(ball(H(0, -.40, .06), [.185, .24, .125])(x, y, z), smin(chest(x, y, z), sh(x, y, z), .07), .06); for (const [a, b] of arm) d = smin(d, smin(a(x, y, z), b(x, y, z), .02), .035); return smax(d, -(neck(x, y, z) - .012), .012) }, [-.36, -.80, -.66], [.36, -.12, .30], .032, 6); return out
}
/** what a crash and the lamps need to know about a car: its side outline from nose to tail, which pieces are glass, how wide the cabin is, where the headlights sit */
function measure(body, glass, lo, hi) {
  const cars = [...body.filter(p => p.glow < 5), ...glass.filter(p => !p.glow)], hl = Math.max(-lo[2], hi[2]), tri = (p, f) => { for (let i = 0; i < p.I.length; i += 3) f([0, 1, 2].map(k => p.P.subarray(p.I[i + k] * 3, p.I[i + k] * 3 + 3))) }
  const top = z => { let y = 0; for (const p of cars) tri(p, v => { for (let e = 0; e < 3; e++) { const a = v[e], d = v[(e + 1) % 3]; if ((a[2] - z) * (d[2] - z) <= 0 && a[2] !== d[2]) { const f = (z - a[2]) / (d[2] - a[2]), x = a[0] + (d[0] - a[0]) * f; if (Math.abs(x) < .32) y = Math.max(y, a[1] + (d[1] - a[1]) * f) } } }); return y }
  // a high nose gives way a little, so the body still reaches the glass. Front and rear window: glass near the middle that looks forward or back
  const pane = (sd, wd = .85, st = .35) => { let y0 = 9, y1 = 0, z0 = 0, z1 = 0; for (const p of glass) if (!p.glow) tri(p, v => { const u = [0, 1, 2].map(k => v[1][k] - v[0][k]), w = [0, 1, 2].map(k => v[2][k] - v[0][k]), nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0], l = Math.hypot(nx, ny, nz) || 1; if (Math.abs(nx / l) > .5 || Math.abs(nz / l) < st || Math.sign(nz * ny) !== sd) return; for (const q of v) if (Math.abs(q[0]) < wd && Math.sign(q[2] - (lo[2] + hi[2]) / 2) === sd) { if (q[1] < y0) { y0 = q[1]; z0 = q[2] } if (q[1] > y1) { y1 = q[1]; z1 = q[2] } } }); return y1 > y0 + .12 ? [[z0, y0], [z1, y1]] : null }
  const F = pane(-1) || pane(-1, 1.1, .2), B = pane(1), r2 = v => +v.toFixed(2), most = (a, b) => { let y = 0; for (let z = a; z <= b; z += .05) y = Math.max(y, top(z)); return y }, nh = most(lo[2] + .05, lo[2] + .35), nose = Math.max(0, Math.min(.4, nh - .88)), line = [[lo[2] + .08, nh - nose]], g = [1]; if (!F) throw Error('no windscreen found'); line.push(F[0], F[1]); if (B) { line.push(B[1], B[0]); g.push(3) } else { let z = F[1][0], h = F[1][1]; while (z < hi[2] - .1 && top(z) > h - .18) z += .05; line.push([z - .05, top(z - .1)]); if (z < hi[2] - .4) line.push([z + .12, top(z + .15)]) } line.push([hi[2] - .06, most(hi[2] - .35, hi[2] - .05)])
  const wide = body.filter(p => p.shell).reduce((w, p) => { for (let i = 0; i < p.P.length; i += 3) if (p.P[i + 1] < .75) w = Math.max(w, Math.abs(p.P[i])); return w }, 0), half = (y, z) => { let x = 0; for (const p of [...body, ...glass]) if (p.shell || !p.glow && glass.includes(p)) tri(p, v => { for (let e = 0; e < 3; e++) { const a = v[e], d = v[(e + 1) % 3]; if ((a[1] - y) * (d[1] - y) <= 0 && a[1] !== d[1]) { const f = (y - a[1]) / (d[1] - a[1]); if (Math.abs(a[2] + (d[2] - a[2]) * f - z) < .3) x = Math.max(x, Math.abs(a[0] + (d[0] - a[0]) * f)) } } }); return Math.min(x || wide * .9, wide * .96) }, belt = F[0][1], zc = F[1][0] + .35
  let lx = 0, ly = 0, lz = 0, ln = 0; for (const p of [...body, ...glass]) if (p.glow === 1) for (let i = 0; i < p.P.length; i += 3) { lx += Math.abs(p.P[i]); ly += p.P[i + 1]; lz += p.P[i + 2]; ln++ }
  return { hl: r2(hl), hh: r2(hi[1]), top: line.map(p => p.map(r2)), glass: g, belt: r2(belt), cab: [r2(half(belt, zc)), r2(half(F[1][1] - .04, zc))], ...nose > .03 ? { nose: r2(nose) } : {}, lamp: ln ? [r2(lx / ln), r2(ly / ln), r2(lz / ln)] : [r2(wide * .75), .65, r2(lo[2] + .1)] }
}
const flat = ps => { const n = ps.reduce((s, p) => s + p.I.length, 0), o = new Float32Array(n * 3); let k = 0; for (const p of ps) for (const i of p.I) { o[k++] = p.P[i * 3]; o[k++] = p.P[i * 3 + 1]; o[k++] = p.P[i * 3 + 2] } return o }
const INNER = { lt80: .587 }   // four lamps: the outer pair drives, the inner one joins for the high beam
const round = (k, v) => typeof v === 'number' ? +v.toFixed(3) : v
/** body, glass, four corners: puts the car on the ground and writes it */
function finish(name, f, body, glass, corner, steer, cap, rise = 0) {
  const count = l => l.reduce((s, p) => s + p.I.length / 3, 0), keep = Math.min(1, (BUDGET - Math.min(count(glass), 3000)) / count(body)), few = Math.min(1, WHEEL / count(Object.values(corner)[0]))
  let roof = Math.max(...body.filter(p => p.shell).map(p => box(p.P)[1][1])), sw = steer?.P ? box(steer.P) : steer && [steer, steer]; if (steer === 'auto') { const g = box(flat([...body, ...glass])), w = measure(body, glass, g[0], g[1]).top, c = [f.right ? .36 : -.36, w[1][1] - .02 + rise, w[1][0] + .46]; sw = [c, c]; roof = w[2][1] + .02 + rise * .5 } if (sw) body.push(...driver(sw[0].map((v, i) => (v + sw[1][i]) / 2), roof, cap))
  const wheels = {}; let wr = 0; for (const c in corner) { const [a, b] = box(flat(corner[c])); wr = Math.max(wr, (b[1] - a[1]) / 2); wheels[c] = { at: a.map((v, i) => (v + b[i]) / 2), parts: corner[c] } }
  const y0 = Math.min(...Object.values(wheels).map(w => w.at[1])) - wr; for (const p of new Set([...f.parts, ...body])) for (let i = 1; i < p.P.length; i += 3) p.P[i] -= y0; for (const c in wheels) wheels[c].at[1] -= y0
  const occ = flat([...body, ...Object.values(corner).flat()]), [lo, hi] = box(flat([...body, ...glass])), V = Object.values(wheels), front = V.filter(w => w.at[2] < 0), left = front.find(w => w.at[0] < 0), right = front.find(w => w.at[0] > 0), rear = V.filter(w => w.at[2] > 0), side = Math.max(...rear.map(w => Math.abs(w.at[0]))), wx = Math.abs(left.at[0]), hubs = { x: [wx, side > .3 ? side : wx], z: [left.at[2], rear[0].at[2]] }
  let hw = 0; for (const p of body) if (p.shell) for (let i = 0; i < p.P.length; i += 3) if (p.P[i + 1] < .75) hw = Math.max(hw, Math.abs(p.P[i])); const H = { hubs, body: pack(body, [0, 0, 0], true, occ, keep), glass: pack(glass, [0, 0, 0], false, null, 1), wheel: [pack(left.parts, left.at, true, flat(left.parts), few), pack(right.parts, right.at, true, flat(right.parts), few)] }
  const info = { hw: +hw.toFixed(2), wr: +wr.toFixed(3), ...measure(body, glass, lo, hi), inner: INNER[name] || 0 }; const tri = l => (H.body.t[l] + H.glass.t[l] + 2 * H.wheel[0].t[l] + 2 * H.wheel[1].t[l]) / 3 | 0; console.log(name, 'triangles near, middle, far', tri(0), tri(1), tri(2), JSON.stringify(info, round))
  return { H, info }
}
/** the modern models come with 9 000 to 270 000 triangles: the same small error everywhere, as large as it takes to meet the budget. What sits inside the cabin may be three times as rough */
function thin(parts, most) {
  const n = p => p.I.length / 3, all = l => l.reduce((s, p) => s + n(p), 0); if (all(parts) <= most) return 0
  for (const cm of [.05, .08, .12, .18, .27, .4, .6, .9, 1.3, 1.9, 2.8]) {
    const l = parts.map(p => { const c = p.P.length / 3, A = new Float32Array(c * 5); for (let i = 0; i < c; i++) { for (let k = 0; k < 3; k++) A[i * 5 + k] = p.N[i * 3 + k]; A[i * 5 + 3] = p.U[i * 2]; A[i * 5 + 4] = p.U[i * 2 + 1] } return S.simplifyWithAttributes(p.I, p.P, 3, A, 5, [.03, .03, .03, .5, .5], null, 0, cm * (p.inside ? 5 : p.shell ? .55 : 1.25) / 100 / S.getScale(p.P, 3), ['Prune', 'Permissive'])[0] }), t = l.reduce((s, i) => s + i.length / 3, 0)
    if (t <= most || cm === 2.8) { parts.forEach((p, k) => { const I = l[k], to = new Map(), P = [], N = [], U = []; p.I = Uint32Array.from(I, i => { let r = to.get(i); if (r === undefined) { r = to.size; to.set(i, r); P.push(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]); N.push(p.N[i * 3], p.N[i * 3 + 1], p.N[i * 3 + 2]); U.push(p.U[i * 2], p.U[i * 2 + 1]) } return r }); p.P = Float32Array.from(P); p.N = Float32Array.from(N); p.U = Float32Array.from(U) }); return cm }
  }
}
for (const name of WANT.length ? WANT : Object.keys(CAR)) {
  const t0 = Date.now(); buf.length = 0; off = 0; FIELDS = []; plates = 0; const made = {}, tool = { open, field, slot, plate, sharp, clear }
  if (CAR[name].borrow) { const b = await gather(CAR[name].borrow, tool, made); for (const c of Object.values(b.corner)) thin(c, WHEEL); made[CAR[name].borrow] = b.corner }
  const g = await gather(name, tool, made), e = [thin(g.body, BUDGET - Math.min(2000, g.glass.reduce((s, p) => s + p.I.length / 3, 0))), thin(g.glass, 2000), ...Object.values(g.corner).map(c => thin(c, WHEEL))]; for (const l of [g.body, g.glass, ...Object.values(g.corner)]) for (let i = l.length; i--;) if (!l[i].I.length) l.splice(i, 1)
  const { H, info } = finish(name, { parts: [...g.body, ...g.glass, ...Object.values(g.corner).flat()], right: CAR[name].right }, g.body, g.glass, g.corner, g.seat, g.cap, g.rise), pics = Object.keys(g.sheets), save = { ...H, info, pics, fields: FIELDS }
  for (const k of pics) { const s = g.sheets[k]; await sharp(s.d).webp({ quality: 84 }).toFile(file(name + '_' + k + '_d.webp')); await sharp(s.m).resize(512, 512).webp({ quality: 78 }).toFile(file(name + '_' + k + '_m.webp')); if (s.n) await sharp(s.n).webp({ quality: 84 }).toFile(file(name + '_' + k + '_n.webp')) } save.bumps = pics.filter(k => g.sheets[k].n)
  const hj = Buffer.from(JSON.stringify(save, round)), hp = Buffer.alloc((4 - hj.length % 4) % 4, 32); fs.writeFileSync(file(name + '.bin'), Buffer.concat([Buffer.from(Uint32Array.of(hj.length + hp.length).buffer), hj, hp, ...buf])); console.log('  ', name, 'error in cm', e.join(' '), '| pictures', pics.map(k => k + ' ' + g.sheets[k].count).join(', '), '| colours', FIELDS.length, '|', (off / 1e3).toFixed(0), 'kB |', ((Date.now() - t0) / 1000).toFixed(0), 's')
}
