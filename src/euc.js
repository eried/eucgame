// The ride: a self-balancing wheel with a real torque limit. Numbers come from docs/riding.md; "design" marks game choices.
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { clamp, lerp, damp, smooth, wrapAngle, noise } from './util.js'

const G = 9.81, RIDER = 80, MPH = .44704, HELP = .55
export const TILTBACK = .94, BEEP = .85
/** how much help a finger needs, 0..1: a slow wheel is at its limit after a few metres, a fast one has room. Legal Mode makes every wheel a slow one */
export const slowness = (sp, legal) => legal ? 1 : smooth(52, 32, sp.topMph)
/** the finger on a slow wheel: its height sets how much of the wheel you use, not only how hard you push. It settles short of the beeps; only a finger that stays all the way up goes past them, after two seconds. held: how long it has been there */
export function gentle(punch, r, legal, held = 0) {
  const w = slowness(r.spec, legal); if (!w) return punch
  const used = Math.max(r.load, legal ? .78 * r.mph / 27 : 0), room = lerp(1.05, punch < .97 ? lerp(.30, .82, punch / .97) : .84 + .09 * Math.max(0, held - 2), w)
  return lerp(punch, punch ** 1.3, w) * clamp((room - used) / .16)
}
/** standing still, one foot on the ground. slow: below this speed the foot comes down and the wheel stops by itself, m/s (.56 = 2 km/h). down, up: seconds for the leg. turn: radians one step turns you, step: seconds a step takes. tip: how far the wheel leans to that foot */
export const STAND = { slow: .56, down: .42, up: .34, turn: .62, step: .60, tip: .11 }

const BODY = [[.31, .17, 0], [-.31, .17, 0], [.38, .62, .05], [-.38, .62, .05], [.52, 1.15, 0], [-.52, 1.15, 0], [.17, 1.78, .1], [-.17, 1.78, .1], [0, .30, .38]]   // what can touch a bank: right, up, ahead, m
/** air drag in newtons: a fast rider makes himself small */
const air = v => .36 * (1 - .38 * smooth(20, 38, v)) * v * v
/** what the ground holds, in g: road, gravel, grass. A hundred kilos stand on one soft tyre, so a turn alone never slides it away (HOLDS: the share of it a lean may use). Hard brakes in a deep lean still do, and sand. Design: a little more than a real one */
export const GRIP = { smooth: [1.60, .95, .90], knobby: [1.54, 1.10, .96] }, HOLDS = .84
/** how a wheel rides, from its numbers: a light one jumps from side to side, a heavy one takes its time. The V14 is the yardstick; "feel" in wheels.json overrules
 *  push, brake m/s2; turn: how fast it leans over; spring, damp: the suspension; hold: newtons at a standstill that use the whole motor; grip: road, gravel, grass */
