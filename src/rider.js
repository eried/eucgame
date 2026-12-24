// The rider: one skeleton of 13 parts, clothes as smooth skinned shapes, and a pose solver for riding a wheel.
// Local axes: right +x, up +y, forward -z. Every part's rest rotation is identity.
import * as THREE from 'three/webgpu'
import { Fn, fwidth, attribute, positionLocal, normalLocal, mx_noise_float, positionGeometry as pg, normalGeometry, vec2, vec3, vec4, float, mix, smoothstep, saturate, abs, texture, normalize, dot, step, length, max, min, normalView, cross, cameraViewMatrix, sin, varying, uniform } from 'three/tsl'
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
// extra bones that share out the twist of the upper arms, so sleeves do not wring at the shoulder
export const TWIST = [[3, 0], [3, .5], [5, 0], [5, .5]], N13 = PARTS.length
const qr = new THREE.Quaternion(), qt = new THREE.Quaternion(), q0 = new THREE.Quaternion()
export function twistBone(k, q, out) {
  const [i, f] = TWIST[k], s = i === 3 ? 1 : -1; qr.copy(q[1]).invert().multiply(q[i]); if (qr.w < 0) qr.set(-qr.x, -qr.y, -qr.z, -qr.w)
  const d = qr.x * s * sa - qr.y * ca; qt.set(s * sa * d, -ca * d, 0, qr.w).normalize(); qr.multiply(q0.copy(qt).invert()); return out.copy(q[1]).multiply(qr).multiply(q0.identity().slerp(qt, f))
}
/** 13 part weights to 17 bone weights, at a point of the standing pose */
export function shareTwist(w, x, y) {
  const o = new Float32Array(17); o.set(w); for (const [i, l, k] of [[3, aR, 13], [5, aL, 15]]) { if (!w[i]) continue; const t = clamp(((x - l.a[0]) * Math.sign(l.a[0]) * sa - (y - l.a[1]) * ca) / LEN.ua) * 2; o[k] = w[i] * Math.max(0, 1 - t); o[k + 1] = w[i] * (1 - Math.abs(1 - t)); o[i] = w[i] * Math.max(0, t - 1) } return o
}

// ---------------------------------------------------------------- shapes, baked by tools/bake-rider.mjs
let GEO
export async function loadRider(url = 'assets/rider/rider.bin') {
  const b = await (await fetch(url)).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n; GEO = {}
  for (const k in H) {
    const h = H[k], g = GEO[k] = new THREE.BufferGeometry(), q = new Uint16Array(b, o + h.p, h.n * 4), m = new Int8Array(b, o + h.m, h.n * 4), P = new Float32Array(h.n * 3), N = new Float32Array(h.n * 3), W = new Float32Array(h.n * 4), w = new Uint8Array(b, o + h.W, h.n * 4)
    for (let i = 0; i < h.n; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = h.mn[c] + q[i * 4 + c] / 65535 * h.sc[c]; N[i * 3 + c] = m[i * 4 + c] / 127 } for (let i = 0; i < W.length; i++) W[i] = w[i] / 255
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(new Uint8Array(b, o + h.I, h.n * 4)), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setIndex(new THREE.BufferAttribute(h.big ? new Uint32Array(b, o + h.i, h.t) : new Uint16Array(b, o + h.i, h.t), 1))
    const extra = () => new THREE.BufferAttribute(Float32Array.from({ length: h.n }, (_, i) => m[i * 4 + 3] / 127), 1); if (k === 'gloves') g.setAttribute('hem', extra())
    if (h.pat) { const a = new Uint16Array(b, o + h.pat.p, h.n * 4), c = new Float32Array(h.n * 3); for (let i = 0; i < h.n; i++) for (let j = 0; j < 3; j++) c[i * 3 + j] = h.pat.mn[j] + a[i * 4 + j] / 65535 * h.pat.sc[j]; g.setAttribute('pat', new THREE.BufferAttribute(c, 3)); g.setAttribute('loose', extra()) }   // where the cloth was cut, and how free it hangs
  }
}

