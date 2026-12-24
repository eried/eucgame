// Cars: smooth bodies cut from three outlines, windows and lamps painted by position. They keep their lane and brake for riders.
import * as THREE from 'three/webgpu'
import { positionGeometry as pg, normalGeometry as ng, vec2, vec3, float, mix, smoothstep, step, abs, saturate, max, min, uniform, normalize, length } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surfaceNets, smax } from './sdf.js'
import * as R from './road.js'
import { clamp, damp, glide, rng } from './util.js'
import { crackPaint } from './smash.js'

// side outlines [z,y], front at -z. belt = bottom of the windows, ws/rs = windscreen and rear screen [z at belt, z at roof]
const KINDS = {
  sedan: { hw: .90, side: [[-2.28, .34], [-2.30, .62], [-2.05, .80], [-1.05, .95], [-.32, 1.40], [.10, 1.46], [.75, 1.43], [1.55, 1.05], [2.18, 1.00], [2.27, .72], [2.24, .36], [1.9, .24], [-1.9, .24]], belt: .93, roof: 1.45, ws: [-1.02, -.34], rs: [1.52, .80], axle: [-1.36, 1.36], wr: .325 },
  suv: { hw: .94, side: [[-2.24, .42], [-2.28, .78], [-2.10, .98], [-1.10, 1.10], [-.52, 1.62], [-.10, 1.70], [1.50, 1.68], [2.02, 1.18], [2.22, 1.05], [2.24, .60], [2.16, .42], [1.9, .32], [-1.9, .32]], belt: 1.09, roof: 1.68, ws: [-1.08, -.52], rs: [2.00, 1.56], axle: [-1.36, 1.36], wr: .37 },
  pickup: { hw: .97, side: [[-2.62, .50], [-2.66, .92], [-2.50, 1.08], [-1.42, 1.18], [-.86, 1.74], [-.40, 1.82], [.42, 1.80], [.62, 1.22], [2.62, 1.20], [2.66, .62], [2.60, .50], [2.2, .40], [-2.2, .40]], belt: 1.17, roof: 1.80, ws: [-1.40, -.86], rs: [.62, .46], axle: [-1.66, 1.62], wr: .40 }
}
for (const K of Object.values(KINDS)) { const l = K.side.reduce((m, p) => Math.max(m, Math.abs(p[0])), 0); Object.assign(K, { hl: l, hh: K.roof, inner: 0, lamp: [K.hw * .74, K.belt - .165, -l + .02], nose: Math.max(0, K.belt - .98), top: [[-l + .05, K.belt - .10 - Math.max(0, K.belt - .98)], [K.ws[0], K.belt], [K.ws[1], K.roof], [K.rs[1], K.roof], [K.rs[0], K.belt], [l - .05, K.belt]], glass: [1, 3], cab: [K.hw - .06, K.hw - .30] }) }   // what a crash and the lamps need to know
const poly = pts => (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), qx = wx - ex * t, qy = wy - ey * t; d = Math.min(d, qx * qx + qy * qy); const a = y >= ay, b = y < by, c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s } return s * Math.sqrt(d) }
const cache = {}
function carGeo(kind) {
  if (cache[kind]) return cache[kind]
  const K = KINDS[kind], P = poly(K.side), len = K.side.reduce((m, p) => Math.max(m, Math.abs(p[0])), 0)
  const f = (x, y, z) => {
    const over = Math.max(0, y - K.belt + .04), e = Math.max(0, Math.abs(z) - len + .75) / .75, w = K.hw - over * .42 - over * over * .10 - .17 * e * e - Math.max(0, .55 - y) * .10 + .018 * Math.cos((y - .72) * 5) + (y > K.belt - .02 && y < K.belt + .02 ? -.004 : 0)
    let d = smax(P(z, y) - .02, Math.abs(x) - w, .11)
    for (const a of K.axle) { const q = Math.hypot(z - a, y - K.wr) - K.wr * 1.17; d = smax(d, -Math.max(q, K.hw - .34 - Math.abs(x)), .03) }
    return d
  }
  const body = surfaceNets(f, [-1.04, .14, -len - .1], [1.04, K.roof + .1, len + .1], .036)
  // tyre with round shoulders and a sidewall, five double spokes, dark drum behind them
  const wr = K.wr, side = [[.62, .088], [.68, .108], [.80, .116], [.92, .110], [.985, .092], [1, .070]], prof = [...side.map(([r, x]) => [r, -x]), ...side.slice().reverse()].map(([r, x]) => new THREE.Vector2(r * wr, x))
  const wheel = new THREE.LatheGeometry(prof, 44).rotateZ(Math.PI / 2), drum = new THREE.CylinderGeometry(wr * .62, wr * .62, .10, 28).rotateZ(Math.PI / 2), alloy = []
  for (const s of [-1, 1]) {
    alloy.push(new THREE.TorusGeometry(wr * .635, .011, 8, 44).rotateY(Math.PI / 2).translate(s * .092, 0, 0), new THREE.CylinderGeometry(wr * .15, wr * .17, .03, 20).rotateZ(Math.PI / 2).translate(s * .080, 0, 0))
    for (let i = 0; i < 5; i++) for (const o of [-.11, .11]) alloy.push(new THREE.BoxGeometry(.022, wr * .52, .026).translate(s * .078, wr * .37, 0).rotateX(i / 5 * Math.PI * 2 + o))
  }
  // black arch trims, mirrors
  const trim = [], mirror = []
  for (const s of [-1, 1]) {
    for (const a of K.axle) trim.push(new THREE.TorusGeometry(wr * 1.17, .024, 8, 40, Math.PI * 1.06).rotateZ(-Math.PI * .03).rotateY(Math.PI / 2).scale(1.7, 1, 1).translate(s * (K.hw - .028), wr, a))
    mirror.push(new THREE.SphereGeometry(1, 18, 12).scale(.105, .068, .062).translate(s * (K.hw + .045), K.belt + .085, K.ws[0] + .40)); trim.push(new THREE.BoxGeometry(.12, .022, .04).translate(s * (K.hw - .04), K.belt + .045, K.ws[0] + .41))
  }
  return cache[kind] = { body, wheel, drum, rim: mergeGeometries(alloy.map(g => g.toNonIndexed())), trim: mergeGeometries(trim.map(g => g.toNonIndexed())), mirror: mergeGeometries(mirror), K, len }
}
// one material per kind of car, so the browser builds each only once; colour and brake light come from the car itself
const own = (v, k) => uniform(v).onObjectUpdate(({ object }) => object.userData[k]), paints = {}
let shell
const gloss = () => { const m = new THREE.MeshPhysicalNodeMaterial({ metalness: 0, roughness: .5, clearcoat: 1, clearcoatRoughness: .04 }); m.specularIntensity = .35; return m }
function mirrorPaint() { if (!shell) { shell = gloss(); shell.colorNode = own(new THREE.Color(), 'color') } return shell }
function paint(kind) {
  if (paints[kind]) return paints[kind]
  const K = KINDS[kind], { len } = carGeo(kind), m = paints[kind] = gloss(), brake = own(0, 'brake')
  const x = abs(pg.x), y = pg.y, z = pg.z, sideW = step(.62, abs(ng.x)), lin = (a, b) => { const t = y.sub(K.belt).div(K.roof - K.belt); return mix(float(a), float(b), t) }
  const s = (a, b, e = .008) => smoothstep(a - e, a + e, b), rng2 = (v, a, b) => s(a, v).mul(float(1).sub(s(b, v)))
  const wsz = lin(...K.ws), rsz = lin(...K.rs), midz = (K.ws[1] + K.rs[1]) / 2 + .02
  const inS = smoothstep(-.008, .008, z.sub(wsz).sub(.10)).mul(smoothstep(.008, -.008, z.sub(rsz).add(.12))).mul(rng2(y, K.belt + .03, K.roof - .10)), pillar = smoothstep(.05, .035, abs(z.sub(midz)))
  const sideGlass = inS.mul(float(1).sub(pillar)).mul(sideW)
  const endGlass = float(1).sub(sideW).mul(rng2(y, K.belt + .06, K.roof - .06)).mul(smoothstep(K.hw - .13, K.hw - .15, x.add(y.sub(K.belt).mul(.44)))).mul(max(smoothstep(.13, .08, abs(z.sub(wsz))), smoothstep(.13, .08, abs(z.sub(rsz)))))
  const glass = saturate(sideGlass.add(endGlass)), sill = smoothstep(.46, .44, y).add(smoothstep(.10, .09, abs(y.sub(.52))).mul(smoothstep(len - .16, len - .10, abs(z)))).clamp().mul(.85)
  const door = [K.ws[0] + .28, midz, K.rs[0] - .35].reduce((a, v) => a.add(smoothstep(.009, .004, abs(z.sub(v)))), float(0)).mul(sideW).mul(rng2(y, .42, K.belt + .02)).clamp()
  const hy = K.belt - .16, head = smoothstep(-len + .30, -len + .26, z).mul(rng2(y, hy - .075, hy + .055)).mul(smoothstep(K.hw * .52, K.hw * .54, x)), tail = smoothstep(len - .26, len - .22, z).mul(rng2(y, hy - .08, hy + .07)).mul(smoothstep(K.hw * .58, K.hw * .60, x)), grille = smoothstep(-len + .16, -len + .12, z).mul(rng2(y, hy - .20, hy + .03)).mul(smoothstep(K.hw * .5, K.hw * .48, x)), plate = smoothstep(len - .16, len - .12, z).mul(rng2(y, .62, .74)).mul(smoothstep(.27, .25, x))
  const c = own(new THREE.Color(), 'color'); let col = mix(c, vec3(.02), max(sill, max(door.mul(.8), grille))); col = mix(col, vec3(.012, .015, .018), glass); 
  // lamps: two bright cores in a dark housing, a thin day light under them; rows of red at the back
  const core = max(smoothstep(.050, .036, length(vec2(x.sub(K.hw * .66), y.sub(hy - .005)))), smoothstep(.050, .036, length(vec2(x.sub(K.hw * .82), y.sub(hy - .005))))), day = smoothstep(.012, .007, abs(y.sub(hy - .062))), rows = smoothstep(.25, .6, abs(y.mul(52).fract().sub(.5)).mul(2))
  col = mix(col, vec3(.09, .095, .10), head); col = mix(col, vec3(.30, .012, .012), tail); col = mix(col, vec3(.55, .54, .50), plate)
  const dust = smoothstep(.95, .28, y).mul(.34); col = mix(col, vec3(.27, .22, .165), dust.mul(float(1).sub(max(head, tail))))
  m.colorNode = col; m.roughnessNode = mix(mix(float(.5), float(.05), glass), float(.75), max(sill, dust)); m.clearcoatNode = float(1).sub(max(sill, dust.mul(1.6))).clamp(); m.emissiveNode = vec3(1, .95, .86).mul(head.mul(core.mul(own(0, 'beam').mul(60).add(7)).add(day.mul(2)))).add(vec3(1, .03, .01).mul(tail.mul(rows.mul(.8).add(.2)).mul(brake.mul(5).add(own(0, 'hazard').mul(5)).add(.35))))
  crackPaint(m, glass)
  return m
}
const COLORS = [0xb9bdc0, 0x7c1518, 0x1d3557, 0xe6e3da, 0x2b2d30, 0x47614a, 0xb57b28, 0x5d7f9c]

