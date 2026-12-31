// What you see of the courier's job on the road: the square bag on the back, and the ring of light where you stop.
import * as THREE from 'three/webgpu'
import { positionGeometry as pg, normalGeometry, uv, uniform, vec2, vec3, float, abs, length, max, mix, smoothstep, mx_noise_float, texture, fract } from 'three/tsl'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp } from './util.js'
import { badge } from './badge.js'

/** where it hangs on the chest bone */
const HANG = [0, .30, .155]
const V = (x, y, z) => new THREE.Vector3(x, y, z), B = { w: .41, h: .43, d: .33 }, mesh = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; return q }, plain = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q }
/** the company's winged fork and name in one plane, w metres wide and high: its place in assets/marks.webp (tools/bake-signs.mjs), left half */
export const nameplate = w => { const g = new THREE.PlaneGeometry(w, w, 12, 12), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setX(i, t.getX(i) / 2); return g }
const LOW = -B.h + .13
/** the bag as a solid box for a fall: its middle, from the chest bone, and half its size */
export const BAGBOX = { at: [HANG[0], HANG[1] + LOW + B.h / 2, HANG[2] + B.d / 2], half: [B.w / 2, B.h / 2, B.d / 2] }
/** a delivery bag in the company's colour: { name, color, ink }, marks: the picture with the name. It hangs on the chest bone; the origin is where the straps hold it, so it can swing */
export function makeBag({ color, ink }, marks) {
  const g = new THREE.Group(), swing = new THREE.Group(), c = new THREE.Color(color), T = vec3(c.r, c.g, c.b), Y = LOW
  g.position.set(...HANG); g.add(swing); g.userData = { swing }
  const cloth = new THREE.MeshStandardNodeMaterial(), weave = mx_noise_float(pg.mul(vec3(420, 420, 420))).mul(.5).add(.5), fold = mx_noise_float(pg.mul(vec3(9, 5, 9))), low = smoothstep(Y + .16, Y - .01, pg.y)
  cloth.colorNode = mix(T.mul(weave.mul(.18).add(.56)).mul(fold.mul(.16).add(mx_noise_float(pg.mul(vec3(3, 26, 3))).mul(.05)).add(1)), vec3(.10, .095, .09), low.mul(mx_noise_float(pg.mul(22)).mul(.5).add(.5)).mul(.42)); cloth.roughnessNode = float(.70).add(weave.mul(.14))
  const box = new RoundedBoxGeometry(B.w, B.h, B.d, 5, .030), p = box.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / B.w * 2, y = p.getY(i) / B.h * 2, z = p.getZ(i) / B.d * 2, k = 1 - Math.max(x * x * y * y, z * z * y * y, x * x * z * z); p.setXYZ(i, p.getX(i) + Math.sign(x) * (Math.abs(x) > .95 ? .012 * k : 0), p.getY(i), p.getZ(i) + (z > .95 ? .014 * k : 0)) } box.computeVertexNormals(); box.translate(0, Y + B.h / 2, B.d / 2)
  swing.add(mesh(box, cloth))
  // the lid's seam, piping along the edges, a handle on top, a pad against the back
  const black = new THREE.MeshStandardNodeMaterial({ color: 0x121315, roughness: .82 }), loop = (y, r, k = 1) => { const a = B.w / 2 + .006, z0 = -.002, z1 = B.d + .010, q = .03, pts = [[-a + q, z0], [a - q, z0], [a, z0 + q], [a, z1 - q], [a - q, z1], [-a + q, z1], [-a, z1 - q], [-a, z0 + q]].map(([x, z]) => V(x * k, y, z)); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true, 'catmullrom', .2), 90, r, 6, true) }
  const strap = s => { const pts = [V(s * .115, -.005, .012), V(s * .118, .040, -.040), V(s * .122, .052, -.110), V(s * .128, .010, -.205), V(s * .138, -.090, -.268), V(s * .158, -.200, -.255), V(s * .190, -.262, -.150), V(s * .165, -.270, .000)]; const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 46, .0245, 8, false), q = t.attributes.position, m = new THREE.CatmullRomCurve3(pts), n = 47, v = V(0, 0, 0); for (let i = 0; i < q.count; i++) { const j = Math.floor(i / 9), u = j / (n - 1), c = m.getPointAt(Math.min(1, u)), out = V(c.x * .25, c.y + .10, c.z + .115).normalize(); v.fromBufferAttribute(q, i).sub(c); const k = v.dot(out); v.addScaledVector(out, -k * .74).add(c); q.setXYZ(i, v.x, v.y, v.z) } t.computeVertexNormals(); return t }
  swing.add(mesh(mergeGeometries([loop(Y + B.h - .095, .0042), loop(Y + .028, .0040, .99), new THREE.TorusGeometry(.055, .0085, 7, 22, Math.PI).translate(0, Y + B.h - .004, .05), new THREE.BoxGeometry(.30, .32, .022).translate(0, Y + .20, -.008)].map(plain)), black)); g.add(mesh(mergeGeometries([strap(1), strap(-1)].map(plain)), black))
  // the name behind, and a grey band that throws light back
  const I = new THREE.Color(ink), word = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); word.colorNode = vec3(I.r, I.g, I.b).mul(.82); word.opacityNode = texture(marks, uv()).a; const back = nameplate(.235), w = back.attributes.position; for (let i = 0; i < w.count; i++) { const x = w.getX(i) / B.w * 2, y = (w.getY(i) - .01) / B.h * 2; w.setZ(i, .0155 * (1 - x * x * y * y)) } back.translate(0, Y + .200, B.d); const label = mesh(back, word); label.castShadow = false; swing.add(label)
  const band = new THREE.MeshStandardNodeMaterial({ roughness: .32, metalness: .55 }); band.colorNode = mix(vec3(.62, .64, .66), vec3(.42, .44, .46), smoothstep(.35, .5, abs(fract(pg.x.add(pg.y).mul(150)).sub(.5)))); swing.add(mesh(mergeGeometries([new THREE.BoxGeometry(B.w - .07, .022, .004).translate(0, Y + .068, B.d + .0125)].map(plain)), band)); return g
}
/** a slim black rucksack, close to the back */
export function makePack() {
  const g = new THREE.Group(), cloth = new THREE.MeshStandardNodeMaterial(), weave = mx_noise_float(pg.mul(vec3(420, 420, 420))).mul(.5).add(.5), fold = mx_noise_float(pg.mul(vec3(11, 7, 11))), zip = smoothstep(.0035, .002, abs(pg.y.sub(.055))).mul(smoothstep(.10, .11, pg.z)); cloth.colorNode = mix(vec3(.020, .021, .024).mul(weave.mul(.5).add(.75)).mul(fold.mul(.4).add(1)), vec3(.10), zip); cloth.roughnessNode = float(.84)
  const b = badge(vec2(pg.x, pg.y.add(.075)), .078), out = b.on.mul(smoothstep(.13, .14, pg.z)); cloth.colorNode = mix(cloth.colorNode, b.tint, out); cloth.roughnessNode = mix(float(.84), float(.45), out)
  const soft = (w, h, d, r, x, y, z) => new RoundedBoxGeometry(w, h, d, 5, r).translate(x, y, z), black = new THREE.MeshStandardNodeMaterial({ color: 0x0d0e10, roughness: .85 }), strap = s => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(s * .095, .12, .02), V(s * .105, .165, -.05), V(s * .115, .165, -.13), V(s * .122, .10, -.215), V(s * .132, .0, -.262), V(s * .152, -.10, -.250), V(s * .182, -.16, -.150), V(s * .150, -.17, .0)]), 40, .019, 8, false)
  g.position.set(HANG[0], HANG[1] - .10, HANG[2]); g.add(mesh(mergeGeometries([soft(.285, .43, .125, .055, 0, 0, .062), soft(.23, .23, .06, .028, 0, -.075, .125)].map(plain)), cloth), mesh(mergeGeometries([strap(1), strap(-1), new THREE.TorusGeometry(.035, .007, 7, 18, Math.PI).translate(0, .212, .04)].map(plain)), black)); return g
}
/** the bag is on soft straps: it comes a little after the back it hangs on, whatever moves that back: a carve, a kerb, a fall. BOUNCE: how much, 0 is a stiff bag */
const BOUNCE = 1, at = V(0, 0, 0), way = V(0, 0, 0), turn = new THREE.Quaternion()
export function swingBag(g, dt) {
  const u = g.userData, h = Math.min(dt, 1 / 30); if (!h) return; g.updateWorldMatrix(true, false); at.setFromMatrixPosition(g.matrixWorld); g.getWorldQuaternion(turn).invert()
  if (!u.at || at.distanceTo(u.at) > 60 * dt + .3) { u.at = at.clone(); u.go = null; u.f = V(0, 0, 0); u.a = [0, 0, 0]; u.v = [0, 0, 0] }                            // just put somewhere else
  way.subVectors(at, u.at).multiplyScalar(1 / dt); u.at.copy(at); const go = u.go ||= way.clone(), f = at.subVectors(go, way).multiplyScalar(1 / dt).clampLength(0, 45); u.go.copy(way); f.y -= 9.81; f.applyQuaternion(turn); f.copy(u.f.lerp(f, 1 - Math.exp(-dt / .05)))      // what the food feels, seen from the back
  const push = [-.085 * f.z - .165 * (f.y + 9.81), .26 * f.x, .22 * f.x], [a, v] = [u.a, u.v]; for (let i = 0; i < 3; i++) { v[i] += (push[i] * 9 * BOUNCE - a[i] * 170 - v[i] * 8) * h; const to = a[i] + v[i] * h, lo = i ? -.09 : -.12, hi = i ? .09 : .03; a[i] = clamp(to, lo, hi); if (a[i] !== to) v[i] *= -.25 }      // it cannot swing into the back
  u.swing.rotation.set(a[0], a[1], a[2])
}

