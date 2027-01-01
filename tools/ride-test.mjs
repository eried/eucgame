// Rides without a screen: a lap in traffic on each wheel, a lap on a keyboard, then every way to crash. One part: npm test laps | laps v14 | rival | keys | cutout ...
import { readFileSync } from 'node:fs'
globalThis.self ??= globalThis
const THREE = await import('three/webgpu'), R = await import('../src/road.js'), { Ride, Pilot } = await import('../src/euc.js'), { Ragdoll } = await import('../src/ragdoll.js'), { Poser, FORMS } = await import('../src/rider.js'), { Traffic } = await import('../src/traffic.js'), { keySteer } = await import('../src/input.js'), { CASES } = await import('../src/tour.js'), { take, give, text, read } = await import('../src/fallnote.js')
const specs = JSON.parse(readFileSync(new URL('../public/wheels/wheels.json', import.meta.url))), dt = 1 / 120, only = process.argv[2], one = process.argv[3]
let bad = 0; const check = (ok, name, info) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name.padEnd(16) + info) }

// laps
if (!only || only === 'laps') for (const w in specs) if (!one || one === w) for (let k = 0; k < 4; k++) {
  const r = new Ride(specs[w]), p = new Pilot({ skill: .68 }), t = new Traffic(new THREE.Scene(), R.PLACE.cars); for (let i = 0; i < k * 11; i++) t.r(); r.reset(60); t.reset(60, true)                                                                  // true: other traffic every lap
  let time = 0, top = 0, load = 0, wob = 0, off = 0, inp; for (let i = 0; r.dist < R.LENGTH && time < 400 && !r.crash; i++) {
    if (i % 2 === 0) { inp = p.drive(r, dt * 2, t.cars); t.step(dt * 2, r, [], false) } r.step(dt, inp); const c = t.hit(r); if (c && !r.crash) r.fall('car', { cv: new THREE.Vector3(c.vx, 0, c.vz), c })
    time += dt; top = Math.max(top, r.mph); load = Math.max(load, r.load); wob = Math.max(wob, r.wobble); if (Math.abs(r.lat) > R.frame(r.s).half + (R.PLACE.wide ? .15 : 0)) off += dt
  }
  check(!r.crash && off < 1, `lap ${w} ${k + 1}`, `${time.toFixed(1)} s, top ${top.toFixed(1)} mph, load ${load.toFixed(2)}, wobble ${wob.toFixed(2)}, off road ${off.toFixed(1)} s, battery ${(r.soc * 100).toFixed(0)}%` + (r.crash ? `, crash: ${r.crash.why} at ${r.dist | 0} m, lat ${r.lat.toFixed(1)}, ${r.mph | 0} mph${r.crash.c ? `, car dir ${r.crash.c.dir} lat ${r.crash.c.lat.toFixed(1)} v ${r.crash.c.v.toFixed(1)}` : ''}` : ''))
}

// the rival of this track, riding the way that rider rides
if (!only || only === 'rival') { const { TRACKS } = await import('../src/tracks.js'), { RIVALS } = await import('../src/rivals.js'), who = TRACKS.find(t => t.id === R.TRACK).rival, he = RIVALS[who]
  for (let k = 0; k < 6; k++) { const r = new Ride(specs[he.wheel]), p = new Pilot({ skill: .6 + .048 * k, lane: R.LANE * .55 }), t = new Traffic(new THREE.Scene(), R.PLACE.cars); p.line = he.line; for (let i = 0; i < k * 11; i++) t.r(); r.reset(60, R.LANE * .3); t.reset(60, true); let time = 0, off = 0, lean = 0, wob = 0
    for (; r.dist < R.LENGTH && time < 500 && !r.crash; time += dt) { const inp = p.drive(r, dt, t.cars); t.step(dt, r, [], false); r.step(dt, inp); const c = t.hit(r); if (c && !r.crash) r.fall('car', { cv: new THREE.Vector3(c.vx, 0, c.vz), c }); if (Math.abs(r.lat) > R.frame(r.s).half + (R.PLACE.wide ? .15 : 0)) off += dt; if (Math.abs(R.frame(r.s).curv) < .001) lean = Math.max(lean, Math.abs(r.roll)); wob = Math.max(wob, r.wobble) }
    check(!r.crash && off < 1 && time < 500, `${who} ${k + 1}`, `${time.toFixed(1)} s, off road ${off.toFixed(1)} s, leans ${(lean * 57.3).toFixed(0)} degrees on a straight, wobble ${wob.toFixed(2)}${r.crash ? ', crash: ' + r.crash.why + ' at ' + (r.dist | 0) + ' m' : ''}`) } }

