// Things a rider wears or carries besides the clothes: a pair of glasses with the eyes behind them, a selfie stick.
// Rest space of the body as in rider.js: metres, forward -z. HU: the extra neck
import * as THREE from 'three/webgpu'
import { positionGeometry as pg, vec3, float, abs, max, length, mix, smoothstep, mx_noise_float } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const C = c => vec3(...new THREE.Color(c).toArray()), V = (x, y, z) => new THREE.Vector3(x, y, z), one = (...g) => mergeGeometries(g.map(q => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); return n }))
const part = (name, g, m) => { const q = new THREE.Mesh(g, m); q.name = name; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; return q }

const EYE = 1.674, EX = .032, bell = q => Math.exp(-q * q)
/** the front of a face, only what the eye port of a helmet shows. Nobody's face in particular */
function front(x, y) {
  const a = Math.abs(x), u = y - EYE; let z = .006 - .095 * Math.sqrt(Math.max(.02, 1 - (x / .080) ** 2 - ((y - 1.665) / .112) ** 2))
  const down = Math.min(1, Math.max(0, (.010 - u) / .048)); z -= .027 * (.22 + .78 * down) * bell(x / (.0085 + .006 * down)) * (u < -.044 ? bell((u + .044) / .007) : 1) * (u > .010 ? bell((u - .010) / .014) : 1)
  z -= .0055 * bell((u - .019) / .009) * bell((a - .030) / .026); return z + .0085 * bell((a - EX) / .017) * bell(u / .0115)
}
/** eyes and glasses for a helmet without goggles; the face below is under a black neck tube */
export function glasses(HU, { frame = 0x101113, skin = 0xb9917f, hair = 0x2a1d14, iris = 0x3f5a6b } = {}) {
  const out = [], y = pg.y.sub(HU), u = y.sub(EYE), a = abs(pg.x)
  { const g = new THREE.PlaneGeometry(.150, .150, 60, 60), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), h = p.getY(i) + 1.672; p.setXYZ(i, x, h + HU, front(x, h)) } g.computeVertexNormals(); { const n = g.attributes.normal; if (n.getZ(1800) > 0) { for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); const k = g.index.array; for (let i = 0; i < k.length; i += 3) [k[i], k[i + 1]] = [k[i + 1], k[i]] } }
    const m = new THREE.MeshPhysicalNodeMaterial({ sheen: .25 }), n = mx_noise_float(pg.mul(60)).mul(.5).add(.5), fl = C(skin), brow = smoothstep(.0052, .0028, abs(u.sub(.0205).add(a.sub(.030).mul(a.sub(.030)).mul(9)))).mul(smoothstep(.030, .024, abs(a.sub(.034)))).mul(mx_noise_float(pg.mul(vec3(900, 260, 1))).mul(.4).add(.75))
    const tube = max(smoothstep(-.019, -.021, u.add(a.mul(a).mul(3))), max(smoothstep(.031, .033, u), smoothstep(.061, .063, a))); let c = mix(fl, fl.mul(vec3(1, .74, .67)), n.mul(.45).add(smoothstep(.020, .008, length(vec3(a.sub(EX), u, 0))).mul(.45)).clamp(0, 1)); c = mix(c, C(hair), brow.clamp(0, 1).mul(.9))
    m.colorNode = mix(c, vec3(.014), tube); m.roughnessNode = mix(float(.55), float(.92), tube); out.push(part('face', g, m)) }
  { const m = new THREE.MeshStandardNodeMaterial({ color: 0x08090a, roughness: .95 }); out.push(part('lining', new THREE.SphereGeometry(1, 24, 16).scale(.100, .092, .075).translate(0, 1.672 + HU, .010), m)) }      // no daylight past the ears
  const zE = front(EX, EYE) + .0088, ball = s => new THREE.SphereGeometry(.0126, 20, 14).translate(s * EX, EYE + HU, zE)
  { const m = new THREE.MeshPhysicalNodeMaterial({ roughness: .18, clearcoat: 1, clearcoatRoughness: .04 }), r = length(vec3(a.sub(EX), u.add(.0005), 0)); m.colorNode = mix(mix(vec3(.008), C(iris), smoothstep(.0021, .0025, r)), vec3(.60, .57, .54), smoothstep(.0056, .0062, r)); out.push(part('eyes', one(ball(1), ball(-1)), m)) }
  { const lid = (s, top) => { const g = new THREE.SphereGeometry(.0136, 20, 8, 0, 6.2832, 0, top ? 1.22 : .85); if (!top) g.rotateX(Math.PI); return g.rotateX(top ? -.22 : .10).translate(s * EX, EYE + HU, zE) }, m = new THREE.MeshStandardNodeMaterial({ roughness: .55 }); m.colorNode = C(skin).mul(vec3(.92, .72, .66)); out.push(part('lids', one(lid(1, 1), lid(-1, 1), lid(1, 0), lid(-1, 0)), m)) }
  // the glasses: two soft rectangles, a bridge, arms back to the ears
  const zG = -.1065, W = .0262, H = .0205, X = .0335, rim = (s, r = 1) => Array.from({ length: 28 }, (_, i) => { const t = i / 28 * Math.PI * 2, c = Math.cos(t), q = Math.sin(t), n = 4, k = (Math.abs(c) ** n + Math.abs(q) ** n) ** (-1 / n), x = s * X + c * k * W * r; return V(x, EYE - .001 + HU + q * k * H * r, zG + 1.9 * x * x) })
  const tube = (p, r, closed, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, closed), n, r, 7, closed), arm = s => tube([V(s * (X + W), EYE + .006 + HU, zG + .0068), V(s * .066, EYE + .006 + HU, zG + .012), V(s * .078, EYE + .004 + HU, -.050), V(s * .080, EYE - .004 + HU, .010)], .0019, false, 24)
  out.push(part('glasses', one(tube(rim(1), .0019, true, 64), tube(rim(-1), .0019, true, 64), tube([V(-.0085, EYE + .005 + HU, zG), V(0, EYE + .008 + HU, zG - .002), V(.0085, EYE + .005 + HU, zG)], .0019, false, 12), arm(1), arm(-1)), new THREE.MeshPhysicalNodeMaterial({ color: frame, roughness: .25, clearcoat: .8 })))
  { const pane = s => { const e = rim(s, .97), mid = V(s * X, EYE - .001 + HU, zG + 1.9 * X * X - .0008), p = []; e.forEach((q, i) => { const w = e[(i + 1) % e.length]; p.push(...mid, ...w, ...q) }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.computeVertexNormals(); return g }
    const g = mergeGeometries([pane(1), pane(-1)]), q = part('lenses', g, new THREE.MeshPhysicalNodeMaterial({ color: 0x9fb4c4, transparent: true, opacity: .16, roughness: .03, metalness: .1, clearcoat: 1, clearcoatRoughness: .02, depthWrite: false, side: THREE.DoubleSide })); q.castShadow = false; out.push(q) }
  return out
}

