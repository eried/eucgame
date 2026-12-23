// Cars: smooth bodies cut from three outlines, windows and lamps painted by position. They keep their lane and brake for riders.
import * as THREE from 'three/webgpu'
import { positionGeometry as pg, normalGeometry as ng, vec2, vec3, float, mix, smoothstep, step, abs, saturate, max, min, uniform, normalize } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surfaceNets, smax } from './sdf.js'
import * as R from './road.js'
import { clamp, damp, lerp, rng } from './util.js'

// side outlines [z,y], front at -z. belt = bottom of the windows, ws/rs = windscreen and rear screen [z at belt, z at roof]
const KINDS = {
  sedan: { hw: .90, side: [[-2.28, .34], [-2.30, .62], [-2.05, .80], [-1.05, .95], [-.32, 1.40], [.10, 1.46], [.75, 1.43], [1.55, 1.05], [2.18, 1.00], [2.27, .72], [2.24, .36], [1.9, .24], [-1.9, .24]], belt: .93, roof: 1.45, ws: [-1.02, -.34], rs: [1.52, .80], axle: [-1.36, 1.36], wr: .325 },
  suv: { hw: .94, side: [[-2.24, .42], [-2.28, .78], [-2.10, .98], [-1.10, 1.10], [-.52, 1.62], [-.10, 1.70], [1.50, 1.68], [2.02, 1.18], [2.22, 1.05], [2.24, .60], [2.16, .42], [1.9, .32], [-1.9, .32]], belt: 1.09, roof: 1.68, ws: [-1.08, -.52], rs: [2.00, 1.56], axle: [-1.36, 1.36], wr: .37 },
  pickup: { hw: .97, side: [[-2.62, .50], [-2.66, .92], [-2.50, 1.08], [-1.42, 1.18], [-.86, 1.74], [-.40, 1.82], [.42, 1.80], [.62, 1.22], [2.62, 1.20], [2.66, .62], [2.60, .50], [2.2, .40], [-2.2, .40]], belt: 1.17, roof: 1.80, ws: [-1.40, -.86], rs: [.62, .46], axle: [-1.66, 1.62], wr: .40 }
}
const poly = pts => (x, y) => { let d = 1e9, s = 1; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), qx = wx - ex * t, qy = wy - ey * t; d = Math.min(d, qx * qx + qy * qy); const a = y >= ay, b = y < by, c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s } return s * Math.sqrt(d) }
const cache = {}
function carGeo(kind) {
  if (cache[kind]) return cache[kind]
  const K = KINDS[kind], P = poly(K.side), len = K.side.reduce((m, p) => Math.max(m, Math.abs(p[0])), 0)
  const f = (x, y, z) => {
    const over = Math.max(0, y - K.belt + .04), e = Math.max(0, Math.abs(z) - len + .75) / .75, w = K.hw - over * .42 - over * over * .10 - .17 * e * e - Math.max(0, .55 - y) * .10 + .018 * Math.cos((y - .72) * 5) + (y > K.belt - .02 && y < K.belt + .02 ? -.004 : 0)
    let d = smax(P(z, y) - .02, Math.abs(x) - w, .11)
    for (const a of K.axle) { const q = Math.hypot(z - a, y - K.wr) - K.wr * 1.17; d = Math.max(d, -Math.max(q, K.hw - .34 - Math.abs(x))); const lip = Math.abs(q) - .02; if (Math.abs(x) > w - .06) d = Math.min(d, Math.max(lip, Math.abs(x) - w - .012, y - 1.0, .22 - y)) }
    return d
  }
  const body = surfaceNets(f, [-1.04, .14, -len - .1], [1.04, K.roof + .1, len + .1], .042)
  const wheel = new THREE.CylinderGeometry(K.wr, K.wr, .22, 28).rotateZ(Math.PI / 2), rim = new THREE.CylinderGeometry(K.wr * .66, K.wr * .62, .232, 20).rotateZ(Math.PI / 2)
  return cache[kind] = { body, wheel, rim, K, len }
}
function paint(kind, color, brake) {
  const K = KINDS[kind], { len } = carGeo(kind), m = new THREE.MeshPhysicalNodeMaterial({ metalness: .25, roughness: .34, clearcoat: 1, clearcoatRoughness: .05 })
  const x = abs(pg.x), y = pg.y, z = pg.z, sideW = step(.62, abs(ng.x)), lin = (a, b) => { const t = y.sub(K.belt).div(K.roof - K.belt); return mix(float(a), float(b), t) }
  const s = (a, b, e = .008) => smoothstep(a - e, a + e, b), rng2 = (v, a, b) => s(a, v).mul(float(1).sub(s(b, v)))
  const wsz = lin(...K.ws), rsz = lin(...K.rs), midz = (K.ws[1] + K.rs[1]) / 2 + .02
  const inS = smoothstep(-.008, .008, z.sub(wsz).sub(.10)).mul(smoothstep(.008, -.008, z.sub(rsz).add(.12))).mul(rng2(y, K.belt + .03, K.roof - .10)), pillar = smoothstep(.05, .035, abs(z.sub(midz)))
  const sideGlass = inS.mul(float(1).sub(pillar)).mul(sideW)
  const endGlass = float(1).sub(sideW).mul(rng2(y, K.belt + .06, K.roof - .06)).mul(smoothstep(K.hw - .13, K.hw - .15, x.add(y.sub(K.belt).mul(.44)))).mul(max(smoothstep(.13, .08, abs(z.sub(wsz))), smoothstep(.13, .08, abs(z.sub(rsz)))))
  const glass = saturate(sideGlass.add(endGlass)), sill = smoothstep(.46, .44, y).add(smoothstep(.10, .09, abs(y.sub(.52))).mul(smoothstep(len - .16, len - .10, abs(z)))).clamp().mul(.85)
  const door = [K.ws[0] + .28, midz, K.rs[0] - .35].reduce((a, v) => a.add(smoothstep(.009, .004, abs(z.sub(v)))), float(0)).mul(sideW).mul(rng2(y, .42, K.belt + .02)).clamp()
  const hy = K.belt - .16, head = smoothstep(-len + .30, -len + .26, z).mul(rng2(y, hy - .075, hy + .055)).mul(smoothstep(K.hw * .52, K.hw * .54, x)), tail = smoothstep(len - .26, len - .22, z).mul(rng2(y, hy - .08, hy + .07)).mul(smoothstep(K.hw * .58, K.hw * .60, x)), grille = smoothstep(-len + .16, -len + .12, z).mul(rng2(y, hy - .20, hy + .03)).mul(smoothstep(K.hw * .5, K.hw * .48, x)), plate = smoothstep(len - .16, len - .12, z).mul(rng2(y, .62, .74)).mul(smoothstep(.27, .25, x))
  const c = vec3(...new THREE.Color(color).toArray()); let col = mix(c, vec3(.02), max(sill, max(door.mul(.8), grille))); col = mix(col, vec3(.012, .015, .018), glass); col = mix(col, vec3(.7), head); col = mix(col, vec3(.35, .01, .01), tail); col = mix(col, vec3(.6), plate)
  m.colorNode = col; m.roughnessNode = mix(mix(float(.34), float(.05), glass), float(.75), sill); m.metalnessNode = mix(float(.25), float(0), max(sill, glass)); m.emissiveNode = vec3(1, .93, .8).mul(head.mul(4.5)).add(vec3(1, .03, .01).mul(tail.mul(brake.mul(5).add(.5))))
  return m
}
const COLORS = [0xb9bdc0, 0x7c1518, 0x1d3557, 0xe6e3da, 0x2b2d30, 0x47614a, 0xb57b28, 0x5d7f9c]

