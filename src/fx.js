// Dust, sparks and solid bits.
import { SPEED_DUST } from './settings.js'
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { SUN, sunDir, DIM } from './sky.js'
import { attribute, cameraPosition, cameraWorldMatrix, cameraProjectionMatrix, screenSize, cross, normalize, uniform, fract, positionGeometry, positionWorld, Fn, vec2, vec3, float, uv, length, dot, pow, sin, cos, max, min, texture, smoothstep, step, saturate, mix, varying } from 'three/tsl'
const N = 560, FAR = [3, 7, 13, 22, 36, 58, 90, 140]
/** is this spot in the sun, or behind a hill? 13 microseconds */
export const inSun = (x, y, z) => { if (R.WINTER) return 0; for (const t of FAR) if (R.height(x + SUN.x * t, z + SUN.z * t) > y + SUN.y * t) return 0; return 1 }
const quad = n => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; return g }
const clamp01 = v => Math.max(0, Math.min(1, v))
/** air lit from behind glows: c = how straight you look at the sun */
const glow = look => pow(saturate(dot(look, sunDir)), 5)

let dice = Math.random
export class Fx {
  constructor(scene, T, camera) {
    this.camera = camera; this.old = new THREE.Vector3(); this.live = []; this.pool = Array.from({ length: N }, () => ({})); const g = this.g = quad(0), at = k => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); g.setAttribute(k, a); return a }
    this.a = at('a'); this.b = at('b'); this.c = at('c'); const a = attribute('a', 'vec4'), b = attribute('b', 'vec4'), c = attribute('c', 'vec4'), eye = this.eye = uniform(new THREE.Vector3()), spark = b.y
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), who = this.who = uniform(new THREE.Vector3(0, -1e4, 0)), look = a.xyz.sub(cameraPosition), far = length(look), run = c.xyz.sub(eye).mul(1 / 240) /* the shutter of the picture draws the rest of the streak (post.js): at full length it was smeared sideways into a dotted card */.mul(spark), len = length(run), t = b.w.mul(6.283)
    m.positionNode = Fn(() => { const d = normalize(mix(cameraWorldMatrix.element(0).xyz.mul(cos(t)).add(cameraWorldMatrix.element(1).xyz.mul(sin(t))), run.div(len.max(1e-4)), spark)), w = normalize(cross(d, look)); return a.xyz.add(d.mul(positionGeometry.x.mul(a.w.add(len))).add(w.mul(positionGeometry.y.mul(a.w))).mul(step(.3, far))) })()   // nothing covers the whole lens
    const p = positionGeometry.xy.mul(2), n = texture(T.noise, uv().mul(.30).add(varying(vec2(b.w.mul(7.3), b.w.mul(13.7))))), crumbs = R.PLACE.snow || R.WINTER ? smoothstep(.36, .62, texture(T.noise, uv().mul(1.35).add(varying(vec2(b.w.mul(3.1), b.w.mul(5.9))))).g).mul(.75).add(.25) /* powder is grains and gaps: a smooth one was milk spilt on the tarmac */ : float(1), puff = crumbs.mul(smoothstep(1, .1, length(p).add(n.r.mul(.45).add(n.g.mul(.32)).add(n.b.mul(.23)).sub(.5).mul(1.45)))).mul(smoothstep(.98, .55, length(p))) /* nothing may reach the rim of the card: it was cut off there along a ruler */.mul(smoothstep(0, varying(a.w.mul(.42)), positionWorld.y.sub(varying(c.w))))
    const line = smoothstep(1, .2, p.y.abs()).mul(smoothstep(1, .5, p.x.abs())), k = varying(spark), life = varying(b.x), dust = varying((R.PLACE.snow || R.WINTER ? vec3(.31, .405, .56).mul(DIM) /* snow in the air has the blue of the sky, like the snow that lies */ : R.WET ? vec3(.33, .385, .45).mul(DIM) : R.PLACE.paint === 'race' ? vec3(.22, .215, .21) : R.PLACE.wide ? vec3(.115, .098, .078) : vec3(.27, .235, .20)).add(R.PLACE.wide ? vec3(.33, .25, .17).mul(b.z).mul(glow(look.div(far)).mul(1.6).add(.26)) : R.WET ? vec3(.16, .17, .175).mul(b.z) /* water, not dust */ : vec3(1.05, .62, .30).mul(b.z).mul(glow(look.div(far)).mul(2).add(.28))))
    m.colorNode = mix(dust, mix(vec3(5, 1.3, .22), vec3(10, 5.6, 2.1), life).mul(varying(step(0, b.z))).add(vec3(.60, .64, .68).mul(varying(step(b.z, -.5)))), k); const ray = positionWorld.sub(cameraPosition), deep = length(ray), to9 = who.sub(cameraPosition), on9 = dot(to9, ray.div(deep)), thin = smoothstep(-.7, .1, on9.sub(deep)).mul(smoothstep(1.3, .4, length(to9.sub(ray.mul(on9.div(deep)))))).mul(-.8).add(1) /* between the eye and the one who fell there is little of it: he was painted over, flat and with a hard outline */
    m.opacityNode = mix(puff.mul(thin).mul(varying(smoothstep(.35, .9, far))), line, k).mul(life); m.fog = false
    const s = this.s = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = 20; s.visible = false; scene.add(s); this.warm = 2
    // hot metal lights the tarmac under it
    const hm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), hot = this.hot = uniform(0); hm.colorNode = vec3(1, .42, .10).mul(pow(saturate(float(1).sub(length(uv().sub(.5)).mul(2))), 2.2)).mul(hot); hm.fog = false
    const h = this.h = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), hm); h.frustumCulled = false; h.renderOrder = 19; scene.add(h)
  }
  add(k, x, y, z, vx, vy, vz, life, s0, s1, o, lit, g, dry) { if (R.WET && !k && !dry) { life *= .5; s1 *= .7; o *= .5 } /* fine spray: thinner than dust, and it falls out of the air */ const p = this.live.length < N ? this.pool.pop() : this.live.shift(); this.live.push(Object.assign(p, { t: 0, k, x, y, z, vx, vy, vz, life, s0, s1, o, lit, g, r: dice() })) }
  /** nothing in the air any more */
  /** the same dust every time: a number for the moment it is made in, none for real chance */
  seed(n) { if (n === undefined) { dice = Math.random; return } let a = (n * 2654435761 + 1013904223) | 0; dice = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
  hush() { this.pool.push(...this.live.splice(0)); this.s.visible = false }
  /** a steady source, the same on every screen: rate in puffs a second. e keeps what is left over and whether it is in the sun */
  trail(e, x, y, z, vx, vz, rate, dt, s = 1, o = .3, life = 1, pull = .35) {
    e.n = (e.n || 0) + rate * 1.4 * dt; if ((e.t = (e.t || 0) - dt) <= 0) { e.t = .15; e.lit = inSun(x, y + .4, z) } const r = () => dice() - .5
    for (; e.n >= 1; e.n--) { const b = dice() * dt; this.add(0, x - vx * b + r() * .15, y + .04, z - vz * b + r() * .15, vx * pull * (.5 + dice()) + r() * 1.7, .10 + dice() * .5, vz * pull * (.5 + dice()) + r() * 1.7, (.6 + dice() * .9) * life, .22 * s, (.9 + dice() * 1.1) * s, o * .62, e.lit, y) }
  }
  /** water off a tyre: a low fan of drops, thrown back and up, that falls again within half a metre */
  drops(e, x, y, z, vx, vz, rate, dt, g, roll = 0) { e.w = (e.w || 0) + rate * dt; const l = Math.hypot(vx, vz) || 1, r = () => dice() - .5
    for (; e.w >= 1; e.w--) { const f = .15 + dice() * .55, q = r() * 1.5 + roll * 2.2, b = dice() * dt; this.add(1, x - vx * b, y + .02, z - vz * b, vx * f - vz / l * q, .5 + dice() ** 2 * (1 + l * .13), vz * f + vx / l * q, .18 + dice() * .34, .003 + dice() * .005, .002, R.PLACE.snow ? .18 : .6, -1, g) } }
  dust(x, y, z, n, v = 1, s = 1) { const at = R.project(x, z), o = Math.abs(at.lat) < at.f.half && at.f.path < .5 ? .055 : .26, lit = inSun(x, y + .4, z), r = () => dice() - .5; for (let i = 0; i < n; i++) this.add(0, x + r() * .3, y + .05, z + r() * .3, r() * 2.4 * v, .4 + dice() * v, r() * 2.4 * v, .5 + dice() * .9, .12 * s, (.7 + dice()) * s, o, lit, y) }
  /** snow thrown up: a soft cloud of powder and crumbs that fall again. n: how much, vx, vz: where the thing goes that throws it */
  powder(x, y, z, n, v = 1, vx = 0, vz = 0) { const r = () => dice() - .5, m = Math.floor(n) + (dice() < n % 1)
    for (let i = 0; i < m; i++) { this.add(0, x + r() * .4, y + .04, z + r() * .4, vx * .35 + r() * 2.2 * v, .5 + dice() * 1.3 * v, vz * .35 + r() * 2.2 * v, .6 + dice() * .9, .10, .45 + dice() * .7, .38, 0, y - .1, true); for (let j = 0; j < 3; j++) { const s = .004 + dice() ** 3 * .016; this.add(1, x + r() * .4, y + .05, z + r() * .4, vx * (.3 + dice() * .5) + r() * 2.6 * v, .8 + dice() * 2.4 * v, vz * (.3 + dice() * .5) + r() * 2.6 * v, .35 + dice() * .6, s, s, .5, -1, y) } } }
  /** something heavy comes down hard: a low ring of dust runs outward and a slow cloud stays behind. v: how hard, m/s, k: how much, vx, vz: where the thing is going */
  cloud(x, y, z, v, k, vx = 0, vz = 0) {
    const at = R.project(x, z), road = Math.abs(at.lat) < at.f.half && at.f.path < .5, h = Math.min(1, v / 6), up = clamp01(1.6 - (y - R.height(x, z)) / .5) /* a knock against a wall, high above the ground, raises none */, n = Math.round((10 + 30 * h) * k * up), o = road ? (R.PLACE.paint === 'race' ? .07 : R.TOWN || R.PLACE.snow || R.WET ? .05 : .10 + .09 * h) : .42 + .2 * h, lit = inSun(x, y + .4, z), r = () => dice() - .5
    for (let i = 0; i < n; i++) { const a = dice() * 6.283, low = i % 3, s = (low ? 1.6 + 3.4 * h : .5) * (.5 + dice()), c = .25 + dice() * .3; this.add(0, x + Math.cos(a) * .15, y + .05 + dice() * .1, z + Math.sin(a) * .15, Math.cos(a) * s + vx * c, low ? .25 + dice() * .7 : .8 + dice() * (1 + 2.2 * h), Math.sin(a) * s + vz * c, (low ? .8 : 1.3) + dice() * 1.3, .16, (low ? .9 : 1.3) + dice() * (.7 + 1.1 * h), o * (.6 + .6 * dice()), lit, y) }
  }
  /** metal on tarmac: a fan that keeps a part of the speed, bounces and cools */
  sparks(e, x, y, z, vx, vz, rate, dt, side = 0, g = y, back = .10) { /* back: metres behind the point. They are left behind, never thrown ahead */ e.k = (e.k || 0) + rate * dt; if (e.k >= 1) { this.h.position.set(x, g + .02, z); this.hot.value = (.5 + dice() * .5) * (inSun(x, g + .4, z) ? .15 : .8) } const l = Math.hypot(vx, vz) || 1, r = () => dice() - .5; for (; e.k >= 1; e.k--) { const f = .12 + dice() * .5, q = r() * 3 + side * (1 + dice() * 2), b = dice() * dt; if (!R.PLACE.wide) /* a gravel path strikes no sparks */ this.add(1, x - vx * b - vx / l * back, y + .02, z - vz * b - vz / l * back, vx * f - vz / l * q, .4 + dice() ** 2 * 3.4, vz * f + vx / l * q, .12 + dice() ** 2 * .6, .003 + dice() * .004, .002, 1, 1, g) } }
  /** show: false moves it on without a picture; ahead: seconds since the last step that it has flown on */
  step(dt, show = true, ahead = 0) {
    const L = this.live, A = this.a.array, B = this.b.array, C = this.c.array, cam = this.camera.position; if (dt > 0) { this.eye.value.subVectors(cam, this.old).divideScalar(dt); if (this.eye.value.lengthSq() > 3600) this.eye.value.set(0, 0, 0) } this.old.copy(cam)
    let j = 0; for (const p of L) { p.t += dt; if (p.t >= p.life) { this.pool.push(p); continue } const u = p.t / p.life, o = j * 4, d = Math.exp(-dt * (p.k ? .5 : 2.4)); p.vy -= (p.k ? 9.8 : R.WET ? 1.6 : R.PLACE.snow || R.WINTER ? 2.4 /* powder falls */ : -.12) * dt; p.vx *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.k && p.y < p.g) { p.y = p.g; p.vy *= -.45; p.vx *= .75; p.vz *= .75 }
      if (!show) { L[j++] = p; continue } const u9 = Math.min(1, u + ahead / p.life); A[o] = p.x + p.vx * ahead; A[o + 1] = p.y + p.vy * ahead; A[o + 2] = p.z + p.vz * ahead; A[o + 3] = p.s0 + (p.s1 - p.s0) * u9 ** .4; B[o] = (1 - u9) * p.o * (p.k ? 1 : Math.min(1, (p.t + ahead) * 30)); B[o + 1] = p.k; B[o + 2] = p.lit; B[o + 3] = p.r; C[o] = p.vx; C[o + 1] = p.vy; C[o + 2] = p.vz; C[o + 3] = p.g; L[j++] = p }
    L.length = j; if (!show) return; const w = this.warm-- > 0; this.g.instanceCount = Math.max(j, 1); this.s.visible = j > 0 || w; this.hot.value *= Math.exp(-dt * 16); this.h.visible = this.hot.value > .02 || w; if (j) this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true
  }
}

