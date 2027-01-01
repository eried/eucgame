// He looks at his phone and rides on by himself: slowly, in his lane, and he stops before anything that is in the way.
import * as R from './road.js'
import { clamp, damp, lerp, smooth, wrapAngle } from './util.js'
import { PHONE_RIDE } from './settings.js'

const G = 9.81, far = (s, d) => R.along ? R.along(s, d) : s + d
export class Careful {
  constructor() { this.out = { punch: 0, brake: 0, steer: 0 }; this.f = {}; this.top = null }
  /** hands on: the next time he starts from the speed he has then */
  free() { this.top = null }
  /** cars: the traffic, things: what stands near by (x, z, r), other: the second rider or null */
  drive(r, dt, cars, things, other) {
    const o = this.out, f = this.f, own = R.frame(r.s, f), way = Math.cos(r.heading - Math.atan2(own.tx, -own.tz)) < 0 ? -1 : 1, half = own.half
    if (this.top === null) { this.top = r.v; this.stays = r.v < 2; this.lane = clamp(r.lat, -half + .7, half - .7) }
    this.top = Math.max(PHONE_RIDE.speed, this.top - PHONE_RIDE.slow * dt); let vmax = this.stays ? 0 : this.top
    // his lane: on the right side of a street, where he was on a path
    const lane = half > 2.2 ? way * clamp(R.TOWN ? half * .5 : Math.abs(R.LANE), .5, half - .7) : 0; this.lane = damp(this.lane, lane, .35, dt)
    for (let d = 3; d < 12 + r.v * 4; d += 3) { const c = Math.abs(R.frame(far(r.s, d * way), f).curv); if (c > .002) vmax = Math.min(vmax, Math.sqrt(3.2 / c + 2 * 2.2 * Math.max(0, d - 4))) }
    if (R.TOWN) { const left = Math.abs(far(r.s, way * 40) - r.s); if (left < 39.5) vmax = Math.min(vmax, Math.sqrt(2 * 2 * Math.max(0, left - 2.5))) }      // where the street ends somebody has to decide
    const s = Math.sin(r.heading), k = -Math.cos(r.heading), block = (x, z, wide, v, room) => { const dx = x - r.x, dz = z - r.z, a = dx * s + dz * k, b = Math.abs(-dx * k + dz * s); if (a > 0 && a < 8 + r.v * 3.2 && b < wide + .55) vmax = Math.min(vmax, Math.sqrt(v * v + 2 * 2.6 * Math.max(0, a - room))) }
    for (const c of cars) block(c.x, c.z, c.hw, Math.max(0, c.vx * s + c.vz * k), c.hl + 2.2); for (const q of things) if (!q.gone) block(q.x, q.z, q.r, 0, q.r + 1.1); if (other && !other.crash) block(other.x, other.z, .5, Math.max(0, other.v * Math.cos(other.heading - r.heading)), 2.5)
    const look = Math.max(4.5, r.v * .85), q = R.frame(far(r.s, look * way), f), lat = clamp(this.lane, -q.half + .5, q.half - .5), e = wrapAngle(Math.atan2(q.x - q.tz * lat - r.x, r.z - q.z - q.tx * lat) - r.heading), roll = Math.atan(r.v * 2 * r.v * Math.sin(e) / look / G), c0 = R.frame(r.s, f).curv * way, ask = roll - Math.atan(r.v * r.v * c0 / G) * (r.help ?? 0), st = clamp(ask / r.lim, -1, 1)
    o.steer = clamp(r.v < 2.5 ? e * 2 : ask / lerp(r.lim, r.most, st * st), -.7, .7) * smooth(.3, 1, r.v); const dv = vmax - r.v; o.punch = r.load > .8 || vmax < .6 ? 0 : clamp(dv * .4, 0, .4); o.brake = vmax < .3 && r.v < 1 ? .5 : clamp(-dv * .5 - .05); return o
  }
}