/** a ring of light on the ground, with a thin curtain of light around it. fill: 0 to 1 while you stand in it */
export class Ring {
  constructor(scene, r = 4.2) {
    const now = this.now = uniform(0), fill = this.fill = uniform(0), on = this.on = uniform(0), tint = this.tint = uniform(new THREE.Color(.10, .62, .74)), glow = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }
    this.r = r; this.o = new THREE.Group(); this.o.visible = false; scene.add(this.o)
    const a = new THREE.MeshBasicNodeMaterial({ ...glow, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), q = uv().sub(.5).mul(2), d = length(q), line = smoothstep(.055, .012, abs(d.sub(.90))), disc = smoothstep(fill.mul(.88).add(.012), fill.mul(.88).sub(.012), d).mul(smoothstep(0, .02, fill)), wave = smoothstep(.10, 0, abs(d.sub(fract(now.mul(.45)).mul(.9)))).mul(fract(now.mul(.45)).oneMinus()).mul(.22)
    a.colorNode = tint.mul(line.mul(1.25).add(smoothstep(1, .55, d).mul(d).mul(.10)).add(disc.mul(.15)).add(wave)).mul(on); a.fog = false; this.flat = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.2, r * 2.2, 18, 18).rotateX(-Math.PI / 2), a)
    const b = new THREE.MeshBasicNodeMaterial(glow), y = pg.y.div(3.4); b.colorNode = tint.mul(max(y.oneMinus(), 0).pow(2.2).mul(.42)).mul(on); b.fog = false; this.wall = new THREE.Mesh(new THREE.CylinderGeometry(r * .99, r * .99, 3.4, 64, 1, true).translate(0, 1.7, 0), b)
    for (const m of [this.flat, this.wall]) { m.renderOrder = 17; m.frustumCulled = false; this.o.add(m) }
  }
  /** height(x, z): the ground under it */
  put(x, z, height) { const y = height(x, z), p = this.flat.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, height(x + p.getX(i), z + p.getZ(i)) - y + .03); p.needsUpdate = true; this.o.position.set(x, y, z); this.x = x; this.z = z; this.o.visible = true; this.on.value = 0 }
  step(dt, fill) { this.now.value += dt; this.on.value = Math.min(1, this.on.value + dt * 1.5); this.fill.value = fill }
  hide() { this.o.visible = false }
}
