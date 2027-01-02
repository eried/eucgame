// The rider: one skeleton of 13 parts, clothes as smooth skinned shapes, and a pose solver for riding a wheel.
// Local axes: right +x, up +y, forward -z. Every part's rest rotation is identity.
import * as THREE from 'three/webgpu'
import { fract, Fn, fwidth, attribute, positionLocal, normalLocal, positionGeometry as pg, normalGeometry, vec2, vec3, vec4, float, mix, smoothstep, saturate, abs, texture, normalize, dot, step, length, max, min, normalView, cross, cameraViewMatrix, sin, varying, uniform, uniformArray, dFdx, dFdy, positionView, positionViewDirection, exp, atan, sign } from 'three/tsl'
import { clamp, lerp, damp, smooth, noise, steady } from './util.js'
import { unpack } from './mesh.js'
import { glasses, selfieStick } from './gear.js'
import { badge } from './badge.js'
import { noise3 } from './noise3.js'
import { EDGE } from './leaf.js'
import { TOES } from './shoes.js'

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
export const TWIST = [[3, 0], [3, .5], [5, 0], [5, .5]], N13 = PARTS.length, WRIST = [aR.c, aL.c]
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
let GEO, MX = {}
/** a copy that shares the points but draws its own number of triangles. h.l: the levels tools/bake-lod.mjs added, one after another in the same list */
const levels = (g, l) => { let at = 0; g.levels = (l || [g.index.count]).map(n => { const o = [at, n]; at += n; return o }); g.setDrawRange(...g.levels[0]); return g }
const own = g => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); return levels(q, g.levels.map(l => l[1])) }
const draw = (g, n) => g.setDrawRange(...g.levels[Math.min(n, g.levels.length - 1)])
/** the shapes as loaded, for those who only stand and watch (crew.js) */
export const shapes = () => GEO
export async function loadRider(url = 'assets/rider/rider.bin') {
  const H = await unpack(url); GEO = {}
  for (const k in H) {
    const h = H[k], g = GEO[k] = new THREE.BufferGeometry(), { q, m } = h, P = new Float32Array(h.n * 3), N = new Float32Array(h.n * 3), W = new Float32Array(h.n * 4), w = h.W
    for (let i = 0; i < h.n; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = h.mn[c] + q[i * 4 + c] / 65535 * h.sc[c]; N[i * 3 + c] = m[i * 4 + c] / 127 } for (let i = 0; i < W.length; i++) W[i] = w[i] / 255
    if (k === 'helmet') for (let i = 0; i < h.n; i++) { const x = P[i * 3] / .121, y = (P[i * 3 + 1] - HU - 1.672) / .138, e = .004 + .146 * Math.sqrt(Math.max(0, 1 - x * x - y * y)), z = P[i * 3 + 2]; if (z > .03 && z > e) { const f = .70 * smooth(1.60, 1.66, P[i * 3 + 1] - HU); P[i * 3 + 2] = z + (e - z) * f; const a = [x / .121, y / .138, (e - .004) / .146 ** 2], l = Math.hypot(...a); for (let c = 0; c < 3; c++) N[i * 3 + c] += (a[c] / l - N[i * 3 + c]) * f } }   // the lip at the back was as sharp as the tip of an onion
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(h.I), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setIndex(new THREE.BufferAttribute(h.idx, 1))
    levels(g, h.l); const extra = () => new THREE.BufferAttribute(Float32Array.from({ length: h.n }, (_, i) => m[i * 4 + 3] / 127), 1); if (k === 'gloves') g.setAttribute('hem', extra())
    if (k === 'gloves') { const I = g.attributes.skinIndex.array; for (let i = 0; i < h.n; i++) { const f = smooth(-.015, .030, (Math.abs(P[i * 3]) - aR.c[0]) * sa - (P[i * 3 + 1] - aR.c[1]) * ca); I[i * 4 + 1] = I[i * 4] === 4 ? 17 : 18; W[i * 4] = 1 - f; W[i * 4 + 1] = f } }   // the hand hangs on its own wrist bone
    if (h.pat) { const a = h.pat.q, c = new Float32Array(h.n * 3); for (let i = 0; i < h.n; i++) for (let j = 0; j < 3; j++) c[i * 3 + j] = h.pat.mn[j] + a[i * 4 + j] / 65535 * h.pat.sc[j]; g.setAttribute('pat', new THREE.BufferAttribute(c, 3)); g.setAttribute('loose', extra()) }   // where the cloth was cut, and how free it hangs
  }
}

// change these to dress the riders: gloss 0 = matt cloth, 1 = polished leather and lacquer
export const SKIN = 0xb9917f, LOOKS = {
  black: { main: 0x202329, trim: 0x2b2e35, light: 0x62666d, shell: 0x0d0e10, sole: 0x1b1c1e, pants: 0x1f2228, armor: 0x141518, gloss: 1 },
  gio: { main: 0x1560a8, trim: 0x15171b, light: 0xe9ebe6, stripe: 0xe8c51c, shell: 0x1560a8, crest: 0xe8c51c, sole: 0xe0640f, pants: 0x25272b, armor: 0x1b1d21, guard: 0xd4d7da, mx: true, gloss: .35, print: ['GIO', 'WHEEL IN MOTION'] },   // the one to beat, in the colours he rides in: blue and yellow
  landy: { main: 0x141518, trim: 0x1d1f23, light: 0x7a7e84, shell: 0xe4e6e8, crest: 0xe4e6e8, shirt: 0xd9dadb, sole: 0x4a3222, pants: 0x17181b, armor: 0x0d0e10, guard: 0x0c0d0f, gloss: .8 },   // white helmet, black armour over a white shirt, brown soles
  xan: { main: 0x16171a, trim: 0x1b1d20, light: 0x5c6066, ink: 0xc8202c, soft: true, shell: 0x121316, crest: 0xd4141c, shards: 0xe9eaeb, sole: 0xd8d9da, pants: 0x17181b, armor: 0x121316, guard: 0x101113, gloss: .2, print: ['SEAL', 'ON A WHEEL'] },      // black hoodie with red letters, black helmet with red and white shards
  wrongway: { main: 0x3a1418, trim: 0x15161a, light: 0x4a3a34, shirt: 0x17181b, soft: true, plaid: [0x14161b, 0xc9bda6], sole: 0xa9764a, pants: 0x2c4463, shell: 0xf0b90e, armor: 0x15171a, guard: 0x17191c, mx: { blue: 0xf0b90e, navy: 0x17181b, orange: 0x17181b, yellow: 0xf7d24a, glasses: {} }, stick: true, gloss: .1 },
  ilya: { badge: true, main: 0xdfe1e3, yoke: 0xb4b8bd, trim: 0x16171a, light: 0x4a4d52, shirt: 0x3b3e43, soft: true, shell: 0x0d0e10, crest: 0x0d0e10, matt: true, mirror: true, sole: 0xc9cacb, pants: 0x1b1d22, armor: 0x101113, guard: 0x101113, gloss: .1 },      // white jacket, a matt black helmet with a visor like a mirror
  // Wrong Way: yellow full face helmet without goggles, glasses under it, checked shirt, jeans, films with a selfie stick
}

/** name and team across the back */
function print([name, team]) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 256; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); g.textAlign = 'center'; g.lineJoin = 'round'   // green: the dark edge, red: the letters
  g.font = 'italic 168px Russo, Roboto, sans-serif'; g.strokeStyle = '#0f0'; g.lineWidth = 22; g.strokeText(name, 250, 160); g.fillStyle = '#ff0'; g.fillText(name, 250, 160); g.font = '34px Russo, Roboto, sans-serif'; g.letterSpacing = '5px'; g.fillStyle = '#f00'; g.fillText(team, 256, 228)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t
}