// a finger held at one height: a slow wheel settles short of the beeps, and higher means faster; all the way up it beeps in the end
if (!only || only === 'finger') { const { gentle, slowness, BEEP } = await import('../src/euc.js'); for (const w in specs) { if (slowness(specs[w]) < 1) continue; const out = []
  for (const p of [.3, .6, .9, 1]) { const r = new Ride(specs[w]), g = new Pilot({ skill: .5 }); r.reset(60); let top = 0, load = 0, beeps = 0, t = 0; for (; t < 40 && !r.crash; t += dt) { const o = g.drive(r, dt, []); r.step(dt, { steer: o.steer, brake: 0, punch: gentle(p, r, false, p === 1 ? t : 0) }); if (t > 1) { load = Math.max(load, r.load); if (r.load > BEEP) beeps += dt } if (t > 25) top = Math.max(top, r.mph) } out.push([top, load, beeps, r.crash?.why]) }
  check(out.slice(0, 3).every(o => o[2] < 1.5) && (out[0][0] < out[1][0] && out[1][0] < out[2][0] || out.some(o => o[3])), 'finger ' + w, out.map(o => `${o[0].toFixed(0)} mph, load ${o[1].toFixed(2)}, beeps ${o[2].toFixed(1)} s${o[3] ? ', ' + o[3] : ''}`).join(' | ')) } }

// a person on a keyboard: keys are on or off, and 0.15 s late
if (!only || only === 'keys') for (const w in specs) {
  const LATE = Math.max(600, R.LENGTH / (specs[w].topMph * .44704 * .6))   // the first wheels of the career are slow
  const r = new Ride(specs[w]), p = new Pilot({ skill: .5, top: Math.min(55, specs[w].topMph * .8), ahead: 1.25 }), late = []; r.reset(60); let t = 0, off = 0, key = { punch: 0, brake: 0, steer: 0 }
  for (let i = 0; r.dist < R.LENGTH && t < LATE && !r.crash; i++, t += dt) { const o = p.drive(r, dt), on = (v, was) => Math.abs(v) > (was ? .22 : .42) ? Math.sign(v) : 0; late.push([on(o.punch), on(o.brake), Math.abs(o.steer) < .1 ? 0 : o.steer > 0 ? +(key.steer < o.steer - .05) : -(key.steer > o.steer + .05)]); if (late.length > 18) { const k = late.shift(); key = { punch: k[0], brake: k[1], steer: keySteer(key.steer, k[2], dt) } } r.step(dt, key); if (Math.abs(r.lat) > R.frame(r.s).half + (R.PLACE.wide ? .15 : 0)) off += dt }
  check(!r.crash && off < 4 && t < LATE, 'keys ' + w, `${t.toFixed(1)} s, off road ${off.toFixed(1)} s${r.crash ? ', crash: ' + r.crash.why + ' at ' + (r.dist | 0) + ' m, ' + (r.mph | 0) + ' mph' : ''}`)
}

// the rail is a wall from both sides, whichever way he rides: he falls on it or slides along it, and never comes out on the other side
if (only === 'fence') { const at = [...R.RAIL[0].keys()].filter(i => i % 37 === 5 && [-12, 0, 40].every(d => R.RAIL[0][(i + d + R.N) % R.N])).concat([...R.RAIL[0].keys()].filter(i => R.RAIL[0][i] && !R.RAIL[0][(i + R.N - 1) % R.N]).map(i => i + 2)); let rides = 0, falls = 0, through = 0, where = ''
  for (const s of at) for (const beside of [-1, 1]) for (const way of [1, -1]) for (const v of [2, 7, 14]) for (const turn of [.08, .25, .7]) { const r = new Ride(specs.lynx || Object.values(specs)[0]); r.reset(s, -(R.railLat(s, -1) + beside * 1.1), v); r.heading += (way < 0 ? Math.PI : 0) + turn * beside * way; rides++
    for (let t = 0; t < 2.5 && !r.crash && R.railAt(r.s, r.lat) && Math.abs(Math.abs(r.lat) - R.RAIL_LAT) < 3; t += dt) { r.step(dt, { punch: 0, brake: 0, steer: 0 }); if (!R.railAt(r.s, r.lat)) break; const e = (Math.abs(r.lat) - R.railLat(r.s, r.lat)) * beside; if (e < .1 && r.airborne && r.y - R.height(r.x, r.z) > 1.25) break /* a jump over it */; if (e < .1) { through++; where ||= `at ${s} m, beside ${beside}, way ${way}, ${v} m/s, turn ${turn}`; break } } if (r.crash) falls++ }
  check(!through, 'fence', `${rides} rides, ${falls} falls, ${through} went through ${where}`) }

