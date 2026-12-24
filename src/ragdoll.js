// Ragdoll with muscles, position based (substeps, no matrices). Follows the scheme of Mueller et al., "Detailed Rigid Body Simulation with Extended Position Based Dynamics".
import * as THREE from 'three/webgpu'
import { PARTS, LEN } from './rider.js'
import * as R from './road.js'
import { clamp, lerp, smooth } from './util.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a1 = V(), a2 = V(), a3 = V(), a4 = V(), c1 = V(), c2 = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion()

class Body {
  constructor(m, I, com) { this.m = m; this.im = 1 / m; this.ii = V(1 / I[0], 1 / I[1], 1 / I[2]); this.com = com; this.p = V(); this.q = new THREE.Quaternion(); this.v = V(); this.w = V(); this.pp = V(); this.pq = new THREE.Quaternion(); this.c = []; this.contact = 0 }
  invMass(n, at) { if (at) a1.subVectors(at, this.p).cross(n); else a1.copy(n); a1.applyQuaternion(q3.copy(this.q).conjugate()); return a1.x * a1.x * this.ii.x + a1.y * a1.y * this.ii.y + a1.z * a1.z * this.ii.z + (at ? this.im : 0) }
  push(c, at, vel) { // c: impulse-like correction
    if (at) { (vel ? this.v : this.p).addScaledVector(c, this.im); a2.subVectors(at, this.p).cross(c) } else a2.copy(c)
    q3.copy(this.q).conjugate(); a2.applyQuaternion(q3); a2.multiply(this.ii).applyQuaternion(this.q)
    if (vel) this.w.add(a2); else this.turn(a2, 1)
  }
  turn(w, h) { const l = w.length() * h; if (l > .5) h *= .5 / l; const { x, y, z, w: s } = this.q, k = h * .5; this.q.set(x + k * (w.x * s + w.y * z - w.z * y), y + k * (w.y * s + w.z * x - w.x * z), z + k * (w.z * s + w.x * y - w.y * x), s - k * (w.x * x + w.y * y + w.z * z)).normalize() }
  at(l, o) { return o.copy(l).applyQuaternion(this.q).add(this.p) }
}
function pair(b0, b1, c, comp, h, p0, p1, vel) { // moves b0 along +c and b1 along -c
  const l = c.length(); if (l < 1e-9) return 0; c1.copy(c).multiplyScalar(1 / l); const w = (b0 ? b0.invMass(c1, p0) : 0) + (b1 ? b1.invMass(c1, p1) : 0); if (w === 0) return 0
  const k = l / (w + (vel ? 0 : comp / (h * h))); c2.copy(c1).multiplyScalar(k); if (b0) b0.push(c2, p0, vel); if (b1) { c2.negate(); b1.push(c2, p1, vel) } return k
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
    // the wheel: a heavy disc with a boxy body
    const r = spec.tire.radius, H = spec.size.height, w = new Body(spec.mass, [spec.mass * .055, spec.mass * .045, spec.mass * .035], V(0, r + .10, 0)); w.wheel = true
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; w.c.push({ o: V(0, r + Math.sin(a) * (r - .035), Math.cos(a) * (r - .035)).sub(w.com), r: .035, tyre: true }) }
    for (const x of [-1, 1]) { w.c.push({ o: V(x * .19, spec.pedal.height, 0).sub(w.com), r: .03 }); for (const z of [-1, 1]) w.c.push({ o: V(x * .07, H - .10, z * .16).sub(w.com), r: .03 }) } w.c.push({ o: V(0, H - .02, -.22).sub(w.com), r: .02 })
    this.wheel = w; this.all = [...this.b, w]; this.rel = new THREE.Quaternion()
    // tyre, rim and rotor turn on their own inside the body: spin in rad/s (+ rolls forward), roll in metres for the drawing
    this.hub = V(0, r, 0).sub(w.com); this.It = spec.mass * .30 * r * r; this.free = spec.freeSpinMph * .447 / r; this.spin = this.roll = this.scrub = 0; this.motor = false; this.down = 0
  }
  /** start from the riding pose; dt is the time between the two poses */
  start(poser, ride, crash) {
    const { p, q } = poser.pose, pr = poser.prev, dt = Math.max(poser.dt, 1e-3), base = V(Math.sin(ride.heading) * ride.v, ride.vy, -Math.cos(ride.heading) * ride.v), fw = V(Math.sin(ride.heading), 0, -Math.cos(ride.heading)), rt = V(Math.cos(ride.heading), 0, Math.sin(ride.heading))
    this.b.forEach((b, i) => { const off = V().copy(b.com).sub(V(...PARTS[i].a)); b.q.copy(q[i]); b.p.copy(off).applyQuaternion(b.q).add(p[i]); const old = off.applyQuaternion(pr.q[i]).add(pr.p[i]); b.v.copy(b.p).sub(old).multiplyScalar(1 / dt).clampLength(0, ride.v + 6); if (b.v.distanceTo(base) > 5) b.v.copy(base); b.w.set(0, 0, 0) })
    const w = this.wheel; w.q.copy(ride.wheelQ); w.p.copy(w.com).applyQuaternion(w.q).add(V(ride.x, ride.y, ride.z)); w.v.copy(base); w.w.set(0, 0, 0); this.spin = ride.v / ride.spec.tire.radius; this.roll = ride.spin; this.motor = crash.why !== 'cutout'; this.down = 0   // a cutout means no more power, else the board keeps trying to stand the wheel up
    const all = f => this.b.forEach(f), y0 = ride.y, side = Math.sign(ride.roll) || (Math.random() < .5 ? -1 : 1)
    this.kind = crash.why; this.t = 0; this.effort = 1; this.still = 0; this.hits = []; this.slide = 0; this.pose = 'brace'; for (const b of this.all) b.railSide = -1
    const spinBody = (axis, rate, about) => all(b => { b.w.addScaledVector(axis, rate); b.v.add(V().crossVectors(axis, V().subVectors(b.p, about)).multiplyScalar(rate)) }), foot = V(ride.x, ride.y + .2, ride.z)
    switch (crash.why) {
      case 'cutout': case 'landing': spinBody(rt, -2.6 - ride.v * .05, foot); w.v.multiplyScalar(.97).y += 1.2 + ride.v * .07; w.w.addScaledVector(rt, -6 - ride.v * .5).addScaledVector(fw, side * 1.5); break                                       // face first, over the front
      case 'wobble': spinBody(fw, side * 2.2, foot); spinBody(V(0, 1, 0), -side * 3.2, this.b[0].p); all(b => { b.v.addScaledVector(rt, side * 1.9); b.v.y += .9 }); w.v.multiplyScalar(.9).addScaledVector(rt, -side * 2.4); w.w.set(0, side * 11, 0).addScaledVector(fw, side * -5); this.pose = 'star'; break
      case 'scrape': case 'washout': spinBody(fw, side * 1.9, foot); w.v.addScaledVector(rt, -side * 2.0); w.w.addScaledVector(fw, -side * 3.5).y += side * 4; this.pose = 'star'; break                                                         // low side
      case 'rail': all(b => { if (b.p.y - y0 < .9) b.v.multiplyScalar(.45) }); spinBody(rt, -1.5, foot); spinBody(fw, crash.side * Math.min(2.6, .6 + crash.into * .35), foot); w.v.multiplyScalar(.35).addScaledVector(rt, -crash.side * 2.2).y += .8; w.w.addScaledVector(rt, -4).addScaledVector(fw, crash.side * 3); break  // over the rail
      case 'tree': case 'rock': all(b => b.v.multiplyScalar(crash.why === 'tree' ? .85 : 1)); spinBody(rt, -1.8, foot); w.v.multiplyScalar(-.15); w.w.addScaledVector(rt, 4).addScaledVector(fw, 3); break
      case 'car': w.v.copy(crash.cv).multiplyScalar(.9).addScaledVector(fw, 1).y += 2.2; w.w.set(Math.random() * 8 - 4, Math.random() * 8 - 4, 5); break
    }
    all(b => { b.w.x += Math.random() - .5; b.w.z += Math.random() - .5 }); w.w.x += (Math.random() - .5) * 2; w.w.y += (Math.random() - .5) * 2; w.w.z += (Math.random() - .5) * 2
  }
  /** cars: [{x,y,z,h,hw,hl,hh,vx,vz}] boxes near the crash; solids: trees and rocks */
  step(dt, cars, solids) {
    const n = 12, h = dt / n; this.t += dt; this.hits.length = 0
    const sp = this.b[0].v.length(), low = this.b[1].contact > 0 || this.b[0].contact > 0
    if (this.t > .35 && low && this.pose !== 'tuck') this.pose = 'tuck'; if (this.pose === 'tuck' && sp < 3.2) this.pose = 'star'
    this.effort = lerp(.05, 1, smooth(.6, 4, sp)) * (1 - smooth(3.5, 6, this.t) * .85); this.still = sp < .35 ? this.still + dt : 0
    for (const b of this.all) b.contact = Math.max(0, b.contact - dt * 6)
    this.scrub = Math.max(0, this.scrub - dt * 40); for (let s = 0; s < n; s++) this.sub(h, cars, solids)
    this.slide = this.b.reduce((m, b) => Math.max(m, b.contact > .5 ? b.v.length() : 0), 0)
  }
  /** the motor and the spinning mass. Leaned forward it speeds up, leaned back it spins backwards; on its side the board gives up and the tyre runs out */
  drive(h) {
    const w = this.wheel, ax = V(1, 0, 0).applyQuaternion(w.q), up = V(0, 1, 0).applyQuaternion(w.q), side = Math.abs(ax.y)
    this.down = side > .8 ? this.down + h : 0; if (this.down > .30 || this.t > 2.6) this.motor = false
    if (this.motor) { const fw = V().crossVectors(up, ax), e = Math.atan2(-fw.y, up.y), T = clamp(e * 150, -55, 55) * (1 - Math.min(1, Math.abs(this.spin) / this.free) ** 4); this.spin += T / this.It * h; w.w.addScaledVector(ax, T * .35 * w.ii.x * h) }   // the shell gets a part of the push back
    else this.spin -= this.spin * h * .22 + Math.sign(this.spin) * Math.min(Math.abs(this.spin), h * 1.6)
    const L = V().copy(ax).multiplyScalar(-this.spin * this.It * .55); a2.crossVectors(w.w, L).negate(); q3.copy(w.q).conjugate(); a2.applyQuaternion(q3); a2.multiply(w.ii).applyQuaternion(w.q).multiplyScalar(h); w.w.add(a2).addScaledVector(ax, -a2.dot(ax)); this.roll += this.spin * this.spec.tire.radius * h   // a spinning wheel does not like to fall over
  }
  sub(h, cars, solids) {
    this.drive(h)
    for (const b of this.all) {
      b.pp.copy(b.p); b.pq.copy(b.q); b.v.y -= 9.81 * h; const l = b.v.length(); if (l > 3) b.v.multiplyScalar(1 - h * .0045 * l); if (l > 60) b.v.multiplyScalar(60 / l); b.w.multiplyScalar(1 - h * .5); if (b.w.length() > 34) b.w.setLength(34)
      b.p.addScaledVector(b.v, h); b.turn(b.w, h)
    }
    const P = POSES[this.pose], ef = this.effort
    for (const j of this.joints) {
      const b0 = this.b[j.p], b1 = this.b[j.i], hinge = typeof j.lim === 'string'
      // muscle: pull toward the wanted relative rotation
      let tq; if (hinge) tq = q2.setFromAxisAngle(j.axis, j.lim === 'e' ? P.farm : P.shin); else tq = q2.copy(P[j.n] || P.foot)
      q1.copy(b0.q).multiply(tq); q3.copy(b1.q).conjugate(); q1.multiply(q3); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w)
      const s = Math.hypot(q1.x, q1.y, q1.z); if (s > 1e-5) { const ang = 2 * Math.atan2(s, q1.w); a4.set(q1.x, q1.y, q1.z).multiplyScalar(-ang / s); pair(b0, b1, a4, 1 / (j.k * ef + 2.5), h) }
      if (hinge) { const x0 = V().copy(j.axis).applyQuaternion(b0.q), x1 = V().copy(j.axis).applyQuaternion(b1.q); pair(b0, b1, a4.crossVectors(x0, x1), 0, h)
        const d0 = V().copy(j.dir).applyQuaternion(b0.q), d1 = V().copy(j.dir).applyQuaternion(b1.q); limit(b0, b1, x0.copy(j.axis).applyQuaternion(b0.q), d0, d1, j.lim === 'e' ? .02 : -2.45, j.lim === 'e' ? 2.5 : -.02, 0, h) }
      else { const rest = /thigh/.test(j.n) ? V(0, -.80, -.60) : /uarm/.test(j.n) ? V(j.dir.x * .8, -.35, -.75).normalize() : j.dir, d0 = V().copy(rest).applyQuaternion(b0.q), d1 = V().copy(j.dir).applyQuaternion(b1.q), x = V().crossVectors(d0, d1); if (x.lengthSq() > 1e-8) { x.normalize(); limit(b0, b1, x, d0, d1, -j.lim, j.lim, 0, h) } }
      const p0 = b0.at(j.a0, V()), p1 = b1.at(j.a1, V()); pair(b0, b1, a4.subVectors(p1, p0), 0, h, p0, p1)
    }
    // contacts
    const list = []
    for (const b of this.all) for (const c of b.c) {
      const w = b.at(c.o, V()), pr = R.project(w.x, w.z, b.s); b.s = pr.s; const gy = R.height(w.x, w.z, pr), hard = Math.abs(pr.lat) < R.HALF + .1
      if (w.y - c.r < gy + .3) { const n = R.normalAt(w.x, w.z, b.s, { x: 0, y: 1, z: 0 }), d = (gy - w.y) * n.y + c.r; if (d > 0) this.touch(list, b, w, V(n.x, n.y, n.z), d, c.r, hard ? (c.tyre ? .75 : .52) : .8, h, null, c.tyre) }
      if (Math.abs(Math.abs(pr.lat) - R.RAIL_LAT) < .22 + c.r && R.railAt(pr.s, pr.lat)) { const f = pr.f, sd = Math.sign(pr.lat), top = f.y + f.bank * sd * R.HALF + .70, e = Math.abs(pr.lat) - R.RAIL_LAT; if (w.y < top) { const from = b.railSide || -1, d = c.r + .04 - e * from; if (d > 0 && d < .4) this.touch(list, b, w, V(-f.tz * sd * from, 0, f.tx * sd * from), d, c.r, .35, h, null) } else if (b.railSide = e < 0 ? -1 : 1, w.y - c.r < top + .02 && Math.abs(e) < .1) this.touch(list, b, w, V(0, 1, 0), top + .02 - w.y + c.r, c.r, .35, h, null) }
      for (const q of solids) { const dx = w.x - q.x, dz = w.z - q.z, d = Math.hypot(dx, dz); if (d < q.r + c.r && (q.kind === 'tree' || w.y < gy + q.r * 1.1)) this.touch(list, b, w, V(dx / d, 0, dz / d), q.r + c.r - d, c.r, .5, h, null) }
      for (const q of cars) { const s = Math.sin(q.h), k = Math.cos(q.h), dx = w.x - q.x, dz = w.z - q.z, lx = dx * k + dz * s, lz = -dx * s + dz * k, roof = Math.abs(lz + .2) < q.hl * .45 ? q.hh : q.hh * .62, ly = w.y - q.y   // local: x right, z back
        const ox = q.hw + c.r - Math.abs(lx), oz = q.hl + c.r - Math.abs(lz), oy = roof + c.r - ly; if (ox > 0 && oz > 0 && oy > 0) { const cv = V(q.vx, 0, q.vz); if (oy < Math.min(ox, oz) + .12) this.touch(list, b, w, V(0, 1, 0), oy, c.r, .35, h, cv); else if (ox < oz) { const g = Math.sign(lx); this.touch(list, b, w, V(k * g, 0, s * g), ox, c.r, .35, h, cv) } else { const g = Math.sign(lz); this.touch(list, b, w, V(-s * g, 0, k * g), oz, c.r, .35, h, cv) } } }
    }
    for (const b of this.all) {
      b.v.subVectors(b.p, b.pp).multiplyScalar(1 / h); q1.copy(b.q).multiply(q2.copy(b.pq).conjugate()); const g = q1.w < 0 ? -2 / h : 2 / h; b.w.set(q1.x * g, q1.y * g, q1.z * g)
    }
    for (const j of this.joints) { const b0 = this.b[j.p], b1 = this.b[j.i]; a4.subVectors(b1.w, b0.w).multiplyScalar(Math.min(1, h * (5 + 10 * ef))); pair(b0, b1, a4, 0, h, null, null, true) }
    for (const k of list) { // friction and bounce on velocities
      const b = k.b, r = V().subVectors(k.at, b.p), u = V().crossVectors(b.w, r).add(b.v); if (k.cv) u.sub(k.cv)
      const vn = u.dot(k.n), t = u.clone().addScaledVector(k.n, -vn); let room = k.mu * k.f / h
      if (k.tyre) { // the rubber moves against the road: what is left of that pushes the wheel on (or back) and slows the tyre
        const hub = b.at(this.hub, V()), S = V().crossVectors(V(1, 0, 0).applyQuaternion(b.q), V().subVectors(k.at, hub)); S.addScaledVector(k.n, -S.dot(k.n)); const arm = S.length()
        if (arm > .02) { const go = S.clone().multiplyScalar(1 / arm), slip = t.dot(go) - this.spin * arm, wb = b.invMass(go, hub), J = clamp(slip / (wb + arm * arm / this.It), -room, room); pair(b, null, V().copy(go).multiplyScalar(-J * wb), 0, h, hub, null, true); this.spin += J * arm / this.It; t.addScaledVector(go, -t.dot(go)); room = Math.sqrt(Math.max(0, room * room - J * J)); if (Math.abs(slip) > 2) this.scrub = Math.max(this.scrub, Math.min(30, Math.abs(slip))) }
      } const vt = t.length()
      if (vt > 1e-4) { const dv = Math.min(room * b.invMass(t.clone().multiplyScalar(1 / vt), k.at), vt); pair(b, null, t.multiplyScalar(-dv / vt), 0, h, k.at, null, true) }
      const e = k.vn < -1.2 ? (k.tyre ? .58 : b.wheel ? .45 : .12) : 0, dn = -vn + Math.max(-e * k.vn, 0); if (dn > 0 || vn > 0) pair(b, null, V().copy(k.n).multiplyScalar(dn), 0, h, k.at, null, true)
      if (k.vn < -1.8) { const o = this.hits.find(o => o.b === b); if (o) { if (-k.vn > o.v) { o.v = -k.vn; o.p = k.at; o.tyre = k.tyre } } else if (!(b.quiet > this.t)) { b.quiet = this.t + .12; this.hits.push({ b, p: k.at, v: -k.vn, part: b.wheel ? 'wheel' : b.name, tyre: !!k.tyre }) } }   // the hardest touch of each part
    }
  }
  touch(list, b, w, n, d, r, mu, h, cv, tyre) {
    const at = V().copy(w).addScaledVector(n, -r), v = V().crossVectors(b.w, V().subVectors(at, b.p)).add(b.v); if (cv) v.sub(cv); const vn = v.dot(n)
    const dd = Math.min(d, .012 + Math.max(0, -vn) * h * 1.2), f = pair(b, null, V().copy(n).multiplyScalar(dd), 0, h, at); list.push({ b, at, n, f, mu, vn, cv, tyre }); b.contact = 1
  }
  /** write part transforms back for the mesh */
  out(pose) { this.b.forEach((b, i) => { pose.q[i].copy(b.q); pose.p[i].set(PARTS[i].a[0], PARTS[i].a[1], PARTS[i].a[2]).sub(b.com).applyQuaternion(b.q).add(b.p) }); return pose }
  wheelTo(root) { const w = this.wheel; root.quaternion.copy(w.q); root.position.copy(w.com).negate().applyQuaternion(w.q).add(w.p) }
}
