// Ragdoll with muscles, position based (substeps, no matrices). Follows the scheme of Mueller et al., "Detailed Rigid Body Simulation with Extended Position Based Dynamics".
import * as THREE from 'three/webgpu'
import { PARTS, LEN } from './rider.js'
import * as R from './road.js'
import { clamp, lerp, smooth } from './util.js'
import { NUDGE } from './settings.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a1 = V(), a2 = V(), a3 = V(), a4 = V(), c1 = V(), c2 = V(), wb = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion()
const pool = Array.from({ length: 2048 }, () => V()); let used = 0; const tv = (x = 0, y = 0, z = 0) => pool[used++ & 2047].set(x, y, z)   // vectors that live for one substep: no garbage in a crash

// The ground near the crash, kept in tiles of 25 cm. A tile is worked out once, when something first comes near it; it wraps every 16 m, so nothing is ever freed.
const CELL = .25, G = 64, GX = new Int32Array(G * G).fill(1e9), GZ = new Int32Array(G * G), GD = new Float64Array(G * G * 9)   // height, side, along, road direction x z, road height, bank, slope x z
function tile(i, j, hint) {
  const k = (i & G - 1) * G + (j & G - 1), o = k * 9
  if (GX[k] !== i || GZ[k] !== j) { const x = i * CELL, z = j * CELL, p = R.project(x, z, hint), f = p.f; GX[k] = i; GZ[k] = j; GD[o] = R.height(x, z, p); GD[o + 1] = p.lat; GD[o + 2] = p.s; GD[o + 3] = f.tx; GD[o + 4] = f.tz; GD[o + 5] = f.y; GD[o + 6] = f.bank; GD[o + 7] = NaN }
  return o
}
const O = new Int32Array(6), F = new Float64Array(4)   // the four tiles round a point and which they are; how much each counts
function corners(x, z, hint) {
  const u = x / CELL, v = z / CELL, i = Math.floor(u) | 0, j = Math.floor(v) | 0, a = u - i, b = v - j; O[0] = tile(i, j, hint); O[1] = tile(i + 1, j, hint); O[2] = tile(i, j + 1, hint); O[3] = tile(i + 1, j + 1, hint); O[4] = i; O[5] = j
  F[0] = (1 - a) * (1 - b); F[1] = a * (1 - b); F[2] = (1 - a) * b; F[3] = a * b; return O[(a > .5 ? 1 : 0) + (b > .5 ? 2 : 0)]   // the nearest
}
const mixed = n => GD[O[0] + n] * F[0] + GD[O[1] + n] * F[1] + GD[O[2] + n] * F[2] + GD[O[3] + n] * F[3]
function slope(hint, o) { // the way the ground faces at the last corners(); worked out per tile the first time something is close
  for (let n = 0; n < 4; n++) { const k = O[n]; if (GD[k + 7] !== GD[k + 7]) { const i = O[4] + (n & 1), j = O[5] + (n >> 1); GD[k + 7] = (GD[tile(i + 1, j, hint)] - GD[tile(i - 1, j, hint)]) / (2 * CELL); GD[k + 8] = (GD[tile(i, j + 1, hint)] - GD[tile(i, j - 1, hint)]) / (2 * CELL) } }
  const x = mixed(7), z = mixed(8), l = 1 / Math.sqrt(x * x + 1 + z * z); return o.set(-x * l, l, -z * l)
}

class Body {
  constructor(m, I, com) { this.m = m; this.im = 1 / m; this.ii = V(1 / I[0], 1 / I[1], 1 / I[2]); this.com = com; this.p = V(); this.q = new THREE.Quaternion(); this.v = V(); this.w = V(); this.pp = V(); this.pq = new THREE.Quaternion(); this.c = []; this.contact = 0 }
  /** how easily the body gives way to a push along n at a point, or to a turn about n; r: the turn that a push of 1 makes */
  give(n, at, r) {
    let x = n.x, y = n.y, z = n.z; if (at) { const p = this.p, rx = at.x - p.x, ry = at.y - p.y, rz = at.z - p.z; x = ry * n.z - rz * n.y; y = rz * n.x - rx * n.z; z = rx * n.y - ry * n.x }
    const q = this.q, a = q.x, b = q.y, c = q.z, w = q.w, I = this.ii
    let tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); const lx = (x + w * tx + ty * c - tz * b) * I.x, ly = (y + w * ty + tz * a - tx * c) * I.y, lz = (z + w * tz + tx * b - ty * a) * I.z   // into the body, over the inertia
    tx = 2 * (b * lz - c * ly); ty = 2 * (c * lx - a * lz); tz = 2 * (a * ly - b * lx); r.x = lx + w * tx + b * tz - c * ty; r.y = ly + w * ty + c * tx - a * tz; r.z = lz + w * tz + a * ty - b * tx                                     // and back out
    return x * r.x + y * r.y + z * r.z + (at ? this.im : 0)
  }
  move(n, r, k, at, vel) { if (at) (vel ? this.v : this.p).addScaledVector(n, k * this.im); if (vel) this.w.addScaledVector(r, k); else this.turn(r, k) }
  turn(w, h) { const l = w.length() * Math.abs(h); if (l > .5) h *= .5 / l; const { x, y, z, w: s } = this.q, k = h * .5, a = x + k * (w.x * s + w.y * z - w.z * y), b = y + k * (w.y * s + w.z * x - w.x * z), c = z + k * (w.z * s + w.x * y - w.y * x), d = s - k * (w.x * x + w.y * y + w.z * z), g = 1 / Math.sqrt(a * a + b * b + c * c + d * d); this.q.set(a * g, b * g, c * g, d * g) }
  at(l, o) { return o.copy(l).applyQuaternion(this.q).add(this.p) }
}
const r0 = V(), r1 = V()
function pair(b0, b1, c, comp, h, p0, p1, vel) { // moves b0 along +c and b1 along -c
  const l = c.length(); if (l < 1e-9) return 0; c1.copy(c).multiplyScalar(1 / l); const w = (b0 ? b0.give(c1, p0, r0) : 0) + (b1 ? b1.give(c1, p1, r1) : 0); if (w === 0) return 0
  const k = l / (w + (vel ? 0 : comp / (h * h))); if (b0) b0.move(c1, r0, k, p0, vel); if (b1) b1.move(c1, r1, -k, p1, vel); return k
}
function limit(b0, b1, n, a, b, lo, hi, comp, h) { // keep the angle a->b about n inside lo..hi
  a3.crossVectors(a, b); let f = Math.asin(clamp(a3.dot(n), -1, 1)); if (a.dot(b) < 0) f = Math.PI - f; if (f > Math.PI) f -= 2 * Math.PI; if (f < -Math.PI) f += 2 * Math.PI
  if (f >= lo && f <= hi) return; q1.setFromAxisAngle(n, clamp(f, lo, hi)); a4.copy(a).applyQuaternion(q1); a3.crossVectors(a4, b); pair(b0, b1, a3, comp, h)
}