// change these to dress the riders: gloss 0 = matt cloth, 1 = polished leather and lacquer
export const SKIN = 0xb9917f, LOOKS = {
  black: { main: 0x1f2228, trim: 0x2f333b, light: 0x5a6069, shell: 0x101216, sole: 0x1d1e20, pants: 0x212429, armor: 0x14161a, gloss: 1 },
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
  // ---- cloth in the wind: waves run down the loose parts, the tail and the open front stream back
  const wind = uniform(new THREE.Vector3(0, 0, 4)), blow = uniform(0), gust = uniform(1), mid = uniform(new THREE.Vector3())
  const flutter = Fn(() => {
    const loose = attribute('loose', 'float'), q = positionLocal.sub(mid).toVar(), n = normalize(normalLocal).toVar(), sp = length(wind).toVar(), W = wind.div(sp.max(.01)).toVar(), k = saturate(sp.div(20)).pow(.55).toVar(), X = normalize(cross(W, vec3(0, 1, .001))).toVar()
    const lee = smoothstep(-.75, .15, dot(n, W)).mul(.8).add(.2), amp = loose.mul(k.mul(.022).add(.003)).mul(lee).mul(gust).toVar(), a = dot(q, W), b = dot(q, X)
    const wave = p => { const u = dot(p, W), v = dot(p, X); return mx_noise_float(vec3(u.mul(5.5).sub(blow), v.mul(6), p.y.mul(6.5).add(blow.mul(.35)))).add(mx_noise_float(vec3(u.mul(13).sub(blow.mul(2.3)), v.mul(13), p.y.mul(16).add(blow.mul(.7)))).mul(.42)) }
    const e = .012, h = wave(q).toVar(), g = X.mul(wave(q.add(X.mul(e))).sub(h)).add(W.mul(wave(q.add(W.mul(e))).sub(h))).add(vec3(0, 1, 0).mul(wave(q.add(vec3(0, e, 0))).sub(h))).div(e).mul(amp)
    normalLocal.assign(normalize(n.sub(g.sub(n.mul(dot(g, n))))))
    const free = loose.mul(loose); return positionLocal.add(n.mul(h.add(.45).mul(amp).add(lee.mul(loose).mul(k).mul(.010)))).add(W.mul(free.mul(k).mul(h.mul(.35).add(1)).mul(.040))).add(vec3(0, 1, 0).mul(free.mul(k).mul(.016)))
  })
  const pt = attribute('pat', 'vec3'), lin = (f, k) => { const a = texture(T.linenN, pt.xy.mul(f)).xy, b = texture(T.linenN, pt.zy.mul(f)).xy; return mix(a, b, side).mul(2).sub(1).mul(k) }
  const bump = d => { const t = normalize(cross(normalView, cameraViewMatrix.mul(vec4(0, 1, .01, 0)).xyz)); return normalize(normalView.add(t.mul(d.x)).add(cross(normalView, t).mul(d.y))) }
  const woven = () => { const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, sheenRoughness: .5, specularIntensity: .4 }); m.sheenNode = C(look.light).mul(shine(.5, .35)); m.positionNode = flutter(); return m }
  // the small creases a worn jacket keeps, stronger along the seams
  const crumple = k => { const w = mx_noise_float(pt.mul(7)).mul(.05), a = pt.add(w); return vec2(mx_noise_float(a.mul(vec3(34, 15, 34))).add(mx_noise_float(a.mul(vec3(70, 40, 70)).add(9)).mul(.5)), mx_noise_float(a.mul(vec3(15, 36, 15)).add(4)).add(mx_noise_float(a.mul(vec3(40, 74, 40)).add(2)).mul(.5))).mul(k) }
  const J = woven(); {
    const ax = abs(pt.x), along = dot(vec2(ax.sub(SH), pt.y.sub(1.435)), vec2(sa, -ca)), out = dot(vec2(ax.sub(SH), pt.y.sub(1.435)), vec2(ca, sa)), as = along.sub(out.mul(.12)).sub(.014).sub(max(out.negate().sub(.03), 0).mul(1.6)), arm = smoothstep(-.001, .001, as).mul(step(.12, ax)), torso = float(1).sub(arm), behind = step(0, pt.z)
    const yk = pt.y.sub(1.345).sub(ax.mul(ax).add(.0009).sqrt().mul(.22)), yoke = smoothstep(-.001, .001, yk).mul(torso), flank = smoothstep(.1335, .1350, ax.add(pt.y.sub(1.2).mul(.10))).mul(torso).mul(float(1).sub(yoke)), fore = band(along, .285, .520).mul(arm)
    const line = (d, w) => smoothstep(w, w * .45, abs(d)), stitch = d => line(abs(d).sub(.0042), .0007).mul(step(-.25, sin(pt.y.add(pt.x).add(pt.z).mul(1500))))
    const cs = ax.add(pt.y.sub(1.2).mul(.10)).sub(.134), vent = ax.sub(.082).add(pt.y.sub(1.2).mul(.06)), ventOn = band(pt.y, 1.085, 1.265).mul(behind).mul(torso)
    const seams = line(yk, .0012).mul(torso).add(line(cs, .0012).mul(torso)).add(line(as, .0012).mul(step(.12, ax))).add(line(along.sub(.285), .0012).mul(arm)).add(line(vent, .0040).mul(ventOn)).clamp(0, 1), sew = stitch(yk).mul(torso).add(stitch(cs).mul(torso).mul(float(1).sub(yoke))).add(stitch(as).mul(step(.12, ax))).clamp(0, 1)
    const pipe = line(yk.add(.0125), .0034).mul(torso).add(line(along.sub(.272), .0034).mul(arm)).clamp(0, 1), rp = pt.y.mul(720), rib = sin(rp).mul(flank).mul(smoothstep(1.4, .5, fwidth(rp)))
    const near = smoothstep(.035, .004, abs(yk)).mul(torso).add(smoothstep(.03, .004, abs(cs)).mul(torso)), bands = line(along.sub(LEN.ua - .052), .013).add(line(along.sub(LEN.ua + .062), .013)).add(line(along.sub(LEN.ua + .195), .013)).mul(arm).clamp(0, 1), heavy = yoke.add(fore).clamp(0, 1); let c = mix(main, trim, heavy.mul(.85)); c = mix(c, main.mul(.75), flank); c = mix(c, light, sew.mul(.55)); c = mix(c, main.mul(.25), seams); c = mix(c, vec3(.52, .54, .56), pipe); c = mix(c, trim.mul(.8), bands)
    J.colorNode = c.mul(mx_noise_float(pt.mul(9)).mul(.10).add(1)); J.normalNode = bump(mix(lin(5.2, .75), lin(2.4, 1.5), heavy).add(vec2(0, rib.mul(.22))).add(vec2(0, seams.mul(.25))).add(crumple(seams.add(near).clamp(0, 1).mul(.20).add(.10))))
    J.roughnessNode = mix(mix(float(shine(.86, .60)), float(shine(.92, .74)), heavy), float(.30), pipe).add(mx_noise_float(pt.mul(23)).mul(.06)) }
  const P = woven(); { const ax = abs(pt.x), sd = ax.sub(.095).sub(pt.y.sub(.5).mul(.10)), outer = step(0, sd), line = (d, w) => smoothstep(w, w * .45, abs(d)), leg = line(pt.z.sub(.004), .0013).mul(outer).mul(step(pt.y, .93)), sew = line(abs(pt.z.sub(.004)).sub(.0042), .0007).mul(outer).mul(step(-.25, sin(pt.y.mul(1500))))
    const kneeP = band(pt.y, .40, .62).mul(step(pt.z, -.01)), pocket = line(max(abs(pt.y.sub(.70)).sub(.075), abs(pt.z.sub(.010)).sub(.062)), .0014).mul(outer); let c = mix(C(look.pants), trim, kneeP.mul(.7)); c = mix(c, light, sew.mul(.45)); c = mix(c, C(look.pants).mul(.3), leg.add(pocket).clamp(0, 1)); c = mix(c, trim.mul(.8), line(pt.y.sub(.445), .014).add(line(pt.y.sub(.275), .014)).clamp(0, 1)); P.colorNode = c.mul(mx_noise_float(pt.mul(8)).mul(.12).add(1)); P.normalNode = bump(mix(lin(4.2, .95), lin(2.4, 1.5), kneeP).add(crumple(.16))); P.roughnessNode = mx_noise_float(pt.mul(21)).mul(.06).add(shine(.90, .70)) }
  const U = new THREE.MeshPhysicalNodeMaterial({ roughness: .8 }); U.colorNode = main.mul(.7); U.normalNode = cloth(T.denimN, 7, .7)
  const B = new THREE.MeshStandardNodeMaterial({ roughness: shine(.7, .36) }); B.colorNode = mix(mix(vec3(.022), C(look.sole ?? look.light).mul(.8), smoothstep(.034, .031, pg.y)), trim, band(pg.y, .150, .165))
  const G = new THREE.MeshStandardNodeMaterial({ roughness: .75 }), noLeft = uniform(0); { const t = dot(vec2(abs(pg.x).sub(aR.c[0]), pg.y.sub(aR.c[1])), vec2(sa, -ca)); const hm = attribute('hem', 'float'); const fl = C(look.skin ?? SKIN), rosy = mx_noise_float(pg.mul(95)).mul(.5).add(smoothstep(.055, .10, t).mul(.35)).clamp(0, 1); G.roughnessNode = mix(float(.52), float(.75), smoothstep(.49, .51, hm)); G.colorNode = mix(mix(fl, fl.mul(vec3(1.02, .74, .68)), rosy).mul(mx_noise_float(pg.mul(420)).mul(.10).add(1)), mix(vec3(.012), trim, smoothstep(.62, .60, hm)), smoothstep(.49, .51, hm)); G.alphaTestNode = float(.5); G.opacityNode = float(1).sub(noLeft.mul(step(pg.x, 0))) }
  const H = new THREE.MeshPhysicalNodeMaterial({ roughness: shine(.35, .24), clearcoat: 1, clearcoatRoughness: .06 }); { const ax = abs(pg.x), a = pg.y.sub(1.70 + HU).add(pg.z.mul(-.45)); let c = mix(look.shell === undefined ? light : C(look.shell), main, smoothstep(.028, .0265, ax)); c = mix(c, trim, band(ax, .031, .042)); c = mix(c, trim, band(a, -.075, -.030).mul(step(.042, ax))); c = mix(c, main, smoothstep(-.082, -.084, a).mul(step(.0, pg.z.add(.2))))
    // rubber seal round the eye port
    const px = pg.z.add(.030).sub(pg.x.mul(pg.x).mul(.5)), py = abs(pg.y.sub(HU).sub(pg.z.add(.1).mul(.10).add(1.672))).sub(.043), hh = max(float(.030).sub(abs(px.sub(py))), 0).div(.030), port = max(px, py).add(hh.mul(hh).mul(.0075)), seal = smoothstep(.0050, .0040, port)
    H.colorNode = mix(c, vec3(.006), seal); H.roughnessNode = mix(float(shine(.35, .24)), float(.8), seal); H.clearcoatNode = float(1).sub(seal) }
  const VI = new THREE.MeshPhysicalNodeMaterial({ color: 0x0a0b0f, roughness: .06, metalness: .4, clearcoat: 1, clearcoatRoughness: .02 })
  // polished metal with painted edges
  const metal = paint => { const m = new THREE.MeshPhysicalNodeMaterial({ metalness: .92, roughness: shine(.20, .16), clearcoat: 1, clearcoatRoughness: .03 }); m.colorNode = mix(C(look.armor ?? 0x9aa2ab), trim, paint.clamp()); m.metalnessNode = mix(float(shine(.92, .55)), float(shine(.35, .9)), paint.clamp()); m.envMapIntensity = 1.5; return m }
  const ax = abs(pg.x), along = dot(vec2(ax.sub(SH), pg.y.sub(1.435)), vec2(sa, -ca))
  const S = new THREE.MeshPhysicalNodeMaterial({ roughness: .55, sheen: .3 }); { const fl = C(look.skin ?? SKIN), stub = smoothstep(1.52, 1.60, pg.y.sub(pg.z.mul(.5))).mul(step(pg.z, .05)); S.colorNode = mix(fl, fl.mul(vec3(1.0, .76, .70)), mx_noise_float(pg.mul(38)).mul(.5).add(.15).clamp(0, 1)).mul(mix(vec3(1), vec3(.72, .74, .78), stub.mul(mx_noise_float(pg.mul(1500)).mul(.35).add(.65)))).mul(mx_noise_float(pg.mul(300)).mul(.06).add(1)) }
  const plates = metal(band(pg.y, 1.262, 1.300).mul(step(pg.z, 0)).add(band(ax, 0, .008).mul(step(0, pg.z)))), bracers = metal(band(along, .455, .485)), K = metal(band(pg.y, .572, .60))
  return { air: { wind, blow, gust, mid }, noLeft, jacket: J, pants: P, base: U, boots: B, gloves: G, helmet: H, visor: VI, guards: K, neck: S, plates, bracers }
}