export function feel(sp) {
  const m = RIDER + sp.mass, push = clamp(4.1 + (sp.peak / m - 75.6) * .0195, 3.2, 5.6), spring = clamp(330 * .085 / sp.travel, 170, 420)
  const hold = sp.feel?.hold || Math.max(9.2 * sp.peak / (sp.freeSpinMph * MPH), sp.torque / sp.tire.radius / .55), top = Math.min(45.5, sp.topMph * MPH * 1.08), need = air(top) + m * G * .014      // every wheel holds 8 % more than its real top speed on the flat before PWM reaches 100; a hill adds to that
  return { v0: Math.max(sp.freeSpinMph * MPH, top / (1 - need / hold)), top, power: sp.peak * .85, extra: Math.max(0, need * top * 1.35 - sp.peak * .85), wobble: Math.max(sp.wobbleMph, sp.topMph * .62) * MPH, push, brake: 5.6 + (push - 4.1) * .67, turn: clamp((.229 / sp.tire.radius) ** 2.2 * (39 / sp.mass) ** .5, .55, 1.35), spring, damp: 13 * Math.sqrt(spring / 330), hold, grip: sp.tire.knobby ? GRIP.knobby : GRIP.smooth, ...sp.feel }
}
/** how much deeper than the pedals allow a rider hangs into a bend, radians: the wheel stays off the ground, the body goes on. Only from 10 to 70 km/h (design), and only on something firm */
export const HANG = .29, hang = v => HANG * smooth(2, 4.2, v) * (1 - smooth(13.5, 20, v))
/** where that foot stands, metres to the side and behind the tyre's contact */
export const FOOT = { x: .36, z: .03 }
export class Ride {
  constructor(spec) { this.spec = spec; this.f = feel(spec); this.reset(0, R.LANE) }
  reset(s, lat = R.LANE, v = 0) {
    const f = R.frame(s); Object.assign(this, { x: f.x - f.tz * lat, z: f.z + f.tx * lat, y: f.y, v, vy: 0, heading: Math.atan2(f.tx, -f.tz), s: f.s, lat, dist: 0, odo: 0,
      lean: 0, acc: 0, roll: 0, rollV: 0, rollA: 0, flick: 0, steer: 0, hold: 0, wheelRoll: 0, wheelYaw: 0, pitch: 0, pitchV: 0, was: 0, yawRate: 0, gaze: 0, squash: 0, squashV: 0, bump: 0, spin: 0,
      load: 0, over: 0, tilt: 0, fight: 0, spike: 0, soft: 0, wobble: 0, wobPhase: 0, scrape: 0, scraping: false, more: 0, out: 0, lim: .3, most: .3, slip: 0, grip: 0, have: 1, need: 0, rub: 0, knock: 0, beside: 0, railed: undefined, airborne: false, air: 0, surf: 'road', soc: this.soc ?? 1, ground: { x: 0, y: 1, z: 0 }, event: null, crash: null,
      side: this.side || 1, plant: v < STAND.slow, foot: v < STAND.slow ? 1 : 0, footA: 0, footH: 0, lift: 0, stepT: 0, stepDir: 0 })      // side: the foot that goes down, 1 right, -1 left
    { const n = R.normalAt(this.x, this.z, this.s, this.ground); this.vy = -(Math.sin(this.heading) * n.x - Math.cos(this.heading) * n.z) * v / n.y }
    this.scrapeAt = Math.atan((this.spec.pedal.height - .02) / (this.spec.pedal.x + .062)) / 1.10; return this   // .02: a bend presses the suspension down; 1.10: the wheel leans more than the rider
  }
  get mph() { return this.v / MPH }

