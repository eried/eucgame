// The camera that picks its own height: low on a free straight, normal most of the time, and higher the closer a fast bend, a car or something in the way comes.
import * as R from './road.js'
import { AUTO_LENS as A } from './settings.js'

const far = (s, d) => R.along ? R.along(s, d) : s + d, mid = (v, l) => { let n = l[0] < l[1] ? v : -v, q = l.map(x => l[0] < l[1] ? x : -x); if (n <= q[0]) return 1; for (let i = 1; i < q.length; i++) if (n < q[i]) return i + (n - q[i - 1]) / (q[i] - q[i - 1]); return q.length } /* the same as a height between the places: 1 normal, 1.5 half way to raised */, rank = (v, l) => l.reduce((n, m, i) => v >= m ? i + 1 : n, 0), soon = (t, l) => l.reduce((n, m, i) => t <= m ? i + 1 : n, 0)
export class AutoLens {
  constructor() { this.f = {}; this.reset() }
  reset() { this.at = this.want = this.need = this.high = 1; this.rest = 0; this.wait = this.calm = this.held = 0; this.left = 99 }
  /** this.high: where the camera really goes, also between two places, so it rises a little for an easy bend or a car far off and more for what is near.
   *  the place in HEIGHTS that suits what lies ahead. cars: the traffic, things: what stands near by (x, z, r), other: the second rider or null; plain: eyes on something else, stay normal */
  step(r, dt, cars, things, other, plain = false) {
    if (plain) { this.want = this.need = 1; this.calm = 0 } else if ((this.wait -= dt) <= 0) { this.wait = .1; this.want = this.look(r, cars, things, other) }
    this.held += dt; this.left += dt; if (this.want > this.at) { if (!this.at) this.left = 0; this.at = this.want; this.calm = this.held = 0 } else if (this.want === this.at) this.calm = 0
    else if ((this.calm += dt) > (this.at > 1 ? A.down : this.left < 20 ? 7 /* it has just come up from there: no up and down while two ride side by side */ : A.low)) { this.at--; this.calm = this.held = 0 } const to = this.at ? this.need : 0; if (to >= this.high) { this.high = to; this.rest = 0 } else if ((this.rest += dt) > A.hold) this.high = Math.max(to, this.high - A.sink * dt); return this.at      // up at once, down one place at a time and only when it has been quiet for a while
  }
  look(r, cars, things, other) {
    const f = this.f, v = r.v, own = R.frame(r.s, f), way = Math.cos(r.heading - Math.atan2(own.tx, -own.tz)) < 0 ? -1 : 1; if (v < A.slow || r.airborne || r.wobble > .15 || Math.abs(r.lat) > own.half + .4) { this.need = 1; return 1 } let turn = 1, near = 1
    // bends: how hard they push to the side at this speed, and how many seconds away they are
    let bend = 0; const wait9 = this.at ? A.free : 1, end = Math.min(230, v * A.bendIn[0] * wait9) /* to go low the road must be free for much longer than what lifts it: it sank, and rose again a moment later */; for (let d = 0; d < end; d += 6) { const c = Math.abs(R.frame(far(r.s, d * way), f).curv), g = v * v * c, t = d / v; turn = Math.max(turn, Math.min(mid(g, A.bend), mid(t, A.bendIn))); bend = Math.max(bend, Math.min(rank(g, A.bend), soon(t / wait9, A.bendIn.slice(0, 1)) + soon(t, A.bendIn.slice(1)))) }
    // what is in his way, or comes past close to it
    const s = Math.sin(r.heading), k = -Math.cos(r.heading); let block = 0; /* somebody ahead who rides just as fast: never an obstacle by time, but he hides the road */ const tail = (gap, along) => { if (gap > 0 && along > 2) near = Math.max(near, mid(gap / v, A.tail)), block = Math.max(block, gap < v * A.tail[1] ? 2 : gap < v * A.tail[0] ? 1 : 0) }, seen9 = this.at ? A.clear : 1, see = (x, z, wide, long, along, beside) => { const dx = x - r.x, dz = z - r.z, a = dx * s + dz * k - long, b = Math.abs(-dx * k + dz * s), close = v - along; if (a < -long * 2) return; if (b < wide + .9) tail(a, along); if (close < .8) return; const t = Math.max(0, a) / close; if (t > A.carIn[0] * seen9) return; const q = wide + .8 + a * .02; near = Math.max(near, b < q ? mid(t, A.carIn) : b < q + 3 ? Math.min(A.pass, mid(t, A.carIn)) : 1); block = Math.max(block, b < q ? Math.max(1, soon(t, A.carIn)) : beside && b < q + 2.6 && t < 3 ? 1 : 0) }
    /* on a loop everything is measured along the road: across a bend every car on the other side seemed to come straight at him, and every tree beside the road to stand in his way */
    const on = (s9, lat, wide, long, along) => { const d = ((s9 - r.s) * way % R.LENGTH + R.LENGTH * 1.5) % R.LENGTH - R.LENGTH / 2 - long, close = v - along, t = Math.max(0, d) / close; if (Math.abs(lat - r.lat) < wide + .7) tail(d, along); if (d > -long * 2 && close > .8 && t < A.carIn[0] * seen9) near = Math.max(near, Math.abs(lat - r.lat) < wide + .7 ? mid(t, A.carIn) : Math.min(A.pass, mid(t, A.carIn))), block = Math.max(block, Math.abs(lat - r.lat) < wide + .7 ? Math.max(1, soon(t, A.carIn)) : 1) }
    for (const c of cars) if (c.lat === undefined || R.TOWN) see(c.x, c.z, c.hw, c.hl, c.vx * s + c.vz * k, false); else on(c.s, c.lat, c.hw, c.hl, c.v * c.dir * way)
    for (const q of things) { if (q.gone) continue; const p = R.project(q.x, q.z, r.s); if (Math.abs(p.lat) - q.r > p.f.half + .2) continue; if (R.TOWN) see(q.x, q.z, q.r, q.r, 0, false); else if (Math.abs(p.lat - r.lat) < q.r + 1.2) on(p.s, p.lat, q.r, q.r, 0) }
    if (other && !other.crash) { const o = other.v * Math.cos(other.heading - r.heading); if (R.TOWN) see(other.x, other.z, .5, .5, o, true); else on(other.s, other.lat, .35, .5, o) }
    if (R.TOWN && Math.abs(far(r.s, way * v * 3) - r.s) < v * 3 - .5) block = Math.max(block, 1)      // the street ends ahead
    if (v < (R.TOWN ? A.town : A.fast)) block = Math.max(block, 1)      // low is for speed: between parked cars and corners one wants to see
    this.need = Math.min(3, turn + near - 1); return Math.min(3, bend > 1 && block > 1 ? 3 : Math.max(bend, block))
  }
}