export class Traffic {
  constructor(scene, n = 7) {
    const tyre = new THREE.MeshStandardNodeMaterial({ color: 0x131313, roughness: .9 }), alloy = new THREE.MeshStandardNodeMaterial({ color: 0x8c8f92, roughness: .35, metalness: .8 }), r = this.r = rng(42)
    this.cars = Array.from({ length: n }, (_, i) => {
      const kind = ['sedan', 'suv', 'pickup'][i % 3], g = carGeo(kind), brake = uniform(0), o = new THREE.Group(), body = new THREE.Mesh(g.body, paint(kind, COLORS[i % COLORS.length], brake)); body.castShadow = body.receiveShadow = true; o.add(body)
      const wheels = []; for (const z of g.K.axle) for (const s of [-1, 1]) { const w = new THREE.Group(), a = new THREE.Mesh(g.wheel, tyre), b = new THREE.Mesh(g.rim, alloy); a.castShadow = true; w.add(a, b); w.position.set(s * (g.K.hw - .12), g.K.wr, z); o.add(w); wheels.push(w) }
      scene.add(o); return { o, wheels, brake, kind, K: g.K, hw: g.K.hw, hl: g.len, hh: g.K.roof, dir: i % 5 < 2 ? 1 : -1, s: 0, lat: 0, v: 14, base: 12 + r() * 4, spin: 0, horn: 0, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0 }
    })
  }
  reset(s) { let a = 90, b = 60; for (const c of this.cars) { if (c.dir > 0) { c.s = s + a; a += 260 + this.r() * 120 } else { c.s = s + b; b += 120 + this.r() * 140 } c.s = (c.s % R.N + R.N) % R.N; c.v = c.base; c.horn = 0; c.hurt = false; this.place(c, 0) } }
  place(c, dt) {
    const f = R.frame(c.s), lat = c.lat = R.LANE * c.dir * 1.02; c.x = f.x - f.tz * lat; c.z = f.z + f.tx * lat; c.y = f.y + f.bank * lat; c.h = Math.atan2(f.tx, -f.tz) + (c.dir < 0 ? Math.PI : 0); c.vx = f.tx * c.v * c.dir; c.vz = f.tz * c.v * c.dir
    c.o.position.set(c.x, c.y, c.z); c.o.rotation.set(Math.atan(f.grade) * c.dir, -c.h, -Math.atan(f.bank) * c.dir + clamp(f.curv * c.v * c.v * .003 * c.dir, -.03, .03), 'YXZ'); c.spin -= c.v * dt / c.K.wr; for (const w of c.wheels) w.rotation.x = c.spin
  }
  /** riders: rides to avoid; crashed: brake to a stop near s */
  step(dt, me, others, crashed) {
    for (const c of this.cars) {
      let want = c.base * (1 - clamp(Math.abs(R.frame(c.s + 14 * c.dir).curv) * 14, 0, .42)); c.horn = Math.max(0, c.horn - dt)
      for (const r of [me, ...others]) { let d = (r.s - c.s) * c.dir; if (d > R.N / 2) d -= R.N; if (d < -R.N / 2) d += R.N; if (d > 0 && d < 45 && Math.abs(r.lat - c.lat) < 1.9) { const rv = c.dir > 0 ? r.v : 0, gap = d - c.hl - 2.5; if (c.dir > 0 || crashed) want = Math.min(want, rv + clamp(gap * .5, -4, 20)); else { if (d < 38 && !c.horn) c.horn = 2.5, c.honk = true; want = Math.min(want, 7) } } }
      for (const q of this.cars) if (q !== c && q.dir === c.dir) { let d = (q.s - c.s) * c.dir; if (d < -R.N / 2) d += R.N; if (d > 0 && d < 22) want = Math.min(want, q.v - 1) }
      if (c.hurt) want = 0                                                                                         // hit someone: stop
      want = Math.max(0, want); const b = want < c.v - 1; c.brake.value = damp(c.brake.value, b ? 1 : 0, 12, dt); c.v += clamp(want - c.v, -8 * dt, 2.2 * dt); c.s = (c.s + c.v * c.dir * dt + R.N) % R.N
      let d = c.s - me.s; if (d < -R.N / 2) d += R.N; if (d > R.N / 2) d -= R.N                                   // bring far cars back into play, out of sight
      if (d < -220) c.s = (me.s + 420 + this.r() * 260) % R.N; else if (d > 760) c.s = (me.s + 520) % R.N
      c.o.visible = Math.abs(d) < 620; this.place(c, dt)
    }
  }
  /** first car that touches the ride */
  hit(r) { for (const c of this.cars) { const dx = r.x - c.x, dz = r.z - c.z; if (dx * dx + dz * dz > 16) continue; const s = Math.sin(c.h), k = Math.cos(c.h), lx = dx * k + dz * s, lz = -dx * s + dz * k; if (Math.abs(lx) < c.hw + .26 && Math.abs(lz) < c.hl + .28) { c.hurt = true; return c } } return null }
}
