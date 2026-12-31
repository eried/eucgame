// Cars in a town: each one follows its street, turns into another one where that ends, keeps its distance, gives way, and stops for a rider with horn and lights. Slow and strict.
// Everything is asked of positions, not of metres along a loop: the rider may come from any side.
import * as R from './streets.js'
import { meets } from './ways.js'
import { clamp, damp, glide } from './util.js'

/** metres a second on each kind of street, in the order of R.KINDS; 0: no cars there */
const LIMIT = [16, 13.5, 12.5, 11.5, 9.5, 8.5, 5, 0, 5, 13, 12, 0], CROSS = 3.4, NEAR = 170, FAR = 430
const road = c => R.ROADS[R.ROAD[Math.floor(c.s)]], wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
/** to the right of the middle: half of what the street leaves, not out in the slush */
export const side = c => c.dir * (Math.min(R.WIDE[Math.floor(c.s)] * .52, 1.9) + c.dodge)
/** the speed for the bends and the end of the street ahead */
function pace(c) { const i = Math.floor(c.s), q = road(c); let v = (LIMIT[R.KIND[i]] || 5) * (.88 + .16 * c.nerve); for (let d = 0; d < 40; d += 5) { const k = Math.abs(R.CURV[Math.floor(clamp(c.s + d * c.dir, q.a, q.b))]); if (k > .008) v = Math.min(v, Math.sqrt(3 / k + 3.2 * Math.max(0, d - 5))) } const e = c.dir > 0 ? q.b - c.s : c.s - q.a; return Math.min(v, Math.sqrt(CROSS * CROSS + 3.2 * Math.max(0, e - 5))) }
/** somewhere near the rider, but not where it can be seen to appear */
export function spawn(c, me, cars, r, far = 0) {
  const fx = Math.sin(me.heading), fz = -Math.cos(me.heading); for (let t = 0; t < 14; t++) {
    const a = r() * 6.283, d = (far || NEAR) + r() * 190, x = me.x + Math.sin(a) * d, z = me.z - Math.cos(a) * d, l = [...R.within(x - 24, z - 24, 48)]; if (!l.length) continue; const q = R.ROADS[l[r() * l.length | 0]]; let s = -1, best = 1e9; for (let i = q.a; i <= q.b; i += 6) { const e = (R.X[i] - x) ** 2 + (R.Z[i] - z) ** 2; if (e < best) { best = e; s = i } }
    if (!LIMIT[R.KIND[s]] || R.KIND[s] === 8 || q.b - q.a < 50) continue; const dx = R.X[s] - me.x, dz = R.Z[s] - me.z, m = Math.hypot(dx, dz); if (m < (far ? 25 : 120) || !far && m < 270 && (dx * fx + dz * fz) / m > .25) continue; if (cars.some(o => o !== c && o.on && Math.hypot(o.x - R.X[s], o.z - R.Z[s]) < 26)) continue
    c.s = clamp(s, q.a + 2, q.b - 2); c.dir = r() < .5 ? 1 : -1; c.v = pace(c) * .9; c.on = true; c.off = c.stuck = c.seen = c.dodge = c.dodgeV = c.lock = c.light = c.blow = 0; return true
  } c.on = false; return false
}
/** round the corner into one of the streets that meet here. The jump to its lane is spread over the next second (off) */
function corner(c, r) {
  const id = R.ROAD[Math.floor(c.s)], q = R.ROADS[id], ways = []; for (const [k, s] of meets(id, c.dir > 0)) { const n = R.ROADS[k], i = Math.floor(s); if (!LIMIT[R.KIND[i]] || R.KIND[i] === 8) continue; if (n.b - s > 40) ways.push([s, 1]); if (s - n.a > 40) ways.push([s, -1]) }
  const x = c.x, z = c.z, h = c.h; if (!ways.length) { c.on = false; return } const [s, dir] = ways[r() * ways.length | 0]; c.s = s + dir * 3; c.dir = dir; const f = R.frame(c.s), l = side(c); c.off = 1; c.ox = x - (f.x - f.tz * l); c.oz = z - (f.z + f.tx * l); c.oh = wrap(h - Math.atan2(f.tx * dir, -f.tz * dir))
}
export function drive(T, dt, me) {
  const r = T.r, cars = T.cars
  for (const c of cars) {
    const away = Math.hypot(c.x - me.x, c.z - me.z); if (!c.on || away > FAR || c.stuck > 14 && away > 60) { if (!spawn(c, me, cars, r)) { c.o.visible = false; c.x = c.z = 1e7; continue } T.clean(c) }
    let want = pace(c), alarm = false, panic = false; const sn = Math.sin(c.h), cs = Math.cos(c.h), at = (x, z) => { const dx = x - c.x, dz = z - c.z; return [dx * sn - dz * cs, dx * cs + dz * sn] }
    for (const o of cars) if (o !== c && o.on) { const [f, l] = at(o.x, o.z); if (f < 0 || f > 36) continue; const same = Math.cos(o.h - c.h), gap = f - c.hl - o.hl - 2.2; if (Math.abs(l) < 1.7 && same > .3) want = Math.min(want, o.v + (gap - c.v * .7) * .4); else if (same < .7 && same > -.7 && f < 14 && Math.abs(l) < 6 && (o.i < c.i || Math.abs(l) < 1.6)) want = Math.min(want, Math.max(0, (f - c.hl - 3.4) * .5)) }
    { const [f, l] = at(me.x, me.z), vx = Math.sin(me.heading) * me.v, vz = -Math.cos(me.heading) * me.v, fv = vx * sn - vz * cs, lv = vx * cs + vz * sn, t = Math.max(0, f - c.hl) / Math.max(1.5, c.v - fv), l1 = l + clamp(lv, -5, 5) * Math.min(t, 1.2), in0 = Math.abs(l) < c.hw + .55, in1 = Math.abs(l1) < c.hw + .5
      if (f > 0 && f < 45 && (in0 || in1 && t < 2.2)) { const gap = f - c.hl - 1.6; want = Math.min(want, Math.max(0, Math.max(0, fv) + (gap - c.v * .55) * .55)); alarm = fv < 2 && t < 3.6; panic = t < 1.15 && c.v - fv > 3 } }
    let wait = false; for (const h of T.herds || []) if (h.state === 'cross') { const [f, l] = at(h.x, h.z); if (f > c.hl + 9 && f < 70 && Math.abs(l) < 12) { want = Math.min(want, Math.max(0, (f - c.hl - 13) * .45)); wait = true } }
    for (const d of T.deer || []) { const [f, l] = at(d.x, d.z); if (f < -c.hl || f > 46) continue; const lv = (Math.sin(d.a) * cs - Math.cos(d.a) * sn) * d.v, to = l + lv * 3.5; if (Math.abs(l) < c.hw + 1.2 || l * to < 0 || Math.abs(to) < c.hw + .9 || d.cross && Math.abs(l) < 8) { want = Math.min(want, Math.max(0, (f - c.hl - 5) * .45)); wait = true } }      // reindeer on the road: everybody waits until the last one is over
    c.seen = alarm ? c.seen + dt : Math.max(0, Math.min(c.seen, c.nerve + .4) - dt); const awake = c.seen - c.nerve * .7, flash = c.seen % .95 < .55 && c.seen % .275 < .17; c.light = damp(c.light, alarm && awake > 0 && flash ? 1 : 0, alarm ? 16 : 11, dt); c.blow = awake > .5 && alarm && c.seen % 3.2 < 1.4 || c.blow > 0 && c.blow < .45 ? c.blow + dt : 0
    if (c.hurt) want = 0; glide(c, 'dodge', c.hurt ? c.dodge : panic ? .35 : 0, 1.6, dt); want = Math.max(0, want); const b = want < c.v - .6; c.brake.value = damp(c.brake.value, b || c.v < .4 ? 1 : 0, 12, dt); c.lock = damp(c.lock, panic && c.v > 1 ? 1 : 0, 9, dt)
    const dv = clamp((want - c.v) * (panic ? 30 : 1.8), -(3.4 + 4.4 * c.lock), 1.9) * dt; c.v += dv; c.dive = damp(c.dive, dt ? clamp(-dv / dt * .0035, -.008, .028) : 0, 5, dt); c.stuck = c.v < .3 && !wait ? c.stuck + dt : 0
    c.s += c.v * c.dir * dt; const q = road(c), id = q; if (c.dir > 0 ? c.s >= id.b - 2.5 : c.s <= id.a + 2.5) corner(c, r); if (!c.on) { c.o.visible = false; c.x = c.z = 1e7; continue } c.off = Math.max(0, c.off - dt * Math.max(.25, c.v / 6))
    c.look.beam = c.light * c.light; c.still = c.hurt && c.v < .5 ? (c.still || 0) + dt : 0; c.look.hazard = damp(c.look.hazard, c.still > .8 && c.still % .72 < .38 ? 1 : 0, 16, dt); c.look.lamp = 1; c.o.visible = away < 420; T.place(c, dt); c.detail(away)
  }
}