// how he falls: the legs stay together, and nothing jerks (a pose that asks for more than a joint allows shakes the whole body)
if (!only || only === 'legs') for (const why of ['wobble', 'cutout', 'washout', 'tree', 'landing']) {
  const open = [], jerks = [], V = (...a) => new THREE.Vector3(...a), chance = Math.random; let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let n = 0; n < 16; n++) {
    const r = new Ride(specs[n % 2 ? 'v14' : 'p6']), po = new Poser(), last = {}; r.reset(100 + n * 90, R.LANE, 6 + n % 8 * 1.6); for (let i = 0; i < 60; i++) po.update(r, 1 / 60); r.wheelQ ||= new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -r.heading, 0))
    const d = new Ragdoll(r.spec), b = n => d.b.find(b => b.name === n), side = n => b(n).sd.clone().normalize().applyQuaternion(b(n).q).dot(V(1, 0, 0).applyQuaternion(b('pelvis').q)); d.start(po, r, { why, side: 1, into: 3 }); let most = 0, jerk = 0
    for (let t = 0; t < 4; t += 1 / 60) { d.step(1 / 60, [], []); most = Math.max(most, (Math.asin(side('thighR')) - Math.asin(side('thighL'))) * 57.3); if (t > 1) for (const n of ['shinR', 'shinL', 'thighR', 'thighL', 'farmR', 'farmL']) { const w = b(n).w; if (last[n]?.distanceTo(w) > 6) jerk++; last[n] = w.clone() } }
    open.push(most); jerks.push(jerk)
  }
  Math.random = chance; const mid = a => a.sort((a, b) => a - b)[a.length >> 1]; check(mid(open) < 40 && mid(jerks) < 40, 'legs ' + why, `open ${mid(open).toFixed(0)} degrees (most ${open.at(-1).toFixed(0)}), jerks ${mid(jerks)} (most ${jerks.at(-1)})`)
}

// the first 0.12 s, from a deep lean: nothing but the fall itself moves him yet, so no limb may shoot off on its own
if (!only || only === 'legs') { const fast = [], through = [], chance = Math.random; let seed = +process.env.SEED || 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647      // the same falls every time
  for (const why of ['washout', 'scrape', 'cutout', 'wobble']) for (const f of Object.values(FORMS)) for (const kmh of [30, 50, 75]) for (const steer of [-1, 1]) {
    const r = new Ride(specs.v14), po = new Poser(); r.form = f; r.reset(300, R.LANE, kmh / 3.6); for (let i = 0; i < 120; i++) { r.step(dt, { punch: 0, brake: i > 90 ? .6 : 0, steer: i < 40 ? 0 : steer }); if (i % 2) po.update(r, 1 / 60) }
    const d = new Ragdoll(r.spec), hip = d.b[0]; d.start(po, r, { why, v: r.v }, 7); const was = d.b.map(b => b.v.distanceTo(hip.v)); let m = 0; for (let i = 0; i < 14; i++) { d.step(dt, [], []); d.b.forEach((b, j) => { m = Math.max(m, b.v.distanceTo(hip.v) - was[j]) }) } fast.push(m)
    let t = 0; const w = d.wheel, R0 = r.spec.tire.radius, H = r.spec.size.height, p = new THREE.Vector3(), e = new THREE.Vector3(), q = new THREE.Quaternion(); for (let i = 0; i < 60; i++) { d.step(dt, [], []); q.copy(w.q).conjugate(); if (d.b.some(b => { if (!/foot|shin|thigh/.test(b.name)) return false; b.at(b.s0, e); for (let k = 0; k <= 8; k++) { p.copy(b.sd).multiplyScalar(k / 8).applyQuaternion(b.q).add(e).sub(w.p).applyQuaternion(q).add(w.com); if (Math.abs(p.x) < .05 && (Math.hypot(p.y - R0, p.z) < R0 - .02 || (p.y > R0 && p.y < H - .03 && Math.abs(p.z) < .19))) return true } })) t += dt } through.push(t) }
  through.sort((a, b) => a - b); check(through.at(-1) < .2 && through.filter(t => t > .02).length < 15, 'legs and wheel', `a leg is inside the wheel for ${(through.at(-1) * 1000).toFixed(0)} ms at most, in ${through.filter(t => t > .02).length} of ${through.length} falls`)
  fast.sort((a, b) => a - b); check(fast.at(-1) < 9.5 && fast[fast.length >> 1] < 3, 'legs in a lean', `a limb gains ${fast[fast.length >> 1].toFixed(1)} m/s against the hips in 0.12 s, at most ${fast.at(-1).toFixed(1)}`)
  const r = new Ride(specs.v14), po = new Poser(); r.reset(300, R.LANE, 12); for (let i = 0; i < 120; i++) { r.step(dt, { punch: 0, brake: 0, steer: i < 40 ? 0 : 1 }); if (i % 2) po.update(r, 1 / 60) }
  const c = { why: 'washout', v: r.v }, o = read(text('', 0, take(po, r, c, 77, [], []))), g = give(o, r.spec), A = new Ragdoll(r.spec), B = new Ragdoll(r.spec); A.start(po, r, c, 77); B.start(g.poser, g.ride, g.crash, o.seed); for (let i = 0; i < 30; i++) { A.step(dt, [], []); B.step(dt, [], []) }
  const far = Math.max(...A.b.map((b, i) => b.p.distanceTo(B.b[i].p))) * 100; check(far < 30, 'a copied fall', `${far.toFixed(1)} cm from the first one after a quarter second`); Math.random = chance }

