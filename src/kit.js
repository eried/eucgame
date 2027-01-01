// Parts for building wheels: dusty materials, plates cut from outlines, tubes, bolts, coil springs.
import * as THREE from 'three/webgpu'
import { positionGeometry, normalGeometry, vec3, float, length, smoothstep, mix, uniform, fract, fwidth, max, normalView, mx_noise_float } from 'three/tsl'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const M = {}
/** body materials carry road dust: thick near the ground and on ledges, thin at the top */
let wiped = false
/** parts built in here get no dust: they move, so the ground is not at their y = 0 */
export const clean = f => { wiped = true; const r = f(); wiped = false; return r }
const mat = (k, o) => wiped ? M[k + '-'] ||= new THREE.MeshStandardNodeMaterial(o) : M[k] ||= (() => {
  const m = new THREE.MeshStandardNodeMaterial(o), c = new THREE.Color(o.color), p = positionGeometry, n = mx_noise_float(p.mul(vec3(34, 13, 34))).mul(.5).add(.5), f = mx_noise_float(p.mul(140)).mul(.5).add(.5)
  const d = smoothstep(.42, .08, p.y.add(n.mul(.22)).sub(.02)).mul(.17).add(smoothstep(.6, 1, normalGeometry.y).mul(.05)).mul(mix(.3, 1.1, f)).clamp(0, .4)
  m.userData.coat = { k, c, r: o.roughness, m: o.metalness || 0 }; m.colorNode = mix(vec3(c.r, c.g, c.b), vec3(.30, .235, .165), d); m.roughnessNode = mix(float(o.roughness).add(f.sub(.5).mul(.10)), float(.95), d.mul(1.2).clamp(0, 1)); m.metalnessNode = float(o.metalness || 0).mul(d.oneMinus()); return m
})()
export const black = () => mat('black', { color: 0x17181a, roughness: .55, metalness: .15 }), dark = () => mat('dark', { color: 0x25272a, roughness: .50, metalness: .25 }), grey = () => mat('grey', { color: 0x4a4d50, roughness: .42, metalness: .55 }), pad = () => mat('pad', { color: 0x0e0e0f, roughness: .80 }), cloth = () => mat('cloth', { color: 0x0b0b0c, roughness: .98 }), rear = () => mat('rear', { color: 0x17181a, roughness: .42, metalness: .1 })      // rear: black covers at the back that a rider may have painted
export const sky = () => mat('sky', { color: 0x1a86c4, roughness: .38, metalness: .1 })
export const teal = () => mat('teal', { color: 0x0c9bb0, roughness: .62 }), pink = () => mat('pink', { color: 0xe0165f, roughness: .60 })     // Xan's printed parts
export const orange = () => mat('orange', { color: 0xf0560c, roughness: .40, metalness: .1 }), anodised = () => mat('anodised', { color: 0xf25a10, roughness: .28, metalness: .65 }), red = () => mat('red', { color: 0xc4161a, roughness: .28, metalness: .5 }), amber = () => mat('amber', { color: 0xf0a010, roughness: .35 }), cyan = () => mat('cyan', { color: 0x0a84c4, roughness: .30, metalness: .3 })
export const steel = () => mat('steel', { color: 0xb4b8bc, roughness: .25, metalness: .95 }), chrome = () => M.chrome ||= new THREE.MeshStandardNodeMaterial({ color: 0xb9bec2, roughness: .16, metalness: 1 }), gold = () => mat('gold', { color: 0xc99a3c, roughness: .30, metalness: .9 }), white = () => mat('white', { color: 0xe2e4e4, roughness: .30, metalness: .1 }), carbon = () => mat('carbon', { color: 0x1d1f22, roughness: .22, metalness: .35 }), alu = () => mat('alu', { color: 0x9da2a6, roughness: .40, metalness: .75 }), indigo = () => mat('indigo', { color: 0x1a1c74, roughness: .55, metalness: .1 })
/** a light strip that is always on */
export const led = (k, c, p) => M['led' + k] ||= (() => { const m = new THREE.MeshStandardNodeMaterial({ color: 0x111111, roughness: .3 }); m.emissiveNode = vec3(...new THREE.Color(c).toArray()).mul(p); return m })()

