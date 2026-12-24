// Ragdoll with muscles, position based (substeps, no matrices). Follows the scheme of Mueller et al., "Detailed Rigid Body Simulation with Extended Position Based Dynamics".
import * as THREE from 'three/webgpu'
import { PARTS, LEN } from './rider.js'
import * as R from './road.js'
import { clamp, lerp, smooth } from './util.js'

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
const sa = Math.sin(40 * Math.PI / 180), ca = Math.cos(40 * Math.PI / 180), rel = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'))
// target joint angles. +x on an arm raises it forward; on a thigh -x would swing it back
const POSES = {
  brace: { chest: rel(-.15, 0, 0), head: rel(.45, 0, 0), uarmR: rel(1.75, -.1, .35), uarmL: rel(1.75, .1, -.35), farm: .55, thighR: rel(.35, 0, .12), thighL: rel(.35, 0, -.12), shin: -.45, foot: rel(0, 0, 0) },
  tuck: { chest: rel(-.45, 0, 0), head: rel(-.45, 0, 0), uarmR: rel(.95, .2, -.45), uarmL: rel(.95, -.2, .45), farm: 1.75, thighR: rel(1.05, 0, .1), thighL: rel(1.05, 0, -.1), shin: -1.25, foot: rel(.2, 0, 0) },
  star: { chest: rel(.1, 0, 0), head: rel(-.1, 0, 0), uarmR: rel(.5, 0, .75), uarmL: rel(.5, 0, -.75), farm: .35, thighR: rel(.3, 0, .30), thighL: rel(.15, 0, -.30), shin: -.35, foot: rel(-.2, 0, 0) }
}