/** the line a tyre leaves behind: a dark streak on tarmac, a groove in sand. It follows the wheel and fades with the metres */
export class Track {
  constructor(scene, T, n = 160) {
    this.n = n; this.i = 0; this.s = 0; const g = this.g = new THREE.BufferGeometry(), at = (k, w) => { const a = new THREE.BufferAttribute(new Float32Array(n * 4 * w), w); g.setAttribute(k, a); return a }, I = []; for (let i = 0; i < n; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3)
    this.p = at('position', 3); this.d = at('mark', 4); g.setIndex(I); const d = attribute('mark', 'vec4'), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); this.now = uniform(0); this.upto = uniform(1e9)
    const grain = texture(T.noise, vec2(d.x.mul(.9), d.y.mul(.35))).r, edge = smoothstep(1, .55, d.x.abs()), old = saturate(float(1).sub(this.now.sub(d.y).div(n * .24)))
    const grit = R.PLACE.green ? texture(T.noise, vec2(d.x.mul(.21), d.y.mul(1.3))).g : null; m.colorNode = mix(vec3(.012, .012, .013), R.PLACE.green ? vec3(.052, .046, .039) /* grey gravel, not red sand */ : vec3(.10, .062, .032), d.w); m.opacityNode = (grit ? mix(edge, smoothstep(1, .1, d.x.abs()).mul(smoothstep(.40, .60, grit).mul(.75).add(.10)), d.w) /* stones roll back into it: broken, no painted line */ : edge).mul(d.z).mul(old).mul(step(d.y, this.upto)).mul(smoothstep(.15, .75, grain).mul(.6).add(.4)); m.fog = false
    const o = this.o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 18; scene.add(o)
    const bm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); bm.colorNode = vec3(.008, .008, .009); bm.opacityNode = pow(saturate(float(1).sub(length(uv().sub(.5)).mul(2))), 1.4).mul(.85); bm.fog = false; const h = this.h = new THREE.Mesh(new THREE.PlaneGeometry(.26, .52).rotateX(-Math.PI / 2), bm); h.renderOrder = 18; scene.add(h)   // where rubber meets road no light gets in
  }
  /** the dark patch under the tyre. up: how high the wheel is off the ground */
  under(x, z, heading, up) { const h = this.h; if (h.visible = up < .3) { const k = 1 + up * 3; h.position.set(x, R.height(x, z) + .012, z); h.rotation.set(0, -heading, 0); h.scale.set(k, 1, k) } }
  clear() { this.a = null; this.d.array.fill(0); this.d.needsUpdate = true }
  /** the tyre stands at x, z and rolls towards sx, sz. w: half width, k: how dark, soft: 1 in sand */
  put(x, z, sx, sz, w, k, soft) {
    const b = { l: [x + sz * w, 0, z - sx * w], r: [x - sz * w, 0, z + sx * w], s: this.s, k, x, z }; b.l[1] = R.height(b.l[0], b.l[2]) + .008 + .03 * soft; b.r[1] = R.height(b.r[0], b.r[2]) + .008 + .03 * soft
    const a = this.a, h = a ? Math.hypot(x - a.x, z - a.z) : 9; if (h > 3) { b.k = b.run = 0; this.a = b; return } b.run = a.run + h; b.k = k * Math.min(1, b.run / 4); b.s = a.s + h; this.now.value = this.s = b.s   // a jump starts a new line
    const o = this.i * 4, P = this.p.array, D = this.d.array; [[a.l, -1, a], [a.r, 1, a], [b.l, -1, b], [b.r, 1, b]].forEach(([p, e, c], j) => { P.set(p, (o + j) * 3); D.set([e, c.s, c.k, soft], (o + j) * 4) }); this.p.needsUpdate = this.d.needsUpdate = true
    if (h > .24) { this.i = (this.i + 1) % this.n; this.a = b }
  }
}