const z4 = () => new THREE.Vector4(0, 0, 0, 0), clean = c => { c.hurt = false; c.smashT = undefined; c.smash = c.dents = null; for (const k of ['c0', 'c1', 'c2', 'd0', 'd1']) c.look[k].set(0, 0, 0, 0) }
/** seeded, so every lap meets the same traffic */
export class Traffic {
  constructor(scene, n = 7) {
    const tyre = new THREE.MeshStandardNodeMaterial({ color: 0x131313, roughness: .9 }), alloy = new THREE.MeshStandardNodeMaterial({ color: 0x9a9da0, roughness: .32, metalness: .85 }), dark = new THREE.MeshStandardNodeMaterial({ color: 0x0c0c0d, roughness: .7 }), plastic = new THREE.MeshStandardNodeMaterial({ color: 0x17181a, roughness: .72 }), r = this.r = rng(42)
    this.cars = Array.from({ length: n }, (_, i) => {
      const kind = ['sedan', 'suv', 'pickup'][i % 3], g = carGeo(kind), o = new THREE.Group(), body = new THREE.Mesh(g.body, paint(kind)), color = new THREE.Color(COLORS[i % COLORS.length]), brake = { get value() { return body.userData.brake }, set value(v) { body.userData.brake = v } }; const look = Object.assign(body.userData, { color, brake: 0, lamp: 1, beam: 0, hazard: 0, c0: z4(), c1: z4(), c2: z4(), d0: z4(), d1: z4() }); body.castShadow = body.receiveShadow = true; const trim = new THREE.Mesh(g.trim, plastic), mirror = new THREE.Mesh(g.mirror, mirrorPaint()); mirror.userData.color = color; mirror.castShadow = trim.receiveShadow = true; o.add(body, trim, mirror)
      const wheels = []; for (const z of g.K.axle) for (const s of [-1, 1]) { const w = new THREE.Group(), a = new THREE.Mesh(g.wheel, tyre), b = new THREE.Mesh(g.rim, alloy); a.castShadow = true; w.add(a, b, new THREE.Mesh(g.drum, dark)); w.position.set(s * (g.K.hw - .12), g.K.wr, z); o.add(w); wheels.push(w) }
      scene.add(o); return { i, o, look, up: 0, wheels, brake, kind, K: g.K, hw: g.K.hw, hl: g.len, hh: g.K.roof, dir: i % 5 < 2 ? 1 : -1, s: 0, lat: 0, v: 14, base: (i % 5 < 2 ? 12 : 17) + r() * 4, nerve: .55 + .5 * ((i * .618) % 1), seen: 0, lock: 0, dodge: 0, dodgeV: 0, light: 0, blow: 0, spin: 0, dive: 0, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0 }
    })
  }
  reset(s, again) { if (!again) this.r = rng(42); let a = 90, b = 60; for (const c of this.cars) { if (c.dir > 0) { c.s = s + a; a += 260 + this.r() * 120 } else { c.s = s + b; b += 120 + this.r() * 140 } c.s = (c.s % R.N + R.N) % R.N; c.v = this.pace(c); c.seen = c.lock = c.dodge = c.dodgeV = c.light = c.blow = 0; clean(c); this.place(c, 0) } }
  place(c, dt) {
    const f = R.frame(c.s), lat = c.lat = c.dir * (R.LANE * 1.02 - .32 * (1 + Math.sin(c.s * .021 + c.i * 2.4)) + c.dodge);   // real drivers wander toward the middle line
    c.x = f.x - f.tz * lat; c.z = f.z + f.tx * lat; c.y = f.y + f.bank * lat; c.up = f.grade * c.dir; c.h = Math.atan2(f.tx, -f.tz) + (c.dir < 0 ? Math.PI : 0); const yaw = c.v > 1 ? Math.atan(c.dodgeV / c.v) : 0; c.h += yaw; c.vx = Math.sin(c.h) * c.v; c.vz = -Math.cos(c.h) * c.v; c.g = c.up
    c.o.position.set(c.x, c.y, c.z); c.o.rotation.set(Math.atan(f.grade) * c.dir - c.dive * .6, -c.h, -Math.atan(f.bank) * c.dir + clamp(f.curv * c.v * c.v * .003 * c.dir, -.03, .03), 'YXZ'); c.spin -= c.v * dt / c.K.wr * (1 - c.lock); c.wheels.forEach((w, i) => { w.rotation.x = c.spin; if (i < 2) w.rotation.y = -f.curv * c.dir * 2.7 - clamp(yaw * 1.6, -.3, .3) })
  }
  /** slows before the bend, not in it: 3.6 m/s2 to the side, 1.8 m/s2 on the way there */
  pace(c) { let v = c.base; for (let d = 0; d < 72; d += 6) { const k = Math.abs(R.CURV[Math.floor(c.s + d * c.dir + R.N) % R.N]); if (k > .004) v = Math.min(v, Math.sqrt(3.6 / k + 3.6 * Math.max(0, d - 6))); if (R.sandy(c.s + d * c.dir)) v = Math.min(v, Math.sqrt(190 + 3.6 * Math.max(0, d - 6))) } return v }
  /** a free piece of road out of sight, for a car that comes back into play */
  spot(c, me) {
    const e = R.frame(me.s), f = {}; for (let k = 0; k < 16; k++) {
      const at = (me.s + 420 + this.r() * 260) % R.N; if (this.cars.some(q => { const d = Math.abs(q.s - at); return q !== c && q.dir === c.dir && Math.min(d, R.N - d) < 45 })) continue
      R.frame(at, f); if (k < 12 && Math.hypot(f.x - e.x, f.z - e.z) < 640) { let hid = false; for (let u = .06; u < 1 && !hid; u += .06) hid = R.height(e.x + (f.x - e.x) * u, e.z + (f.z - e.z) * u) > e.y + 2 + (f.y - e.y - .8) * u; if (!hid) continue }
      c.s = at; c.v = this.pace(c); c.seen = c.dodge = c.dodgeV = c.lock = 0; clean(c); return
    }
  }
  /** riders: rides to avoid; crashed: brake to a stop near s */
  step(dt, me, others, crashed) {
    const riders = [me, ...others]; for (const r of riders) { const w = r.latWas ?? r.lat; r.latWas = r.lat; r.latV = dt ? damp(r.latV || 0, clamp((r.lat - w) / dt, -6, 6), 8, dt) : 0 }
    for (const c of this.cars) {
      let want = this.pace(c), ttc = 99, squeeze = 0
      const home = c.lat - c.dir * c.dodge; for (const r of riders) {
        let d = (r.s - c.s) * c.dir; if (d > R.N / 2) d -= R.N; if (d < -R.N / 2) d += R.N; if (d < -8 || d > 220) continue
        if (c.dir > 0 || crashed) { if (d > 0 && d < 45 && Math.abs(r.lat - c.lat) < 1.9) { const rv = c.dir > 0 && !r.crash ? r.v : 0; want = Math.min(want, rv + clamp((d - c.hl - 2.5) * .5, -4, 20)) } else if (c.dir > 0 && d < 3 && r.v > c.v + 2) squeeze = .35; continue }     // makes room for a rider who passes
        const t = Math.max(0, d - c.hl) / Math.max(4, c.v + r.v), at = r.lat + clamp(r.latV * Math.min(t, .8), -1.6, 1.6); if (d > 0 && Math.min(Math.abs(at - home), Math.abs(r.lat - home)) < c.hw + .55) ttc = Math.min(ttc, t)
      }
      // a rider in this lane: first unsure, then high beams, horn, brakes, and at last the edge of the road
      const alarm = ttc < 5.5; c.seen = alarm ? c.seen + dt : Math.max(0, Math.min(c.seen, c.nerve + .4) - dt); const awake = c.seen - c.nerve, near = ttc < 2 || c.seen % .95 < .55 && c.seen % .275 < .17
      c.light = damp(c.light, alarm && awake > 0 && near ? 1 : 0, alarm && near ? 16 : 11, dt)                                      // a halogen thread needs 0.14 s to heat up
      c.blow = awake > .8 && ttc < 2.9 || c.blow > 0 && c.blow < .45 ? c.blow + dt : c.blow >= .45 && alarm ? c.blow : 0           // a short honk at least, held while you stay there
      const panic = awake > .3 && ttc < 1.1 || c.hurt; if (panic) want = 0; else if (awake > .3 && alarm) want = Math.min(want, c.base * .85)
      glide(c, 'dodge', c.hurt ? c.dodge : panic && c.i % 7 !== 3 ? .55 : squeeze, panic ? 3.6 : 1.3, dt)
      for (const q of this.cars) if (q !== c && q.dir === c.dir) { let d = (q.s - c.s) * c.dir; if (d < -R.N / 2) d += R.N; if (d > 0 && d < 60) want = Math.min(want, q.v + (d - c.hl - q.hl - 4 - c.v * .8) * .35) }
      want = Math.max(0, want); const b = want < c.v - 1; c.brake.value = damp(c.brake.value, b ? 1 : 0, 12, dt); c.lock = damp(c.lock, panic && c.v > 1 ? 1 : 0, 9, dt)
      const dv = clamp((want - c.v) * (panic ? 30 : 1.5), -(3.2 + 4.6 * c.lock), 2.2) * dt; c.v += dv; c.dive = damp(c.dive, dt ? clamp(-dv / dt * .0035, -.008, .028) : 0, 5, dt); c.s = (c.s + c.v * c.dir * dt + R.N) % R.N
      let d = c.s - me.s; if (d < -R.N / 2) d += R.N; if (d > R.N / 2) d -= R.N                                   // bring far cars back into play, out of sight
      if (d < -220 || d > 760) this.spot(c, me)
      c.look.beam = c.light * c.light; c.still = c.hurt && c.v < .5 ? (c.still || 0) + dt : 0; c.look.hazard = damp(c.look.hazard, c.still > .8 && c.still % .72 < .38 ? 1 : 0, 16, dt); if (c.still && c.K.inner) c.brake.value = Math.max(c.brake.value, .3)
      c.o.visible = Math.abs(d) < 620; this.place(c, dt)
    }
  }
  /** first car that touches the ride */
  hit(r) { for (const c of this.cars) { const dx = r.x - c.x, dz = r.z - c.z; if (dx * dx + dz * dz > 16) continue; const s = Math.sin(c.h), k = Math.cos(c.h), lx = dx * k + dz * s, lz = -dx * s + dz * k; if (Math.abs(lx) < c.hw + .26 && lz < c.hl + .28 && -lz < c.hl + .28 + (c.K.nose || 0)) { c.hurt = true; return c } } return null }
}