if (only !== 'laps' && only !== 'rival' && only !== 'keys' && only !== 'legs') for (const k in CASES) {
  if (only && only !== k) continue
  const { wheel: w, s, v, f, lat = R.LANE, cars } = CASES[k], r = new Ride(specs[w]), p = new Pilot({ skill: .8, lane: k === 'scrape' ? R.LANE : lat, calm: false }), po = new Poser(), T = cars ? new Traffic(new THREE.Scene(), 7) : null; r.reset(s, lat, v); T?.reset(s); let t = 0
  for (; !r.crash && t < 60; t += dt) { r.step(dt, f(r, t, p.drive(r, dt, []))); if (Math.round(t / dt) % 2) { po.update(r, 1 / 60); T?.step(1 / 60, r, [], false) } const c = T?.hit(r); if (c && !r.crash) c.hurt = true, r.fall('car', { cv: new THREE.Vector3(c.vx, 0, c.vz), c }) }
  if (!r.crash) { check(false, k, `no crash, ${r.mph | 0} mph, wobble ${r.wobble.toFixed(2)}, lat ${r.lat.toFixed(1)}`); continue }
  const why = r.crash.why, d = new Ragdoll(r.spec); d.start(po, r, r.crash); const sum = []; let nan = false, gap = 0, t0 = performance.now(), low = 9, lies = 0, was = null, far = 0, long = 0, top = 0
  for (let i = 0; i < 420; i++) { T?.step(1 / 60, r, [], true); d.step(1 / 60, T ? T.cars : [], []); for (const j of d.joints) gap = Math.max(gap, d.b[j.p].at(j.a0, new THREE.Vector3()).distanceTo(d.b[j.i].at(j.a1, new THREE.Vector3()))); for (const b of d.all) { if (!isFinite(b.p.x + b.p.y + b.p.z)) nan = true; low = Math.min(low, b.p.y - R.height(b.p.x, b.p.z)) }
    // a second after the body came to rest the limbs lie still too: cm a second that the busiest one still travels, and its fastest moment
    if (lies || d.b[0].v.length() < .5) lies++; if (lies > 60) { const at = d.b.map(b => b.p.clone().addScaledVector(b.ed, .5)); if (was) { long += 1 / 60; at.forEach((p, i) => { sum[i] = (sum[i] || 0) + p.distanceTo(was[i]); top = Math.max(top, p.distanceTo(was[i]) * 60) }) } was = at } } far = long > .3 ? Math.max(...sum) / long * 100 : 0
  const q = d.b[0].p, w2 = d.wheel.p; check(why === (CASES[k].why || k) && !nan && gap < .08 && d.b[0].v.length() < 1.5 && low > -.25 && far < 30, k, `${why} after ${t.toFixed(1)} s at ${r.mph | 0} mph, load ${r.load.toFixed(2)}; body slid ${Math.hypot(q.x - r.x, q.z - r.z).toFixed(0)} m, wheel ${Math.hypot(w2.x - r.x, w2.z - r.z).toFixed(0)} m, joint gap ${(gap * 100).toFixed(1)} cm, lowest ${low.toFixed(2)}, end speed ${d.b[0].v.length().toFixed(2)}, limbs at rest ${far.toFixed(1)} cm/s, at most ${top.toFixed(2)} m/s, ${((performance.now() - t0) / 420).toFixed(1)} ms/step`)
}
// thrown at the houses: neither he nor his wheel ends up inside one
if (!only || only === 'houses') { const { walls, indoor } = await import('../src/setting.js'), V3 = p => indoor(p.x, p.z, .1); let n = 0, near = 0, inside = 0
  for (let s = 30; s < R.N - 60; s += Math.round(R.N / 24)) for (const a of [-1, 1]) { const r = new Ride(specs.p6), po = new Poser(); r.reset(s, R.LANE, 18); for (let i = 0; i < 20; i++) { r.step(dt, { punch: 0, brake: 0, steer: 0 }); if (i % 2) po.update(r, 1 / 60) } r.heading += a; const d = new Ragdoll(r.spec); d.start(po, r, { why: n++ % 2 ? 'cutout' : 'washout', v: r.v }, n); let hit = false, close = false; for (let t = 0; t < 5; t += 1 / 60) { const l = [d.b[0].p, d.wheel.p].flatMap(p => walls(p.x, p.z)); if (l.length) close = true; d.step(1 / 60, [], [...new Set(l)]); if (V3(d.b[0].p) || V3(d.wheel.p)) hit = true } inside += hit; near += close }
  check(!inside, 'houses', `${n} falls, ${near} of them near a house, ${inside} ended inside one`) }