/** a selfie stick with a small camera that looks both ways. It stands on its handle: y up along the stick, the hand holds it at 0 */
export function selfieStick(L = .78) {
  const g = new THREE.Group(), rod = (r, a, b, r1 = r) => new THREE.CylinderGeometry(r1, r, b - a, 18).translate(0, (a + b) / 2, 0), black = new THREE.MeshStandardNodeMaterial({ color: 0x101113, roughness: .7 }), dark = new THREE.MeshPhysicalNodeMaterial({ color: 0x17181b, roughness: .35, metalness: .3, clearcoat: .4 }), metal = new THREE.MeshStandardNodeMaterial({ color: 0x9ea3a8, roughness: .28, metalness: .95 })
  g.add(part('handle', one(rod(.0125, -.075, .070), rod(.0140, -.082, -.075), rod(.0140, .070, .078), new THREE.TorusGeometry(.012, .0012, 6, 20).rotateY(1).translate(0, -.094, 0)), black))
  g.add(part('rods', one(rod(.0092, .078, .30), rod(.0074, .30, .53), rod(.0056, .53, L)), metal), part('joints', one(rod(.0104, .290, .302), rod(.0086, .520, .532), rod(.0085, L - .014, L + .004)), black))
  const box = new THREE.BoxGeometry(.034, .118, .022, 6, 14, 5); { const p = box.attributes.position, v = V(0, 0, 0), i0 = V(.017 - .006, .059 - .006, .011 - .006); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const c = V(Math.max(-i0.x, Math.min(i0.x, v.x)), Math.max(-i0.y, Math.min(i0.y, v.y)), Math.max(-i0.z, Math.min(i0.z, v.z))), d = v.clone().sub(c); if (d.lengthSq() > 1e-9) v.copy(c).add(d.normalize().multiplyScalar(.006)); p.setXYZ(i, v.x, v.y, v.z) } box.computeVertexNormals() }
  const at = L + .062; g.add(part('camera', box.translate(0, at, 0), dark)); const glass = new THREE.MeshPhysicalNodeMaterial({ color: 0x05070c, roughness: .04, metalness: .3, clearcoat: 1, clearcoatRoughness: .01 }), lens = s => new THREE.SphereGeometry(.0128, 20, 8, 0, 6.2832, 0, 1.25).rotateX(s * Math.PI / 2).translate(0, at + .036, s * .0068), ring = s => new THREE.TorusGeometry(.0126, .0012, 6, 26).translate(0, at + .036, s * .0112)
  g.add(part('lens', one(lens(1), lens(-1)), glass), part('rings', one(ring(1), ring(-1)), metal)); const red = new THREE.MeshBasicNodeMaterial(); red.colorNode = vec3(3.2, .10, .06); g.add(part('rec', one(new THREE.SphereGeometry(.0017, 8, 6).translate(0, at - .010, .0112), new THREE.SphereGeometry(.0017, 8, 6).translate(0, at - .010, -.0112)), red)); return g
}