// joint limits and muscle strength (N m/rad at full effort)
const J = { chest: [.55, 420], head: [.75, 90], uarmR: [1.9, 85], uarmL: [1.9, 85], thighR: [1.35, 260], thighL: [1.35, 260], farmR: ['e', 60], farmL: ['e', 60], shinR: ['k', 170], shinL: ['k', 170], footR: [.55, 60], footL: [.55, 60] }
const sa = Math.sin(40 * Math.PI / 180), ca = Math.cos(40 * Math.PI / 180), rel = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), eu = new THREE.Euler(0, 0, 0, 'YXZ'), qt = new THREE.Quaternion(), turned = (x, y, z) => qt.setFromEuler(eu.set(x, y, z))
const TW = { chest: .6, head: 1.15, uarmR: 2, uarmL: 2, thighR: .6, thighL: .6, footR: .35, footL: .35 }
// parts that must not pass through each other: chest 1, head 2, right arm 3 4, left arm 5 6, right leg 7 8 9, left leg 10 11 12
const TOUCH = [[4, 1], [6, 1], [4, 0], [6, 0], [4, 2], [6, 2], [4, 6], [3, 6], [5, 4], [4, 7], [4, 10], [6, 7], [6, 10], [7, 10], [8, 11], [8, 10], [11, 7], [9, 11], [12, 8], [9, 12], [8, 1], [11, 1], [8, 4], [11, 6]]
// Every pose in POSES must stay inside TW: a muscle that wants more than its joint allows shakes the whole body
const SPLIT = .30                                                                 // how far a leg opens to the side, rad
const e1 = V(), e2 = V(), er = V(), g1 = V(), g2 = V()
/** nearest points of two segments (a, a+d), written to o0 and o1 */
function nearest(a, da, b, db, o0, o1) {
  er.subVectors(a, b); const A = da.dot(da), E = db.dot(db), F = db.dot(er), C = da.dot(er), B = da.dot(db), D = A * E - B * B; let s = D > 1e-9 ? clamp((B * F - C * E) / D) : 0, t = (B * s + F) / E
  if (t < 0) { t = 0; s = clamp(-C / A) } else if (t > 1) { t = 1; s = clamp((B - C) / A) } o0.copy(a).addScaledVector(da, s); o1.copy(b).addScaledVector(db, t)
}
// target joint angles. +x on an arm raises it forward; on a thigh -x would swing it back. Right and left are never the same: a mirrored pose reads as a doll
const both = (c, hd, uR, uL, eR, eL, tR, tL, kR, kL, ft) => ({ chest: rel(...c), head: rel(...hd), uarmR: rel(...uR), uarmL: rel(...uL), farmR: eR, farmL: eL, thighR: rel(...tR), thighL: rel(...tL), shinR: kR, shinL: kL, footR: rel(ft, 0, 0), footL: rel(ft * .6, 0, 0) })
const POSES = {
  reach: both([.08, 0, 0], [.42, 0, 0], [1.7, 0, .3], [1.7, 0, -.3], .40, .50, [.55, 0, .14], [.15, 0, -.14], -.75, -.45, 0),      // the arms are aimed in reflex()
  prone: both([.20, .08, 0], [.60, .15, 0], [2.05, 0, .55], [1.75, 0, -.70], 1.05, 1.35, [.02, 0, .20], [.16, 0, -.14], -.22, -.42, -.55), // flat on the chest, arms ahead of the helmet, boots trailing
  supine: both([-.26, -.08, 0], [-.55, 0, 0], [.55, 0, .30], [.85, 0, -.20], 1.45, 1.75, [.28, 0, .20], [.55, 0, -.16], -.40, -.85, -.1),   // on back and hip, chin on the chest, feet first
  side: both([-.16, .12, 0], [-.10, .2, .1], [.95, 0, .15], [.70, 0, -.25], 1.25, .95, [.60, 0, .12], [.25, 0, -.12], -.95, -.50, 0),
  ball: both([-.40, 0, 0], [-.55, 0, 0], [.85, .2, -.35], [.75, -.2, .40], 1.95, 2.10, [.75, 0, .08], [.55, 0, -.08], -1.15, -.85, 0),     // tumbling: limbs in
  hug: both([.10, 0, 0], [.45, 0, 0], [-.11, .67, -.76], [-.11, -.67, .76], .85, .85, [.50, 0, -.10], [.42, 0, .10], -.80, -.70, -.3),       // a road post between the legs: both hands there, knees together
  cradle: both([-.30, 0, 0], [-.60, 0, 0], [2.44, -.87, -.53], [2.44, .87, .53], 2.04, 2.04, [.70, 0, .04], [.55, 0, -.04], -.95, -.75, -.2),   // falling on his back: hands behind the head, chin down, legs in
  limp: both([-.05, 0, 0], [-.05, .1, .1], [.30, 0, .25], [.20, 0, -.35], .55, .35, [.20, 0, .12], [.08, 0, -.10], -.35, -.20, -.3)
}
const RATE = { chest: 7, head: 9, uarmR: 13, uarmL: 13, farmR: 15, farmL: 15, thighR: 9, thighL: 9, shinR: 10, shinL: 10, footR: 8, footL: 8 }  // 1/s, how fast each muscle follows
const SLIDE = { chest: .50, pelvis: .55, head: .32, uarmR: .50, uarmL: .50, farmR: .40, farmL: .40, thighR: .56, thighL: .56, shinR: .38, shinL: .38, footR: .60, footL: .60 }   // shells and guards slide, cloth and soles drag

const LEG = /thigh|shin|foot/, SHELL = { x: .078, z: .19 }, TYRE = .055      // half width of the wheel's shell and how far it reaches fore and aft; half the tyre
const LET = .55                                                      // s until the joints of a fall have closed to what they allow
const SINK = .15, GRAB = 75                                          // how deep the glass gives way, how hard it holds
// a car that brings no outline of its own: [z, y] from nose to tail as part of half length and height. Hood, windscreen, roof, rear window
const BOX = [[-1, .50], [-.45, .655], [-.15, 1], [.45, .97], [.72, .70], [1, .66]], shape = q => q.K?.top ? q.K : q.form ||= { top: BOX.map(([z, y]) => [z * q.hl, y * q.hh]), glass: [1, 3], belt: q.hh * .66, cab: [q.hw * .92, q.hw * .72] }

const HIT = new Set(['car', 'rider', 'tree', 'rock', 'bank', 'post', 'rail'])            // he runs into something before he is down
const TRUNK = /chest|pelvis|head|uarm|thigh/