/** a motocross helmet with goggles and a sun peak, in blue, yellow and orange. Shapes: tools/bake-gio.mjs */
export async function loadHelmet(url = 'assets/rider/gio.bin') {
  const H = await unpack(url)
  for (const k in H) { const h = H[k], g = MX[k] = new THREE.BufferGeometry(), { q, m } = h, P = new Float32Array(h.n * 3), N = new Float32Array(h.n * 3)
    for (let i = 0; i < h.n; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = h.mn[c] + q[i * 4 + c] / 65535 * h.sc[c]; N[i * 3 + c] = m[i * 4 + c] / 127 }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('dark', new THREE.BufferAttribute(Float32Array.from({ length: h.n }, (_, i) => m[i * 4 + 3] / 127), 1)); g.setIndex(new THREE.BufferAttribute(h.idx, 1)); levels(g, h.l) }
}
function motocross(k = {}) {
  const C = c => vec3(...new THREE.Color(c).toArray()), blue = C(k.blue ?? 0x0b4db4), navy = C(k.navy ?? 0x0b1433), black = C(0x0e0f12), orange = C(k.orange ?? 0xe9860f), yellow = C(k.yellow ?? 0xf0bd12), a = abs(pg.x), y = pg.y.sub(HU), z = pg.z, dark = attribute('dark', 'float')
  const cut = d => { const w = fwidth(d).max(1e-5); return smoothstep(w.mul(.7), w.mul(-.7), d) }, all = (...d) => cut(d.reduce((p, q) => max(p, q)))      // 1 where every distance is below zero, with a clean edge at any size
  const paint = (o = {}) => new THREE.MeshPhysicalNodeMaterial({ roughness: .30, clearcoat: 1, clearcoatRoughness: .05, ...o }), out = []
  const add = (k, m) => { const q = new THREE.Mesh(own(MX[k]), m); q.name = k; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.position.set(-PARTS[2].a[0], -PARTS[2].a[1], -PARTS[2].a[2]); out.push(q) }
  { const e = a.div(.1).pow(1.35).mul(.036).add(1.620).sub(y), m = paint(), side = a.sub(.064).add(z.add(.12).mul(.35)); let c = blue                                           // e: how far below the edge of the eye port
    c = mix(c, navy, all(y.sub(1.655), z.negate().add(y.sub(1.60).mul(-.55)).sub(.012)))                                        // the panel low at the back, with a dark line round it
    c = mix(c, yellow, all(y.sub(1.651), z.negate().add(y.sub(1.60).mul(-.55)).add(-.018).add(.012), float(1.560).sub(y)))
    c = mix(c, navy, all(z.add(.125), e.negate().add(.052)))                                                                   // lower lip
    c = mix(c, orange, max(all(z.add(.038), e.sub(.030), y.sub(1.652)), all(z.add(.128).add(a.mul(.4)), e.sub(.056), y.sub(1.69)))); c = mix(c, blue, all(abs(side).sub(.017), abs(e.sub(.037)).sub(.010), z.add(.1)))
    c = mix(c, black, max(all(a.sub(.018), abs(y.sub(1.583)).sub(.0065), z.add(.15)), all(float(1.717).sub(y), z.add(.095), y.sub(1.772)))); m.colorNode = mix(c, black.mul(.5), smoothstep(.35, .65, dark)); m.roughnessNode = mix(float(.30), float(.85), dark); m.clearcoatNode = dark.oneMinus(); if (k.glasses) { m.alphaTestNode = float(.5); m.opacityNode = float(1).sub(step(.5, dark).mul(step(a, .071)).mul(step(1.642, y)).mul(step(y, 1.745)).mul(step(z, -.03)).mul(step(-.114, z))) } add('mxshell', m) }     // the padding opens where the face is
  { const zf = a.div(.1).pow(2.4).mul(.017).sub(.254), W = mix(float(.116), float(.1255), smoothstep(-.235, -.10, z)), m = paint({ clearcoatRoughness: .12 }), arc = z.add(a.mul(a).mul(2.4)), rim = max(cut(z.sub(zf).sub(.030)), cut(W.sub(a).sub(.013))), crown = cut(float(-.052).sub(arc))
    const matt = max(max(rim, crown), smoothstep(.35, .65, dark)); m.colorNode = mix(mix(blue, black, matt), orange, min(cut(abs(arc.add(.004)).sub(.0016)), cut(a.sub(.092))).mul(dark.oneMinus())); m.roughnessNode = mix(float(.30), float(.52), matt); m.clearcoatNode = mix(float(.8), float(.12), matt); add('mxpeak', m) }
  if (k.glasses) { for (const q of glasses(HU, k.glasses)) { q.position.set(-PARTS[2].a[0], -PARTS[2].a[1], -PARTS[2].a[2]); out.push(q) } return out }
  add('mxframe', new THREE.MeshStandardNodeMaterial({ color: 0x0d0e10, roughness: .62 }))
  { const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 1, roughness: .07, clearcoat: 1, clearcoatRoughness: .02 }), f = saturate(dot(normalView, positionViewDirection)); m.colorNode = mix(C(0x7a2bd8), mix(C(0x1f9cff), C(0x0f2cff), smoothstep(.55, .95, f)), smoothstep(.15, .55, f)); add('mxlens', m) }       // a mirrored lens: blue, violet where you look along it
  { const m = new THREE.MeshStandardNodeMaterial({ roughness: .82 }), d = abs(y.sub(z.mul(.05)).sub(1.672)); m.colorNode = mix(C(0x101114), C(0x1c57b8), cut(abs(d.sub(.0125)).sub(.0016))); add('mxstrap', m) }
  return out
}