  /** in: { punch 0..1, brake 0..1, steer -1..1 } */
  step(dt, inp) {
    if (this.crash) return
    const sp = this.spec, fe = this.f, m = RIDER + sp.mass, f = R.frame(this.s)
    const pr = R.project(this.x, this.z, this.s); let ds = pr.s - this.s; if (ds < -R.N / 2) ds += R.N; if (ds > R.N / 2) ds -= R.N; if (R.TOWN) ds = this.v * dt; this.dist += ds; this.s = pr.s; this.lat = pr.lat
    const dig = this.dig = R.sand(this.s, this.lat), surf = this.surf = R.surface(this.lat, this.s), off = surf === 'grass' ? 1 : surf === 'gravel' ? f.path > .5 ? .16 : .45 : 0      // a path is rolled firm
    const fwd = [Math.sin(this.heading), -Math.cos(this.heading)]

    // --- lean: what the rider asks for
    const still = this.stand(dt, inp), punch = inp.brake > 0 || still ? 0 : clamp(inp.punch), brake = still ? 0 : clamp(inp.brake)
    this.soft += (punch - this.soft) * (1 - Math.exp(-5 * dt)); if (punch - this.soft > .45 && !this.spike) this.spike = 1           // a sudden hard lean overshoots
    this.spike = Math.max(0, this.spike - dt / .55)
    const want = punch - brake; this.lean += clamp(want - this.lean, -dt * 4.5, dt * 3.4)
    const free = -(.30 + .0011 * this.v * this.v)                                                                                     // standing neutral: slowly loses speed. Light braking always slows more than that
    let a = this.lean > 0 ? this.lean * fe.push * (1 + .35 * this.spike) + free * (1 - clamp(this.lean / .05)) : (free + this.lean * (fe.brake + free)) * smooth(0, 1.2, this.v + .2)
    if (this.tilt > 0 && a > 0) a *= 1 - this.tilt * .72                                    // tiltback pushes the rider back

    // --- motor: duty = speed share + torque share, both worse on a low battery
    const gn = R.normalAt(this.x, this.z, this.s, this.ground), grade = -(fwd[0] * gn.x + fwd[1] * gn.z) / gn.y, volt = .86 + .14 * Math.pow(this.soc, .8), v0 = fe.v0 * volt, hold = fe.hold * volt
    const drag = air(this.v), roll = m * G * (.014 + .05 * off + .10 * dig), F = m * (a + G * grade) / Math.cos(this.roll) + drag + roll
    const give = Math.max(0, ((fe.power + fe.extra * smooth(.72, .92, this.v / fe.top)) * volt / Math.max(3, this.v) - drag - roll - m * G * Math.max(0, grade)) / m); if (a > give) a = give; const Fr = m * (a + G * grade) + drag + roll      // the motor's peak power: the push fades as speed grows
    const ease = F > 0 && grade < 0 ? Math.max(0, F + 1.6 * m * G * grade) : F      // downhill the hill does the work: more speed before the motor runs out
    const load = F >= 0 ? this.v / v0 + ease / hold : this.v / v0 * .80 + 1.05 * -F / hold     // hard braking downhill uses the margin too
    this.load = damp(this.load, (this.airborne ? this.v / v0 : load) + .6 * smooth(43, 45.5, this.v), 14, dt)      // 45 m/s, 100 mph: the score server takes no more; this.force = F
    this.tilt = clamp(this.tilt + (this.load > TILTBACK && this.lean > -.2 ? dt * 1.5 : -dt * 1.2)); if (this.tilt > .3 && punch > .5) this.fight += dt; else this.fight = Math.max(0, this.fight - dt * 2)
    if (this.fight > 1.6) this.load += (this.fight - 1.6) * .05                              // design: leaning into tiltback ends in a cutout
    this.over = this.load >= 1 ? this.over + dt : 0; if (this.over > .03) { this.load = 1; return this.fall('cutout') }   // 100 % PWM: nothing left to hold the rider
    this.soc = clamp(this.soc - Math.max(Fr * this.v, Fr * this.v * .5) * dt / (sp.battery * 3600) * 5, this.least ?? .05, 1)   // design: battery drains 5x faster, but never leaves you standing, except in the career (least 0)
    a -= G * clamp(grade, -.6, 1.2) * (Math.abs(grade) > .25 ? 1 : .3) * smooth(0, 2, this.v)                       // hills pull, the wheel evens out most of it
    if (this.plant) a = this.v > 0 ? -1.4 : 0
    this.acc = a; if (!this.airborne) this.v = Math.max(0, this.v + a * dt * (off && a > 0 ? 1 - off * .4 : 1) - off * dt * .05 * this.v - dig * dt * 1.6 * smooth(1, 4, this.v))   // sand: the tyre digs in

    // --- turning: lean the wheel, the curve follows
    const st = still ? 0 : clamp(inp.steer, -1, 1); this.steer += clamp(st - this.steer, -dt * 9, dt * 9)
    this.hold = Math.abs(st) > .9 && Math.sign(st) === Math.sign(this.roll || st) ? this.hold + dt : 0
    const grip = lerp(off && f.path > .5 && surf === 'gravel' ? lerp(fe.grip[1], fe.grip[0], .75) : fe.grip[off ? surf === 'gravel' ? 1 : 2 : 0], sp.tire.knobby ? .68 : .58, smooth(.08, .45, dig))
    const firm = Math.atan(grip * HOLDS), flat = Math.min(this.scrapeAt - .06, firm), more = Math.min(hang(this.v) * clamp(1.25 - off - dig * 4), firm - flat), base = flat + more, need = Math.abs(this.v * this.v * f.curv / G) / Math.tan(base), into = Math.abs(this.lat) < f.half && f.curv * (this.steer || this.roll) > 0   // need > 1: faster than this bend allows
    this.more = Math.max(more, damp(this.more, more, 4, dt)); this.need = need; const deep = Math.max(smooth(2, 3.8, this.hold) * smooth(17, 21, this.v), into ? smooth(1.02, 1.30, need) : 0) * .24, near = Math.atan(this.v * this.v / (G * lerp(3.2, 2.1, clamp(more / .1)))) + .10, lim0 = this.lim = Math.min(flat, near), lim = this.most = Math.min(base + deep, near)      // you can go round and round. Only above 60 km/h a pedal comes down in the end
    const track = Math.abs(this.lat) < f.half + .8 ? Math.atan(this.v * this.v * f.curv / G) * (this.help ?? HELP) : 0      // design: a little help to follow the bend
    // after a carve the wheel straightens itself for two seconds; it never steers a bend for you
    this.after = Math.abs(this.steer) > .12 ? 1 : Math.max(0, (this.after || 0) - dt / 2.2); let back = 0
    if (this.eyes && this.after && Math.abs(this.lat) < f.half + .8) { let rel = wrapAngle(this.heading - Math.atan2(f.tx, -f.tz)); if (Math.abs(rel) > Math.PI / 2) rel = wrapAngle(rel + Math.PI); back = clamp(Math.atan(-rel * 1.5 * this.v / G), -.17, .17) * (1 - smooth(.04, .32, Math.abs(this.steer))) * smooth(3, 6, this.v) * smooth(1.05, .7, Math.abs(rel)) * smooth(0, .4, this.after) }
    const tgt = lerp(clamp(this.steer * lerp(lim0, lim, this.steer * this.steer) + track * (1 - Math.abs(this.steer) * .8) + back, -lim, lim), this.side * STAND.tip, this.foot)
    const stiff = lerp(112, 56, smooth(5, 30, this.v)) * fe.turn; this.rollA = (tgt - this.roll) * stiff - this.rollV * 1.8 * Math.sqrt(stiff); this.rollV += this.rollA * dt; this.flick = damp(this.flick, clamp(this.rollA, -8, 8) * .009, 14, dt)      // the spinning wheel resists more with speed
    this.rollV = clamp(this.rollV, -2.6, 2.6); this.roll += this.rollV * dt
    const ar = Math.abs(this.roll); if (dig > .1 && !this.airborne) this.rollV += (noise(this.odo * .8, 3) + noise(this.odo * 2.3, 7) - 1) * 26 * dig * smooth(3, 14, this.v) * dt      // sand: the wheel goes its own way
    this.yawRate = this.airborne ? this.yawRate * .98 : this.v > 2.2 ? G * Math.tan(this.roll) / this.v : lerp(this.steer * 1.9, G * Math.tan(this.roll) / 2.2, this.v / 2.2)
    this.heading += this.yawRate * dt
    this.have = grip; const push = Math.hypot(Math.tan(ar), Math.min(0, this.acc) / G * 1.35); this.grip = push / grip      // leaning and braking share the same grip
    if (this.v > 4 && push > grip && !this.airborne) { this.slip += dt; if (this.slip > .3) return this.fall(dig > .12 ? 'sand' : 'washout', { braking: this.acc < -2.5 }) } else this.slip = Math.max(0, this.slip - dt)
    const edge = this.scrapeAt + this.more; this.scraping = ar > edge && this.v > 2 && !this.airborne; this.scrape = this.scraping ? this.scrape + dt * (1 + (ar - edge) * 14) : Math.max(0, this.scrape - dt * 2)
    if (this.scraping) this.v -= dt * 1.6; if (this.scrape > .85) return this.fall('scrape', { fast: need > 1.02 })

    // --- wobble: grows on a fast straight line and under hard brakes; a carve or gentle braking clears it
    const vw = fe.wobble, fast = this.v / vw - 1, straight = 1 - smooth(.10, .28, ar), hard = smooth(.5, .9, -this.lean), busy = this.lean < -.12 ? hard : 1
    let dw = fast > 0 ? (.17 * Math.pow(fast, .8) * busy * (1 + off) * (1 + this.wobble * 1.4) + 1.1 * hard * Math.min(1, fast + .15)) * straight : -.5
    dw -= (1 - straight) * .95 + (1 - busy) * .8; if (surf === 'grass' && this.v > 9) dw += .10 * (this.v / 9 - 1) + .02; if (dig > .12) dw = Math.max(0, dw) + dig * .9 * Math.max(0, this.v / 13 - 1)      // too fast on sand
    this.wobble = clamp(this.wobble + dw * dt, 0, 1.05); this.wobPhase += dt * (27 + this.v * .2)
    if (this.wobble >= 1) return this.fall(dig > .12 ? 'sand' : 'wobble')
    const wa = this.wobble * this.wobble; this.wheelYaw = Math.sin(this.wobPhase) * wa * .22; this.heading += Math.cos(this.wobPhase * .5) * wa * .16 * dt * 3

    // --- move, follow the ground, hop over crests
    this.x += fwd[0] * this.v * dt; this.z += fwd[1] * this.v * dt; this.odo += this.v * dt; this.spin += this.v * dt
    const p2 = R.project(this.x, this.z, this.s), gy = R.height(this.x, this.z, p2), rough = off ? (noise(this.x * .8, this.z * .8) - .5) * .07 * off : (noise(this.x * 1.1, this.z * 1.1) - .5) * (.012 + .03 * dig)
    const g = gy + rough
    if (this.airborne) { this.vy -= G * dt; this.y += this.vy * dt; this.air += dt; if (this.y <= g) { const n = R.normalAt(this.x, this.z, this.s, this.ground), hit = -(this.vy * n.y + (fwd[0] * n.x + fwd[1] * n.z) * this.v); this.airborne = false; this.y = g; this.squashV += hit * .9; this.bump += hit * .5; this.wobble = clamp(this.wobble + Math.max(0, hit - 1.5) * .10); if (hit > 6.5) return this.fall('landing'); this.vy = -(fwd[0] * n.x + fwd[1] * n.z) * this.v / n.y; this.landed = hit } }
    else { const vy = (g - this.y) / dt, free = this.vy - G * dt; if (vy < free - 1.1 && this.v > 7) { this.airborne = true; this.air = 0; this.y += Math.max(free, -3) * dt; this.vy = free } else { const j = vy - this.vy; this.squashV += clamp(j, -3, 3) * .16; this.bump = clamp(j * .35, -2, 2); this.vy = damp(this.vy, vy, 30, dt); this.y = g } }
    { const e = R.frame(this.s + Math.min(45, 6 + this.v * 1.4), this.eye ||= {}), g = wrapAngle(Math.atan2(e.x - e.tz * this.lat - this.x, this.z - e.z - e.tx * this.lat) - this.heading); this.gaze = Math.abs(g) > 1.2 ? 0 : clamp(g + this.steer * .12, -.7, .7) }   // where he looks: at the way out of the bend
    // --- suspension: the body hangs on the axle. Punch, brakes and carves make it heavier (shown 2.5x), a sudden lean stamps on the pedals, then it springs back. Dips its nose on punch, its tail on brakes
    const tr = sp.travel, g1 = this.airborne ? 0 : Math.hypot(1, this.acc / G) / Math.max(.5, Math.cos(this.roll)), stamp = Math.min(4, Math.abs(this.lean - this.was) / dt); this.was = this.lean
    this.squashV += ((g1 - 1) * 25 + stamp * 3.6 - this.squash * fe.spring - this.squashV * fe.damp - Math.max(0, this.squash - tr * .42) * 2600) * dt; this.squash += this.squashV * dt; { const q = clamp(this.squash, -tr * .35, tr * .66); if (q !== this.squash) { this.squash = q; this.squashV = 0 } }
    this.pitchV += ((clamp(this.lean * (this.lean > 0 ? .15 : .17) - this.tilt * .24 + this.over * .5, -.3, .3) - this.pitch) * 150 - this.pitchV * 11) * dt; this.pitch += this.pitchV * dt; this.out = Math.sign(this.roll) * clamp(ar - this.scrapeAt + .06, 0, this.more); this.wheelRoll = (this.roll - this.out) * 1.10 * (1 - .48 * clamp(this.more / .12) * smooth(.18, .55, ar) * (1 - smooth(edge - .05, edge + .04, ar))) - this.flick * smooth(3, 8, this.v) + Math.sin(this.wobPhase + 1) * wa * .10

    // --- things to hit
    const al = Math.abs(this.lat), side = Math.sign(this.lat)
    const RL = R.railLat(this.s, this.lat), railed = R.railAt(this.s, this.lat), over = this.airborne && this.y - gy > 1.3; if (R.TOWN) this.beside = al > RL + .8 ? 1 : -1 /* the next street can begin anywhere beside him */; else if (!railed || over || Math.abs(al - RL) > .5 || !this.beside) { if (railed && !this.railed && !over && this.railed !== undefined && Math.abs(al - RL) < .22 && this.v > 3) return this.fall('rail', { side, into: this.v }); this.beside = al > RL ? 1 : -1 } this.railed = railed      // on which side of the steel he rides, 1: outside. It was a wall from the road only, and from the pit lane it let him through and threw him out on the track
    const sd = this.beside, wide = (sd > 0 ? .13 : 0) /* the posts stand on that side */ + .455 * Math.cos(this.roll) + .62 * Math.max(0, Math.sin(this.roll) * side * -sd); this.rub = Math.max(0, this.rub - dt)     // from the middle of the wheel to the steel: half the beam and the knee, more when he leans into it
    if (railed && !over && (al - RL) * sd < wide) {
      const rel0 = wrapAngle(this.heading - Math.atan2(f.tx, -f.tz)) * side, on = Math.cos(rel0) < 0 ? -1 : 1, rel = on < 0 ? wrapAngle(rel0 - Math.PI) : rel0 /* he may ride against the way of the road */, into = -sd * Math.sin(rel0) * this.v
      if (into > 2.8) return this.fall('rail', { side: -sd * side * on, into })
      const push = (wide - (al - RL) * sd) * sd; this.x += -f.tz * side * push; this.z += f.tx * side * push
      if (into > 0) { this.heading -= rel * side * 1.02 - .01 * side * sd * on; this.v *= .97; this.wobble = clamp(this.wobble + into * .10, 0, .95); this.roll *= .3; if (!this.rub) this.rollV = side * sd * on * Math.min(1.3, .25 + into * .45); this.knock = into; this.rub = .16; this.event = 'rub' }
    } else if (al > f.half + .5 && !this.airborne) { // a bank too steep to ride: the tyre, a pedal, the knee, elbow or helmet meets it first, and it turns the rider away
      const H = (x, z) => R.height(x, z, R.project(x, z, this.s))
      for (let pass = 0; pass < 3; pass++) { const sh = Math.sin(this.heading), ch = Math.cos(this.heading), sr = Math.sin(this.roll), cr = Math.cos(this.roll); let pen = .015, bx = 0, bz = 0
      for (const q of BODY) { const X = q[0] * cr + q[1] * sr, x = this.x + ch * X + sh * q[2], z = this.z + sh * X - ch * q[2], d = H(x, z) - this.y - q[1] * cr + q[0] * sr; if (d > pen) { pen = d; bx = x; bz = z } }
      if (pen <= .015) break
        const gx = (H(bx + .3, bz) - H(bx - .3, bz)) / .6, gz = (H(bx, bz + .3) - H(bx, bz - .3)) / .6, g = Math.hypot(gx, gz)
        if (g <= .4) break; const ux = gx / g, uz = gz / g, d = clamp(fwd[0] * ux + fwd[1] * uz, -1, 1), into = d * this.v, out = Math.min(pen / g, .5)
          if (into > 3.2) return this.fall('bank', { side: Math.sign(ch * ux + sh * uz) || side, into })
          this.x -= ux * out; this.z -= uz * out; this.lat -= side * out * .5; this.y = Math.min(this.y, H(this.x, this.z) + .01)
          if (into > 0 && !pass) { if (d < .8) this.heading -= Math.sign(ch * ux + sh * uz || 1) * Math.asin(d) * .5; this.v *= d < .8 ? .985 : .90; this.roll *= .9; if (into > .5) { this.wobble = clamp(this.wobble + into * .03, 0, .95); this.event = 'bank' } }
      }
    }
  }
  /** the leg at a standstill. Slower than STAND.slow the foot comes down; pushing puts it back on the pedal first, then the wheel tilts and goes. Steering turns you on the spot in steps: the foot goes ahead, wheel and body follow. true: not riding yet */
  stand(dt, inp) {
    const go = !(inp.brake > 0) && inp.punch > .1
    if (this.airborne || this.v > STAND.slow * 2.2) this.plant = false; else if (this.v < STAND.slow && !go && !this.plant && this.foot < .5) this.plant = true; else if (this.plant && go && !this.stepT) this.plant = false
    const was = this.foot; this.foot = clamp(this.foot + (this.plant ? dt / STAND.down : -dt / STAND.up)); if (!this.foot) { this.footA = this.lift = this.stepT = 0; return false }
    if (this.foot === 1 && was < 1) this.event = 'foot'
    if (this.plant && this.foot === 1 && (this.stepT || Math.abs(inp.steer) > .25)) {
      if (!this.stepT) this.stepDir = Math.sign(inp.steer); const t0 = this.stepT, t = this.stepT = Math.min(1, t0 + dt / STAND.step * (go ? 1.8 : 1)), A = STAND.turn * this.stepDir, body = t => smooth(.40, .98, t)
      this.lift = t < .42 ? Math.sin(Math.PI * t / .42) : 0; if (t0 < .42 && t >= .42) this.event = 'foot'; this.heading = wrapAngle(this.heading + A * (body(t) - body(t0))); this.footA = A * (smooth(0, .42, t) - body(t)); if (t === 1) { this.stepT = 0; this.footA = 0 }
    }
    const h = this.heading + this.footA, x = this.x + Math.cos(h) * this.side * FOOT.x + Math.sin(h) * -FOOT.z, z = this.z + Math.sin(h) * this.side * FOOT.x - Math.cos(h) * -FOOT.z; this.footH = clamp(R.height(x, z) - this.y, -.16, .22)      // a kerb, a slope
    return this.plant || this.foot > .35
  }
  fall(why, info = {}) { this.crash = { why, v: this.v, load: this.load, roll: this.roll, ...info }; return this.crash }
}

