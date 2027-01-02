// The camera that picks its own height: low on a free straight, normal most of the time, and higher the closer a fast bend, a car or something in the way comes.
import * as R from './road.js'
import { AUTO_LENS as A } from './settings.js'

const far = (s, d) => R.along ? R.along(s, d) : s + d, rank = (v, l) => l.reduce((n, m, i) => v >= m ? i + 1 : n, 0), soon = (t, l) => l.reduce((n, m, i) => t <= m ? i + 1 : n, 0)
export class AutoLens {
  constructor() { this.f = {}; this.reset() }
  reset() { this.at = this.want = 1; this.wait = this.calm = this.held = 0 }
  /** the place in HEIGHTS that suits what lies ahead. cars: the traffic, things: what stands near by (x, z, r), other: the second rider or null; plain: eyes on something else, stay normal */
  step(r, dt, cars, things, other, plain = false) {
    if (plain) { this.want = 1; this.calm = 0 } else if ((this.wait -= dt) <= 0) { this.wait = .1; this.want = this.look(r, cars, things, other) }
    this.held += dt; if (this.want > this.at) { this.at = this.want; this.calm = this.held = 0 } else if (this.want === this.at) this.calm = 0
    else if ((this.calm += dt) > (this.at > 1 ? A.down : A.low)) { this.at--; this.calm = this.held = 0 } return this.at      // up at once, down one place at a time and only when it has been quiet for a while
  }
  look(r, cars, things, other) {
    const f = this.f, v = r.v, own = R.frame(r.s, f), way = Math.cos(r.heading - Math.atan2(own.tx, -own.tz)) < 0 ? -1 : 1; if (v < A.slow || r.airborne || r.wobble > .15 || Math.abs(r.lat) > own.half + .4) return 1
    // bends: how hard they push to the side at this speed, and how many seconds away they are
    let bend = 0; const end = Math.min(190, v * A.bendIn[0] * 1.5) /* to go low the road must be free for half as long again as what lifts it */; for (let d = 0; d < end; d += 5) { const c = Math.abs(R.frame(far(r.s, d * way), f).curv), g = v * v * c, t = d / v; bend = Math.max(bend, Math.min(rank(g, A.bend), soon(this.at ? t / 1.5 : t, A.bendIn.slice(0, 1)) + soon(t, A.bendIn.slice(1)))) }
    // what is in his way, or comes past close to it
    const s = Math.sin(r.heading), k = -Math.cos(r.heading); let block = 0; const see = (x, z, wide, long, along, beside) => { const dx = x - r.x, dz = z - r.z, a = dx * s + dz * k - long, b = Math.abs(-dx * k + dz * s), close = v - along; if (a < -long * 2 || close < .8) return; const t = Math.max(0, a) / close; if (t > A.carIn[0]) return; const q = wide + .8 + a * .02; block = Math.max(block, b < q ? soon(t, A.carIn) : beside && b < q + 2.6 && t < 3 ? 1 : 0) }
    for (const c of cars) if (c.lat === undefined || R.TOWN) see(c.x, c.z, c.hw, c.hl, c.vx * s + c.vz * k, false); else { /* on a loop measured along the road: across a bend every car on the other side seemed to come straight at him */ const d = ((c.s - r.s) * way % R.LENGTH + R.LENGTH * 1.5) % R.LENGTH - R.LENGTH / 2 - c.hl, close = v - c.v * c.dir * way, t = Math.max(0, d) / close; if (d > -c.hl * 2 && close > .8 && t < A.carIn[0]) block = Math.max(block, Math.abs(c.lat - r.lat) < c.hw + .7 ? soon(t, A.carIn) : 1) } for (const q of things) if (!q.gone) see(q.x, q.z, q.r, q.r, 0, false); if (other && !other.crash) see(other.x, other.z, .5, .5, other.v * Math.cos(other.heading - r.heading), true)
    if (R.TOWN && Math.abs(far(r.s, way * v * 3) - r.s) < v * 3 - .5) block = Math.max(block, 1)      // the street ends ahead
    return Math.min(3, bend > 1 && block > 1 ? 3 : Math.max(bend, block))
  }
}
