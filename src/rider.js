// The rider: one skeleton of 13 parts, clothes as smooth skinned shapes, and a pose solver for riding a wheel.
// Local axes: right +x, up +y, forward -z. Every part's rest rotation is identity.
import * as THREE from 'three/webgpu'
import { attribute, positionGeometry as pg, normalGeometry, vec2, vec3, vec4, float, mix, smoothstep, saturate, abs, texture, normalize, dot, step, length, max, min, normalView, cross, cameraViewMatrix, sin, varying, uniform } from 'three/tsl'
import { clamp, lerp, damp, smooth, noise } from './util.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), A = 40 * Math.PI / 180
export const sa = Math.sin(A), ca = Math.cos(A), SH = .196, HU = .020 // shoulder half width, extra neck
export const LEN = { ua: .275, fa: .262, th: .43, sh: .42 }
export const arm = s => { const a = [s * SH, 1.435, .012], b = [a[0] + s * sa * LEN.ua, a[1] - ca * LEN.ua, .012], c = [b[0] + s * sa * LEN.fa, b[1] - ca * LEN.fa, .012]; return { a, b, c, d: [c[0] + s * sa * .10, c[1] - ca * .10, .005] } }
export const leg = s => ({ a: [s * .092, .935, 0], b: [s * .098, .505, -.004], c: [s * .100, .085, .02], d: [s * .106, .03, -.15] })
const aR = arm(1), aL = arm(-1), lR = leg(1), lL = leg(-1)
/** part: parent, joint, far end, radius, mass */
export const PARTS = [
  { n: 'pelvis', p: -1, a: [0, .96, 0], b: [0, 1.06, 0], r: .125, m: 13 },
  { n: 'chest', p: 0, a: [0, 1.09, .008], b: [0, 1.42, .008], r: .135, m: 26 },
  { n: 'head', p: 1, a: [0, 1.515, .008], b: [0, 1.665 + HU, -.005], r: .135, m: 6.5 },
  { n: 'uarmR', p: 1, a: aR.a, b: aR.b, r: .062, m: 2.4 }, { n: 'farmR', p: 3, a: aR.b, b: aR.d, r: .048, m: 2 },
  { n: 'uarmL', p: 1, a: aL.a, b: aL.b, r: .062, m: 2.4 }, { n: 'farmL', p: 5, a: aL.b, b: aL.d, r: .048, m: 2 },
  { n: 'thighR', p: 0, a: lR.a, b: lR.b, r: .083, m: 8.5 }, { n: 'shinR', p: 7, a: lR.b, b: lR.c, r: .058, m: 4 }, { n: 'footR', p: 8, a: lR.c, b: lR.d, r: .045, m: 1.6 },
  { n: 'thighL', p: 0, a: lL.a, b: lL.b, r: .083, m: 8.5 }, { n: 'shinL', p: 10, a: lL.b, b: lL.c, r: .058, m: 4 }, { n: 'footL', p: 11, a: lL.c, b: lL.d, r: .045, m: 1.6 }
]
const ID = Object.fromEntries(PARTS.map((p, i) => [p.n, i]))