/** shoes: a pair from shoes.js */
export function riderMaterials(T, look, shoes = null) {
  const gloss = look.gloss ?? 0, shine = (a, b) => a + (b - a) * gloss
  // road dirt: one vec4 per body part, xyz = the side of that part that touched the road, w = how much. Every rest rotation is identity, so the resting normal is already in the part's own axes
  const soil = PARTS.map(() => new THREE.Vector4(0, 0, 0, 0)); soil.push(soil[3], soil[3], soil[5], soil[5], soil[4], soil[6], soil[9], soil[12]); const soilU = uniformArray(soil, 'vec4')
  const hitBy = varying(Fn(() => { const I = attribute('skinIndex', 'uvec4'), W = attribute('skinWeight', 'vec4'), n = normalGeometry, one = (i, w) => { const s = soilU.element(i); return smoothstep(-.15, .65, dot(n, s.xyz)).mul(s.w).mul(w) }; return one(I.x, W.x).add(one(I.y, W.y)).add(one(I.z, W.z)).add(one(I.w, W.w)).mul(fouled) })())
  const hurt = PARTS.map(() => new THREE.Vector4(0, 0, 0, 0)); hurt.push(hurt[3], hurt[3], hurt[5], hurt[5], hurt[4], hurt[6], hurt[9], hurt[12]); const hurtU = uniformArray(hurt, 'vec4')
  /* where it hurt, only while you look back at a fall: that side of the part glows from within */ const ache = varying(Fn(() => { const I = attribute('skinIndex', 'uvec4'), W = attribute('skinWeight', 'vec4'), n = normalGeometry, one = (i, w) => { const s = hurtU.element(i); const d = saturate(dot(n, s.xyz)); return d.mul(d).mul(smoothstep(.0, .55, d)).mul(s.w).mul(w) }; return one(I.x, W.x).add(one(I.y, W.y)).add(one(I.z, W.z)).add(one(I.w, W.w)) })()), sore = mix(vec3(.75, .02, .012), vec3(1.5, .42, .05), smoothstep(.25, 1, ache)).mul(ache.mul(ache).mul(1.25).add(ache.mul(.18)))
  const elbow = uniform(1), dusty = uniform(.15), snowy = uniform(0), frost = uniform(0), fouled = uniform(1)                                                               // 0 clean .. 1 a day on gravel
  const grime = (c, road, at = pg) => { const a = noise3(at.mul(21)).mul(.5).add(.5), f = noise3(at.mul(140)).mul(.5).add(.5), d = max(road.mul(mix(.35, 1.25, a)), hitBy.mul(mix(.2, 1.6, a))).mul(mix(.55, 1.12, f)).clamp(0, .55); const caked = smoothstep(.34, .68, hitBy.mul(1.75).add(a.sub(.5).mul(.75)).add(f.sub(.5).mul(.55))).mul(snowy) /* snow hangs in the cloth in crumbs and patches, thick where he lay on it */; return mix(mix(mix(c, vec3(.25, .21, .165), d), vec3(.68, .73, .80).mul(f.mul(.25).add(.80)), caked), mix(vec3(.40, .335, .25), vec3(.62, .67, .74), frost), max(dusty, frost.mul(.8)).mul(smoothstep(.62, .02, at.y)).mul(mix(.12, .80, a)).mul(mix(.6, 1.1, f)).clamp(0, .6)) }
  // the weave bends the bones' normal, so the light turns with the rider
  const side = smoothstep(.35, .65, abs(normalGeometry.x)), cloth = (tex, f, k) => { const a = texture(tex, pg.xy.mul(f)).xy, b = texture(tex, pg.zy.mul(f)).xy, d = mix(a, b, side).mul(2).sub(1).mul(k), t = normalize(cross(normalView, cameraViewMatrix.mul(vec4(0, 1, .01, 0)).xyz)); return normalize(normalView.add(t.mul(d.x)).add(cross(normalView, t).mul(d.y))) }
  // scuffs: patches of the hide that light catches differently
  const worn = (f, base, k) => { const a = texture(T.leatherN, pg.xy.mul(f * .13)).x, b = texture(T.leatherN, pg.zy.mul(f * .31).add(.37)).y; return float(base).add(a.sub(.5).add(b.sub(.5)).mul(k * 2.2)).clamp(.2, 1) }
  const C = c => vec3(...new THREE.Color(c).toArray()), main = C(look.main), trim = C(look.trim), light = C(look.light)
  const band = (d, a, b) => { const e = fwidth(d).mul(.6).clamp(.001, .02); return smoothstep(float(a).sub(e), float(a).add(e), d).mul(smoothstep(float(b).add(e), float(b).sub(e), d)) }
  // ---- cloth in the wind: waves run down the loose parts, the tail and the open front stream back
  const wind = uniform(new THREE.Vector3(0, 0, 4)), blow = uniform(0), gust = uniform(1), mid = uniform(new THREE.Vector3())
  const flutter = Fn(() => {
    const loose = attribute('loose', 'float'), q = positionLocal.sub(mid).toVar(), n = normalize(normalLocal).toVar(), sp = length(wind).toVar(), W = wind.div(sp.max(.01)).toVar(), k = saturate(sp.div(20)).pow(.55).toVar(), X = normalize(cross(W, vec3(0, 1, .001))).toVar()
    const lee = smoothstep(-.75, .15, dot(n, W)).mul(.8).add(.2), amp = loose.mul(k.mul(.022).add(.003)).mul(lee).mul(gust).toVar(), a = dot(q, W), b = dot(q, X)
    const wave = p => { const u = dot(p, W), v = dot(p, X); return noise3(vec3(u.mul(5.5).sub(blow), v.mul(6), p.y.mul(6.5).add(blow.mul(.35)))).add(noise3(vec3(u.mul(13).sub(blow.mul(2.3)), v.mul(13), p.y.mul(16).add(blow.mul(.7)))).mul(.42)) }
    const e = .012, h = wave(q).toVar(), g = X.mul(wave(q.add(X.mul(e))).sub(h)).add(W.mul(wave(q.add(W.mul(e))).sub(h))).add(vec3(0, 1, 0).mul(wave(q.add(vec3(0, e, 0))).sub(h))).div(e).mul(amp)
    normalLocal.assign(normalize(n.sub(g.sub(n.mul(dot(g, n))))))
    const free = loose.mul(loose); return positionLocal.add(n.mul(h.add(.45).mul(amp).add(lee.mul(loose).mul(k).mul(.010)))).add(W.mul(free.mul(k).mul(h.mul(.35).add(1)).mul(.040))).add(vec3(0, 1, 0).mul(free.mul(k).mul(.016)))
  })
  const pt = attribute('pat', 'vec3'), lin = (f, k) => { const a = texture(T.linenN, pt.xy.mul(f)).xy, b = texture(T.linenN, pt.zy.mul(f)).xy; return mix(a, b, side).mul(2).sub(1).mul(k) }
  const bump = d => { const t = normalize(cross(normalView, cameraViewMatrix.mul(vec4(0, 1, .01, 0)).xyz)); return normalize(normalView.add(t.mul(d.x)).add(cross(normalView, t).mul(d.y))) }
  const woven = () => { const m = EDGE.one ? new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }) /* phones: the down on the cloth is a little colour at its edges (soften), not a second layer of light */ : new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, sheenRoughness: .5, specularIntensity: .4 }); if (!EDGE.one) { m.sheenRoughness = .45; m.sheenNode = fuzz() } m.positionNode = flutter(); return m }, soften = m => { if (EDGE.one) m.colorNode = m.colorNode.add(fuzz().mul(.30)) }
  const bell = (x, c, w) => { const d = x.sub(c).div(w); return exp(d.mul(d).negate()) }, ridge = p => { const v = noise3(p); return float(1).sub(v.mul(v).add(.0025).sqrt().mul(2.3)).max(0).pow(1.5) }
  const relief = (h, amp) => { const H = h.mul(amp).mul(smoothstep(.020, .006, fwidth(pt.y))), dx = dFdx(positionView), dy = dFdy(positionView), r1 = cross(dy, normalView), r2 = cross(normalView, dx), det = dot(dx, r1), g = r1.mul(dFdx(H)).add(r2.mul(dFdy(H))).mul(sign(det)).div(abs(det).max(1e-9)).toVar(); return g.mul(min(1, float(1.2).div(length(g).max(1e-4)))) }
  const cavity = h => smoothstep(-.05, .55, h), fuzz = () => { const f = float(1).sub(saturate(dot(normalView, positionViewDirection))); return vec3(.21, .215, .225).mul(f.mul(f).mul(.95).add(.05)) }
  const yokes = look.yoke === undefined ? trim : C(look.yoke), J = woven(); {
    const ax = abs(pt.x), along = dot(vec2(ax.sub(SH), pt.y.sub(1.435)), vec2(sa, -ca)), out = dot(vec2(ax.sub(SH), pt.y.sub(1.435)), vec2(ca, sa)), as = along.sub(out.mul(.12)).sub(.014).sub(max(out.negate().sub(.03), 0).mul(1.6)), arm = smoothstep(-.001, .001, as).mul(step(.12, ax)), torso = float(1).sub(arm), behind = step(0, pt.z)
    const yk = pt.y.sub(1.345).sub(ax.mul(ax).add(.0009).sqrt().mul(.22)), yoke = smoothstep(-.001, .001, yk).mul(torso), flank = smoothstep(.1335, .1350, ax.add(pt.y.sub(1.2).mul(.10))).mul(torso).mul(float(1).sub(yoke)), fore = band(along, .285, .520).mul(arm)
    /* never thinner than a pixel, but fainter instead: some metres away seams and stitches broke up into white dots */ const line = (d, w) => { const W = max(float(w), fwidth(d).mul(1.1)).toVar(); return smoothstep(W, W.mul(.45), abs(d)).mul(float(w).div(W)) }, sp9 = pt.y.add(pt.x).add(pt.z).mul(1500), stitch = d => line(abs(d).sub(.0042), .0007).mul(mix(step(-.25, sin(sp9)), float(.58), smoothstep(.8, 2, fwidth(sp9))))
    const cs = ax.add(pt.y.sub(1.2).mul(.10)).sub(.134), vent = ax.sub(.082).add(pt.y.sub(1.2).mul(.06)), ventOn = band(pt.y, 1.085, 1.265).mul(behind).mul(torso).mul(look.print ? 0 : 1)
    const seams = line(yk, .0012).mul(torso).add(line(cs, .0012).mul(torso)).add(line(as, .0012).mul(step(.12, ax))).add(line(along.sub(.285), .0012).mul(arm)).add(line(vent, .0040).mul(ventOn)).clamp(0, 1), sew = stitch(yk).mul(torso).add(stitch(cs).mul(torso).mul(float(1).sub(yoke))).add(stitch(as).mul(step(.12, ax))).clamp(0, 1)
    const pipe = line(yk.add(.0125), .0034).mul(torso).add(line(along.sub(.272), .0034).mul(arm).mul(elbow)).clamp(0, 1), rp = pt.y.mul(720), rib = sin(rp).mul(flank).mul(smoothstep(1.4, .5, fwidth(rp)))
    const bands = line(along.sub(LEN.ua - .052), .013).add(line(along.sub(LEN.ua + .062), .013)).add(line(along.sub(LEN.ua + .195), .013)).mul(arm).clamp(0, 1), heavy = yoke.add(fore).clamp(0, 1); let c = mix(main, yokes, heavy.mul(look.stripe || look.plaid ? 0 : .85))
    if (look.plaid) { // a checked shirt: dark bands both ways, darkest where they cross, with a thin pale line
      const u = mix(pt.x, along, arm), v = mix(pt.y, out.add(pt.z.mul(.6)), arm), w = pt.z.mul(step(.115, ax)).mul(float(1).sub(arm)), a = fract(u.add(w).div(.074)), b = fract(v.div(.074)), wide = q => smoothstep(.02, .05, q).mul(smoothstep(.50, .47, q)), thin = q => line(q.sub(.74), .030); c = mix(c, C(look.plaid[0]), wide(a).add(wide(b)).mul(.45)); c = mix(c, C(look.plaid[1]), thin(a).add(thin(b)).clamp(0, 1).mul(.34)) }
    if (look.stripe) { // a racing jersey: yellow shoulders and belly, a band and thin lines on the sleeve
      const y = C(look.stripe), dip = pt.y.sub(ax.mul(.22)), belt = band(dip, 1.050, 1.112).add(band(dip, 1.124, 1.132)).add(band(dip, 1.022, 1.036)).mul(torso), sleeve = band(along, .060, .150).add(band(along, .168, .178)).add(band(along, .395, .425)).add(band(along, .437, .447)).mul(arm); c = mix(c, y, yoke.add(belt).add(sleeve).clamp(0, 1)) }
    c = mix(c, main.mul(.75), flank); c = mix(c, light, sew.mul(.55)); c = mix(c, main.mul(.25), seams); c = mix(c, vec3(.52, .54, .56), pipe); c = mix(c, yokes.mul(.8), look.stripe || look.plaid ? float(0) : bands)
    if (look.print) { const w = texture(print(look.print), vec2(pt.x.div(.30).add(.5), pt.y.sub(1.245).div(.15).add(.5))).mul(behind).mul(torso).mul(step(ax, .150)).mul(step(abs(pt.y.sub(1.245)), .075)); c = mix(mix(c, trim, w.g), look.ink === undefined ? light : C(look.ink), w.r) }
    if (look.badge) { const b = badge(vec2(pt.x.negate().sub(.088), pt.y.sub(1.235)), .034), s = badge(vec2(pt.z.mul(sign(pt.x)), along.sub(.135).negate()), .040); c = mix(c, b.tint, b.on.mul(torso).mul(float(1).sub(behind))); c = mix(c, s.tint, s.on.mul(arm).mul(step(0, out))) }
    const sd = step(pt.x, 0).mul(3.7), px = ax.sub(.165), py = pt.y.sub(1.355), rr = length(vec2(px, py)), soft = smoothstep(-.03, .03, as).mul(step(.12, ax))
    const fan = ridge(vec3(atan(px, py.negate()).mul(2.6).add(sd), rr.mul(5).sub(sd), pt.z.mul(3))).mul(smoothstep(.015, .07, rr)).mul(exp(rr.div(-.13))), waist = ridge(vec3(pt.x.mul(5).add(7), pt.y.mul(19).add(pt.x.mul(6)), pt.z.mul(5))).mul(bell(pt.y, 1.06, .10)), tail = ridge(vec3(pt.x.mul(13), pt.y.mul(3.5), pt.z.mul(9).add(5))).mul(smoothstep(1.06, .84, pt.y)), slv = ridge(vec3(along.mul(21).add(out.mul(7)), out.mul(9).add(sd), pt.z.mul(9))).mul(bell(along, LEN.ua, .10).add(.45))
    const calm = mix(float(1), float(.5), behind.mul(torso).mul(smoothstep(.10, .22, rr))), h = mix(fan.mul(1.1).add(waist.mul(.55)).add(tail.mul(.8)).mul(calm), slv.mul(.75), soft).toVar()   /* the broad back stays quieter than armpits and elbows */, cav = cavity(h)
    J.aoNode = mix(.72, 1, cav); J.colorNode = grime(c.mul(noise3(pt.mul(9)).mul(.10).add(1)).mul(mix(.78, 1.30, cav)), smoothstep(1.02, .80, pt.y).mul(torso).mul(.05).add(.005)); J.normalNode = normalize(bump(mix(lin(5.2, .75), lin(2.4, 1.5), heavy).add(vec2(0, rib.mul(.22))).add(vec2(0, seams.mul(.25)))).sub(relief(h, .0065)))
    J.roughnessNode = mix(mix(float(shine(.86, .60)), float(shine(.92, .74)), heavy), float(.30), pipe).add(noise3(pt.mul(23)).mul(.06)); soften(J) }
  const P = woven(); { const ax = abs(pt.x), sd = ax.sub(.095).sub(pt.y.sub(.5).mul(.10)), outer = step(0, sd), line = (d, w) => smoothstep(w, w * .45, abs(d)), leg = line(pt.z.sub(.004), .0013).mul(outer).mul(step(pt.y, .93)), sew = line(abs(pt.z.sub(.004)).sub(.0042), .0007).mul(outer).mul(step(-.25, sin(pt.y.mul(1500))))
    const kneeP = band(pt.y, .40, .62).mul(step(pt.z, -.01)), pocket = line(max(abs(pt.y.sub(.70)).sub(.075), abs(pt.z.sub(.010)).sub(.062)), .0014).mul(outer); let c = mix(C(look.pants), trim, kneeP.mul(.7)); c = mix(c, light, sew.mul(.45)); c = mix(c, C(look.pants).mul(.3), leg.add(pocket).clamp(0, 1)); c = mix(c, trim.mul(.8), line(pt.y.sub(.445), .014).add(line(pt.y.sub(.275), .014)).clamp(0, 1)); const h = ridge(vec3(pt.x.mul(9).add(step(pt.x, 0).mul(5)), pt.y.mul(21).add(ax.mul(9)), pt.z.mul(9))).mul(bell(pt.y, .50, .09).mul(.6).add(bell(pt.y, .88, .07).mul(.5)).add(.35)).toVar(), cav = cavity(h); P.aoNode = mix(.72, 1, cav); P.colorNode = grime(c.mul(noise3(pt.mul(8)).mul(.12).add(1)).mul(mix(.78, 1.30, cav)), smoothstep(.62, .18, pt.y).mul(.20).add(.005)); P.normalNode = normalize(bump(mix(lin(4.2, .95), lin(2.4, 1.5), kneeP)).sub(relief(h, .0060))); P.roughnessNode = noise3(pt.mul(21)).mul(.06).add(shine(.90, .70)); soften(P) }
  const U = new THREE.MeshPhysicalNodeMaterial({ roughness: .8 }); U.colorNode = look.shirt === undefined ? main.mul(.7) : C(look.shirt); U.normalNode = cloth(T.denimN, 7, .7)
  if (look.shirt !== undefined && !look.soft) { // the plates sit on a vest of padded mesh over the shirt: one piece, bound at the edge, held by two straps over the shoulders. The boxes are the plates of tools/bake-rider.mjs
    const ax = abs(pg.x), y = pg.y, box = (cx, cy, hx, hy, r) => { const a = abs(ax.sub(cx)).sub(hx - r), b = abs(y.sub(cy)).sub(hy - r); return length(vec2(max(a, 0), max(b, 0))).add(min(max(a, b), 0)).sub(r) }
    const plates = min(min(box(.078, 1.330, .070, .066, .030), box(.050, 1.226, .043, .026, .017)), min(box(.052, 1.162, .045, .026, .017), box(.050, 1.098, .043, .026, .017))), body = max(max(y.sub(1.392).add(ax.mul(-.10)), float(1.052).sub(y)), ax.sub(.170)), vest = min(body, abs(ax.sub(.088)).sub(.021)), on = smoothstep(.0012, -.0012, vest).mul(step(1.05, y)), bound = smoothstep(.0075, .0062, abs(vest.add(.0045)).add(.0032)).mul(on), near = smoothstep(.0, .013, plates)
    const hole = vec2(pg.x.add(y).mul(150), pg.x.sub(y).mul(150)), net = sin(hole.x.mul(3.1416)).mul(sin(hole.y.mul(3.1416))).abs(), mesh = mix(float(.55), net, smoothstep(.9, .35, fwidth(hole.x))), seam = smoothstep(.0022, .0010, min(abs(ax), min(abs(y.sub(1.257)), min(abs(y.sub(1.194)), abs(y.sub(1.130)))))).mul(step(vest, -.01))
    U.colorNode = mix(U.colorNode, mix(mix(C(look.armor).mul(mesh.mul(1.3).add(.75)), C(look.armor).mul(.35), seam), C(look.light).mul(.30), bound).mul(near.mul(.55).add(.45)), on); U.roughnessNode = mix(float(.8), float(.62), on); U.aoNode = mix(float(1), near.mul(.6).add(.4), on) }
  const B = new THREE.MeshStandardNodeMaterial({ roughness: shine(.7, .36) }); B.roughnessNode = mix(float(shine(.7, .36)), float(.94), smoothstep(.036, .031, pg.y)) /* rubber does not shine: with the sun low the edge of the sole lay under the shoe like a second pedal */; B.colorNode = mix(mix(vec3(.022), C(look.sole ?? look.light).mul(.8), smoothstep(.034, .031, pg.y)), trim, band(pg.y, .150, .165))
  const G = new THREE.MeshStandardNodeMaterial({ roughness: .75 }), noLeft = uniform(0); { const t = dot(vec2(abs(pg.x).sub(aR.c[0]), pg.y.sub(aR.c[1])), vec2(sa, -ca)); const hm = attribute('hem', 'float'); const fl = C(look.skin ?? SKIN), rosy = noise3(pg.mul(95)).mul(.5).add(smoothstep(.055, .10, t).mul(.35)).clamp(0, 1); G.roughnessNode = mix(float(.52), float(.75), smoothstep(.49, .51, hm)); G.colorNode = mix(mix(fl, fl.mul(vec3(1.02, .74, .68)), rosy).mul(noise3(pg.mul(420)).mul(.10).add(1)), mix(vec3(.012), trim, smoothstep(.62, .60, hm)), smoothstep(.49, .51, hm)); G.alphaTestNode = float(.5); G.opacityNode = float(1).sub(noLeft.mul(step(pg.x, 0))) }
  const H = new THREE.MeshPhysicalNodeMaterial({ roughness: shine(.35, .24), clearcoat: 1, clearcoatRoughness: .06 }); { const crest = C(look.crest ?? look.main), ax = abs(pg.x), a = pg.y.sub(1.70 + HU).add(pg.z.mul(-.45)); let c = mix(look.shell === undefined ? light : C(look.shell), crest, smoothstep(.028, .0265, ax)); c = mix(c, trim, band(ax, .031, .042)); c = mix(c, trim, band(a, -.075, -.030).mul(step(.042, ax))); c = mix(c, crest, smoothstep(-.082, -.084, a).mul(step(.0, pg.z.add(.2))))
    if (look.shards) { // straight cuts across a black shell: white over the brow and along the jaw, red behind the ear, on the crown and at the chin. u: backwards, v: up from the middle
      const u = pg.z, v = pg.y.sub(1.70 + HU), W = C(look.shards), R = crest, cut = (a, b, d) => smoothstep(-.0007, .0007, u.mul(a).add(v.mul(b)).sub(d)), all = (...l) => l.reduce((p, q) => p.mul(q)), S = C(look.shell)
      c = S; c = mix(c, W, all(cut(.55, 1, .022), cut(-.55, -1, -.086), cut(-1, .45, -.012), cut(0, 1, 0), smoothstep(.030, .0312, ax))); c = mix(c, W, all(cut(-.9, 1, -.004), cut(.9, -1, -.030), cut(1, .5, .030)))
      c = mix(c, R, all(cut(1, .35, .036), cut(-.45, 1, -.100), cut(.5, -1, -.020))); c = mix(c, S, all(cut(-.45, 1, -.052), cut(.45, -1, .040), cut(1, 0, .02)))
      c = mix(c, W, all(cut(-.30, -1, .068), cut(.30, 1, -.112), cut(1, .6, -.120), cut(-1, -.8, .010))); c = mix(c, R, all(cut(-1, 0, .100), cut(0, -1, .070)).max(all(smoothstep(.0262, .025, ax), cut(0, 1, .040)))) }
    // rubber seal round the eye port
    const px = pg.z.add(.030).sub(pg.x.mul(pg.x).mul(.5)), py = abs(pg.y.sub(HU).sub(pg.z.add(.1).mul(.10).add(1.672))).sub(.043), hh = max(float(.030).sub(abs(px.sub(py))), 0).div(.030), port = max(px, py).add(hh.mul(hh).mul(.0075)), seal = smoothstep(.0050, .0040, port)
    const y = pg.y.sub(HU), z = pg.z
    const roll = smoothstep(.0075, .0055, y.sub(1.556).sub(max(z.add(.05), 0).mul(.12))), rub = max(seal, roll), join = smoothstep(.0011, .0004, abs(ax.sub(.067).sub(smoothstep(0, .14, z).mul(.02)))).mul(step(1.60, y))
    const q = noise3(pg.mul(30)).mul(.5).add(.5), sw = noise3(pg.mul(vec3(300, 40, 300)).add(5)), scr = hitBy.mul(smoothstep(.05, .45, sw)).clamp(0, 1).mul(float(1).sub(rub))
    c = mix(c, vec3(.16, .14, .115), q.mul(.05).add(.02)).mul(float(1).sub(join.mul(.6))); c = mix(c, vec3(.24, .225, .20), scr.mul(.6)); H.colorNode = mix(c, vec3(.005), rub)
    H.roughnessNode = mix(mix(float(shine(.42, .34)), float(shine(.30, .22)), q), float(.85), rub); H.clearcoatNode = float(.42).mul(float(1).sub(rub)).mul(float(1).sub(scr.mul(.9))); H.clearcoatRoughnessNode = q.mul(.10).add(.05).add(smoothstep(.25, .6, sw).mul(.14)); H.aoNode = smoothstep(1.56, 1.66, y).mul(.65).add(.35) }
  if (look.matt) { H.roughnessNode = float(.58); H.clearcoatNode = float(.05) }
  const VI = look.mirror ? new THREE.MeshPhysicalNodeMaterial({ color: 0x59626d, roughness: .03, metalness: 1, clearcoat: 1, clearcoatRoughness: .01 }) : new THREE.MeshPhysicalNodeMaterial({ color: 0x0a0b0f, roughness: .06, metalness: .4, clearcoat: 1, clearcoatRoughness: .02 })
  // polished metal with painted edges
  const metal = (paint, tone = look.armor ?? 0x1b1b1b) => { const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, roughness: .5, clearcoat: 1 }), q = noise3(pg.mul(24)), st = smoothstep(.30, .55, noise3(pg.mul(vec3(260, 30, 260)).add(3))), scr = st.mul(smoothstep(-.1, .4, q).mul(.6).add(hitBy.mul(.9))).clamp(0, 1); m.colorNode = grime(mix(mix(C(tone), trim, paint.clamp()), vec3(.10, .095, .09), scr), smoothstep(.62, .20, pg.y).mul(.20).add(.01)); m.clearcoatRoughnessNode = q.mul(.08).add(.18).add(scr.mul(.3)); m.clearcoatNode = float(.30).mul(float(1).sub(hitBy.mul(.7))); return m }
  const ax = abs(pg.x), along = dot(vec2(ax.sub(SH), pg.y.sub(1.435)), vec2(sa, -ca))
  const S = new THREE.MeshPhysicalNodeMaterial({ roughness: .55, sheen: .3 }); { const fl = C(look.skin ?? SKIN), stub = smoothstep(1.52, 1.60, pg.y.sub(pg.z.mul(.5))).mul(step(pg.z, .05)); S.colorNode = mix(mix(fl, fl.mul(vec3(1.0, .76, .70)), noise3(pg.mul(38)).mul(.5).add(.15).clamp(0, 1)).mul(mix(vec3(1), vec3(.72, .74, .78), stub.mul(noise3(pg.mul(1500)).mul(.35).add(.65)))).mul(noise3(pg.mul(300)).mul(.06).add(1)), vec3(.022), smoothstep(1.495, 1.505, pg.y)); S.roughnessNode = mix(float(.55), float(.9), smoothstep(1.495, 1.505, pg.y)) }   // above the collar a black neck tube
  if (look.mx?.glasses) { S.alphaTestNode = float(.5); S.opacityNode = float(1).sub(step(1.60, pg.y).mul(step(pg.z, -.02))) }      // room for a face
  const plates = metal(band(pg.y, 1.262, 1.300).mul(step(pg.z, 0)).add(band(ax, 0, .008).mul(step(0, pg.z)))), bracers = metal(band(along, .455, .485)), K = metal(band(pg.y, .572, .60), look.guard)
  const toe = uniform(new THREE.Vector2()), all9 = { jacket: J, pants: P, base: U, boots: shoes ? shoes.material({ grime, dusty, frost, toe }) : B, gloves: G, helmet: look.mx ? null : H, visor: look.mx ? null : VI, guards: K, neck: S, plates: look.soft ? null : plates, bracers: look.soft ? null : bracers }; for (const m of new Set(Object.values(all9))) if (m) m.emissiveNode = m.emissiveNode ? m.emissiveNode.add(sore) : sore
  return { shoes, toe, hurt, elbow, stick: look.stick && selfieStick(), mx: look.mx && motocross(look.mx), air: { wind, blow, gust, mid }, dusty, snowy, frost, fouled, soil, noLeft, ...all9 }
}