export const rbox = (w, h, d, r, x, y, z, rx = 0, ry = 0, rz = 0) => new RoundedBoxGeometry(w, h, d, 2, r).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
/** outline with its corners rounded by r metres */
const outline = (pts, r, S = THREE.Shape) => {
  const s = new S(), n = pts.length; if (!r) { pts.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); s.closePath(); return s }
  pts.forEach((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), ka = Math.min(r, la * .45) / la, kb = Math.min(r, lb * .45) / lb, P = [p[0] + (a[0] - p[0]) * ka, p[1] + (a[1] - p[1]) * ka]; i ? s.lineTo(...P) : s.moveTo(...P); s.quadraticCurveTo(p[0], p[1], p[0] + (b[0] - p[0]) * kb, p[1] + (b[1] - p[1]) * kb) }); s.closePath(); return s
}
const flip = g => { const idx = []; for (let i = 0; i < g.attributes.position.count; i += 3) idx.push(i, i + 2, i + 1); g.setIndex(idx); return g }
const cut = (pts, depth, bevel, r, holes) => {
  const s = outline(pts, r); for (const h of holes) s.holes.push(outline(h, Math.min(r || .004, .006), THREE.Path)); const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: bevel > .008 ? 4 : 2, steps: 1, curveSegments: 4 }); return bevel > .008 ? toCreasedNormals(g, .75) : g
}
/** plate from a side outline [z,y], from x0 to x1; z runs backwards, so -z is the front. holes: more outlines */
export const plate = (pts, x0, x1, bevel = .004, r = .008, holes = []) => flip(cut(pts, Math.abs(x1 - x0), bevel, r, holes).applyMatrix4(new THREE.Matrix4().set(0, 0, 1, Math.min(x0, x1) + bevel, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)))
/** flat piece from a top outline [x,z], y0 to y1 */
export const deck = (pts, y0, y1, bevel = .003, r = .006, holes = []) => flip(cut(pts, y1 - y0, bevel, r, holes).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, y0 + bevel, 0, 1, 0, 0, 0, 0, 0, 1)))
/** flat piece from a front outline [x,y], z0 to z1 */
export const face = (pts, z0, z1, bevel = .003, r = .006, holes = []) => plate(pts, -z1, -z0, bevel, r, holes).rotateY(Math.PI / 2)
/** tip a side piece inwards above y0. rake: slide it back by k for every metre above y0 */
export const lean = (g, s, y0, a) => g.translate(0, -y0, 0).rotateZ(s * a).translate(0, y0, 0), rake = (g, y0, k) => g.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, k, 1, -k * y0, 0, 0, 0, 1))
export const ring = (r, t, z) => new THREE.TorusGeometry(r, t, 8, 40).translate(0, 0, z)
export const tube = (pts, r, n = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', .25), pts.length * n, r, 8)
export const bar = (y, z, r, w, n = 14) => new THREE.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2).translate(0, y, z)
export const rod = (x, z, y0, y1, r) => new THREE.CylinderGeometry(r, r, y1 - y0, 16).translate(x, (y0 + y1) / 2, z)
/** screw heads on the outside, at [z,y] */
export const bolts = (x, pts, r = .0045) => pts.map(([z, y]) => new THREE.CylinderGeometry(r, r, .003, 8).rotateZ(Math.PI / 2).translate(x, y, z))
/** mudguard: an arc round the axle, a0 to a1 degrees up from the back */
export const guard = (R, axle, a0, a1, w, t = .005) => { const o = [], i = []; for (let k = 0; k <= 8; k++) { const a = (a0 + (a1 - a0) * k / 8) * Math.PI / 180; o.push([Math.cos(a) * (R + t), axle + Math.sin(a) * (R + t)]); i.unshift([Math.cos(a) * R, axle + Math.sin(a) * R]) } return plate([...o, ...i], -w / 2, w / 2, .0015, 0) }

