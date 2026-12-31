// Plays a fall again from the text that "Copy" on the nightly's fall card gave: node tools/fall.mjs report.txt. Prints what the limbs do, 30 times a second.
import { readFileSync } from 'node:fs'
globalThis.self ??= globalThis
const s = readFileSync(process.argv[2] || 0, 'utf8'), o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); process.env.TRACK = o.track      // before anything reads the road
const N = await import('../src/fallnote.js')
const { walls } = await import('../src/setting.js'), { Ragdoll } = await import('../src/ragdoll.js'), { BAGBOX } = o.box ? await import('../src/courier.js') : {}, specs = JSON.parse(readFileSync(new URL('../public/wheels/wheels.json', import.meta.url)))
const g = N.give(o, specs[o.wheel]), d = new Ragdoll(specs[o.wheel], o.box ? BAGBOX : null), dt = Math.min(1 / 30, o.step || 1 / 120), row = (t, l) => console.log(t.padEnd(6), l)
console.log(`${o.crash.why}, ${(o.v * 3.6).toFixed(0)} km/h, ${o.wheel}, track ${o.track} at ${o.s} m, lean ${(o.roll * 57.3).toFixed(0)} degrees, ${o.cars.length} cars and ${o.solids.length} solids near\nin the game: ${o.wild.map(w => `${w[1]} ${w[2]} m/s at ${w[0]} s`).join(', ')}\nhits: ${o.hits.map(h => `${h[1]} ${h[2]} at ${h[0]}`).join(', ')}`)
d.start(g.poser, g.ride, g.crash, o.seed); let next = 0
for (let t = 0; t < 3; t += dt) { d.step(dt, g.cars, [...new Set([...g.solids.filter(q => !q.box), ...walls(d.b[0].p.x, d.b[0].p.z), ...walls(d.wheel.p.x, d.wheel.p.z)])]); for (const c of g.cars) { c.x += c.vx * dt; c.z += c.vz * dt } if (t >= next) { next += 1 / 30; const hip = d.b[0]; row(t.toFixed(2), d.b.slice(1).map(b => b.name + ' ' + b.v.distanceTo(hip.v).toFixed(1) + (b.contact > .9 ? '*' : '')).join('  ') + `  | hips ${hip.v.length().toFixed(1)} m/s, ${(hip.p.y - o.at[1]).toFixed(2)} m up, wheel ${d.wheel.v.length().toFixed(1)} m/s, ${Math.hypot(d.wheel.p.x - hip.p.x, d.wheel.p.z - hip.p.z).toFixed(1)} m away`) } }