const KIND = { glass: { col: [.60, .72, .68], gloss: .06, s: () => [1, .22 + Math.random() * .2, .5 + Math.random() * .5], b: .32 }, trim: { col: [.03, .03, .032], gloss: .45, s: () => [1, .12, .3 + Math.random() * .5], b: .25 }, stone: { col: [.32, .27, .20], gloss: .95, s: () => [1, .66, .84], b: .35 }, straw: { col: [.80, .58, .28], gloss: .9, s: () => [1, .05, .05], b: .05 }, snow: { col: [.66, .71, .78], gloss: .95, s: () => [1, .7 + Math.random() * .3, .8], b: .05 } }
/** broken glass, plastic, stones, straw: solid, lit, they tumble and come to rest */
export class Debris {
  constructor(scene, n = 260) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ on: 0 })); const g = new THREE.IcosahedronGeometry(1, 0), col = this.col = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('tint', col); const t = attribute('tint', 'vec4')
    const m = new THREE.MeshStandardNodeMaterial({ flatShading: true, metalness: 0 }); m.colorNode = t.xyz; m.roughnessNode = t.w
    const o = this.o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.receiveShadow = true; o.visible = true; this.warm = 2; this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.V = new THREE.Vector3(); this.W = new THREE.Vector3(); this.f = 0; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) o.setMatrixAt(i, z); scene.add(o)
  }
  /** v: mean velocity, spread: m/s added every way, r: [smallest, largest] half size in m */
  burst(kind, n, x, y, z, v, spread, r, box = [.1, .1, .1]) {
    const K = KIND[kind], q = () => Math.random() + Math.random() + Math.random() - 1.5
    for (; n > 0; n--) { const i = this.i = (this.i + 1) % this.n, p = this.p[i], s = r[0] + (r[1] - r[0]) * Math.random() ** 3; Object.assign(p, { on: 1, t: 0, x: x + (Math.random() - .5) * box[0], y: y + (Math.random() - .5) * box[1], z: z + (Math.random() - .5) * box[2], vx: v.x + q() * spread, vy: v.y + q() * spread + spread * .3, vz: v.z + q() * spread, w: 8 + Math.random() * 26, b: K.b, s: K.s().map(k => k * s), h: s * .4, light: kind === 'straw' ? 3 : 0, g: undefined }); (p.ax ||= new THREE.Vector3()).randomDirection(); (p.q ||= new THREE.Quaternion()).random(); this.col.setXYZW(i, ...K.col.map(c => c * (.8 + Math.random() * .4)), K.gloss) }
    this.col.needsUpdate = true; this.o.visible = true
  }
  clear() { for (const p of this.p) p.on = 0; this.o.visible = false }
  step(dt) {
    if (!this.o.visible) return; let any = false; this.f++
    this.p.forEach((p, i) => {
      if (!p.on) return; any = true; if (p.on === 2) return; p.t += dt; const d = Math.exp(-dt * (.15 + p.light)); p.vx *= d; p.vz *= d; p.vy = p.vy * d - (p.light ? 2.5 : 9.81) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      if (p.g === undefined || (i + this.f) % 8 === 0) p.g = R.height(p.x, p.z); if (p.y < p.g + p.h) { p.y = p.g + p.h; p.vy = Math.abs(p.vy) * p.b; p.vx *= .72; p.vz *= .72; p.w *= .6; if (p.vx * p.vx + p.vz * p.vz + p.vy * p.vy < .06) p.on = 2 }
      p.q.premultiply(this.Q.setFromAxisAngle(p.ax, p.w * dt)); this.o.setMatrixAt(i, this.M.compose(this.V.set(p.x, p.y, p.z), p.q, this.W.set(...p.s)))
    }); if (any) this.o.instanceMatrix.needsUpdate = true; else this.o.visible = this.warm-- > 0
  }
}