/** corners that are the same in everything are kept once: a phone works out a third as many. Exactly the same, so nothing looks different */
export function once(g) {
  const A = Object.values(g.attributes), n = g.attributes.position.count, w = A.reduce((s, a) => s + a.itemSize, 0), F = new Float32Array(n * w), U = new Uint32Array(F.buffer); let at = 0; for (const a of A) { const q = a.array, k = a.itemSize; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) F[i * w + at + j] = Math.round(q[i * k + j] * 1e5) / 1e5 + 0; at += k }
  let size = 1; while (size < n * 2) size *= 2; const T = new Int32Array(size).fill(-1), to = new Uint32Array(n), keep = []; for (let i = 0; i < n; i++) { let h = 2166136261; for (let j = 0; j < w; j++) h = Math.imul(h ^ U[i * w + j], 16777619); h ^= h >>> 15; for (let s = h & (size - 1); ; s = (s + 1) & (size - 1)) { const k = T[s]; if (k < 0) { T[s] = keep.length; to[i] = keep.length; keep.push(i); break } const b = keep[k]; let j = 0; while (j < w && U[b * w + j] === U[i * w + j]) j++; if (j === w) { to[i] = k; break } } }
  for (const [name, a] of Object.entries(g.attributes)) { const k = a.itemSize, q = new Float32Array(keep.length * k); keep.forEach((b, i) => { for (let j = 0; j < k; j++) q[i * k + j] = a.array[b * k + j] }); g.setAttribute(name, new THREE.BufferAttribute(q, k)) } g.setIndex(new THREE.BufferAttribute(keep.length > 65535 ? to : new Uint16Array(to), 1)); return g
}