export class RiderMesh {
  constructor(scene, mats) {
    this.group = new THREE.Group(); scene.add(this.group)
    this.bones = PARTS.map(p => { const b = new THREE.Bone(); b.position.set(...p.a); this.group.add(b); return b })
    for (const [i] of TWIST) { const b = new THREE.Bone(); this.group.add(b); this.bones.push(b) }
    const inv = [...PARTS, ...TWIST.map(e => PARTS[e[0]])].map(p => new THREE.Matrix4().makeTranslation(-p.a[0], -p.a[1], -p.a[2])), sk = new THREE.Skeleton(this.bones, inv), G = GEO
    this.noLeft = mats.noLeft; this.air = mats.air; this.at = new THREE.Vector3(NaN, 0, 0); this.meshes = Object.keys(G).map(k => { const m = new THREE.SkinnedMesh(G[k], mats[k]); m.name = k; m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m })
  }
  /** pose: arrays of joint positions and rotations in world space */
  apply(pose, dt = 1 / 60) {
    this.bones.forEach((b, i) => { if (i < N13) { b.position.copy(pose.p[i]); b.quaternion.copy(pose.q[i]) } else { b.position.copy(pose.p[TWIST[i - N13][0]]); twistBone(i - N13, pose.q, b.quaternion) } })
    // the air he feels: his own speed turned round, plus a light breeze
    const { wind, blow, gust, mid } = this.air, p = pose.p[1]; if (dt > 0) { t1.copy(this.at).sub(p).divideScalar(dt); if (t1.lengthSq() < 4900) { t1.x += .8; t1.z += 1.6; wind.value.lerp(t1, 1 - Math.exp(-9 * dt)) } } this.at.copy(p); mid.value.copy(p); blow.value = (blow.value + Math.min(.62, dt * (1.5 + Math.min(wind.value.length(), 36) * 1.75))) % 4096; gust.value = 1 + .4 * Math.sin(blow.value * .13) * Math.sin(blow.value * .051 + 1)   // cloth snaps many times a second; more than .62 a picture would look slower again, like a wagon wheel
  }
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
  constructor() { this.pose = newPose(); this.prev = newPose(); this.s = { lean: 0, crouch: .25, sit: 0, roll: 0, tuck: 0, dip: 0, dipV: 0, sq: 0, sway: 0, swayV: 0, look: 0, fl: 0, fly: 0 }; this.t = Math.random() * 10; this.dt = 1 / 60; this.hold = 0; this.wrist = V(0, 0, 0) }
  update(r, dt) {
    const s = this.s, sp = r.spec, P = this.pose, k = Math.min(1, r.v / 22), wob = r.wobble; this.t += dt; this.dt = dt
    for (let i = 0; i < PARTS.length; i++) { this.prev.p[i].copy(P.p[i]); this.prev.q[i].copy(P.q[i]) }
    const acc = r.lean                                                                    // -1 full brake .. +1 full punch
    s.fly = damp(s.fly, smooth(.58, .95, acc) * (1 - smooth(.16, .45, Math.abs(r.roll)) * .8) * (1 - this.hold), acc > .5 ? 3.2 : 6, dt)   // full punch: arms stretched ahead, like Superman
    s.lean = damp(s.lean, acc > 0 ? acc * .40 + s.fly * .16 : acc * .10, 7, dt); s.sit = damp(s.sit, Math.max(0, -acc), 6, dt); s.tuck = damp(s.tuck, Math.max(0, acc) * .8 + k * .35, 4, dt)
    s.crouch = damp(s.crouch, .16 + k * .22 + Math.max(0, acc) * .34 + s.sit * .55 + Math.abs(r.roll) * .35 + wob * .25, 7, dt)
    s.roll = damp(s.roll, r.roll, 12, dt); s.look = damp(s.look, clamp(r.yawRate * .55, -.7, .7), 5, dt)
    s.dipV += (-(s.dip) * 190 - s.dipV * 17 - r.bump * 26) * dt; s.dip = clamp(s.dip + s.dipV * dt, -.09, .16)
    s.sq = damp(s.sq, r.squash, 2.5, dt)                                                  // the knees swallow what the suspension does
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
    const broll = s.roll * .82 + w2 * shake * .5, h = lerp(.925, .60, clamp(s.crouch)) - s.dip + s.fl * .05 + (r.squash - s.sq) * .8
    const hip = L(0, h, .015 + s.sit * .30 + s.tuck * .03).applyQuaternion(Q(new THREE.Quaternion(), -s.lean * .62, 0, -broll)).add(mid)
    const tor = clamp(.10 + s.tuck * .70 + s.sit * .62 + k * .16 + s.crouch * .22 + s.fly * .16, 0, 1.30), twist = s.look * .35 + Math.sin(this.t * .9) * .02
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
    // arms: hang loose with a bent elbow. In a carve they follow late, like weights: the outer one floats up and ahead, the inner one drops and trails. Forward when braking
    for (const [i, sd] of [[3, 1], [5, -1]]) {
      const a = P.p[i].copy(on(qc, i, ca0).add(waist)), o = clamp(-s.sway * sd * 1.7, -1, 1), up = Math.max(0, o), dn = Math.max(0, -o), n1 = Math.sin(this.t * 1.3 + sd) * .012, n2 = Math.sin(this.t * .83 + sd * 2) * .014, fl = w1 * shake * 1.6 * sd
      let hand = L(sd * (.195 + s.tuck * .03 + s.sit * .13 + up * .125 + dn * .05 + wob * .19 + s.fl * .18), -.425 + s.tuck * .05 + s.sit * .22 + up * .125 - dn * .015 + n1 + fl + wob * .16 + s.fl * .22, -.150 + s.tuck * .16 - s.sit * .27 - up * .07 + dn * .13 + n2)
      const po = L(sd * (.62 + up * .35), -.45 + up * .25, 1); if (s.fly > .002) { hand.lerp(L(sd * .115, sd > 0 ? .115 : .055, sd > 0 ? -.52 : -.47), s.fly); po.lerp(L(sd * .8, -1, .1), s.fly) }
      hand.applyQuaternion(Q(new THREE.Quaternion(), -tor * .35, -twist, -broll * .30)).add(a)
      if (sd < 0 && this.hold > 0) { hand.lerp(this.wrist, this.hold); po.lerp(L(-.75, -.8, .25), this.hold) }        // checking the phone
      const elb = L(0, 0, 0); reach(a, hand, LEN.ua, LEN.fa, po, elb); P.p[i + 1].copy(elb); if (sd < 0) this.reached = hand; aim(P.q[i], i, L(0, 0, 0).subVectors(elb, a).normalize(), po); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(hand, elb).normalize(), po)
    }
    for (let i = 0; i < PARTS.length; i++) { P.p[i].applyQuaternion(yaw); P.p[i].x += r.x; P.p[i].y += r.y; P.p[i].z += r.z; P.q[i].premultiply(yaw) }
    return P
  }
}