/** Seeds and insects hanging in the air, bright against the sun. They stand still in the world; the camera's speed draws them out a little. Only towards the sun do you notice them */
export class Rush {
  constructor(scene, n = 130) {
    const g = quad(n), sd = new Float32Array(n * 4); for (let i = 0; i < sd.length; i++) sd[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(sd, 4))
    const S = attribute('seed', 'vec4'), vel = this.vel = uniform(new THREE.Vector3()), mid = this.mid = uniform(new THREE.Vector3()), amt = this.amt = uniform(0), lit = this.lit = uniform(1), box = vec3(9, 3.2, 9)
    const at = mid.add(fract(S.xyz.sub(mid.div(box))).sub(.5).mul(box)), look = at.sub(cameraPosition), far = length(look), len = length(vel).max(1e-4), size = mix(float(.002), float(.006), S.w.pow(3)), px = far.mul(2.6).div(cameraProjectionMatrix.element(1).element(1).mul(screenSize.y)), thick = max(size, px).add(saturate(float(1).sub(far.div(4))).mul(.010))   // never thinner than a pixel; near the lens it is out of focus
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
    m.positionNode = Fn(() => { const d = vel.div(len), w = normalize(cross(d, look).add(vec3(1e-5, 0, 0))); return at.add(d.mul(positionGeometry.x.mul(len.add(thick)))).add(w.mul(positionGeometry.y.mul(thick))) })()
    const p = positionGeometry.xy.mul(2), soft = smoothstep(1, .2, p.y.abs()).mul(smoothstep(1, .35, p.x.abs())), g0 = glow(look.div(far))
    m.colorNode = varying(vec3(.17, .18, .19).add(vec3(1.4, .95, .54).mul(lit).mul(g0.mul(1.3).add(.10)))); m.opacityNode = soft.mul(varying(amt.mul(min(size.mul(1.6).div(thick).add(.12), 1)).mul(lit.mul(.75).add(.25)).mul(smoothstep(.55, 1.3, far)).mul(smoothstep(4.4, 3, far)).mul(g0.mul(1.1).add(.10).min(1)))); m.fog = false
    const o = this.o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 21; o.visible = false; scene.add(o); this.t = 0; this.to = 1; this.warm = 2
  }
/** v: speed, 0 = off */
  step(cam, r, v, dt = 1 / 60) { if (!SPEED_DUST) return; this.o.visible = v > 5 || this.warm-- > 0; if (v <= 5) return; const c = cam.position; if ((this.t -= dt) <= 0) { this.t = .2; this.to = inSun(c.x, c.y, c.z) } this.lit.value += (this.to - this.lit.value) * (1 - Math.exp(-dt * 5)); this.amt.value = Math.min(1, (v - 5) / 14) * .42 * SPEED_DUST; this.vel.value.set(Math.sin(r.heading), 0, -Math.cos(r.heading)).multiplyScalar(v / 800); this.mid.value.copy(c).addScaledVector(this.vel.value.clone().normalize(), 3.4); this.mid.value.y += .35 }
}
