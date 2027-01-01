// People who stand still: crews, riders and fans, made from the rider's own body, set in a pose once. One shape each, so a hundred of them are one drawing.
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { attribute, float, hash, instanceIndex, mix, mx_noise_float, positionGeometry, positionLocal, smoothstep, step, varying, vec3 } from 'three/tsl'
import { PARTS, TWIST, WRIST, twistBone, shapes } from './rider.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))
/** turns in the joints, part by part (PARTS in rider.js): [forward, about the upright, sideways]. up: how high the hips come, m */
export const POSES = {
  stand: { 1: [-.05], 2: [.05, .25], 3: [.12, 0, -.52], 4: [.45], 5: [.05, 0, .50], 6: [.35], 7: [.03, 0, .04], 10: [-.03, 0, -.05] },
  folded: { 1: [.03], 2: [.08, -.3], 3: [.62, 0, -.55], 4: [1.15, 1.05], 5: [.58, 0, .55], 6: [1.25, -1.1], 7: [.05, 0, .06], 10: [-.08, 0, -.06], 11: [-.05] },
  hips: { 1: [-.03], 2: [.10, .5], 3: [-.45, 0, .12], 4: [.75, 1.1], 5: [-.45, 0, -.12], 6: [.75, -1.1], 7: [.02, 0, .10], 10: [.02, 0, -.10] },
  cheer: { 1: [.08], 2: [.14], 3: [2.55, 0, .05], 4: [.55], 5: [2.35, 0, -.10], 6: [.75], 7: [.04, 0, .05], 10: [-.04, 0, -.05] },
  wave: { 1: [.04], 2: [.08, .2], 3: [2.6, 0, .02], 4: [.35], 5: [.1, 0, .5], 6: [.4], 7: [.03, 0, .04], 10: [-.03, 0, -.05] },
  kneel: { up: .50, 0: [-.12], 1: [-.35], 2: [-.10], 3: [.85, 0, -.45], 4: [.55, .3], 5: [.95, 0, .45], 6: [.45, -.3], 7: [1.62, 0, .10], 8: [-1.62], 10: [.05, 0, -.08], 11: [-1.60], 12: [-.45] },
  seat: { up: .54, 1: [-.10], 2: [.02, .25], 3: [.50, 0, -.30], 4: [.95, .5], 5: [.55, 0, .30], 6: [.90, -.5], 7: [1.50, 0, .12], 8: [-1.50], 10: [1.44, 0, -.14], 11: [-1.38] },
  crossed: { up: .54, 1: [.02], 2: [.05, -.35], 3: [.62, 0, -.50], 4: [1.15, 1.05], 5: [.58, 0, .50], 6: [1.25, -1.1], 7: [1.50, 0, .04], 8: [-1.30], 10: [1.50, 0, -.16], 11: [-1.62] },
  lean: { up: .54, 1: [-.46], 2: [.30, .12], 3: [.66, 0, -.22], 4: [1.05, .55], 5: [.60, 0, .24], 6: [1.10, -.5], 7: [1.46, 0, .18], 8: [-1.34], 10: [1.50, 0, -.17], 11: [-1.52] },
  clap: { up: .54, 1: [-.10], 2: [.04, -.2], 3: [1.05, 0, -.18], 4: [1.15, .75], 5: [.98, 0, .20], 6: [1.20, -.7], 7: [1.52, 0, .10], 8: [-1.46], 10: [1.48, 0, -.20], 11: [-1.55] },
  hooray: { up: .54, 1: [-.06], 2: [.10, .1], 3: [2.45, 0, .05], 4: [.70], 5: [2.25, 0, -.10], 6: [.95], 7: [1.50, 0, .16], 8: [-1.48], 10: [1.48, 0, -.10], 11: [-1.44] },
  sit: { up: .62, 1: [-.16], 2: [.05], 3: [.62, 0, -.45], 4: [.85, .3], 5: [.62, 0, .45], 6: [.85, -.3], 7: [1.5, 0, .08], 8: [-1.45], 10: [1.5, 0, -.08], 11: [-1.45] },
}
const PLAIN = { jacket: 0, pants: 1, base: 2, boots: 2, gloves: 2, neck: 2, helmet: 3, visor: 4 }
/** one body in a pose, feet on 0, looking to +z. lvl: how coarse, by part. fan: a bare head with hair instead of a helmet */
export function figure(name, { lvl = {}, fan = false } = {}) {
  const base = POSES[name], pose = fan ? { ...base, 2: [(base[2]?.[0] || 0) - .24, base[2]?.[1] || 0] } : base /* guests stand high up and look down at the track */, q = [], p = [], G = shapes(); PARTS.forEach((b, i) => { const l = R(...pose[i] || []), a = V(...b.a); if (b.p < 0) { q[i] = l; p[i] = a.setY(pose.up || a.y); return } q[i] = q[b.p].clone().multiply(l); p[i] = a.sub(V(...PARTS[b.p].a)).applyQuaternion(q[b.p]).add(p[b.p]) })
  const Q = [...q, ...TWIST.map((e, k) => twistBone(k, q, new THREE.Quaternion())), q[4], q[6]], at = [...PARTS.map(b => V(...b.a)), ...TWIST.map(e => V(...PARTS[e[0]].a)), ...WRIST.map(a => V(...a))], P = [...p, ...TWIST.map(e => p[e[0]]), ...WRIST.map((a, k) => { const j = k ? 6 : 4; return V(...a).sub(V(...PARTS[j].a)).applyQuaternion(q[j]).add(p[j]) })]
  const out = [], v = V(), n = V(), a = V(), b = V(), keys = Object.keys(PLAIN).filter(k => G[k] && !(fan && /helmet|visor|neck/.test(k)))
  for (const k of keys) { const g = G[k], [from, count] = g.levels[Math.min(g.levels.length - 1, lvl[k] ?? lvl.all ?? 2)], I = g.index.array, A = g.attributes, pos = new Float32Array(count * 3), nor = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) { const j = I[from + i]; v.set(0, 0, 0); n.set(0, 0, 0); for (let c = 0; c < 4; c++) { const w = A.skinWeight.array[j * 4 + c]; if (!w) continue; const s = A.skinIndex.array[j * 4 + c]; a.fromArray(A.position.array, j * 3).sub(at[s]).applyQuaternion(Q[s]).add(P[s]); v.addScaledVector(a, w); b.fromArray(A.normal.array, j * 3).applyQuaternion(Q[s]); n.addScaledVector(b, w) } n.normalize(); pos.set([-v.x, v.y, -v.z], i * 3); nor.set([-n.x, n.y, -n.z], i * 3) }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); o.setAttribute('cls', new THREE.BufferAttribute(new Float32Array(count).fill(fan ? { base: 7, gloves: 5 }[k] ?? PLAIN[k] : PLAIN[k]), 1)); out.push(o) }
  if (fan) { const c = V(0, .105, -.012).applyQuaternion(q[2]).add(p[2]), put = (g, cls) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); g.applyQuaternion(q[2]); g.translate(c.x, c.y, c.z); g.rotateY(Math.PI); g.setAttribute('cls', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(cls), 1)); out.push(g) }
    put(new THREE.SphereGeometry(.1, 10, 8).scale(.80, 1.18, .98), 5); put(new THREE.SphereGeometry(.108, 10, 6, 0, Math.PI * 2, 0, 1.72).rotateX(.66).scale(.86, 1.14, 1.02).translate(0, .006, .010), 6) /* hair down to the neck: cut straight round it was a flat cap on everybody */; for (const s of [-1, 1]) { put(new THREE.PlaneGeometry(.024, .011).rotateY(Math.PI).translate(s * .031, .012, -.0935), 2); put(new THREE.PlaneGeometry(.030, .006).rotateY(Math.PI).translate(s * .032, .030, -.0925), 6) } put(new THREE.PlaneGeometry(.040, .007).rotateY(Math.PI).translate(0, -.052, -.0925), 4); put(new THREE.ConeGeometry(.015, .042, 4).translate(0, -.010, -.100), 5) /* eyes, brows, mouth and a nose: from ten metres that is all there is to a face */; put(new THREE.CylinderGeometry(.05, .06, .12, 8).translate(0, -.11, .012), 5) }
  const g = mergeGeometries(out); const low = g.attributes.position; let y = 9; for (let i = 0; i < low.count; i++) y = Math.min(y, low.getY(i)); return g.translate(0, -y, 0)
}
/** clothes: tones for jackets and helmets, one pair for each person. team: jacket and helmet go together */
export function clothes(tones, { fan = false, many = false } = {}) {      // many: a whole stand of them, so no two may be equally broad
  const m = new THREE.MeshStandardNodeMaterial({ roughness: .82 }), cls = varying(attribute('cls', 'float')), h = k => varying(hash(instanceIndex.add(k))), C = c => vec3(...new THREE.Color(c).toArray()), pick = (l, u) => l.slice(1).reduce((a, c, i) => mix(a, C(c), step((i + 1) / l.length, u)), C(l[0])), is = k => step(k - .5, cls).mul(step(cls, k + .5))
  const top = pick(tones, h(5)).mul(h(77).mul(.4).add(.75)), legs = pick(fan ? [0x27303f, 0x4a4f57, 0x8a7a60, 0x1c1d20, 0x35506e] : [0x1b1d21, 0x24272c, 0x15171a], h(31)), skin = pick([0xc79a80, 0xb0805f, 0x7a5038, 0xd2a88e], h(13)), hair = pick([0x1a1310, 0x3a2618, 0x7a5a34, 0x14100e, 0x8c8780], h(57))
  const c = top.mul(is(0)).add(legs.mul(is(1))).add(vec3(.018, .018, .020).mul(is(2))).add(pick([0xe6e6e2, 0x101215, ...tones], h(91)).mul(is(3))).add(vec3(.010, .012, .016).mul(is(4))).add(skin.mul(is(5))).add(hair.mul(is(6))).add(pick([0x15171b, 0xb8b5ac, 0x5b2a26, 0x2b3a50, 0x8b8f93], h(131)).mul(h(171).mul(.5).add(.6)).mul(mix(vec3(1), vec3(0), step(.42, h(151)))).add(top.mul(step(.42, h(151)))).mul(is(7)))      /* 7: the shirt of a guest; most have their jacket closed: a white triangle on every chest gave the copies away */
  if (many) { const q = positionGeometry, y = q.y, w = h(211).mul(.22).add(.80), lean = h(311).sub(.5).mul(.16), bow = h(677).sub(.35).mul(.16), up = y.sub(.55).max(0); m.positionNode = positionLocal.add(vec3(q.x.mul(w.sub(1)).add(lean.mul(up)), h(401).sub(.5).mul(.14).mul(up), bow.mul(up))) }
  m.colorNode = c.mul(mx_noise_float(positionGeometry.mul(vec3(9, 5, 9))).mul(.10).add(1)).mul(many ? mix(vec3(.26, .27, .31), vec3(1), smoothstep(-.30, .62, positionGeometry.y)) : 1) /* down between the rows little light comes in */; m.roughnessNode = float(.84).sub(is(3).mul(.55)).sub(is(4).mul(.72)); m.emissiveNode = m.colorNode.mul(vec3(.05, .06, .075)); return m
}
