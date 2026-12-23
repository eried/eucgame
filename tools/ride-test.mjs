// Rides without a screen: a lap in traffic on each wheel, then every way to crash, each reached by inputs alone.
import { readFileSync } from 'node:fs'
globalThis.self ??= globalThis
const THREE = await import('three/webgpu'), R = await import('../src/road.js'), { Ride, Pilot } = await import('../src/euc.js'), { Ragdoll } = await import('../src/ragdoll.js'), { Poser } = await import('../src/rider.js'), { Traffic } = await import('../src/traffic.js'), { keySteer } = await import('../src/input.js')
const specs = JSON.parse(readFileSync(new URL('../public/wheels/wheels.json', import.meta.url))), dt = 1 / 120, only = process.argv[2]
let bad = 0; const check = (ok, name, info) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name.padEnd(16) + info) }

// laps
if (!only || only === 'laps') for (const w in specs) for (let k = 0; k < 4; k++) {
  const r = new Ride(specs[w]), p = new Pilot({ skill: .68 }), t = new Traffic(new THREE.Scene(), 7); for (let i = 0; i < k * 11; i++) t.r(); r.reset(60); t.reset(60)
  let time = 0, top = 0, load = 0, wob = 0, off = 0, inp; for (let i = 0; r.dist < R.LENGTH && time < 400 && !r.crash; i++) {
    if (i % 2 === 0) { inp = p.drive(r, dt * 2, t.cars); t.step(dt * 2, r, [], false) } r.step(dt, inp); const c = t.hit(r); if (c && !r.crash) r.fall('car', { cv: new THREE.Vector3(c.vx, 0, c.vz), c })
    time += dt; top = Math.max(top, r.mph); load = Math.max(load, r.load); wob = Math.max(wob, r.wobble); if (Math.abs(r.lat) > R.HALF) off += dt
  }
  check(!r.crash && off < 1, `lap ${w} ${k + 1}`, `${time.toFixed(1)} s, top ${top.toFixed(1)} mph, load ${load.toFixed(2)}, wobble ${wob.toFixed(2)}, off road ${off.toFixed(1)} s, battery ${(r.soc * 100).toFixed(0)}%` + (r.crash ? `, crash: ${r.crash.why} at ${r.dist | 0} m, lat ${r.lat.toFixed(1)}, ${r.mph | 0} mph${r.crash.c ? `, car dir ${r.crash.c.dir} lat ${r.crash.c.lat.toFixed(1)} v ${r.crash.c.v.toFixed(1)}` : ''}` : ''))
}

// a person on a keyboard: keys are on or off, and 0.15 s late
if (!only || only === 'keys') for (const w in specs) {
  const r = new Ride(specs[w]), p = new Pilot({ skill: .5, top: w === 'v14' ? 40 : 55, ahead: 1.25 }), late = []; r.reset(60); let t = 0, off = 0, key = { punch: 0, brake: 0, steer: 0 }
  for (let i = 0; r.dist < R.LENGTH && t < 400 && !r.crash; i++, t += dt) { const o = p.drive(r, dt), on = (v, was) => Math.abs(v) > (was ? .22 : .42) ? Math.sign(v) : 0; late.push([on(o.punch), on(o.brake), Math.abs(o.steer) < .1 ? 0 : o.steer > 0 ? +(key.steer < o.steer - .05) : -(key.steer > o.steer + .05)]); if (late.length > 18) { const k = late.shift(); key = { punch: k[0], brake: k[1], steer: keySteer(key.steer, k[2], dt) } } r.step(dt, key); if (Math.abs(r.lat) > R.HALF) off += dt }
  check(!r.crash && off < 4, 'keys ' + w, `${t.toFixed(1)} s, off road ${off.toFixed(1)} s${r.crash ? ', crash: ' + r.crash.why + ' at ' + (r.dist | 0) + ' m, ' + (r.mph | 0) + ' mph' : ''}`)
}

