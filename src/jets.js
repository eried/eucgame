// Three old jets that now and then come low over the roofs of the Russian track. Switch: JETS in settings.js. One draw, 240 triangles each; the noise comes later than the picture, as sound does.
import * as THREE from 'three/webgpu'
import { attribute, float, mix, mx_noise_float, normalWorld, positionGeometry, smoothstep, step, vec3 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { EVERY, FIRST } from './settings.js'

const flat = (pts, y, h) => { // a thin plate from above, [x, z]
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + h / 2, 0) }
const mirror = g => { const q = g.clone().scale(-1, 1, 1), I = q.index; if (I) for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 2)); I.setX(i + 2, a) } else { const nq = q; for (const k of ['position', 'normal', 'uv']) { const A = nq.attributes[k], n = A.itemSize; for (let i = 0; i < A.count; i += 3) for (let c = 0; c < n; c++) { const t = A.array[i * n + c]; A.array[i * n + c] = A.array[(i + 2) * n + c]; A.array[(i + 2) * n + c] = t } } return nq } return q }
function plane() { // nose at -z, 21 m long, no maker's shape in particular: two engines, two fins, swept wings
  const L = [], add = (g, glow = 0) => { const q = g.index ? g.toNonIndexed() : g.clone(); q.setAttribute('hot', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(glow), 1)); q.deleteAttribute('uv'); L.push(q) }, both = (g, glow) => { add(g, glow); add(mirror(g), glow) }
  add(new THREE.LatheGeometry([[0, -10.6], [.28, -9.6], [.62, -7.6], [.86, -5], [.95, -2], [.90, 2], [.62, 6], [.1, 8.4]].map(p => new THREE.Vector2(...p)), 14).rotateX(Math.PI / 2).scale(1, .95, 1)); add(new THREE.SphereGeometry(.62, 10, 7).scale(.8, .85, 2.5).translate(0, .78, -5.2), .5)
  both(flat([[.7, -4.6], [2.1, -1.4], [7.2, 3.6], [7.2, 4.7], [1.8, 4.6], [.7, 5]], 0, .22)); both(flat([[1.4, 5.4], [4.6, 7.9], [4.6, 9.0], [1.4, 8.6]], 0, .16)); both(new THREE.CylinderGeometry(.68, .62, 8.6, 12).rotateX(Math.PI / 2).translate(1.05, -.35, 3.4)); both(new THREE.BoxGeometry(1.1, 1.0, 3.6).translate(1.1, -.62, -2.2))
  both(flat([[0, 0], [0, 3.4], [2.9, 4.2], [2.9, 2.9]], 0, .14).rotateZ(Math.PI / 2 - .16).translate(1.5, .2, 4.4)); both(new THREE.CylinderGeometry(.52, .52, .1, 12).rotateX(Math.PI / 2).translate(1.05, -.35, 7.75), 1); return mergeGeometries(L)
}
export class Jets {
  constructor(scene) {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: .55, metalness: .2 }), hot = attribute('hot', 'float'), p = positionGeometry, spots = smoothstep(.02, .10, mx_noise_float(p.mul(vec3(.32, .5, .24)))), soot = smoothstep(4, 9, p.z).mul(.5), under = step(normalWorld.y, -.2)
    m.colorNode = mix(mix(mix(vec3(.17, .20, .22), vec3(.10, .125, .14), spots), vec3(.30, .34, .37), under).mul(soot.oneMinus()), vec3(.015), step(.4, hot)); m.emissiveNode = mix(vec3(0), vec3(9, 3.6, 1.2), step(.9, hot)); m.roughnessNode = mix(float(.55), float(.08), step(.4, hot))
    this.mesh = new THREE.InstancedMesh(plane(), m, 3); this.mesh.frustumCulled = false; this.mesh.visible = true; this.mesh.matrixAutoUpdate = false; scene.add(this.mesh); this.wait = FIRST; this.t = -1; this.loud = 0; this.place(0, 0, -3000)
  }
  place(x, y, z, h = 0, roll = 0) { const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(.03, -h, -roll, 'YXZ')), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1); [[0, 0, 0], [-17, 1.5, 19], [18, -1, 21]].forEach(([a, b, c], i) => { v.set(a, b, c).applyQuaternion(q); this.mesh.setMatrixAt(i, M.compose(v.add({ x, y, z }), q, one)) }); this.mesh.instanceMatrix.needsUpdate = true }
  /** they come from ahead or from behind, a little to the side, so that you see them between the houses */
  go(eye, heading) { const turn = heading + (Math.random() < .5 ? 0 : Math.PI) + (Math.random() - .5) * .7, side = (Math.random() - .5) * 150; this.h = turn; this.a = [eye.x + Math.cos(turn) * side, eye.y + 95 + Math.random() * 60, eye.z + Math.sin(turn) * side]; this.t = -13; this.roll = (Math.random() - .5) * .5 }
  /** returns what you hear: [loudness, how sharp, left or right], or null */
  step(dt, eye, heading, go = true) {
    if (this.t === undefined || !this.a) { if (!go || (this.wait -= dt) > 0) return null; this.go(eye, heading) }
    this.t += dt; const V = 190, at = t => [this.a[0] + Math.sin(this.h) * V * t, this.a[1] + Math.max(0, t) ** 2 * 1.6, this.a[2] - Math.cos(this.h) * V * t], p = at(this.t); this.place(...p, this.h, this.roll * Math.max(0, Math.min(1, (this.t + 3) / 6)))
    // what is heard now left the engines a while ago
    let d = 0, q = p; for (let i = 0; i < 3; i++) { d = Math.hypot(q[0] - eye.x, q[1] - eye.y, q[2] - eye.z); q = at(this.t - d / 340) } const past = this.t - d / 340, x = q[0] - eye.x, z = q[2] - eye.z
    if (this.t > 22) { this.a = null; this.wait = EVERY * (.6 + Math.random() * .8); this.place(0, 0, -3000); return null }
    return [Math.min(1, 130 / d) ** 1.35 * (past > -.4 ? 1 : .34), past > 0 ? Math.max(.25, 1 - past * .13) : .55, Math.max(-.8, Math.min(.8, (x * Math.cos(heading) + z * Math.sin(heading)) / Math.max(60, d)))]
  }
}