// beside every steep cut, leaning into it: no part of the rider ends up in the hill
if (!only || only === 'hill') {
  const P = [], B = [[.31, .17, 0], [.38, .62, .05], [.52, 1.15, 0], [.17, 1.78, .1]]; let n = 0, stuck = 0
  for (let s = 0; s < R.N; s += 31) for (const sd of [1, -1]) {
    const f = R.frame(s), h = l => R.height(f.x - f.tz * sd * l, f.z + f.tx * sd * l); if (h(8) - h(6.8) < .84) continue
    for (const [steer, v] of [[.12, 7], [.35, 10], [.6, 2.5]]) { const r = new Ride(specs.v14); r.reset(s, sd * 5.2, v); n++
      for (let t = 0; t < 3 && !r.crash; t += dt) { r.step(dt, { punch: r.v < v ? .4 : 0, brake: 0, steer: sd * steer }); if (r.crash || r.airborne) continue
        const a = Math.sin(r.roll), c = Math.cos(r.roll), p = Math.sin(r.heading), q = Math.cos(r.heading); let m = 0; for (const e of [1, -1]) for (const b of B) { const X = e * b[0] * c + b[1] * a, x = r.x + q * X + p * b[2], z = r.z + p * X - q * b[2]; m = Math.max(m, R.height(x, z, R.project(x, z, r.s)) - r.y - b[1] * c + e * b[0] * a) } P.push(m) }
      if (!r.crash && r.v < .3) stuck++ }
  }
  P.sort((a, b) => a - b); const at = k => P[k * (P.length - 1) | 0]; check(n > 60 && at(.99) < .08 && !stuck, 'hill', `${n} rides into the cuts, body in the hill: 95% ${(at(.95) * 100).toFixed(1)} cm, 99% ${(at(.99) * 100).toFixed(1)} cm, most ${(at(1) * 100).toFixed(0)} cm, stuck ${stuck}`)
}
// the ride must not depend on the frame rate
if (!only || only === 'rates') {
  const { s, v, f, wheel } = CASES.wobble, out = [30, 60, 90, 120, 144, 240].map(fps => { const r = new Ride(specs[wheel]), p = new Pilot({ skill: .8, calm: false }), n = Math.max(1, Math.ceil(120 / fps - 1e-6)); r.reset(s, R.LANE, v); let t = 0, air = 0; for (; !r.crash && t < 30; t += 1 / fps) { const o = f(r, t, p.drive(r, 1 / fps, [])); for (let i = 0; i < n; i++) { r.step(1 / fps / n, o); if (r.airborne) air += 1 / fps / n } } return { why: r.crash?.why, t, air } })
  check(out.every(o => o.why === 'wobble' && Math.abs(o.t - out[0].t) < .2 && o.air < .1), 'frame rates', out.map(o => `${o.why} ${o.t.toFixed(1)} s`).join(', '))
}
console.log(bad ? bad + ' failed' : 'all ok'); process.exit(bad ? 1 : 0)