// ---------------------------------------------------------------- shapes, baked by tools/bake-rider.mjs
let GEO
export async function loadRider(url = 'assets/rider/rider.bin') {
  const b = await (await fetch(url)).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n; GEO = {}
  for (const k in H) {
    const h = H[k], g = GEO[k] = new THREE.BufferGeometry(), q = new Uint16Array(b, o + h.p, h.n * 4), m = new Int8Array(b, o + h.m, h.n * 4), P = new Float32Array(h.n * 3), N = new Float32Array(h.n * 3), W = new Float32Array(h.n * 4), w = new Uint8Array(b, o + h.W, h.n * 4)
    for (let i = 0; i < h.n; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = h.mn[c] + q[i * 4 + c] / 65535 * h.sc[c]; N[i * 3 + c] = m[i * 4 + c] / 127 } for (let i = 0; i < W.length; i++) W[i] = w[i] / 255
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(new Uint8Array(b, o + h.I, h.n * 4)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setIndex(new THREE.BufferAttribute(h.big ? new Uint32Array(b, o + h.i, h.t) : new Uint16Array(b, o + h.i, h.t), 1))
    if (k === 'gloves') g.setAttribute('hem', new THREE.BufferAttribute(Float32Array.from({ length: h.n }, (_, i) => m[i * 4 + 3] / 127), 1))
  }
}

// change these to dress the riders: gloss 0 = matt cloth, 1 = polished leather and lacquer
export const SKIN = 0xc09179, LOOKS = {
  black: { main: 0x0b0c0e, trim: 0x202327, light: 0x4a4e54, shell: 0x07080a, sole: 0x17181a, pants: 0x0c0d0f, armor: 0x101215, gloss: 1 },
  white: { main: 0xd8d6cf, trim: 0x0f6f8c, light: 0x16181c, pants: 0x23262b, armor: 0x2f8aa3, skin: 0x7a4d36, gloss: 0 },
}

export function riderMaterials(T, look) {
  const gloss = look.gloss ?? 0, shine = (a, b) => a + (b - a) * gloss
  // the weave bends the bones' normal, so the light turns with the rider
  const side = smoothstep(.35, .65, abs(normalGeometry.x)), cloth = (tex, f, k) => { const a = texture(tex, pg.xy.mul(f)).xy, b = texture(tex, pg.zy.mul(f)).xy, d = mix(a, b, side).mul(2).sub(1).mul(k), t = normalize(cross(normalView, cameraViewMatrix.mul(vec4(0, 1, .01, 0)).xyz)); return normalize(normalView.add(t.mul(d.x)).add(cross(normalView, t).mul(d.y))) }
  // scuffs: patches of the hide that light catches differently
  const worn = (f, base, k) => { const a = texture(T.leatherN, pg.xy.mul(f * .13)).x, b = texture(T.leatherN, pg.zy.mul(f * .31).add(.37)).y; return float(base).add(a.sub(.5).add(b.sub(.5)).mul(k * 2.2)).clamp(.2, 1) }
  const C = c => vec3(...new THREE.Color(c).toArray()), main = C(look.main), trim = C(look.trim), light = C(look.light)
  const band = (d, a, b) => smoothstep(a - .001, a + .001, d).mul(smoothstep(b + .001, b - .001, d))
  const J = new THREE.MeshPhysicalNodeMaterial({ clearcoat: shine(0, .22), clearcoatRoughness: .34 })
  { const ax = abs(pg.x), chev = pg.y.sub(ax.mul(.62)), along = dot(vec2(ax.sub(SH), pg.y.sub(1.435)), vec2(sa, -ca)), sleeve = smoothstep(.236, .243, ax.add(pg.y.sub(1.435).mul(-.25).max(0)))
    let c = mix(main, trim, band(chev, 1.205, 1.262)); c = mix(c, light, band(chev, 1.272, 1.288)); c = mix(c, trim, smoothstep(1.418, 1.421, chev.add(ax.mul(1.0))).mul(smoothstep(.10, .102, ax)))
    const cs = mix(mix(main, trim, band(along, .045, .125)), light, band(along, .135, .147).mul(smoothstep(.262, .266, ax))); c = mix(c, cs, sleeve)
    c = mix(c, light, band(pg.y, .930, .936)); const seam = band(ax, .1335, .1355).mul(float(1).sub(sleeve)); J.colorNode = c.mul(seam.mul(-.6).add(1)); J.normalNode = cloth(T.leatherN, 7, 1.0); J.roughnessNode = worn(5.5, shine(.66, .46), .20) }
  const P = new THREE.MeshPhysicalNodeMaterial({ clearcoat: shine(0, .06), clearcoatRoughness: .4 }); { const s = abs(abs(pg.x).sub(.095)), st = smoothstep(.052, .054, s).mul(step(.0, pg.x.abs().sub(.095))).mul(step(pg.y, .93)); P.colorNode = mix(C(look.pants).mul(texture(T.denimD, pg.xy.mul(5)).g.mul(.9).add(.55)), trim, st.mul(band(pg.z, -.018, .012)).mul(.0)); P.normalNode = cloth(T.denimN, 6, .9); P.roughnessNode = worn(4, shine(.88, .66), .16) }
  const B = new THREE.MeshStandardNodeMaterial({ roughness: shine(.7, .36) }); B.colorNode = mix(mix(vec3(.022), C(look.sole ?? look.light).mul(.8), smoothstep(.034, .031, pg.y)), trim, band(pg.y, .150, .165))
  const G = new THREE.MeshStandardNodeMaterial({ roughness: .75 }), noLeft = uniform(0); { const t = dot(vec2(abs(pg.x).sub(aR.c[0]), pg.y.sub(aR.c[1])), vec2(sa, -ca)); const hm = attribute('hem', 'float'); G.colorNode = mix(C(look.skin ?? SKIN), mix(vec3(.012), trim, smoothstep(.62, .60, hm)), smoothstep(.49, .51, hm)); G.alphaTestNode = float(.5); G.opacityNode = float(1).sub(noLeft.mul(step(pg.x, 0))) }
  const H = new THREE.MeshPhysicalNodeMaterial({ roughness: shine(.35, .24), clearcoat: 1, clearcoatRoughness: .06 }); { const ax = abs(pg.x), a = pg.y.sub(1.70 + HU).add(pg.z.mul(-.45)); let c = mix(look.shell === undefined ? light : C(look.shell), main, smoothstep(.028, .0265, ax)); c = mix(c, trim, band(ax, .031, .042)); c = mix(c, trim, band(a, -.075, -.030).mul(step(.042, ax))); c = mix(c, main, smoothstep(-.082, -.084, a).mul(step(.0, pg.z.add(.2)))); H.colorNode = c }
  const VI = new THREE.MeshPhysicalNodeMaterial({ color: 0x0a0b0f, roughness: .06, metalness: .4, clearcoat: 1, clearcoatRoughness: .02 })
  // polished metal with painted edges
  const metal = paint => { const m = new THREE.MeshPhysicalNodeMaterial({ metalness: .92, roughness: shine(.20, .16), clearcoat: 1, clearcoatRoughness: .03 }); m.colorNode = mix(C(look.armor ?? 0x9aa2ab), trim, paint.clamp()); m.metalnessNode = mix(float(shine(.92, .55)), float(shine(.35, .9)), paint.clamp()); m.envMapIntensity = 1.5; return m }
  const ax = abs(pg.x), along = dot(vec2(ax.sub(SH), pg.y.sub(1.435)), vec2(sa, -ca))
  const S = new THREE.MeshPhysicalNodeMaterial({ color: look.skin ?? SKIN, roughness: .52, sheen: .3 })
  const plates = metal(band(pg.y, 1.262, 1.300).mul(step(pg.z, 0)).add(band(ax, 0, .008).mul(step(0, pg.z)))), caps = metal(band(along, .036, .070)), bracers = metal(band(along, .455, .485)), K = metal(band(pg.y, .572, .60)), thighs = metal(band(pg.y, .655, .672))
  return { noLeft, jacket: J, pants: P, boots: B, gloves: G, helmet: H, visor: VI, guards: K, neck: S, plates, caps, bracers, thighs }
}

export class RiderMesh {
  constructor(scene, mats) {
    this.group = new THREE.Group(); scene.add(this.group)
    this.bones = PARTS.map(p => { const b = new THREE.Bone(); b.position.set(...p.a); this.group.add(b); return b })
    const inv = PARTS.map(p => new THREE.Matrix4().makeTranslation(-p.a[0], -p.a[1], -p.a[2])), sk = new THREE.Skeleton(this.bones, inv), G = GEO
    this.noLeft = mats.noLeft; this.meshes = Object.keys(G).map(k => { const m = new THREE.SkinnedMesh(G[k], mats[k]); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m })
  }
  /** pose: arrays of joint positions and rotations in world space */
  apply(pose) { this.bones.forEach((b, i) => { b.position.copy(pose.p[i]); b.quaternion.copy(pose.q[i]) }) }
}
export const newPose = () => ({ p: PARTS.map(p => V(...p.a)), q: PARTS.map(() => new THREE.Quaternion()) })

// ---------------------------------------------------------------- pose
const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), t1 = V(0, 0, 0), t2 = V(0, 0, 0), t3 = V(0, 0, 0)
const basis = (m, d, pole) => { t2.crossVectors(d, pole).normalize(); t3.crossVectors(t2, d).normalize(); return m.makeBasis(d, t3, t2) }
const REST = {}
function aim(q, i, d, pole) { // turn part i so its rest direction points along d, with its bend side toward pole
  const p = PARTS[i]; if (!REST[i]) { const dir = V(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]).normalize(), po = /arm/.test(p.n) ? V(0, 0, 1) : V(0, 0, -1); REST[i] = basis(new THREE.Matrix4(), dir, po).clone().invert() }
  return q.setFromRotationMatrix(basis(m4, d, pole).multiply(REST[i]))
}
/** two-bone reach; returns the middle joint */
function reach(a, c, l1, l2, pole, mid) {
  t1.subVectors(c, a); let d = t1.length(); const m = (l1 + l2) * .998; if (d > m) { c.copy(a).addScaledVector(t1, m / d); d = m } t1.normalize()
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); t2.copy(pole).addScaledVector(t1, -pole.dot(t1)).normalize()
  return mid.copy(a).addScaledVector(t1, x).addScaledVector(t2, h)
}
const E = new THREE.Euler(), Q = (q, x, y, z, o = 'YXZ') => q.setFromEuler(E.set(x, y, z, o))

