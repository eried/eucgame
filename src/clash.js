// Two riders meet: who is pushed where, and whether they stay on.
import { clamp } from './util.js'

/** how near two riders come before they touch: half of it is his, shoulder to shoulder and tyre to tyre, metres. From FALL m/s on into each other nobody stays on; below it they bump and shake */
export const TOUCH = { side: .56, ahead: .56 }, FALL = 2.3
const RIDER = 78, BOUNCE = .35

/** r, f: two rides with x, z, heading, v, spec. null: they do not touch. Else n: from f to r, deep: how far they are in each other, into: how fast they come together, and what it does to each of them (r, f: a change of speed, m/s) after the law of momentum */
export function meet(r, f) {
  const dx = r.x - f.x, dz = r.z - f.z; if (dx * dx + dz * dz > 1.5) return null
  const s = Math.sin(f.heading), k = -Math.cos(f.heading), a = dx * s + dz * k, b = dx * -k + dz * s, e = Math.hypot(a / TOUCH.ahead, b / TOUCH.side); if (e >= 1) return null
  let na = a / TOUCH.ahead ** 2, nb = b / TOUCH.side ** 2; const l = Math.hypot(na, nb); if (l < 1e-6) { na = 0; nb = 1 } else { na /= l; nb /= l }
  const nx = na * s - nb * k, nz = na * k + nb * s, vx = Math.sin(r.heading) * r.v - Math.sin(f.heading) * f.v, vz = -Math.cos(r.heading) * r.v + Math.cos(f.heading) * f.v, into = -(vx * nx + vz * nz)
  const m = RIDER + r.spec.mass, M = RIDER + f.spec.mass, j = Math.max(0, into) * (1 + BOUNCE) * m * M / (m + M), give = q => ({ x: nx * j / q, z: nz * j / q }), own = give(m), his = give(-M)
  return { n: { x: nx, z: nz }, deep: (1 - e) * Math.hypot(na * TOUCH.ahead, nb * TOUCH.side), into, r: own, f: his, share: M / (m + M) }
}
/** a touch that is no fall: they slide along each other, lean away and shake */
export function shove(q, dv, into) {
  const s = Math.sin(q.heading), k = -Math.cos(q.heading), on = dv.x * s + dv.z * k, aside = -dv.x * k + dv.z * s; q.v = Math.max(0, q.v + on)
  if (q.v > 1.5) q.heading += clamp(Math.atan2(aside, q.v), -.12, .12); q.rollV += clamp(aside * .9, -1.4, 1.4); q.wobble = clamp(q.wobble + into * .16, 0, .85)
}
/** the lane that leads past somebody who lies at lat, d metres ahead: the side with more room, in his own half of the road */
export function dodge(lane, lat, d, v, half, k = 1) { const by = 1.45 + .45 * k; if (d < -2 || d > 12 + v * 3.5 || Math.abs(lat - lane) > by) return lane; const a = Math.sign(lane), most = half - .6, l = a * lat, within = Math.max(.15, l - by), out = Math.min(most, l + by); return a * (Math.abs(out - l) >= Math.min(1.5, Math.abs(within - l)) ? out : within) }