export class Ragdoll {
  /** box: something hard on his back (courier.js, BAGBOX). It moves with the chest: he falls on it and lies on it */
  constructor(spec, box) {
    this.spec = spec
    this.b = PARTS.map(p => {
      const limb = /arm|shin|thigh|foot/.test(p.n), m = p.m * (limb ? 1.3 : 1), d = V(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]), L = d.length() + p.r, com = V(p.a[0] + p.b[0], p.a[1] + p.b[1], p.a[2] + p.b[2]).multiplyScalar(.5), across = p.m * (L * L / 12 + p.r * p.r / 4) * (limb ? 2.4 : 1.5),      // arms and legs are heavier and slower to turn than the scale says: light ones flutter
         along = p.m * p.r * p.r * .9, u = d.clone().normalize()
      const I = [u.x, u.y, u.z].map(c => lerp(across, along, c * c)), b = new Body(m, I, com); b.name = p.n; b.mu = SLIDE[p.n]; b.r = p.r; b.s0 = V(...p.a).sub(com); b.sd = d.clone(); b.half = d.length() / 2 + p.r; b.e0 = V(); b.ed = V()
      const add = (x, y, z, r) => b.c.push({ o: V(x, y, z).sub(com), r })
      if (p.n === 'chest') { add(.17, 1.41, .012, .072); add(-.17, 1.41, .012, .072); add(0, 1.34, .05, .12); add(0, 1.10, -.06, .11); add(0, 1.30, -.04, .11); add(.07, 1.15, 0, .11); add(-.07, 1.15, 0, .11)
        if (box) { const [x, y, z] = box.at, [w, h, d] = box.half, r = .035; for (const i of [-1, 1]) for (const j of [-1, 1]) { add(x + i * (w - r), p.a[1] + y + j * (h - r), p.a[2] + z + d - r, r); add(x + i * (w - r), p.a[1] + y + j * (h - r), p.a[2] + z, r) } add(x, p.a[1] + y, p.a[2] + z + d - .13, .13) } }
      else if (p.n === 'pelvis') { add(.075, .97, .005, .115); add(-.075, .97, .005, .115) }
      else if (p.n === 'head') { add(0, 1.71, .01, .132); add(0, 1.63, -.085, .08) }
      else if (/foot/.test(p.n)) { add(p.a[0], .05, .03, .045); add(p.b[0], .035, -.14, .034) }
      else { add(...p.a, p.r); add(...p.b, p.r * .85); add((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2, p.r) }
      return b
    })
    this.joints = PARTS.map((p, i) => p.p < 0 ? null : { i, p: p.p, n: p.n, a0: V(...p.a).sub(this.b[p.p].com), a1: V(...p.a).sub(this.b[i].com), lim: J[p.n][0], k: J[p.n][1], axis: /farm/.test(p.n) ? V(ca, p.n.endsWith('R') ? sa : -sa, 0) : V(1, 0, 0), dir: V(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]).normalize() }).filter(Boolean)
    for (const j of this.joints) { j.hinge = typeof j.lim === 'string'; j.elbow = j.lim === 'e'; j.rest = /thigh/.test(j.n) ? V(0, -.80, -.60) : /uarm/.test(j.n) ? V(j.dir.x * .8, -.35, -.75).normalize() : j.dir; j.tq = new THREE.Quaternion(); j.off = new THREE.Quaternion(); j.off0 = new THREE.Quaternion(); j.axis1 = j.axis.clone(); j.dir1 = j.dir.clone(); j.wide0 = j.open0 = j.wring0 = 0; if (!j.hinge) j.cos = Math.cos(j.lim); j.tw = TW[j.n]; j.leg = /thigh/.test(j.n) ? (j.n.endsWith('R') ? 1 : -1) : 0 }
    { const end = i => this.b[i].s0.clone().add(this.b[i].sd), on = (i, x, y, z) => [1, -1].map(s => V(x * s, y, z).sub(this.b[i].com)); this.grip = { knee: end(7).setX(0), hand: end(4).setX(0), helmet: on(1, .15, 1.66, -.02), lap: on(0, .05, .93, -.17) } }
    // the wheel: a heavy disc with a boxy body
    const r = spec.tire.radius, H = spec.size.height, w = new Body(spec.mass, [spec.mass * .055, spec.mass * .045, spec.mass * .035], V(0, r + .10, 0)); w.wheel = true
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; w.c.push({ o: V(0, r + Math.sin(a) * (r - .035), Math.cos(a) * (r - .035)).sub(w.com), r: .035, tyre: true }) }
    this.feet = []; for (const x of [1, -1]) { const c = { o: V(x * .19, spec.pedal.height, 0).sub(w.com), r: .03, foot: this.feet.length }; w.c.push(c); this.feet.push({ x, c, a: 0, v: 0, low: c.o.y }) } for (const x of [-1, 1]) { for (const z of [-1, 1]) w.c.push({ o: V(x * .07, H - .10, z * .16).sub(w.com), r: .03 }) } w.c.push({ o: V(0, H - .02, -.22).sub(w.com), r: .02 })
    this.wheel = w; this.all = [...this.b, w]; this.list = []
    // tyre, rim and rotor turn on their own inside the body: spin in rad/s (+ rolls forward), roll in metres for the drawing
    this.hub = V(0, r, 0).sub(w.com); this.It = spec.mass * .30 * r * r; this.free = spec.freeSpinMph * .447 / r; this.spin = this.roll = this.scrub = 0; this.motor = false; this.down = 0
  }
  /** start from the riding pose; dt is the time between the two poses. seed: the same one gives the same fall */
  start(poser, ride, crash, seed = Math.random() * 2 ** 31 | 0) {
    this.seed = seed; this.ticks = 0; const dice = this.dice = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32 }
    GX.fill(1e9)      // the ground is asked for again: the same spot can lie on a bridge or under it
    const { p, q } = poser.pose, pr = poser.prev, dt = Math.max(poser.dt, 1e-3), base = V(Math.sin(ride.heading) * ride.v, ride.vy, -Math.cos(ride.heading) * ride.v), fw = V(Math.sin(ride.heading), 0, -Math.cos(ride.heading)), rt = V(Math.cos(ride.heading), 0, Math.sin(ride.heading))
    this.b.forEach((b, i) => { const off = V().copy(b.com).sub(V(...PARTS[i].a)); b.q.copy(q[i]); b.p.copy(off).applyQuaternion(b.q).add(p[i]); const old = off.applyQuaternion(pr.q[i]).add(pr.p[i]); b.v.copy(b.p).sub(old).multiplyScalar(1 / dt).clampLength(0, ride.v + 6); if (b.v.distanceTo(base) > 5) b.v.copy(base); b.w.set(0, 0, 0) })
    const w = this.wheel; w.q.copy(ride.wheelQ); w.p.copy(w.com).applyQuaternion(w.q).add(V(ride.x, ride.y, ride.z)); w.v.copy(base); w.w.set(0, 0, 0); this.spin = ride.v / ride.spec.tire.radius; this.roll = ride.spin; this.motor = crash.why !== 'cutout'; this.down = 0   // a cutout means no more power, else the board keeps trying to stand the wheel up
    const all = f => this.b.forEach(f), y0 = ride.y, side = Math.sign(ride.roll) || (dice() < .5 ? -1 : 1), wild = clamp((crash.cv ? V().subVectors(base, crash.cv).length() : ride.v) / NUDGE.full, .3, 1)      // a slow fall is a small one
    this.clack = 0; for (const f of this.feet) { f.a = f.v = f.stop = 0; this.hinge(f) } (this.wv ||= V()).copy(w.v)
    this.kind = crash.why; this.t = 0; this.lay = this.roll0 = undefined; this.struck = HIT.has(crash.why) ? 0 : undefined; this.guard = this.cup = 0; this.sling = null; this.effort = 1; this.settle = this.lain = 0; this.still = this.calm = 0; this.hits = []; this.glass = []; this.dents = []; this.prey = null; this.slide = 0; this.stun = 0; this.gr = 0; this.hi = 1; this.v0 = ride.v; this.ph = dice() * 9; this.T = {}; for (const j of this.joints) { q1.copy(this.b[j.p].q).conjugate().multiply(this.b[j.i].q); this.T[j.n] = j.hinge ? 2 * Math.atan2(q1.x * j.axis.x + q1.y * j.axis.y, q1.w) : q1.clone(); this.over(j, q1) }   // the first tenth of a second he is still riding
    for (const b of this.all) b.railSide = ride.beside || -1
    const spinBody = (axis, rate, about) => all(b => { b.w.addScaledVector(axis, rate); b.v.add(V().crossVectors(axis, V().subVectors(b.p, about)).multiplyScalar(rate)) }), foot = V(ride.x, ride.y + .2, ride.z)
    switch (crash.why) {
      case 'cutout': case 'landing': spinBody(rt, -2.6 - ride.v * .05, foot); w.v.multiplyScalar(.97).y += 1.2 + ride.v * .07; w.w.addScaledVector(rt, -6 - ride.v * .5).addScaledVector(fw, side * 1.5); break                                       // face first, over the front
      case 'wobble': spinBody(fw, side * 2.2, foot); spinBody(V(0, 1, 0), -side * 3.2, this.b[0].p); all(b => { b.v.addScaledVector(rt, side * 1.9); b.v.y += .9 }); w.v.multiplyScalar(.9).addScaledVector(rt, -side * 2.4); w.w.set(0, side * 11, 0).addScaledVector(fw, side * -5); break
      case 'scrape': case 'washout': case 'sand': spinBody(fw, side * 1.9, foot); w.v.addScaledVector(rt, -side * 2.0); w.w.addScaledVector(fw, -side * 3.5).y += side * 4; break                                                         // low side
      case 'rail': all(b => { if (b.p.y - y0 < .9) b.v.multiplyScalar(.45) }); spinBody(rt, -1.5, foot); spinBody(fw, crash.side * Math.min(2.6, .6 + crash.into * .35), foot); w.v.multiplyScalar(.35).addScaledVector(rt, -crash.side * 2.2).y += .8; w.w.addScaledVector(rt, -4).addScaledVector(fw, crash.side * 3); break  // over the rail
      case 'tree': case 'rock': case 'bank': all(b => b.v.multiplyScalar(crash.why === 'tree' ? .85 : 1)); spinBody(rt, -1.8 * wild, foot); w.v.multiplyScalar(-.15); w.w.addScaledVector(rt, 4 * wild).addScaledVector(fw, 3 * wild); break
      case 'rider': { const d = crash.dv, l = Math.hypot(d.x, d.z), push = V(d.x, 0, d.z); all(b => b.v.addScaledVector(push, .55)); w.v.addScaledVector(push, 1.5).y += .5 + l * .12; if (l > .01) { const top = V(-d.z, 0, d.x).multiplyScalar(1 / l) /* the wheel is knocked away from under him, so he tips against the push */; spinBody(top, clamp(l * .42, .7, 2.6), foot); w.w.addScaledVector(top, -l * 1.6) } spinBody(V(0, 1, 0), (dice() - .5) * 2.4, this.b[0].p); w.w.y += (dice() - .5) * 8 } break      // another rider: both keep what the law of momentum leaves them
      case 'post': all(b => b.v.multiplyScalar(.86)); spinBody(rt, -1.3 - ride.v * .05, foot); w.v.multiplyScalar(.55).addScaledVector(rt, side * 1.6).y += 1 + ride.v * .06; w.w.addScaledVector(rt, -5 - ride.v * .3).addScaledVector(fw, side * 4); break
      case 'car': { const close = V().subVectors(base, crash.cv).length(), q = crash.c, o = q ? (ride.x - q.x) * rt.x + (ride.z - q.z) * rt.z : 0, f = R.frame(ride.s), sd = Math.abs(o) > .6 ? Math.sign(o) : -Math.sign(ride.lat * (f.tx * rt.z - f.tz * rt.x)) || side, off = Math.min(close * .7, Math.max(close * (.30 + dice() * .25), q ? (q.hw + .4 - sd * o) / .17 : 0)); w.v.copy(crash.cv).multiplyScalar(.9).addScaledVector(fw, 1).addScaledVector(rt, sd * off).y += 2.2 * wild + close * .07; w.w.set(dice() * 8 - 4, dice() * 8 - 4, 5).multiplyScalar(wild).addScaledVector(fw, sd * close * .25); this.sling = fw.clone().multiplyScalar(close * (.35 + dice() * .25)) }   // the wheel glances off, to the middle of the road unless he hit a corner, and once it is clear of the bumper it goes on alone
        if (crash.c) this.aim(crash.c, base); break
    }
    this.straddle(0, true); all(b => { b.w.x += dice() - .5; b.w.z += dice() - .5 }); w.w.x += (dice() - .5) * 2; w.w.y += (dice() - .5) * 2; w.w.z += (dice() - .5) * 2
  }
  /** a deep lean opens a hip or turns a knee further than the joints of a fall allow. They start where he is and close within LET seconds: shut at once they threw the legs apart. q: how the part is turned against the one it hangs on */
  over(j, q) {
    j.off.identity(); j.wide = j.open = j.wring = 0
    if (j.hinge) { let a = this.T[j.n]; if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; this.T[j.n] = a; j.off0.setFromAxisAngle(j.axis, -a).multiply(q); if (j.off0.w < 0) j.off0.set(-j.off0.x, -j.off0.y, -j.off0.z, -j.off0.w); return }
    a4.copy(j.dir).applyQuaternion(q); j.wide0 = Math.max(0, a3.copy(j.rest).normalize().angleTo(a4) - j.lim); if (j.leg) { const o = Math.asin(clamp(a4.x * j.leg, -1, 1)); j.open0 = Math.max(0, Math.abs(o) - SPLIT) }
    let tw = 2 * Math.atan2(q.x * j.dir.x + q.y * j.dir.y + q.z * j.dir.z, q.w); if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI; j.wring0 = Math.max(0, Math.abs(tw) - j.tw)
  }
  /** a head-on: the bumper sweeps the legs away and the upper body comes down on the glass. For the first quarter second head and chest are led to the middle of the screen, so it never sails over the roof */
  aim(q, base) {
    const s = Math.sin(q.h), k = Math.cos(q.h), close = -(base.x - q.vx) * s + (base.z - q.vz) * k, lz = -(this.b[0].p.x - q.x) * s + (this.b[0].p.z - q.z) * k; if (close < 6 || lz > -q.hl + .9) return
    this.prey = q
  }
  lead(dt) {
    const q = this.prey, K = shape(q), [az, ay] = K.top[K.glass[0]], [bz, by] = K.top[K.glass[0] + 1], s = Math.sin(q.h), k = Math.cos(q.h), H = this.b[2], C = this.b[1], hx = (H.p.x - q.x) * k + (H.p.z - q.z) * s, lz = -(H.p.x - q.x) * s + (H.p.z - q.z) * k, mz = lerp(az, bz, .5), my = lerp(ay, by, .5) + .10
    if (this.t > .35 || q.smash?.some(o => o.part === 'head' || o.part === 'chest')) { this.prey = null; return }
    const close = -(C.v.x - q.vx) * s + (C.v.z - q.vz) * k, go = Math.max(close, 12), tt = Math.max(.03, (mz - lz) / go), up = clamp((my - (H.p.y - q.y + lz * (q.g || 0))) / tt, -11, 3), e = Math.min(1, dt * 40), side = clamp(-Math.sign(hx) * Math.max(0, Math.abs(hx) - .42) / tt, -5, 5)
    for (const [b, w] of [[H, 1], [C, .7], [this.b[0], .25]]) { b.v.y += (up - b.v.y) * e * w; const f = Math.max(0, 12 - close) * e; b.v.x += (-s * f + k * side * e) * w; b.v.z += (k * f + s * side * e) * w }
  }
  /** cars: [{x,y,z,h,hw,hl,hh,vx,vz}] boxes near the crash; solids: trees and rocks */
  step(dt, cars, solids) {
    const n = clamp(Math.round(dt * 720), 1, 24), h = dt / n; this.t += dt; this.ticks++; this.hits.length = this.glass.length = this.dents.length = 0; for (const q of cars) if (q.smashT >= 0) q.smashT += dt
    if (this.rest(dt, cars)) return
    if (this.sling && this.t > .1) { this.wheel.v.addScaledVector(this.sling, Math.min(1, dt / .2)); if (this.t > .3) this.sling = null }
    const sp = this.b[0].v.length(); this.still = sp < .35 ? this.still + dt : 0; this.ease(dt, sp); this.reflex(dt, sp); const let9 = 1 - smooth(0, LET, this.t); for (const j of this.joints) { if (j.hinge) { j.off.identity().slerp(j.off0, let9); j.tq.setFromAxisAngle(j.axis, this.T[j.n]).multiply(j.off); q1.copy(j.off).conjugate(); j.axis1.copy(j.axis).applyQuaternion(q1); j.dir1.copy(j.dir).applyQuaternion(q1) } else { j.tq.copy(this.T[j.n]); j.wide = j.wide0 * let9; j.open = j.open0 * let9; j.wring = j.wring0 * let9; j.cos = Math.cos(Math.min(3.1, j.lim + j.wide)) } }
    for (const b of this.all) b.contact = Math.max(0, b.contact - dt * 6); if (this.prey) this.lead(dt)
    // only what can be reached in this step
    const at = this.b[0].p, wp = this.wheel.p, by = (q, far) => Math.min((q.x - at.x) ** 2 + (q.z - at.z) ** 2, (q.x - wp.x) ** 2 + (q.z - wp.z) ** 2) < far * far; cars = cars.filter(c => by(c, c.hl + 3)); for (const c of cars) { c.sin = Math.sin(c.h); c.cos = Math.cos(c.h); c.shape = shape(c); c.cv ||= V(); c.cv.set(c.vx, 0, c.vz) } solids = solids.filter(q => by(q, q.r + 2.5))
    this.scrub = Math.max(0, this.scrub - dt * 40); for (let s = 0; s < n; s++) this.sub(h, cars, solids)
    this.slide = this.b.reduce((m, b) => Math.max(m, b.contact > .5 ? b.v.length() : 0), 0); this.flap(dt)
  }
  /** where the outer edge of a pedal is now, for what it touches */
  hinge(f) { const a = f.a * 1.35; f.c.o.x = f.x * (.105 + .085 * Math.cos(a)); f.c.o.y = f.low + .085 * Math.sin(a) }
  /** the pedals swing on their hinges: a knock throws them up, the road pushes them shut, magnets hold them there. a: 0 down, 1 folded; clack: how hard one just hit its stop */
  flap(dt) {
    const w = this.wheel, q = q1.copy(w.q).conjugate(), pull = tv().subVectors(w.v, this.wv).multiplyScalar(-1 / Math.max(dt, 1e-3)).clampLength(0, 120); this.wv.copy(w.v); pull.y -= 9.81; pull.applyQuaternion(q); this.clack = 0; const knock = this.hits.find(k => k.b === w)
    for (const f of this.feet) {
      const a = f.a * 1.35; if (knock) f.v += Math.min(26, knock.v * (2.2 + this.dice() * 2.4)); if (f.push) { if (f.a < .97) f.v = Math.max(f.v, 7); f.push = false } const from = f.stop
      const shut = f.a > .93 && Math.abs(f.v) < 5; f.v += (f.x * -Math.sin(a) * pull.x + Math.cos(a) * pull.y) * (shut ? .1 : 1) / .11 * dt * .5; f.v *= Math.exp(-dt * (shut ? 30 : 2.5)); f.a += f.v / 1.35 * dt
      if (f.a > 1 || f.a < 0) { f.stop = +(f.a > 1); if (f.stop !== from) this.clack = Math.max(this.clack, Math.abs(f.v)); f.a = f.stop; f.v *= -.28 } this.hinge(f)
    }
  }
  /** nothing moves any more: no work until a car comes by */
  rest(dt, cars) {
    let q = Math.abs(this.spin) * .1; for (const b of this.all) q = Math.max(q, b.v.length(), b.w.length() * .15); this.calm = q < .06 ? this.calm + dt : 0
    if (!(this.calm > .5 && this.still > 1.5 && this.t > 3) || cars.some(c => Math.hypot(c.vx, c.vz) > .3 && this.all.some(b => (c.x - b.p.x) ** 2 + (c.z - b.p.z) ** 2 < 36))) return false
    this.slide = this.scrub = 0; return true
  }
  /** once he has come to a stop he lets go, for good: the muscles stop pulling, the joints get stiff and heavy, and what still moves dies away. settle: 0 fighting .. 1 lies there. Only a new knock wakes him */
  ease(dt, sp) {
    const down = this.lay !== undefined && this.gr > .3; if (sp > 3) this.settle = Math.max(0, this.settle - dt * 4); else if (down && sp < 1.4) this.settle = Math.min(1, this.settle + dt / .7)
    this.lain = this.settle === 1 ? this.lain + dt : 0
  }
  /** what the rider tries to do. It depends on how he lies and turns, not on a clock */
  reflex(dt, sp) {
    const c = this.b[1], front = tv(0, 0, -1).applyQuaternion(c.q), hi = (corners(c.p.x, c.p.z, c.s), c.p.y - mixed(0)), W = this.W ||= {}, turn = c.w.length()
    this.gr += ((c.contact > .4 || this.b[0].contact > .4 ? 1 : 0) - this.gr) * (1 - Math.exp(-9 * dt)); this.stun = Math.max(0, this.stun - dt / 1.6)
    const land = (c.v.y + Math.sqrt(Math.max(0, c.v.y * c.v.y + 19.6 * Math.max(0, hi - .2)))) / 9.81                                    // seconds until the chest is down
    const air = 1 - this.gr, ball = smooth(5.5, 11, turn), flat = this.gr * (1 - ball), pr = smooth(-.15, -.65, front.y), su = smooth(.15, .65, front.y), near = smooth(.75, .40, land)
    const face = front.y + clamp(tv().crossVectors(c.w, front).y * Math.min(land, .45), -1, 1), rear = smooth(.02, .35, face)          // how his chest will face when he lands: < 0 down, > 0 up
    W.reach = air * near * (1 - ball * .5) * (1 - rear); W.cradle = rear * smooth(2.2, 4.5, sp) * (air * smooth(1.2, .6, land) * 3 + this.gr * 2); W.side = flat * Math.max(0, 1 - pr - su) + air * (1 - near) * .35; W.prone = flat * pr; W.supine = flat * su; W.ball = this.gr * ball + air * ball * .4; const tense = Math.max(smooth(1.6, 4.5, sp), smooth(4, 7, turn)) /* as he comes to rest the arms sink to the ground: he lay there on his elbows with both hands at the helmet, like on a beach */; W.limp = this.stun * 1.5 + .001 + flat * (1 - tense) * 2.5; W.hug = this.kind === 'post' ? 4 * this.cup : 0
    // the arms, in this order: out to the ground; after a knock, between the legs; once he is down (and rolling), over the helmet
    const down = this.lay !== undefined, hurtBy = this.struck !== undefined; if (down && this.roll0 === undefined && (!hurtBy || (this.t - this.struck > .45 && (turn > 4.5 || this.t - this.lay > .7)) || this.t - this.struck > 3)) this.roll0 = this.t
    const rx = tv(1, 0, 0).applyQuaternion(c.q), tuck = down || hurtBy ? 0 : smooth(.42, .72, Math.abs(rx.y)) * smooth(1.05, .65, land) * air      // over to one side: the arms go round the head before he is down. Forward: the hands stay out in front until he has slid on them
    const quick = 1 - Math.exp(-14 * dt), ahead = this.roll0 !== undefined && pr > .5 && turn < 4.5 && this.t - this.lay < .45; const held = Math.max(this.roll0 !== undefined && !ahead ? tense : 0, tuck); this.guard += (held - this.guard) * (held < this.guard ? 1 - Math.exp(-4 * dt) : quick); this.cup += ((hurtBy && this.roll0 === undefined ? 1 : 0) - this.cup) * quick
    W.reach *= 1 - tuck
    const live = 1 - this.settle
    this.effort = lerp(.10, 1, smooth(.4, 4, sp)) * (1 - .92 * this.stun) * live * live
    if (this.t < .11) return
    this.ph += dt; const ph = this.ph, D = tv(), lo = q => q.copy(c.q).conjugate(), q = q2, sum = q3, go = tv(c.v.x, 0, c.v.z).multiplyScalar(1 / Math.max(1, Math.hypot(c.v.x, c.v.z)))
    for (const j of this.joints) {
      const n = j.n, R = n.endsWith('R') ? 1 : -1, k = 1 - Math.exp(-RATE[n] * (/arm/.test(n) ? 1 + tuck * .8 : 1) * dt), wob = Math.sin(ph * (n.length % 3 + 2.1) + j.i * 1.7) * .10 * live
      if (this.settle > .3) { q1.copy(this.b[j.p].q).conjugate().multiply(this.b[j.i].q); const s = Math.min(1, dt * 20 * this.settle); if (j.hinge) { let a = 2 * Math.atan2(q1.x * j.axis.x + q1.y * j.axis.y, q1.w); if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; this.T[n] += (a - this.T[n]) * s } else this.T[n].slerp(q1, s); if (this.settle > .8) continue }      // no wish left but to stay as he lies
      if (j.hinge) { let a = 0, m = 0; for (const p in W) { a += POSES[p][n] * W[p]; m += W[p] } a = a / m + wob * (j.elbow ? 1 : -1)
        if (air > .5 && near < 1 && !W.hug && W.cradle < .5) a = lerp(a, j.elbow ? .7 + .5 * Math.sin(ph * 9 + R) : -.8 - .55 * Math.sin(ph * 8 + R * 1.5), (1 - near) * .7 * (1 - this.stun))
        if (j.elbow) { a = lerp(a, POSES.hug[n], this.cup); a = lerp(a, POSES.cradle[n], this.guard) }
        this.T[n] += (a - this.T[n]) * k; continue }
      sum.set(0, 0, 0, 0); for (const p in W) { q.copy(POSES[p][n]); const w = W[p] * (q.w < 0 ? -1 : 1); sum.x += q.x * w; sum.y += q.y * w; sum.z += q.z * w; sum.w += q.w * w } sum.normalize()
      if (n.startsWith('uarm')) {
        if (W.reach > .05 && !W.hug) { D.set(go.x * .75, -.8, go.z * .75).addScaledVector(rx, R * .35); D.normalize().applyQuaternion(lo(q)); if (D.z > .1) D.z = .1; D.normalize(); q.setFromUnitVectors(j.dir, D); sum.slerp(q, Math.min(1, W.reach * 1.2) * (1 - this.stun)) }            // hands go where the ground is coming from
        if (air > .5 && near < 1 && !W.hug && W.cradle < .5) { q.copy(turned(1.0 + .75 * Math.sin(ph * 9 + R * .9), 0, R * (.8 + .35 * Math.cos(ph * 9 + R * .9)))); sum.slerp(q, (1 - near) * .8 * (1 - this.stun)) }                   // long in the air: he paddles
        if (this.cup > .01) sum.slerp(POSES.hug[n], this.cup); if (this.guard > .01) sum.slerp(POSES.cradle[n], this.guard)
      } else if (n.startsWith('thigh')) { if (air > .5 && near < 1 && !W.hug && W.cradle < .5) { q.copy(turned(.55 + .45 * Math.sin(ph * 8 + R * 1.5), 0, R * .15)); sum.slerp(q, (1 - near) * .7 * (1 - this.stun)) } }
      sum.multiply(turned(wob, wob * .5, 0)); this.T[n].slerp(sum, k)
    }
  }
  /** the motor and the spinning mass. Leaned forward it speeds up, leaned back it spins backwards; on its side the board gives up and the tyre runs out */
  drive(h) {
    const w = this.wheel, ax = tv(1, 0, 0).applyQuaternion(w.q), up = tv(0, 1, 0).applyQuaternion(w.q), side = Math.abs(ax.y)
    this.down = side > .8 ? this.down + h : 0; if (this.down > .30 || this.t > 2.6) this.motor = false
    if (this.motor) { const fw = tv().crossVectors(up, ax), e = Math.atan2(-fw.y, up.y), T = clamp(e * 150, -55, 55) * (1 - Math.min(1, Math.abs(this.spin) / this.free) ** 4); this.spin += T / this.It * h; w.w.addScaledVector(ax, T * .35 * w.ii.x * h) }   // the shell gets a part of the push back
    else this.spin -= this.spin * h * .22 + Math.sign(this.spin) * Math.min(Math.abs(this.spin), h * 1.6)
    const L = tv().copy(ax).multiplyScalar(-this.spin * this.It * .55); a2.crossVectors(w.w, L).negate(); q3.copy(w.q).conjugate(); a2.applyQuaternion(q3); a2.multiply(w.ii).applyQuaternion(w.q).multiplyScalar(h); w.w.add(a2).addScaledVector(ax, -a2.dot(ax)); this.roll += this.spin * this.spec.tire.radius * h   // a spinning wheel does not like to fall over
  }
  sub(h, cars, solids) {
    used = 0; this.drive(h); const ease = this.settle, drag = Math.exp(-h * (ease * 5 + Math.min(400, 25 * this.lain + 90 * this.lain ** 2))), push = lerp(.004, .0004, ease)
    for (const b of this.all) {
      b.pp.copy(b.p); b.pq.copy(b.q); b.v.y -= 9.81 * h; const l = b.v.length(); if (l > 3) b.v.multiplyScalar(1 - h * .0045 * l); if (l > 60) b.v.multiplyScalar(60 / l); b.w.multiplyScalar(1 - h * .5); if (b.w.length() > 34) b.w.setLength(34); if (ease && !b.wheel) { b.v.multiplyScalar(drag); b.w.multiplyScalar(drag) }
      b.p.addScaledVector(b.v, h); b.turn(b.w, h)
    }
    const ef = this.effort
    for (const j of this.joints) {
      const b0 = this.b[j.p], b1 = this.b[j.i]
      // muscle: pull toward the wanted relative rotation
      q1.copy(b0.q).multiply(j.tq); q3.copy(b1.q).conjugate(); q1.multiply(q3); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w)
      const s = Math.sqrt(q1.x * q1.x + q1.y * q1.y + q1.z * q1.z); if (s > 1e-5) { const ang = 2 * Math.atan2(s, q1.w); a4.set(q1.x, q1.y, q1.z).multiplyScalar(-ang / s); pair(b0, b1, a4, 1 / (j.k * ef + 2.5), h) }
      if (j.hinge) { const x0 = tv().copy(j.axis).applyQuaternion(b0.q); pair(b0, b1, a4.crossVectors(x0, tv().copy(j.axis1).applyQuaternion(b1.q)), 0, h)
        limit(b0, b1, x0.copy(j.axis).applyQuaternion(b0.q), tv().copy(j.dir).applyQuaternion(b0.q), tv().copy(j.dir1).applyQuaternion(b1.q), j.elbow ? .02 : -2.45, j.elbow ? 2.5 : -.02, 0, h) }
      else { const d0 = tv().copy(j.rest).applyQuaternion(b0.q), d1 = tv().copy(j.dir).applyQuaternion(b1.q); if (d0.dot(d1) < j.cos) { const x = tv().crossVectors(d0, d1); if (x.lengthSq() > 1e-8) limit(b0, b1, x.normalize(), d0, d1, -j.lim - j.wide, j.lim + j.wide, 0, h) }
        if (j.leg) { const x = tv(j.leg, 0, 0).applyQuaternion(b0.q), out = Math.asin(clamp(d1.dot(x), -1, 1)), over = out - clamp(out, -.30 - j.open, SPLIT + j.open); if (over) { const n = tv().crossVectors(x, d1); if (n.lengthSq() > 1e-6) pair(b0, b1, a4.copy(n.normalize()).multiplyScalar(-clamp(over * .3, -.04, .04)), 0, h) } }   // hips are no hinges: legs open sideways only so far
        q1.copy(b0.q).conjugate().multiply(b1.q); let tw = 2 * Math.atan2(q1.x * j.dir.x + q1.y * j.dir.y + q1.z * j.dir.z, q1.w); if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI; const sure = smooth(.12, .5, q1.w * q1.w + (q1.x * j.dir.x + q1.y * j.dir.y + q1.z * j.dir.z) ** 2), over = tw - clamp(tw, -j.tw - j.wring, j.tw + j.wring); if (over && sure) pair(b0, b1, a4.copy(j.dir).applyQuaternion(b1.q).multiplyScalar(clamp(over, -.2, .2) * .06 * sure), 0, h) }   // sleeves do not wring
      const p0 = b0.at(j.a0, tv()), p1 = b1.at(j.a1, tv()); pair(b0, b1, a4.subVectors(p1, p0), 0, h, p0, p1)
    }
    this.draw(h)
    // contacts
    // the body against itself, and against the wheel
    for (const b of this.b) { b.at(b.s0, b.e0); b.ed.copy(b.sd).applyQuaternion(b.q) }
    for (const [i, k] of TOUCH) { const b0 = this.b[i], b1 = this.b[k], m = b0.half + b1.half; if (b0.p.distanceToSquared(b1.p) > m * m) continue; nearest(b0.e0, b0.ed, b1.e0, b1.ed, e1, e2); g1.subVectors(e1, e2); const l = g1.length(), d = (b0.r + b1.r) * .88 - l; if (d > 0 && l > 1e-4) pair(b0, b1, g1.multiplyScalar(Math.min(d, push) / l), 0, h, g2.copy(e1), e2) }
    this.straddle(h)
    if (this.t > .15) { const w = this.wheel, hub = w.at(this.hub, tv()), inv = tv(), at = tv(), n = tv(), on = tv(), R0 = this.spec.tire.radius; q2.copy(w.q).conjugate()   // boots stay on this side of the tyre
      for (const b of this.b) if (!LEG.test(b.name) && b.p.distanceToSquared(hub) < (R0 + b.half) ** 2) for (const c of b.c) { b.at(c.o, at); inv.subVectors(at, hub).applyQuaternion(q2); const k = Math.min(1, (R0 - .05) / Math.max(Math.sqrt(inv.y * inv.y + inv.z * inv.z), 1e-4)), x = clamp(inv.x, -.06, .06), px = inv.x - x, py = inv.y - inv.y * k, pz = inv.z - inv.z * k, l = Math.sqrt(px * px + py * py + pz * pz), d = c.r + .05 - l; if (d > 0 && l > 1e-4) pair(b, w, n.set(px, py, pz).multiplyScalar(Math.min(d, push * 1.5 * smooth(.15, .55, this.t)) / l).applyQuaternion(w.q), 0, h, at, on.set(x, inv.y * k, inv.z * k).applyQuaternion(w.q).add(hub)) } }
    const list = this.list; list.length = 0
    for (const b of this.all) for (const c of b.c) {
      const w = b.at(c.o, wb), t = corners(w.x, w.z, b.s), s = b.s = GD[t + 2] | 0, gy = mixed(0), lat = mixed(1), hard = Math.abs(lat) < R.HALF + .1
      if (w.y - c.r < gy + .3) { const n = slope(s, tv()), d = (gy - w.y) * n.y + c.r; if (d > 0 && c.foot !== undefined) { const f = this.feet[c.foot], a = f.a * 1.35; if (tv(-f.x * Math.sin(a), Math.cos(a), 0).applyQuaternion(b.q).dot(n) > .2) f.push = true } if (d > 0) this.touch(list, b, w, n, d, c.r, hard ? (c.tyre ? .75 : b.mu || .52) : .8, h, null, c.tyre) }
      const RL = R.railLat(s, lat); if (Math.abs(Math.abs(lat) - RL) < .22 + c.r && R.railAt(s, lat)) { const tx = GD[t + 3], tz = GD[t + 4], sd = Math.sign(lat), top = GD[t + 5] + GD[t + 6] * sd * R.HALF + .70, e = Math.abs(lat) - RL; if (w.y < top) { const from = b.railSide || -1, d = c.r + (from < 0 ? .085 : R.railPost(s, lat) ? .205 : .06) - e * from; if (d > 0 && d < .4) this.touch(list, b, w, tv(-tz * sd * from, 0, tx * sd * from), d, c.r, .35, h, null) } else if (b.railSide = e < 0 ? -1 : 1, w.y - c.r < top + .02 && Math.abs(e) < .1) this.touch(list, b, w, tv(0, 1, 0), top + .02 - w.y + c.r, c.r, .35, h, null) }
      for (const q of solids) { if (q.gone) continue; const dx = w.x - q.x, dz = w.z - q.z
        if (q.box) { const { hw, hd, c: cs, s: sn } = q.box, a = dx * cs - dz * sn, e = dx * sn + dz * cs, ga = Math.abs(a) - hw, ge = Math.abs(e) - hd; if (ga > c.r || ge > c.r) continue      // a house: out through the nearest wall
          const by = ga > ge, k = Math.sign(by ? a : e) || 1; this.touch(list, b, w, by ? tv(k * cs, 0, -k * sn) : tv(k * sn, 0, k * cs), c.r - Math.max(ga, ge), c.r, .5, h, null); continue }
        const d = Math.sqrt(dx * dx + dz * dz) || 1e-6; if (d < q.r + c.r && (q.kind === 'tree' || w.y < gy + (q.kind === 'post' ? 1 : q.r * 1.1))) this.touch(list, b, w, tv(dx / d, 0, dz / d), q.r + c.r - d, c.r, .5, h, null) }
      for (const q of cars) this.carTouch(list, b, w, c.r, q, h)
    }
    for (const b of this.all) {
      b.v.subVectors(b.p, b.pp).multiplyScalar(1 / h); q1.copy(b.q).multiply(q2.copy(b.pq).conjugate()); const g = q1.w < 0 ? -2 / h : 2 / h; b.w.set(q1.x * g, q1.y * g, q1.z * g)
    }
    for (const j of this.joints) { const b0 = this.b[j.p], b1 = this.b[j.i]; a4.subVectors(b1.w, b0.w).multiplyScalar(Math.min(1, h * (16 + 10 * ef + 60 * ease))); pair(b0, b1, a4, 0, h, null, null, true) }
    for (const k of list) { // friction and bounce on velocities
      const b = k.b, r = tv().subVectors(k.at, b.p), u = tv().crossVectors(b.w, r).add(b.v); if (k.cv) u.sub(k.cv)
      if (k.grip) { const l = u.length(); if (l > 1e-6) { u.multiplyScalar(1 / l); const w = b.give(u, k.at, r0); b.move(u, r0, l * (Math.exp(-k.grip * h) - 1) / w, k.at, true) } if (b.v.y > 4) b.v.y = 4; continue }   // shredded glass and wire: takes the speed out of what is stuck in it
      const vn = u.dot(k.n), t = u.addScaledVector(k.n, -vn); let room = k.mu * k.f / h
      if (k.tyre) { // the rubber moves against the road: what is left of that pushes the wheel on (or back) and slows the tyre
        const hub = b.at(this.hub, tv()), S = tv().crossVectors(tv(1, 0, 0).applyQuaternion(b.q), tv().subVectors(k.at, hub)); S.addScaledVector(k.n, -S.dot(k.n)); const arm = S.length()
        if (arm > .02) { const go = S.multiplyScalar(1 / arm), slip = t.dot(go) - this.spin * arm, wb = b.give(go, hub, r0), J = clamp(slip / (wb + arm * arm / this.It), -room, room); b.move(go, r0, -J, hub, true); this.spin += J * arm / this.It; t.addScaledVector(go, -t.dot(go)); room = Math.sqrt(Math.max(0, room * room - J * J)); if (Math.abs(slip) > 2) this.scrub = Math.max(this.scrub, Math.min(30, Math.abs(slip))) }
      } const vt = t.length()
      if (vt > 1e-4) { t.multiplyScalar(1 / vt); const w = b.give(t, k.at, r0); b.move(t, r0, -Math.min(room, vt / w), k.at, true) }
      const e = k.vn < -1.2 ? (k.tyre ? .58 : b.wheel ? .45 : .12) : 0, dn = -vn + Math.max(-e * k.vn, 0); if (dn > 0 || vn > 0) { const w = b.give(k.n, k.at, r0); b.move(k.n, r0, dn / w, k.at, true) }
      if (k.vn < -1.8) { const o = this.hits.find(o => o.b === b); if (o) { if (-k.vn > o.v) { o.v = -k.vn; o.p.copy(k.at); o.tyre = k.tyre; o.car = !!k.cv } } else if (!(b.quiet > this.t)) { b.quiet = this.t + .12; this.hits.push({ b, p: k.at.clone(), v: -k.vn, part: b.wheel ? 'wheel' : b.name, tyre: !!k.tyre, car: !!k.cv }) } }   // the hardest touch of each part
    }
  }
  /** the wheel between the legs: its shell is a box, its tyre a disc. A leg stays on the side where it came in, so a wheel that slides away sideways takes the leg along instead of passing through it, and a thigh over the top is lifted. It is never pushed out faster than the two come together. first: in a lean he hangs over the shell when the fall begins, that much is let go within a third of a second */
  straddle(h, first) {
    const w = this.wheel, R0 = this.spec.tire.radius, H = this.spec.size.height - .03, r0 = this.hub.y + w.com.y, u = first ? 0 : 1 - smooth(0, .35, this.t), at = tv(), l = tv(), n = tv(), v = tv(), e = tv(); q2.copy(w.q).conjugate()
    for (const b of this.b) { if (!LEG.test(b.name) || b.p.distanceToSquared(w.p) > (H + b.half) ** 2) continue
      for (const c of b.c) {
        b.at(c.o, at); l.subVectors(at, w.p).applyQuaternion(q2).add(w.com); const r = c.r * .9, dy = l.y - r0, up = H - l.y, fore = SHELL.z - Math.abs(l.z), box = dy > 0 && Math.min(up, fore) > -r, out = Math.sqrt(dy * dy + l.z * l.z), edge = r + (box ? Math.min(up, fore) : R0 - out), half = box ? SHELL.x : TYRE
        if (first) c.side = b.name.endsWith('R') ? 1 : -1; const side = half + r - l.x * c.side; if (first) { c.over = edge > 0 && side > 0 ? [side, edge] : null; continue }
        if (edge <= 0 || side < -.04) { c.side = Math.sign(l.x) || 1; c.over = null; continue } if (side <= 0) continue
        const top = edge < side, d = top ? edge - (c.over ? c.over[1] * u : 0) : side - (c.over ? c.over[0] * u : 0); if (d <= 0) continue
        if (!top) n.set(c.side, 0, 0); else if (!box) n.set(0, dy, l.z).multiplyScalar(1 / Math.max(out, 1e-4)); else if (up < fore) n.set(0, 1, 0); else n.set(0, 0, Math.sign(l.z)); n.applyQuaternion(w.q)
        v.crossVectors(b.w, e.subVectors(at, b.p)).add(b.v).sub(w.v).sub(e.crossVectors(w.w, l.subVectors(at, w.p))); pair(b, w, n.multiplyScalar(Math.min(d, (Math.max(0, -v.dot(n)) + 1.2) * h)), 0, h, at, e.copy(at))
      } }
  }
  /** what he holds on to: knees to each other, hands to the helmet or between the legs. Springs, never stronger than he is; they only pull, so nothing is pushed out of place */
  draw(h) {
    const live = 1 - this.settle; if (live < .05) return
    const pull = (b0, l0, b1, l1, free, k) => { const p0 = b0.at(l0, tv()), p1 = b1.at(l1, tv()), l = a4.subVectors(p1, p0).length(); if (l > free) pair(b0, b1, a4.multiplyScalar(Math.min(l - free, .25) / l), 1 / (k * live), h, p0, p1) }
    pull(this.b[7], this.grip.knee, this.b[10], this.grip.knee, .24, 900)
    if (this.t < .11) return
    for (const [i, s] of [[4, 0], [6, 1]]) { if (this.guard > .05) pull(this.b[i], this.grip.hand, this.b[1], this.grip.helmet[s], .06, 420 * this.guard); if (this.cup > .05 && this.guard < .5) pull(this.b[i], this.grip.hand, this.b[0], this.grip.lap[s], .05, 420 * this.cup) }
  }
  touch(list, b, w, n, d, r, mu, h, cv, tyre) {
    const at = tv().copy(w).addScaledVector(n, -r), v = tv().subVectors(at, b.p); v.crossVectors(b.w, v).add(b.v); if (cv) v.sub(cv); const vn = v.dot(n)
    const dd = Math.min(d, cv ? 2.5 * h + Math.max(0, -vn) * h * 1.05 : ((b.wheel ? 8 : n.y ? 2 : 5) + Math.max(0, -vn) * 1.2) * h), f = dd / b.give(n, at, r0); b.move(n, r0, f, at); list.push({ b, at, n, f, mu, vn, cv, tyre }); b.contact = 1; if (!cv) (b.cn ||= V()).copy(n)
    if (this.lay === undefined && !b.wheel && this.t > .12 && TRUNK.test(b.name)) { if (!cv && n.y > .5) this.lay = this.t; else if (vn < -3) this.struck ??= this.t }
  }
  /** a car as its real outline: side view K.top [z, y] from nose to tail, K.glass = which pieces are windows, K.cab = half width of the cabin at the belt and at the roof */
  carTouch(list, b, w, r, q, h) {
    const s = q.sin, k = q.cos, dx = w.x - q.x, dz = w.z - q.z, lx = dx * k + dz * s, lz = -dx * s + dz * k; if (Math.abs(lx) > q.hw + r || Math.abs(lz) > q.hl + r) return
    const K = q.shape, P = K.top, ly = w.y - q.y + lz * (q.g || 0); if (ly > q.hh + r) return
    let i = 0; while (i < P.length - 2 && lz > P[i + 1][0]) i++
    const [az, ay] = P[i], ez = P[i + 1][0] - az, ey = P[i + 1][1] - ay, L = Math.sqrt(ez * ez + ey * ey), ny = ez / L, nz = -ey / L, yt = ay + ey * clamp((lz - az) / ez), half = ly > K.belt ? lerp(K.cab[0], K.cab[1], clamp((ly - K.belt) / (q.hh - K.belt))) : q.hw - .03
    const top = (yt - ly) * ny + r, side = half + r - Math.abs(lx), end = q.hl + r - Math.abs(lz); if (top <= 0 || side <= 0 || end <= 0) return; const cv = q.cv
    if (end < top - .05 && end < side) { const g = Math.sign(lz), n = tv(-s * g, 0, k * g); if (this.t > .2 || b.wheel) return this.touch(list, b, w, n, end, r, .35, h, cv); if (end > .22) this.touch(list, b, w, n, end - .22, r, .35, h, cv); b.contact = 1; list.push({ b, at: tv().copy(w).addScaledVector(n, -r), n, cv, grip: 16 }); return }   // grille and bumper give way, or the legs would hold the body back
    if (side < top - .02) { const g = Math.sign(lx); return this.touch(list, b, w, tv(k * g, 0, s * g), side, r, .35, h, cv) }
    const n = tv(-s * nz, ny, k * nz); const at = tv().copy(w).addScaledVector(n, -r); if (!K.glass.includes(i) || b.wheel) { const hard = tv().copy(b.v).sub(cv).dot(n); if (!b.wheel && hard < -3.5 && (q.dents ||= []).length < 2 && !/foot|farm|shin/.test(b.name) && !q.dents.some(o => o.part === b.name)) { const o = { c: q, part: b.name, v: -hard, x: lx, y: yt, z: lz }; q.dents.push(o); this.dents.push(o) } this.touch(list, b, w, n, top, r, .32, h, cv); if (!b.wheel && this.t < .2) list.push({ b, at, n, cv, grip: 8 }); return }
    // glass: it breaks, gives way SINK deep and holds what went in
    const v = tv().copy(b.v).sub(cv), vn = -v.dot(n), age = q.smashT ?? -1; if (age < 0 && vn > 3) { q.smashT = 0; q.smash = [] } if (!(q.smashT >= 0)) return this.touch(list, b, w, n, top, r, .4, h, cv)
    if (vn > 3 && q.smash.length < 6 && !q.smash.some(o => o.part === b.name)) { const o = { c: q, part: b.name, v: v.length(), x: lx, y: yt, z: lz, seg: i }; q.smash.push(o); this.glass.push(o) }
    const t = q.smashT, sink = SINK * (1 - smooth(.45, 1.2, t)); b.contact = 1
    if (top > sink) this.touch(list, b, w, n, top - sink, r, t < .45 ? .9 : .45, h, cv)
    if (t < .45) list.push({ b, at, n, cv, grip: t < .14 ? GRAB : 30 })
  }
  /** write part transforms back for the mesh */
  out(pose) { this.b.forEach((b, i) => { pose.q[i].copy(b.q); pose.p[i].set(PARTS[i].a[0], PARTS[i].a[1], PARTS[i].a[2]).sub(b.com).applyQuaternion(b.q).add(b.p) }); return pose }
  wheelTo(root) { const w = this.wheel; root.quaternion.copy(w.q); root.position.copy(w.com).negate().applyQuaternion(w.q).add(w.p) }
}