// crashes: [wheel, start, speed m/s, inputs(ride, time, pilot inputs)]
const straight = (() => { let best = 0, at = 0, n = 0; for (let s = 0; s < R.N * 2; s++) { if (Math.abs(R.frame(s).curv) < .0035) { if (++n > best) { best = n; at = s - n + 1 } } else n = 0 } return at % R.N })(), railed = R.RAIL[1].findIndex((v, i) => v && R.RAIL[1][(i + 40) % R.N])
const open = (() => { for (let s = 0; s < R.N; s += 5) { let ok = true; for (let k = 0; k < 70 && ok; k++) ok = !R.railAt((s + k) % R.N, 6) && Math.abs(R.frame(s + k).curv) < .01; if (ok) return s } return 0 })()
const CASES = {
  cutout: ['v14', straight, 8, (r, t, p) => ({ steer: p.steer, punch: 1, brake: 0 })],
  wobble: ['v14', straight, 19, (r, t, p) => ({ steer: p.steer * .8, punch: r.load < .84 ? p.punch : 0, brake: 0 })],
  scrape: ['v14', straight, 4.8, (r, t) => ({ punch: r.v < 4.8 ? .5 : 0, brake: 0, steer: -1 }), 3.9],
  washout: ['v14', open, 9, (r, t) => ({ punch: r.v < 9 ? .4 : 0, brake: 0, steer: r.lat < 7 && !r.turned ? .35 : (r.turned = 1) })],
  rail: ['v14', railed, 12, (r, t) => ({ punch: .3, brake: 0, steer: t < .5 ? .8 : 0 })],
  car: ['v14', 60, 8, (r, t, p) => ({ ...p, steer: p.steer })]
}
if (only !== 'laps' && only !== 'keys') for (const k in CASES) {
  if (only && only !== k) continue
  const [w, s, v, f, lat] = CASES[k], r = new Ride(specs[w]), p = new Pilot({ skill: .8, lane: k === 'car' ? -R.LANE : R.LANE, calm: false }), po = new Poser(), T = k === 'car' ? new Traffic(new THREE.Scene(), 7) : null; r.reset(s, lat ?? p.lane, v); T?.reset(s); let t = 0
  for (; !r.crash && t < 60; t += dt) { r.step(dt, f(r, t, p.drive(r, dt, []))); if (Math.round(t / dt) % 2) { po.update(r, 1 / 60); T?.step(1 / 60, r, [], false) } const c = T?.hit(r); if (c && !r.crash) r.fall('car', { cv: new THREE.Vector3(c.vx, 0, c.vz) }) }
  if (!r.crash) { check(false, k, `no crash, ${r.mph | 0} mph, wobble ${r.wobble.toFixed(2)}, lat ${r.lat.toFixed(1)}`); continue }
  const why = r.crash.why, d = new Ragdoll(r.spec); d.start(po, r, r.crash); let nan = false, gap = 0, t0 = performance.now(), low = 9
  for (let i = 0; i < 420; i++) { T?.step(1 / 60, r, [], true); d.step(1 / 60, T ? T.cars : [], []); for (const j of d.joints) gap = Math.max(gap, d.b[j.p].at(j.a0, new THREE.Vector3()).distanceTo(d.b[j.i].at(j.a1, new THREE.Vector3()))); for (const b of d.all) { if (!isFinite(b.p.x + b.p.y + b.p.z)) nan = true; low = Math.min(low, b.p.y - R.height(b.p.x, b.p.z)) } }
  const q = d.b[0].p, w2 = d.wheel.p; check(why === k && !nan && gap < .08 && d.b[0].v.length() < 1.5 && low > -.25, k, `${why} after ${t.toFixed(1)} s at ${r.mph | 0} mph, load ${r.load.toFixed(2)}; body slid ${Math.hypot(q.x - r.x, q.z - r.z).toFixed(0)} m, wheel ${Math.hypot(w2.x - r.x, w2.z - r.z).toFixed(0)} m, joint gap ${(gap * 100).toFixed(1)} cm, lowest ${low.toFixed(2)}, end speed ${d.b[0].v.length().toFixed(2)}, ${((performance.now() - t0) / 420).toFixed(1)} ms/step`)
}
console.log(bad ? bad + ' failed' : 'all ok'); process.exit(bad ? 1 : 0)