/** the right hand closed round something as thick as a handle: the fingers bend once more at the knuckles */
function fist(g0) {
  const g = levels(g0.clone(), g0.levels.map(l => l[1])), p = g.attributes.position, n = g.attributes.normal, T = .080, B = -.002; for (let i = 0; i < p.count; i++) { const x = p.getX(i) - aR.c[0], y = p.getY(i) - aR.c[1]; if (p.getX(i) < 0) continue
    const t = x * sa - y * ca, q = x * ca + y * sa, a = .95 * smooth(.070, .092, t); if (!a) continue; const s = Math.sin(a), c = Math.cos(a), turn = (u, v) => [u * c + v * s, v * c - u * s], back = (u, v) => [u * sa + v * ca, v * sa - u * ca], [u, v] = turn(t - T, q - B), [X, Y] = back(u + T, v + B), nx = n.getX(i), ny = n.getY(i), [NX, NY] = back(...turn(nx * sa - ny * ca, nx * ca + ny * sa)); p.setXY(i, X + aR.c[0], Y + aR.c[1]); n.setXY(i, NX, NY) }
  return g
}
export class RiderMesh {
  /** build: { tall, wide }, 1 is the body as modelled. Only the picture changes, everybody rides and falls the same */
  constructor(scene, mats, build = {}) {
    this.build = build; this.group = new THREE.Group(); scene.add(this.group)
    this.bones = PARTS.map(p => { const b = new THREE.Bone(); b.position.set(...p.a); this.group.add(b); return b })
    for (const i of [...TWIST, ...WRIST, ...TOES]) { const b = new THREE.Bone(); this.group.add(b); this.bones.push(b) }
    const inv = [...PARTS, ...TWIST.map(e => PARTS[e[0]]), ...[...WRIST, ...TOES].map(a => ({ a }))].map(p => new THREE.Matrix4().makeTranslation(-p.a[0], -p.a[1], -p.a[2])), sk = new THREE.Skeleton(this.bones, inv), G = GEO
    this.toe = mats.toe; this.noLeft = mats.noLeft; this.elbow = mats.elbow; this.air = mats.air; this.soil = mats.soil; this.dusty = mats.dusty; this.snowy = mats.snowy; this.frost = mats.frost; this.fouled = mats.fouled; this.sore = mats.hurt; this.at = new THREE.Vector3(NaN, 0, 0); this.meshes = Object.keys(G).filter(k => mats[k]).map(k => { const m = new THREE.SkinnedMesh(k === 'gloves' && mats.stick ? fist(G[k]) : k === 'boots' && mats.shoes ? levels(mats.shoes.geo, mats.shoes.l) : own(G[k]), mats[k]); m.name = k; steady(m, sk); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m }); if (mats.mx) this.bones[2].add(...mats.mx)
    for (const m of [...this.meshes, ...mats.mx || []]) if (/^(visor|plates|guards|neck|mxlens|mxstrap|mxframe)$/.test(m.name)) m.castShadow = false      // they lie inside the shadow of the suit and the helmet
    this.lvl = 0; this.lods = [...this.meshes, ...mats.mx || []].filter(m => m.geometry.levels?.length > 1); for (const m of this.lods) { m.onBeforeShadow = () => draw(m.geometry, 1); m.onAfterShadow = () => draw(m.geometry, this.lvl) }      // a shadow needs no more
    if (mats.stick) { const o = mats.stick, palm = V(sa, -ca, 0), across = V(ca, sa, 0); o.position.copy(palm).multiplyScalar(.083).addScaledVector(across, -.031).add(V(0, 0, -.006)); o.quaternion.setFromUnitVectors(V(0, 1, 0), V(0, 0, -.94).addScaledVector(palm, .34).normalize()); this.bones[17].add(o) }        // through the right fist, out at the thumb
  }
  /** as many triangles as can be seen from there. wide: 1 for the normal lens, less for a longer one */
  level(eye, wide = 1, full = 9, half = 32) { let d = 1e9; for (let i = 0; i < N13; i++) d = Math.min(d, this.bones[i].position.distanceToSquared(eye)); d = Math.sqrt(d) * wide; const n = d < full ? 0 : d < half ? 1 : 2; if (n !== this.lvl) { this.lvl = n; for (const m of this.lods) draw(m.geometry, n) } }
  /** without the simple hands, when the detailed ones are there, and without the piping round the elbow, which a deep bend tears */
  /** a phone in his left hand, back against the palm; null: none */
  phone(o) { if (this.held && this.held !== o) this.held.removeFromParent(); this.held = o || null; if (!o) return; const down = V(-sa, -ca, 0), palm = V(ca, -sa, 0), z = palm.clone(), y = V(0, 0, -.86).addScaledVector(down, .5).normalize(), x = V(0, 0, 0).crossVectors(y, z).normalize(); y.crossVectors(z, x); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); o.position.copy(down).multiplyScalar(.088).addScaledVector(palm, .026); this.bones[18].add(o) }
  bare(on) { this.elbow.value = on ? 0 : 1; const g = this.meshes.find(m => m.name === 'gloves'); if (g) g.visible = !on }
  /** part i rubbed along something for d metres; n points from that thing to the body */
  /** snow: 1 when he lies in it. It takes the place of the road's dirt */
  dirty(i, n, d, snow = 0) { if (snow) { this.snowy.value = 1; d *= 2.4 } const s = this.soil[i], k = Math.min(1, d * .9); t1.copy(n).negate().applyQuaternion(qr.copy(this.bones[i].quaternion).invert()); s.x += (t1.x - s.x) * k; s.y += (t1.y - s.y) * k; s.z += (t1.z - s.z) * k; s.w = Math.min(.45, s.w + d * .07) }
  /** the places that hurt glow. call(tape, t) once per picture; without anything it is over */
  hurt(each) { for (let i = 0; i < N13; i++) this.sore[i].w = 0; each?.((part, n, w) => { const i = PARTS.findIndex(p => p.n === part); if (i >= 0) this.sore[i].set(n?.x || 0, n?.y || 0, n?.z || 0, Math.min(1.3, w)) }) }
  wash(k = 0) { for (let i = 0; i < N13; i++) this.soil[i].w *= k; this.fouled.value = 1; this.hurt(); if (!k) this.snowy.value = 0 }
  /** toes stay flat on the ground when the heel comes up: on foot, pushing off, in a fall. RiderMesh.ground(x, z): how high it is there */
  step(pose, dt) { this.bent ||= [.03, .03]; for (let k = 0; k < 2; k++) { const i = k ? 12 : 9, q = pose.q[i], w = TOES[k], e = PARTS[i].a; t1.set(w[0] - e[0], -e[1], w[2] - e[2]).applyQuaternion(q).add(pose.p[i]); const gap = RiderMesh.ground ? t1.y - RiderMesh.ground(t1.x, t1.z) : 9, down = -t1.set(0, 0, -1).applyQuaternion(q).y, to = gap < .15 && t1.set(0, 1, 0).applyQuaternion(q).y > 0 ? clamp(Math.asin(clamp(down, -1, 1)), .03, .80) * smooth(.15, .06, gap) : .03; this.bent[k] = dt > 0 ? damp(this.bent[k], to, 22, dt) : to } this.toe?.value.set(...this.bent) }
  /** pose: arrays of joint positions and rotations in world space */
  apply(pose, dt = 1 / 60) {
    this.step(pose, dt)
    this.bones.forEach((b, i) => { if (i < N13) { b.position.copy(pose.p[i]); b.quaternion.copy(pose.q[i]) } else if (i < 17) { b.position.copy(pose.p[TWIST[i - N13][0]]); twistBone(i - N13, pose.q, b.quaternion) } else if (i > 18) { const k = i - 19, j = k ? 12 : 9, w = TOES[k], e = PARTS[j].a; b.quaternion.copy(pose.q[j]); b.position.set(w[0] - e[0], w[1] - e[1], w[2] - e[2]).applyQuaternion(b.quaternion).add(pose.p[j]); b.quaternion.multiply(qr.set(Math.sin(this.bent[k] / 2), 0, 0, Math.cos(this.bent[k] / 2))) } else { const k = i - 17, j = k ? 6 : 4, w = WRIST[k], e = PARTS[j].a; b.quaternion.copy(pose.q[j]); b.position.set(w[0] - e[0], w[1] - e[1], w[2] - e[2]).applyQuaternion(b.quaternion).add(pose.p[j]); b.quaternion.multiply(pose.w[k]) } })
    const { tall = 1, wide = 1 } = this.build; if (tall !== 1 || wide !== 1) { t1.addVectors(pose.p[9], pose.p[12]).multiplyScalar(.5); this.bones.forEach((b, i) => { b.position.sub(t1).multiplyScalar(tall).add(t1); const k = i === 2 ? tall : tall * wide; b.scale.set(k, tall, k) }) }      // from the feet up; the head keeps its helmet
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
// arm shapes in degrees: out from the body, forward, elbow bend, forearm turned in, wrist bend toward the palm
const REL = [20, -8, 42, 8, 5], FAST = [25, -20, 40, 14, 6], STOP = [40, 60, 10, 10, -14], IN = [46, 16, 20, 0, -10], OUT = [62, -20, 52, 22, -10], SUPER = [22, 98, 16, 38, -6], BACK = [27, -46, 16, -6, 10], REACH = [92, 12, 8, 0, -6], CROSS = [16, 84, 52, 44, -8], LOW = [64, 4, 6, 0, -4], CALM = [13, -5, 16, 6, 4], FILM = [30, 58, 34, 12, 4]
/** how a rider stands. hero: arms ahead at speed, fold: chest down with them, tip: leans forward as one straight piece, calm: arms hang still, side: hangs into a bend more than the wheel does, squat: sinks in a bend, arms: the arm on the inside of a bend and the other one, stick: the right hand holds a selfie stick out in front, leans: which of LEANS */
export const FORMS = { plain: {}, hero: { hero: 1, fold: .30 }, carve: { side: .34, squat: .35, arms: [REACH, CROSS] }, plank: { tip: .19, calm: .9, leans: 'balance' }, low: { side: .16, squat: 1.15, arms: [LOW, CROSS], stick: 1, leans: 'low' } }
/** how the body goes with a deep lean at 10 to 60 km/h. race: seen on photos of real races, the hips hang far inside a wheel that hardly tilts, the outer thigh lies over it, one hand goes out, the other to the middle. hip: metres into the bend, pelvis, chest, head: how much of the lean they take, sink: deeper knees, bow: chest down, knee: how far the inner and the outer knee open, arms: the inner and the outer one */
export const LEANS = {
  race: { hip: -.05, pelvis: .65, chest: .28, head: .08, sink: .04, bow: .46, knee: [.10, .75], arms: [[46, 8, 72, -8, -8], [35, 6, 44, 40, -8]] },
  balance: { hip: -.09, pelvis: .35, chest: -.05, head: -.10, sink: .02, bow: 0, knee: [.34, .10], arms: [[86, 6, 16, 4, -12], [92, 0, 18, 6, -12]] },
  low: { hip: .08, pelvis: .95, chest: .65, head: -.10, sink: .40, bow: .30, knee: [.30, .60], arms: [[52, 20, 4, 0, -4], [44, -8, 44, 10, -10]] }
}
const STIFF = [9.5, 9.5, 7, 7.5, 13], LOOSE = [.52, .55, .50, .7, .35], KR = .98, KH = .85, KT = 1.35, KL = 1.12   // the elbow follows the shoulder, the hand follows the elbow
const E = new THREE.Euler(), Q = (q, x, y, z, o = 'YXZ') => q.setFromEuler(E.set(x, y, z, o))

/** Turns the ride state into a body. Holds its own springs so the rider lags, dips and swings. */
export class Poser {
  constructor() { this.pose = newPose(); this.pose.w = [new THREE.Quaternion(), new THREE.Quaternion()]; this.prev = newPose(); this.a = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]; this.av = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]; this.new = true; this.s = { throw: 0, spike: 0, gaze: 0, rv: 0, air: 0, lean: 0, crouch: .25, sit: 0, roll: 0, tuck: 0, dip: 0, dipV: 0, sq: 0, hero: 0, sway: 0, swayV: 0, look: 0, fl: 0 }; this.t = Math.random() * 10; this.dt = 1 / 60; this.hold = 0; this.wrist = V(0, 0, 0) }
  update(r, dt) {
    const s = this.s, sp = r.spec, P = this.pose, k = Math.min(1, r.v / 22), wob = r.wobble; this.t += dt; this.dt = dt
    for (let i = 0; i < PARTS.length; i++) { this.prev.p[i].copy(P.p[i]); this.prev.q[i].copy(P.q[i]) }
    const form = r.form || FORMS.plain, going = smooth(2.5, 6, r.v) * (1 - smooth(.2, .6, wob)), tip = s.tip = damp(s.tip || 0, (form.tip || 0) * going * clamp(1 + 2 * r.lean), 3, dt), squat = (form.squat || 0) * going
    const acc = r.lean                                                                    // -1 full brake .. +1 full punch
    const push = Math.max(0, Math.min(r.acc ?? acc * 4.1, acc * 9)); s.lean = damp(s.lean, acc >= 0 ? KL * Math.atan((push + .0032 * Math.min(900, r.v * r.v)) / 9.81) : acc * .10, 7, dt); s.sit = damp(s.sit, Math.max(0, -acc), 6, dt); s.tuck = damp(s.tuck, k * .35, 4, dt); if ((r.spike || 0) > s.spike + .3) s.throw = 1; s.spike = r.spike || 0; s.throw = Math.max(0, s.throw - dt / 1.9); const rv0 = s.rv; s.rv = damp(s.rv, r.rollV || 0, 14, dt)
    s.crouch = damp(s.crouch, .16 + k * .22 + Math.max(0, acc) * .20 + s.sit * .55 + Math.abs(r.roll) * .45 - .12 * smooth(.5, 2.2, Math.abs(s.rv)) + (r.spike || 0) * .15 + wob * .25 + squat * (.10 + Math.abs(r.roll)) - tip * .8, 7, dt)
    s.roll = damp(s.roll, r.roll, 12, dt); s.look = damp(s.look, clamp(r.gaze ?? r.yawRate * .8, -.8, .8), 6, dt)
    s.dipV += (-(s.dip) * 190 - s.dipV * 17 - r.bump * 26) * dt; s.dip = clamp(s.dip + s.dipV * dt, -.09, .16)
    s.sq = damp(s.sq, r.squash, 2.5, dt)                                                  // the knees swallow what the suspension does
    s.swayV += ((r.roll - s.sway) * 70 - s.swayV * 9) * dt; s.sway += s.swayV * dt
    s.aloft = r.airborne ? Math.min(.45, (s.aloft || 0) + dt * 2.2) : Math.max(0, (s.aloft || 0) - dt); s.fl = damp(s.fl, r.airborne ? 1 : 0, 8, dt); const fly = s.poise = damp(s.poise || 0, s.aloft > .12 ? 1 : 0, r.airborne ? 11 : 5, dt)
    s.hero = damp(s.hero, (form.hero || 0) * going, 3, dt)                          // Gio flies: both arms ahead, chest low
    const LN = LEANS[r.leans || form.leans] || LEANS.race, u = (s.slow = damp(s.slow || 0, smooth(1.8, 3.6, r.v) * (1 - smooth(12, 16.7, r.v)) * (r.airborne || r.foot ? 0 : 1), 6, dt)) * smooth(.14, .62, Math.abs(s.roll)), sg = Math.sign(s.roll)      // u: how much of a deep, slow lean it is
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
    // one foot on the ground: it swings out, down beside the wheel, and the hips come over to it
    const down = smooth(0, 1, r.foot || 0), side = r.side || 1, turn = Q(new THREE.Quaternion(), 0, -(r.footA || 0), 0), arc = Math.sin(Math.PI * clamp(r.foot || 0))
    if (down) { const an = side > 0 ? anR : anL; an.lerp(L(side * .36, 0, .03 + .045).applyQuaternion(turn).add(L(0, (r.footH || 0) + .087 + (r.lift || 0) * .085, 0)), down); an.x += side * arc * .07; an.y += arc * .05 }
    // hips: over the pedals along the lean, back and low when braking
    const broll = s.roll * (KR + (form.side || 0) * going) * (1 - down * .75) + w2 * shake * .5, h = lerp(.925, .60, clamp(s.crouch + u * LN.sink)) - s.dip + s.fl * .05 + (r.squash - s.sq) * .8
    const hip = L(0, h, .015 + s.sit * .30 + s.hero * (form.fold || 0) * .4).applyQuaternion(Q(new THREE.Quaternion(), -s.lean * KH - tip, 0, -broll)).add(mid); hip.x += sg * u * LN.hip * Math.cos(broll); hip.y -= u * LN.hip * Math.sin(Math.abs(broll))
    if (down) hip.lerp(L(side * .125, (r.footH || 0) * .55 + .895 - (r.lift || 0) * .015, .02).applyQuaternion(Q(new THREE.Quaternion(), 0, -(r.footA || 0) * .35, 0)), down)
    const tor = clamp(.06 + s.lean * KT + s.sit * .62 + k * .10 + s.crouch * .18 + u * LN.bow + s.hero * (.26 + (form.fold || 0)) * (1 - clamp(s.sit)) + tip, 0, 1.25), twist = s.look * .45 + s.roll * .30 + (noise(this.t * .5, 3) - .5) * .06
    const qp = Q(P.q[0], -(tor * .42), -twist * .4, -broll * lerp(.9, LN.pelvis, u)), qc = Q(P.q[1], -tor, -twist, -(broll * lerp(.55, LN.chest, u) - (s.roll - s.sway) * .6) + w1 * shake * .6)
    P.p[0].copy(hip)
    const waist = L(0, .13, .008).applyQuaternion(qp).add(hip); P.p[1].copy(waist)
    const on = (q, i, o) => L(PARTS[i].a[0] - o[0], PARTS[i].a[1] - o[1], PARTS[i].a[2] - o[2]).applyQuaternion(q), ca0 = PARTS[1].a
    P.p[2].copy(on(qc, 2, ca0).add(waist)); Q(P.q[2], clamp(-tor * .22 - .05, -.5, .3) - this.hold * .42, -s.look - twist * .1, -broll * lerp(.20, LN.head, u))
    // legs
    for (const [i, sd, an] of [[7, 1, anR], [10, -1, anL]]) {
      const a = P.p[i].copy(L(PARTS[i].a[0], PARTS[i].a[1] - PARTS[0].a[1], 0).applyQuaternion(qp).add(hip)), knee = L(0, 0, 0), into = s.roll * sd
      reach(a, an, LEN.th, LEN.sh, L(sd * (.24 + s.sit * .18 + clamp(into, 0, 1) * .30 + u * LN.knee[into > 0 ? 0 : 1]), .1, -1), knee)
      P.p[i + 1].copy(knee); P.p[i + 2].copy(an)
      const fwd = L(sd * .15, 0, -1).applyQuaternion(qp); aim(P.q[i], i, L(0, 0, 0).subVectors(knee, a).normalize(), fwd); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(an, knee).normalize(), fwd)
      P.q[i + 2].copy(wl).multiply(Q(new THREE.Quaternion(), 0, -sd * .10, 0)); if (down && sd === side) P.q[i + 2].slerp(Q(new THREE.Quaternion(), -(arc * .55 + (r.lift || 0) * .28) /* he pushes off with the toes */, -(r.footA || 0) - sd * .24, 0), down)
    }
    // arms: joint angles mixed from a few shapes; every joint hangs on its own spring, the far ones slower, so the swing runs out to the hand
    const c = smooth(.10, .50, Math.abs(s.roll)), hard = smooth(.5, .9, acc) * (1 - c * .7), body = Q(new THREE.Quaternion(), -tor * .35, -twist, -broll * lerp(.5, LN.chest, u))
    for (const [i, sd] of [[3, 1], [5, -1]]) {
      const n = sd > 0 ? 0 : 1, a = P.p[i].copy(on(qc, i, ca0).add(waist)), into = form.arms ? form.arms[s.roll * sd > 0 ? 0 : 1] : s.roll * sd > 0 ? IN : OUT, g = (y, f) => noise(this.t * f + n * 31, y) - .5, x = this.a[n], v = this.av[n], hot = clamp(s.throw * 3)
      for (let j = 0; j < 5; j++) { let to = REL[j]; to = lerp(to, FAST[j], k); to = lerp(to, SUPER[j], s.hero); to = lerp(to, STOP[j], clamp(s.sit)); to = lerp(to, SUPER[j] * hot + BACK[j] * (1 - hot), hard * (1 - s.hero)); to = lerp(to, into[j], c * (1 - s.hero * .65)); if (!form.arms) to = lerp(to, LN.arms[s.roll * sd > 0 ? 0 : 1][j], u * (1 - s.hero * .5)); to = lerp(to, CALM[j], (form.calm || 0) * going * (1 - clamp(s.sit))); if (form.stick && sd > 0) to = lerp(to, FILM[j], .94)
        if (j === 0) { to += wob * 34 + s.fl * 14 + fly * (11 + 5 * sd * Math.sin(this.t * 7)) + w1 * shake * 200 * sd + g(1, .45) * 9 + g(3, 1.1) * 12 * u + s.dipV * 22; v[0] += (s.rv - rv0) * sd * 28 } else if (j === 1) to += g(5, .38) * 14 + g(9, 5) * 6 * k; else if (j === 2) to += g(7, .5) * 12 + fly * 8; else if (j === 4) to += v[0] * .04
        const w = STIFF[j] * (1 + hard * .35), e = Math.exp(-2 * LOOSE[j] * w * dt); if (this.new) { x[j] = to; v[j] = 0 } v[j] = (v[j] + (to - x[j]) * w * w * dt) * e; x[j] += v[j] * dt }
      const D = Math.PI / 180, ab = Math.max(6, x[0]) * D, fl = x[1] * D, el = clamp(x[2], 6, 130) * D, tw = x[3] * D, so = Math.sin(ab), co = Math.cos(ab), sf = Math.sin(fl), cf = Math.cos(fl)
      const d = L(sd * so, -co * cf, -co * sf), po = L(-sd * co * Math.sin(tw), sf * Math.cos(tw) - so * cf * Math.sin(tw), -cf * Math.cos(tw) - so * sf * Math.sin(tw))
      const hand = d.multiplyScalar(LEN.ua + LEN.fa * Math.cos(el)).addScaledVector(po, LEN.fa * Math.sin(el)).applyQuaternion(body).add(a); po.negate().applyQuaternion(body)
      P.w[n].setFromAxisAngle(t1.set(0, 0, 1), -sd * clamp(x[4], -45, 50) * D * (sd < 0 ? 1 - this.hold : 1))
      if (sd < 0 && this.hold > 0) { hand.lerp(this.wrist, this.hold); po.lerp(L(-.75, -.8, .25), this.hold) }        // checking the phone
      const elb = L(0, 0, 0); reach(a, hand, LEN.ua, LEN.fa, po, elb); P.p[i + 1].copy(elb); if (sd < 0) this.reached = hand; aim(P.q[i], i, L(0, 0, 0).subVectors(elb, a).normalize(), po); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(hand, elb).normalize(), po)
    }
    this.new = false
    for (let i = 0; i < PARTS.length; i++) { P.p[i].applyQuaternion(yaw); P.p[i].x += r.x; P.p[i].y += r.y; P.p[i].z += r.z; P.q[i].premultiply(yaw) }
    return P
  }
}
/** squatting behind something on the ground, both hands at work. Local space: metres, the thing at 0, the rider at +z. R, L: where the wrists are, bow: 0 upright, 1 deep over it, lean: further still. rim: { x, y, z } half the opening the arms go through and its height; P.room is what is left between sleeve and edge */
export function squat(P, { R, L: LH, bow = .4, lean = 0, t = 0, rim }) {
  const L = (x, y, z) => V(x, y, z), breath = Math.sin(t * 2.2) * .004, tor = lerp(.72, 1.18, bow) + lean * .06, hip = L(.0, lerp(.52, .50, bow) + breath - lean * .01, lerp(.80, .70, bow) - lean * .27), twist = clamp((R.x + LH.x) * .5, -.4, .4)
  const qp = Q(P.q[0], -tor * .45, -twist * .4, 0), qc = Q(P.q[1], -tor, -twist, 0), on = (q, i, o) => L(PARTS[i].a[0] - o[0], PARTS[i].a[1] - o[1], PARTS[i].a[2] - o[2]).applyQuaternion(q), ca0 = PARTS[1].a
  P.p[0].copy(hip); const waist = L(0, .13, .008).applyQuaternion(qp).add(hip); P.p[1].copy(waist); P.p[2].copy(on(qc, 2, ca0).add(waist)); Q(P.q[2], -Math.min(1.25, tor + .22) + lean * .45, -twist * 1.3, 0)
  for (const [i, sd] of [[7, 1], [10, -1]]) { const a = P.p[i].copy(L(PARTS[i].a[0], PARTS[i].a[1] - PARTS[0].a[1], 0).applyQuaternion(qp).add(hip)), an = L(sd * .20, .095, sd > 0 ? .58 : .66), knee = L(0, 0, 0); reach(a, an, LEN.th, LEN.sh, L(sd * .85, .55, -1), knee); P.p[i + 1].copy(knee); P.p[i + 2].copy(an); const f = L(sd * .6, .2, -1); aim(P.q[i], i, L(0, 0, 0).subVectors(knee, a).normalize(), f); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(an, knee).normalize(), f); Q(P.q[i + 2], 0, -sd * .42, 0) }
  for (const [i, sd, h] of [[3, 1, R], [5, -1, LH]]) { const a = P.p[i].copy(on(qc, i, ca0).add(waist)), hand = h.clone(), k = sd > 0 ? 0 : 1, deep = rim ? smooth(rim.y + .14, rim.y, h.y) : 0, po = L(sd * .75, -.25, .6), elb = L(0, 0, 0)
    if (deep > 0) { // of all the ways the elbow can point, the one that keeps the sleeve off the edge
      let best = -1, at = 0; const was = P.turn?.[k] ?? .8; for (let u = -.6; u <= 2.21; u += .2) { const q = L(sd * Math.cos(u), .25, Math.sin(u)), e = L(0, 0, 0), w = h.clone(); reach(a, w, LEN.ua, LEN.fa, q, e); let room = .1; for (const [f, g] of [[a, e], [e, w]]) if ((f.y - rim.y) * (g.y - rim.y) < 0) { const v = (f.y - rim.y) / (f.y - g.y); room = Math.min(room, rim.x - Math.abs(lerp(f.x, g.x, v)), rim.z - Math.abs(lerp(f.z, g.z, v))) } room = Math.min(room, .02) - Math.abs(u - was) * .004; if (room > best) { best = room; at = u } }
      (P.turn ||= [.8, .8])[k] = at; (P.room ||= [0, 0])[k] = best; po.lerp(L(sd * Math.cos(at), .25, Math.sin(at)), deep) } else if (P.room) P.room[k] = .02
    reach(a, hand, LEN.ua, LEN.fa, po, elb); P.p[i + 1].copy(elb); aim(P.q[i], i, L(0, 0, 0).subVectors(elb, a).normalize(), po); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(hand, elb).normalize(), po); P.w[sd > 0 ? 0 : 1].identity() }
  return P
}