export class Kit { // gathers geometry by material, one mesh each
  constructor() { this.m = new Map() }
  add(mt, ...gs) { const l = this.m.get(mt) || this.m.set(mt, []).get(mt); for (const g of gs.flat()) { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal'].includes(k)) n.deleteAttribute(k); l.push(n) } return this }
  both(mt, f) { return this.add(mt, f(1), f(-1)) }
  /** skin: one material for everything that is painted or moulded, see worn.js */
  build(name, skin, paint = {}) { const o = new THREE.Group(), all = new Map(this.m), one = []; o.name = name
    if (skin) for (const [mt, l] of this.m) { const q = mt.userData.coat; if (!q) continue; const col = paint?.[q.k] === undefined ? q.c : new THREE.Color(paint[q.k]); all.delete(mt); for (const g of l) { const n = g.attributes.position.count, t = new Float32Array(n * 3), r = new Float32Array(n * 2); for (let i = 0; i < n; i++) { col.toArray(t, i * 3); r[i * 2] = q.r; r[i * 2 + 1] = q.m } g.setAttribute('tint', new THREE.BufferAttribute(t, 3)); g.setAttribute('rm', new THREE.BufferAttribute(r, 2)); one.push(g) } }
    if (one.length) all.set(skin, one); for (const [mt, l] of all) { const h = new THREE.Mesh(once(mergeGeometries(l)), mt); h.geometry.computeBoundingSphere(); h.castShadow = h.geometry.boundingSphere.radius > .06; h.receiveShadow = true; o.add(h) } return o }
}
export const lights = () => {
  const head = new THREE.MeshStandardNodeMaterial({ color: 0x222222, roughness: .2 }), tail = new THREE.MeshStandardNodeMaterial({ color: 0x300000, roughness: .3 }), glow = uniform(.5)
  head.emissiveNode = vec3(1, .95, .84).mul(5); // the tail light is a red lens in front of small lamps: even light with faint brighter spots, a touch darker where the lens is seen from the side
  const p = positionGeometry.mul(130), e = max(fwidth(p.x), max(fwidth(p.y), fwidth(p.z))), spot = smoothstep(.70, 0, length(fract(p.xy).sub(.5))), lens = mix(spot.mul(.9).add(.62), float(1), smoothstep(.2, .5, e)); tail.emissiveNode = vec3(1, .018, .008).mul(glow.mul(8).add(.35)).mul(lens).mul(normalView.z.abs().mul(.45).add(.55)); tail.roughnessNode = float(.12); return { head, tail, glow }
}
/** a foot plate, cut out like the real ones, with studs. y: top at the hinge side, x0..x1: its reach */
export function pedal(k, y, x0, x1, { up = .10, stud = steel, mt = black, half = .118 } = {}) {
  const w = x1 - x0, P = [[0, -.075], [.028, -half], [w * .80, -half * .93], [w, -half * .55], [w, half * .55], [w * .80, half * .93], [.028, half], [0, .075]], h = (a, b) => [[w * .22, a * half], [w * .72, a * half], [w * .86, b * half], [w * .5, b * half], [w * .22, (a * .4 + b * .6) * half]]
  const holes = [h(-.86, -.40), h(.86, .40).reverse(), [[w * .30, -.030], [w * .88, -.036], [w * .88, .036], [w * .30, .030]]], studs = [[.12, -.8], [.5, -.92], [.8, -.84], [.95, -.45], [.95, 0], [.95, .45], [.8, .84], [.5, .92], [.12, .8], [.5, -.34], [.5, .34], [.15, -.3], [.15, .3]]
  const [R, L] = (k.fold = { x: x0, y, most: 1.42 - up, sides: [new Kit(), new Kit()] }).sides, both = (m, f) => { R.add(m, f(1)); L.add(m, f(-1)) }     // they fold up round the hinge
  both(mt(), s => { const g = deck(P, -.012, 0, .003, .010, holes).rotateZ(up).translate(x0, y, 0); return s > 0 ? g : mirror(g) }); k.both(mt(), s => rbox(.036, .034, .11, .005, s * (x0 - .004), y - .018, 0)); for (const [a, b] of studs) both(stud(), s => { const g = new THREE.CylinderGeometry(.0026, .0034, .009, 6).translate(a * w, .003, b * half).rotateZ(up).translate(x0, y, 0); return s > 0 ? g : mirror(g) })
}
/** the other side of a piece */
export const mirror = g => { const n = (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)); return flip(n) }

/** a shock absorber between a point on the body and one that stays with the axle, both [x,y,z]. The coil really shortens */
export const shock = (...a) => clean(() => makeShock(...a))
function makeShock(top, low, { coil, body = black, r = .021, wire = .0042, turns = 6.5, cap, ratio = .5 } = {}) {
  const A = new THREE.Vector3(...top), B = new THREE.Vector3(...low), L = A.distanceTo(B), g = new THREE.Group(), upper = new THREE.Group(), k = new Kit(), u = new Kit(), Y = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), lo = new THREE.Vector3(), hi = new THREE.Vector3()
  k.add(chrome(), rod(0, 0, .01, L * .62, r * .34)); k.add(body(), bar(0, 0, r * .55, r * 2.0), rod(0, 0, .010, .024, r * 1.18)); u.add(body(), rod(0, 0, -L * .50, -.012, r * .62), rod(0, 0, -.030, -.016, r * 1.18), bar(0, 0, r * .55, r * 2.0)); if (cap) u.add(cap(), rod(0, 0, -.050, -.032, r * .8))
  let spring = null; const seat = .026, S = L - seat - .031
  if (coil) { const c = new THREE.Curve(); c.getPoint = (t, v = new THREE.Vector3()) => { const a = t * turns * Math.PI * 2; return v.set(Math.cos(a) * r, t * S, Math.sin(a) * r) }; spring = new THREE.Mesh(new THREE.TubeGeometry(c, turns * 14 | 0, wire, 6), coil()); spring.position.y = seat; spring.castShadow = true; g.add(spring) }
  upper.add(u.build('shock')); g.add(k.build('shaft'), upper)
  /** drop: how far the body has come down. ratio: how much of that the shock takes, the linkage takes the rest */
  g.step = drop => { hi.copy(A); hi.y -= drop; lo.copy(B); lo.y -= drop * (1 - ratio); d.subVectors(hi, lo); const l = d.length(); g.position.copy(lo); g.quaternion.setFromUnitVectors(Y, d.divideScalar(l)); upper.position.y = l; if (spring) spring.scale.y = Math.max(.2, (l - seat - .031) / S) }
  g.step(0); return g
}