export class Ragdoll {
  constructor(spec) {
    this.spec = spec
    this.b = PARTS.map(p => {
      const d = V(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]), L = d.length() + p.r, com = V(p.a[0] + p.b[0], p.a[1] + p.b[1], p.a[2] + p.b[2]).multiplyScalar(.5), across = p.m * (L * L / 12 + p.r * p.r / 4) * 1.5, along = p.m * p.r * p.r * .9, u = d.clone().normalize()
      const I = [u.x, u.y, u.z].map(c => lerp(across, along, c * c)), b = new Body(p.m, I, com); b.name = p.n
      const add = (x, y, z, r) => b.c.push({ o: V(x, y, z).sub(com), r })
      if (p.n === 'chest') { add(.17, 1.41, .012, .072); add(-.17, 1.41, .012, .072); add(0, 1.34, .05, .12); add(0, 1.10, -.06, .11); add(0, 1.30, -.04, .11); add(.07, 1.15, 0, .11); add(-.07, 1.15, 0, .11) }
      else if (p.n === 'pelvis') { add(.075, .97, .005, .115); add(-.075, .97, .005, .115) }
      else if (p.n === 'head') { add(0, 1.71, .01, .132); add(0, 1.63, -.085, .08) }
      else if (/foot/.test(p.n)) { add(p.a[0], .05, .03, .045); add(p.b[0], .035, -.14, .034) }
      else { add(...p.a, p.r); add(...p.b, p.r * .85); add((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, (p.a[2] + p.b[2]) / 2, p.r) }
      return b
    })
    this.joints = PARTS.map((p, i) => p.p < 0 ? null : { i, p: p.p, n: p.n, a0: V(...p.a).sub(this.b[p.p].com), a1: V(...p.a).sub(this.b[i].com), lim: J[p.n][0], k: J[p.n][1], axis: /farm/.test(p.n) ? V(ca, p.n.endsWith('R') ? sa : -sa, 0) : V(1, 0, 0), dir: V(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]).normalize() }).filter(Boolean)
    for (const j of this.joints) { j.hinge = typeof j.lim === 'string'; j.elbow = j.lim === 'e'; j.rest = /thigh/.test(j.n) ? V(0, -.80, -.60) : /uarm/.test(j.n) ? V(j.dir.x * .8, -.35, -.75).normalize() : j.dir; j.tq = new THREE.Quaternion(); if (!j.hinge) j.cos = Math.cos(j.lim) }
    // the wheel: a heavy disc with a boxy body
    const r = spec.tire.radius, H = spec.size.height, w = new Body(spec.mass, [spec.mass * .055, spec.mass * .045, spec.mass * .035], V(0, r + .10, 0)); w.wheel = true
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; w.c.push({ o: V(0, r + Math.sin(a) * (r - .035), Math.cos(a) * (r - .035)).sub(w.com), r: .035, tyre: true }) }
    for (const x of [-1, 1]) { w.c.push({ o: V(x * .19, spec.pedal.height, 0).sub(w.com), r: .03 }); for (const z of [-1, 1]) w.c.push({ o: V(x * .07, H - .10, z * .16).sub(w.com), r: .03 }) } w.c.push({ o: V(0, H - .02, -.22).sub(w.com), r: .02 })
    this.wheel = w; this.all = [...this.b, w]; this.list = []
    // tyre, rim and rotor turn on their own inside the body: spin in rad/s (+ rolls forward), roll in metres for the drawing
    this.hub = V(0, r, 0).sub(w.com); this.It = spec.mass * .30 * r * r; this.free = spec.freeSpinMph * .447 / r; this.spin = this.roll = this.scrub = 0; this.motor = false; this.down = 0
  }
  /** start from the riding pose; dt is the time between the two poses */
  start(poser, ride, crash) {
    const { p, q } = poser.pose, pr = poser.prev, dt = Math.max(poser.dt, 1e-3), base = V(Math.sin(ride.heading) * ride.v, ride.vy, -Math.cos(ride.heading) * ride.v), fw = V(Math.sin(ride.heading), 0, -Math.cos(ride.heading)), rt = V(Math.cos(ride.heading), 0, Math.sin(ride.heading))
    this.b.forEach((b, i) => { const off = V().copy(b.com).sub(V(...PARTS[i].a)); b.q.copy(q[i]); b.p.copy(off).applyQuaternion(b.q).add(p[i]); const old = off.applyQuaternion(pr.q[i]).add(pr.p[i]); b.v.copy(b.p).sub(old).multiplyScalar(1 / dt).clampLength(0, ride.v + 6); if (b.v.distanceTo(base) > 5) b.v.copy(base); b.w.set(0, 0, 0) })
    const w = this.wheel; w.q.copy(ride.wheelQ); w.p.copy(w.com).applyQuaternion(w.q).add(V(ride.x, ride.y, ride.z)); w.v.copy(base); w.w.set(0, 0, 0); this.spin = ride.v / ride.spec.tire.radius; this.roll = ride.spin; this.motor = crash.why !== 'cutout'; this.down = 0   // a cutout means no more power, else the board keeps trying to stand the wheel up
    const all = f => this.b.forEach(f), y0 = ride.y, side = Math.sign(ride.roll) || (Math.random() < .5 ? -1 : 1)
    this.kind = crash.why; this.t = 0; this.effort = 1; this.still = this.calm = 0; this.hits = []; this.slide = 0; this.pose = 'brace'; for (const b of this.all) b.railSide = -1
    const spinBody = (axis, rate, about) => all(b => { b.w.addScaledVector(axis, rate); b.v.add(V().crossVectors(axis, V().subVectors(b.p, about)).multiplyScalar(rate)) }), foot = V(ride.x, ride.y + .2, ride.z)
    switch (crash.why) {
      case 'cutout': case 'landing': spinBody(rt, -2.6 - ride.v * .05, foot); w.v.multiplyScalar(.97).y += 1.2 + ride.v * .07; w.w.addScaledVector(rt, -6 - ride.v * .5).addScaledVector(fw, side * 1.5); break                                       // face first, over the front
      case 'wobble': spinBody(fw, side * 2.2, foot); spinBody(V(0, 1, 0), -side * 3.2, this.b[0].p); all(b => { b.v.addScaledVector(rt, side * 1.9); b.v.y += .9 }); w.v.multiplyScalar(.9).addScaledVector(rt, -side * 2.4); w.w.set(0, side * 11, 0).addScaledVector(fw, side * -5); this.pose = 'star'; break
      case 'scrape': case 'washout': spinBody(fw, side * 1.9, foot); w.v.addScaledVector(rt, -side * 2.0); w.w.addScaledVector(fw, -side * 3.5).y += side * 4; this.pose = 'star'; break                                                         // low side
      case 'rail': all(b => { if (b.p.y - y0 < .9) b.v.multiplyScalar(.45) }); spinBody(rt, -1.5, foot); spinBody(fw, crash.side * Math.min(2.6, .6 + crash.into * .35), foot); w.v.multiplyScalar(.35).addScaledVector(rt, -crash.side * 2.2).y += .8; w.w.addScaledVector(rt, -4).addScaledVector(fw, crash.side * 3); break  // over the rail
      case 'tree': case 'rock': case 'bank': all(b => b.v.multiplyScalar(crash.why === 'tree' ? .85 : 1)); spinBody(rt, -1.8, foot); w.v.multiplyScalar(-.15); w.w.addScaledVector(rt, 4).addScaledVector(fw, 3); break
      case 'car': w.v.copy(crash.cv).multiplyScalar(.9).addScaledVector(fw, 1).y += 2.2; w.w.set(Math.random() * 8 - 4, Math.random() * 8 - 4, 5); break
    }
    all(b => { b.w.x += Math.random() - .5; b.w.z += Math.random() - .5 }); w.w.x += (Math.random() - .5) * 2; w.w.y += (Math.random() - .5) * 2; w.w.z += (Math.random() - .5) * 2
  }
  /** cars: [{x,y,z,h,hw,hl,hh,vx,vz}] boxes near the crash; solids: trees and rocks */
  step(dt, cars, solids) {
    const n = clamp(Math.round(dt * 720), 3, 12), h = dt / n; this.t += dt; this.hits.length = 0
    if (this.rest(dt, cars)) return
    const sp = this.b[0].v.length(), low = this.b[1].contact > 0 || this.b[0].contact > 0
    if (this.t > .35 && low && this.pose !== 'tuck') this.pose = 'tuck'; if (this.pose === 'tuck' && sp < 3.2) this.pose = 'star'
    this.effort = lerp(.05, 1, smooth(.6, 4, sp)) * (1 - smooth(3.5, 6, this.t) * .85); this.still = sp < .35 ? this.still + dt : 0
    for (const b of this.all) b.contact = Math.max(0, b.contact - dt * 6)
    const P = POSES[this.pose]; for (const j of this.joints) { if (j.hinge) j.tq.setFromAxisAngle(j.axis, j.elbow ? P.farm : P.shin); else j.tq.copy(P[j.n] || P.foot) }
    // only what can be reached in this step
    const at = this.b[0].p, wp = this.wheel.p, by = (q, far) => Math.min((q.x - at.x) ** 2 + (q.z - at.z) ** 2, (q.x - wp.x) ** 2 + (q.z - wp.z) ** 2) < far * far; cars = cars.filter(c => by(c, c.hl + 3)); for (const c of cars) { c.sin = Math.sin(c.h); c.cos = Math.cos(c.h) } solids = solids.filter(q => by(q, q.r + 2.5))
    this.scrub = Math.max(0, this.scrub - dt * 40); for (let s = 0; s < n; s++) this.sub(h, cars, solids)
    this.slide = this.b.reduce((m, b) => Math.max(m, b.contact > .5 ? b.v.length() : 0), 0)
  }
  /** nothing moves any more: no work until a car comes by */
  rest(dt, cars) {
    let q = Math.abs(this.spin) * .1; for (const b of this.all) q = Math.max(q, b.v.length(), b.w.length() * .15); this.calm = q < .06 ? this.calm + dt : 0
    if (!(this.calm > .5 && this.t > 5) || cars.some(c => Math.hypot(c.vx, c.vz) > .3 && this.all.some(b => (c.x - b.p.x) ** 2 + (c.z - b.p.z) ** 2 < 36))) return false
    this.slide = this.scrub = 0; return true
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
    used = 0; this.drive(h)
    for (const b of this.all) {
      b.pp.copy(b.p); b.pq.copy(b.q); b.v.y -= 9.81 * h; const l = b.v.length(); if (l > 3) b.v.multiplyScalar(1 - h * .0045 * l); if (l > 60) b.v.multiplyScalar(60 / l); b.w.multiplyScalar(1 - h * .5); if (b.w.length() > 34) b.w.setLength(34)
      b.p.addScaledVector(b.v, h); b.turn(b.w, h)
    }
    const ef = this.effort
    for (const j of this.joints) {
      const b0 = this.b[j.p], b1 = this.b[j.i]
      // muscle: pull toward the wanted relative rotation
      q1.copy(b0.q).multiply(j.tq); q3.copy(b1.q).conjugate(); q1.multiply(q3); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w)
      const s = Math.sqrt(q1.x * q1.x + q1.y * q1.y + q1.z * q1.z); if (s > 1e-5) { const ang = 2 * Math.atan2(s, q1.w); a4.set(q1.x, q1.y, q1.z).multiplyScalar(-ang / s); pair(b0, b1, a4, 1 / (j.k * ef + 2.5), h) }
      if (j.hinge) { const x0 = tv().copy(j.axis).applyQuaternion(b0.q); pair(b0, b1, a4.crossVectors(x0, tv().copy(j.axis).applyQuaternion(b1.q)), 0, h)
        limit(b0, b1, x0.copy(j.axis).applyQuaternion(b0.q), tv().copy(j.dir).applyQuaternion(b0.q), tv().copy(j.dir).applyQuaternion(b1.q), j.elbow ? .02 : -2.45, j.elbow ? 2.5 : -.02, 0, h) }
      else { const d0 = tv().copy(j.rest).applyQuaternion(b0.q), d1 = tv().copy(j.dir).applyQuaternion(b1.q); if (d0.dot(d1) < j.cos) { const x = tv().crossVectors(d0, d1); if (x.lengthSq() > 1e-8) limit(b0, b1, x.normalize(), d0, d1, -j.lim, j.lim, 0, h) } }
      const p0 = b0.at(j.a0, tv()), p1 = b1.at(j.a1, tv()); pair(b0, b1, a4.subVectors(p1, p0), 0, h, p0, p1)
    }
    // contacts
    const list = this.list; list.length = 0
    for (const b of this.all) for (const c of b.c) {
      const w = b.at(c.o, wb), t = corners(w.x, w.z, b.s), s = b.s = GD[t + 2] | 0, gy = mixed(0), lat = mixed(1), hard = Math.abs(lat) < R.HALF + .1
      if (w.y - c.r < gy + .3) { const n = slope(s, tv()), d = (gy - w.y) * n.y + c.r; if (d > 0) this.touch(list, b, w, n, d, c.r, hard ? (c.tyre ? .75 : .52) : .8, h, null, c.tyre) }
      if (Math.abs(Math.abs(lat) - R.RAIL_LAT) < .22 + c.r && R.railAt(s, lat)) { const tx = GD[t + 3], tz = GD[t + 4], sd = Math.sign(lat), top = GD[t + 5] + GD[t + 6] * sd * R.HALF + .70, e = Math.abs(lat) - R.RAIL_LAT; if (w.y < top) { const from = b.railSide || -1, d = c.r + .04 - e * from; if (d > 0 && d < .4) this.touch(list, b, w, tv(-tz * sd * from, 0, tx * sd * from), d, c.r, .35, h, null) } else if (b.railSide = e < 0 ? -1 : 1, w.y - c.r < top + .02 && Math.abs(e) < .1) this.touch(list, b, w, tv(0, 1, 0), top + .02 - w.y + c.r, c.r, .35, h, null) }
      for (const q of solids) { const dx = w.x - q.x, dz = w.z - q.z, d = Math.sqrt(dx * dx + dz * dz); if (d < q.r + c.r && (q.kind === 'tree' || w.y < gy + q.r * 1.1)) this.touch(list, b, w, tv(dx / d, 0, dz / d), q.r + c.r - d, c.r, .5, h, null) }
      for (const q of cars) { const s = q.sin, k = q.cos, dx = w.x - q.x, dz = w.z - q.z, lx = dx * k + dz * s, lz = -dx * s + dz * k, roof = Math.abs(lz + .2) < q.hl * .45 ? q.hh : q.hh * .62, ly = w.y - q.y   // local: x right, z back
        const ox = q.hw + c.r - Math.abs(lx), oz = q.hl + c.r - Math.abs(lz), oy = roof + c.r - ly; if (ox > 0 && oz > 0 && oy > 0) { const cv = tv(q.vx, 0, q.vz); if (oy < Math.min(ox, oz) + .12) this.touch(list, b, w, tv(0, 1, 0), oy, c.r, .35, h, cv); else if (ox < oz) { const g = Math.sign(lx); this.touch(list, b, w, tv(k * g, 0, s * g), ox, c.r, .35, h, cv) } else { const g = Math.sign(lz); this.touch(list, b, w, tv(-s * g, 0, k * g), oz, c.r, .35, h, cv) } } }
    }
    for (const b of this.all) {
      b.v.subVectors(b.p, b.pp).multiplyScalar(1 / h); q1.copy(b.q).multiply(q2.copy(b.pq).conjugate()); const g = q1.w < 0 ? -2 / h : 2 / h; b.w.set(q1.x * g, q1.y * g, q1.z * g)
    }
    for (const j of this.joints) { const b0 = this.b[j.p], b1 = this.b[j.i]; a4.subVectors(b1.w, b0.w).multiplyScalar(Math.min(1, h * (5 + 10 * ef))); pair(b0, b1, a4, 0, h, null, null, true) }
    for (const k of list) { // friction and bounce on velocities
      const b = k.b, r = tv().subVectors(k.at, b.p), u = tv().crossVectors(b.w, r).add(b.v); if (k.cv) u.sub(k.cv)
      const vn = u.dot(k.n), t = u.addScaledVector(k.n, -vn); let room = k.mu * k.f / h
      if (k.tyre) { // the rubber moves against the road: what is left of that pushes the wheel on (or back) and slows the tyre
        const hub = b.at(this.hub, tv()), S = tv().crossVectors(tv(1, 0, 0).applyQuaternion(b.q), tv().subVectors(k.at, hub)); S.addScaledVector(k.n, -S.dot(k.n)); const arm = S.length()
        if (arm > .02) { const go = S.multiplyScalar(1 / arm), slip = t.dot(go) - this.spin * arm, wb = b.give(go, hub, r0), J = clamp(slip / (wb + arm * arm / this.It), -room, room); b.move(go, r0, -J, hub, true); this.spin += J * arm / this.It; t.addScaledVector(go, -t.dot(go)); room = Math.sqrt(Math.max(0, room * room - J * J)); if (Math.abs(slip) > 2) this.scrub = Math.max(this.scrub, Math.min(30, Math.abs(slip))) }
      } const vt = t.length()
      if (vt > 1e-4) { t.multiplyScalar(1 / vt); const w = b.give(t, k.at, r0); b.move(t, r0, -Math.min(room, vt / w), k.at, true) }
      const e = k.vn < -1.2 ? (k.tyre ? .58 : b.wheel ? .45 : .12) : 0, dn = -vn + Math.max(-e * k.vn, 0); if (dn > 0 || vn > 0) { const w = b.give(k.n, k.at, r0); b.move(k.n, r0, dn / w, k.at, true) }
      if (k.vn < -1.8) { const o = this.hits.find(o => o.b === b); if (o) { if (-k.vn > o.v) { o.v = -k.vn; o.p.copy(k.at); o.tyre = k.tyre } } else if (!(b.quiet > this.t)) { b.quiet = this.t + .12; this.hits.push({ b, p: k.at.clone(), v: -k.vn, part: b.wheel ? 'wheel' : b.name, tyre: !!k.tyre }) } }   // the hardest touch of each part
    }
  }
  touch(list, b, w, n, d, r, mu, h, cv, tyre) {
    const at = tv().copy(w).addScaledVector(n, -r), v = tv().subVectors(at, b.p); v.crossVectors(b.w, v).add(b.v); if (cv) v.sub(cv); const vn = v.dot(n)
    const dd = Math.min(d, cv ? 2.5 * h + Math.max(0, -vn) * h * 1.05 : .012 + Math.max(0, -vn) * h * 1.2), f = dd / b.give(n, at, r0); b.move(n, r0, f, at); list.push({ b, at, n, f, mu, vn, cv, tyre }); b.contact = 1
  }
  /** write part transforms back for the mesh */
  out(pose) { this.b.forEach((b, i) => { pose.q[i].copy(b.q); pose.p[i].set(PARTS[i].a[0], PARTS[i].a[1], PARTS[i].a[2]).sub(b.com).applyQuaternion(b.q).add(b.p) }); return pose }
  wheelTo(root) { const w = this.wheel; root.quaternion.copy(w.q); root.position.copy(w.com).negate().applyQuaternion(w.q).add(w.p) }
}