/** Turns the ride state into a body. Holds its own springs so the rider lags, dips and swings. */
export class Poser {
  constructor() { this.pose = newPose(); this.prev = newPose(); this.s = { lean: 0, crouch: .25, sit: 0, roll: 0, tuck: 0, dip: 0, dipV: 0, sway: 0, swayV: 0, look: 0, fl: 0 }; this.t = Math.random() * 10; this.dt = 1 / 60; this.hold = 0; this.wrist = V(0, 0, 0) }
  update(r, dt) {
    const s = this.s, sp = r.spec, P = this.pose, k = Math.min(1, r.v / 22), wob = r.wobble; this.t += dt; this.dt = dt
    for (let i = 0; i < PARTS.length; i++) { this.prev.p[i].copy(P.p[i]); this.prev.q[i].copy(P.q[i]) }
    const acc = r.lean                                                                    // -1 full brake .. +1 full punch
    s.lean = damp(s.lean, acc > 0 ? acc * .36 : acc * .10, 7, dt); s.sit = damp(s.sit, Math.max(0, -acc), 6, dt); s.tuck = damp(s.tuck, Math.max(0, acc) * .8 + k * .35, 4, dt)
    s.crouch = damp(s.crouch, .16 + k * .22 + Math.max(0, acc) * .34 + s.sit * .55 + Math.abs(r.roll) * .35 + wob * .25, 7, dt)
    s.roll = damp(s.roll, r.roll, 12, dt); s.look = damp(s.look, clamp(r.yawRate * .55, -.7, .7), 5, dt)
    s.dipV += (-(s.dip) * 190 - s.dipV * 17 - r.bump * 26) * dt; s.dip = clamp(s.dip + s.dipV * dt, -.09, .16)
    s.swayV += ((r.roll - s.sway) * 70 - s.swayV * 9) * dt; s.sway += s.swayV * dt
    s.fl = damp(s.fl, r.airborne ? 1 : 0, 8, dt)
    const shake = wob * wob * .10, w1 = Math.sin(r.wobPhase), w2 = Math.sin(r.wobPhase - 1.1)

    const yaw = this.yaw ||= new THREE.Quaternion(); Q(yaw, 0, -r.heading, 0)
    const wq = this.wq ||= new THREE.Quaternion(), wl = Q(new THREE.Quaternion(), -r.pitch, -r.wheelYaw, -(r.wheelRoll))
    wq.copy(yaw).multiply(wl); r.wheelQ = wq
    const L = (x, y, z) => V(x, y, z), sq = r.squash
    // feet, on the pedals, a little forward of the axle
    const ph = sp.pedal.height - sq, foot = sd => L(sd * (sp.pedal.x - .005), ph, -.022).applyQuaternion(wl)
    const fR = foot(1), fL = foot(-1), mid = fR.clone().add(fL).multiplyScalar(.5)
    const up = L(0, 1, 0).applyQuaternion(wl)
    const anR = fR.clone().addScaledVector(up, .087).add(L(0, 0, .055)), anL = fL.clone().addScaledVector(up, .087).add(L(0, 0, .055))
    // hips: over the pedals along the lean, back and low when braking
    const broll = s.roll * .82 + w2 * shake * .5, h = lerp(.925, .60, clamp(s.crouch)) - s.dip + s.fl * .05
    const hip = L(0, h, .015 + s.sit * .30 + s.tuck * .03).applyQuaternion(Q(new THREE.Quaternion(), -s.lean * .62, 0, -broll)).add(mid)
    const tor = clamp(.10 + s.tuck * .70 + s.sit * .62 + k * .16 + s.crouch * .22, 0, 1.25), twist = s.look * .35 + Math.sin(this.t * .9) * .02
    const qp = Q(P.q[0], -(tor * .42), -twist * .4, -broll * .9), qc = Q(P.q[1], -tor, -twist, -(broll * .62 + (s.roll - s.sway) * .5) + w1 * shake * .6)
    P.p[0].copy(hip)
    const waist = L(0, .13, .008).applyQuaternion(qp).add(hip); P.p[1].copy(waist)
    const on = (q, i, o) => L(PARTS[i].a[0] - o[0], PARTS[i].a[1] - o[1], PARTS[i].a[2] - o[2]).applyQuaternion(q), ca0 = PARTS[1].a
    P.p[2].copy(on(qc, 2, ca0).add(waist)); Q(P.q[2], clamp(-tor * .22 - .05, -.5, .3) - this.hold * .42, -s.look * 1.0 - twist * .2, -broll * .35)
    // legs
    for (const [i, sd, an] of [[7, 1, anR], [10, -1, anL]]) {
      const a = P.p[i].copy(L(PARTS[i].a[0], PARTS[i].a[1] - PARTS[0].a[1], 0).applyQuaternion(qp).add(hip)), knee = L(0, 0, 0), into = s.roll * sd
      reach(a, an, LEN.th, LEN.sh, L(sd * (.24 + s.sit * .18 + clamp(into, 0, 1) * .30), .1, -1), knee)
      P.p[i + 1].copy(knee); P.p[i + 2].copy(an)
      const fwd = L(sd * .15, 0, -1).applyQuaternion(qp); aim(P.q[i], i, L(0, 0, 0).subVectors(knee, a).normalize(), fwd); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(an, knee).normalize(), fwd)
      P.q[i + 2].copy(wl).multiply(Q(new THREE.Quaternion(), 0, -sd * .10, 0))
    }
    // arms: loose and wide; back when punching, forward when braking, up on the outside of a carve
    for (const [i, sd] of [[3, 1], [5, -1]]) {
      const a = P.p[i].copy(on(qc, i, ca0).add(waist)), out = clamp(-s.roll * sd * 1.5, -1, 1), n1 = Math.sin(this.t * 1.3 + sd) * .012, fl = w1 * shake * 1.6 * sd
      let hand = L(sd * (.225 + s.tuck * .03 + s.sit * .10 + Math.abs(out) * .10 + wob * .16 + s.fl * .15), -.405 + s.tuck * .07 + s.sit * .20 + out * .26 + n1 + fl + wob * .14 + s.fl * .2, -.12 + s.tuck * .34 - s.sit * .30 - out * .05)
      hand.applyQuaternion(Q(new THREE.Quaternion(), -tor * .35, -twist, -broll * .5)).add(a); const po = L(sd * .55, -.30, 1)
      if (sd < 0 && this.hold > 0) { hand.lerp(this.wrist, this.hold); po.lerp(L(-.75, -.8, .25), this.hold) }        // checking the phone
      const elb = L(0, 0, 0); reach(a, hand, LEN.ua, LEN.fa, po, elb); P.p[i + 1].copy(elb); if (sd < 0) this.reached = hand; aim(P.q[i], i, L(0, 0, 0).subVectors(elb, a).normalize(), po); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(hand, elb).normalize(), po)
    }
    for (let i = 0; i < PARTS.length; i++) { P.p[i].applyQuaternion(yaw); P.p[i].x += r.x; P.p[i].y += r.y; P.p[i].z += r.z; P.q[i].premultiply(yaw) }
    return P
  }
}