/** the next bend that asks for less speed: { d metres to it, v safe speed, dir -1 left 1 right, over = speed now / safe speed there } */
export function bendAhead(r, o = {}) {
  const f = {}, firm = Math.atan((r.have ?? 1) * HOLDS), flat = Math.min(r.scrapeAt - .06, firm), room = firm - flat, k = G * Math.tan(flat) * .86, far = 40 + r.v * 4.5; let best = null
  for (let d = 0; d < far; d += 4) { const c = R.frame(r.s + d, f).curv, c1 = Math.max(1e-5, Math.abs(c)); let v = Math.sqrt(k / c1); if (v < 17) for (let i = 0; i < 5; i++) v = (v + Math.sqrt(G * Math.tan(flat + Math.min(room, hang(v))) * .86 / c1)) / 2; if (v > r.spec.topMph * MPH * .92) { if (best) break; continue } if (!best) best = Object.assign(o, { d, v, dir: Math.sign(c) }); else if (Math.sign(c) !== best.dir) break; else if (v < best.v) best.v = v }
  if (best) best.over = r.v / best.v; return best
}

/** Steers a ride like a careful rider: used by the rival, the benchmark and the tests. */
export class Pilot {
  constructor({ skill = .8, lane = R.LANE, top = 99, calm = true, ahead = .8 } = {}) { this.calm = calm; this.ahead = ahead; this.skill = skill; this.lane = lane; this.top = top * MPH; this.want = lane; this.out = { punch: 0, brake: 0, steer: 0 }; this.weave = 0 }
  drive(r, dt, cars = []) {
    const o = this.out, f = {}, side = Math.min(6.6 * this.skill, 7.4 * Math.tan(r.scrapeAt - .06)); let vmax = Math.min(this.top, r.spec.topMph * MPH)
    let bend = 0, corner = 1e9; for (let d = 0; d < 110; d += 5) { const c0 = R.frame(r.s + d, f).curv, c = Math.abs(c0) / Math.max(.6, 1 - this.lane * c0); if (c > .035 && corner > d) corner = d; if (d < 20 + r.v * 3.2) bend = Math.max(bend, c * r.v * r.v); if (f.path > .3) { const cap = (f.half < 1.5 ? 7.5 : 9) + 3 * this.skill; vmax = Math.min(vmax, Math.sqrt(cap * cap + 2 * 2.6 * Math.max(0, d - 6))) } if (c > .002) vmax = Math.min(vmax, Math.sqrt((f.path > .3 ? side * .72 : side) / c + 2 * 2.9 * Math.max(0, d - 6))); if (R.sandy(r.s + d)) vmax = Math.min(vmax, Math.sqrt(200 + 2 * 2.6 * Math.max(0, d - 6))) }
    // cars: pass a slow one if the other lane stays free long enough, else wait behind it
    let want = this.lane, slow = 1e9; const side0 = Math.sign(this.lane), gapTo = c => { let d = c.s - r.s; if (d < -R.N / 2) d += R.N; if (d > R.N / 2) d -= R.N; return d * side0 }
    for (const c of cars) {
      const d = gapTo(c); if (Math.sign(c.lat) !== side0 || c.dir !== side0 || d < -6.5) continue
      const vc = c.v, gain = Math.max(2.5, Math.min(vmax, Math.max(r.v, vc + 5)) - vc), sight = 16 + Math.max(0, r.v - vc) * 2.6; if (d > sight) continue
      const on = this.pass === c, time = (d + 9) / gain + (on ? .3 : .8), free = corner > Math.max(r.v, vc + gain) * time + (on ? -8 : 6) && !cars.some(q => { const e = gapTo(q); return q.dir !== side0 && e > -6 && e < (r.v + q.v + (on ? 0 : 3)) * time + (on ? 3 : 12) }), out = Math.abs(r.lat - c.lat) > c.hw + (d < 3 ? .2 : .5)   // beside it already: stay out
      if ((free && (bend < 3 || on)) || (out && d < 7) || (on && d < 14)) { this.pass = c; want = cars.some(q => { const e = gapTo(q); return q.dir !== side0 && e > -6 && e < 90 }) ? 0 : -.4 * side0; if (!out && d > 0) slow = Math.min(slow, Math.sqrt(vc * vc + 2 * 3.2 * Math.max(0, d - 5))) }
      else if (d > 0) this.pass = this.pass === c ? null : this.pass, slow = Math.min(slow, d < 8 ? vc * .85 : Math.sqrt(vc * vc + 2 * 3.0 * (d - 8)))
    }
    for (const c of cars) { const o = r.lat - c.lat; if (c.dir === side0 && Math.abs(gapTo(c)) < c.hl + 1.8 && Math.abs(o) > c.hw && Math.abs(o) < 4) want = o > 0 ? Math.max(want, c.lat + c.hw + .6) : Math.min(want, c.lat - c.hw - .6) }      // never into a car beside you
    // another rider beside: stay an arm's length apart, or drop back when there is no room
    const nar = R.frame(r.s + 2, f).half / R.HALF, rl = r.lat / nar, m = this.mate && { dist: this.mate.dist, lat: this.mate.lat / nar, v: this.mate.v }, ahead = m ? m.dist - r.dist : 99; if (ahead > -4 && ahead < 14) {
      if (!this.side || (this.side < 0 && m.lat < 1.2) || (this.side > 0 && m.lat > 1.75)) this.side = m.lat > 1.45 ? -1 : 1
      if (want === this.lane && m.lat > .2) want = clamp(m.lat + this.side * 1.65, .1, 3.05); const near = Math.min(Math.abs(rl - m.lat), Math.abs(want - m.lat)); if (near < 1.4 && ahead > -1.6) slow = Math.min(slow, Math.max(2, m.v - 4 * clamp((5 - ahead) / 2)))
    } else this.side = 0
    vmax = Math.min(vmax, slow); { const go = want - this.want, max = 2.6 - 1.9 * (go * R.frame(r.s + r.v, f).curv < 0 ? smooth(1.5, 4, bend) : 0); this.want += clamp(go, -max * dt, max * dt) }   // slowly outward in a bend: there is little lean left to stop the drift
    if (r.wobble > .22 && this.calm) this.weave = 1.6; this.weave = Math.max(0, this.weave - dt)
    const own = this.line; let extra = 0; if (own) { // a rider's own way of using the road, only with room around
      const room = this.calm && !this.pass && !(ahead > -9 && ahead < 16) && want === this.lane && !cars.some(c => { const d = gapTo(c); return d > -12 && d < 60 }), free = room && r.dig < .1 ? 1 : 0, c = R.frame(r.s + r.v * .8, f).curv
      this.sw = damp(this.sw || 0, free * (1 - smooth(1.2, 2.6, bend)) * smooth(6, 10, r.v), 1.2, dt); this.cut = damp(this.cut || 0, free * Math.sign(c) * smooth(1, 3.5, Math.abs(c) * r.v * r.v), 1.2, dt); this.beat = (this.beat || 0) + dt * 6.283 / (own.every || 4)
      extra = this.sw * (own.sweep || 0) * Math.sin(this.beat) + this.cut * (own.cut || 0) }
    const by = this.pass && Math.abs(gapTo(this.pass) - 3) < 11, tgt = (this.want + extra) * R.frame(r.s + Math.max(3, r.v * .5), f).half / R.HALF + (this.weave > 0 && !by ? Math.sin(r.odo * .16) * 1.0 : 0), look = Math.max(5, r.v * this.ahead), q = R.frame(r.s + look, f)
    const tx = q.x - q.tz * tgt, tz = q.z + q.tx * tgt, e = wrapAngle(Math.atan2(tx - r.x, -(tz - r.z)) - r.heading), yr = 2 * r.v * Math.sin(e) / look
    const roll = Math.atan(r.v * yr / 9.81), c0 = R.frame(r.s, f).curv, track = Math.atan(r.v * r.v * c0 / 9.81) * HELP
    const ask = roll - track * .6, st = clamp(ask / r.lim, -1, 1); o.steer = clamp(r.v < 2.5 ? e * 2 : ask / lerp(r.lim, r.most, st * st), -.88, .88); if (r.dig > .1) o.steer = clamp(o.steer, -.62, .62)      // soft hands on sand
    const dv = vmax - r.v; o.punch = r.load > .87 ? 0 : clamp(dv * .5); o.brake = clamp(-dv * .35 - .22); if (r.wobble > .5 && this.calm) { o.punch = 0; o.brake = .35 }
    return o
  }
}

/** the rival: rides ahead, waits when you drop back, presses when you lead. In the last 600 m the better rider wins, and it is kind at first. level: your wins on this wheel, 0..6 */
/* spec: your wheel, so the race stays fair whatever Gio rides */ export function duel(pilot, spec, me, lead, level = 0, easy = false) {
  const top = spec.topMph * MPH, end = me.dist > R.LENGTH - 600, e = end ? 0 : clamp((15 - lead) / 40, -1, 1), pace = top * (.88 + .03 * level)
  pilot.skill = clamp(.66 + .03 * level + .12 * Math.max(0, e), .55, .84); pilot.top = end ? lerp(Math.max(5, me.v * .88), pace, clamp(level / 4)) : e < 0 ? lerp(pace, Math.max(easy ? 9 : 12, me.v * .96), -e) : pace + .14 * e * top
}
