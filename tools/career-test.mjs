// The courier's job without a screen: every stop is on free ground, the offers make sense, 200 orders in a row, and real deliveries through the traffic with the slow first wheel.
import { readFileSync } from 'node:fs'
globalThis.self ??= globalThis; process.env.TRACK = '6'
const THREE = await import('three/webgpu'), R = await import('../src/road.js'), C = await import('../src/career.js'), { STOPS } = await import('../src/setting.js'), { KERB } = await import('../src/stops.js'), { Ride, Pilot } = await import('../src/euc.js'), { Traffic } = await import('../src/traffic.js')
let bad = 0; const check = (ok, name, info) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + name.padEnd(12) + info) }, { eats, doors } = STOPS, n = R.N, specs = JSON.parse(readFileSync(new URL('../public/wheels/wheels.json', import.meta.url)))

const PACE = C.paceOf(specs.one.topMph * .44704)
check(eats.length > 8 && doors.length > 20, 'stops', `${eats.length} places to eat, ${doors.length} doors, ring at ${KERB} m`)
{ let least = 9; for (const at of doors) least = Math.min(least, C.offers({ ...C.fresh(), at: at.s }, eats, doors, n).length, C.offers({ ...C.fresh(), at: at.s }, eats, doors, n, PACE).length); const a = C.offers(C.fresh(), eats, doors, n), b = C.offers(C.fresh(), eats, doors, n); check(least >= 2 && JSON.stringify(a) === JSON.stringify(b), 'offers', `at least ${least} at every door; the same courier sees the same ones`) }

{ let c = C.fresh(), low = 1e9, high = 0; const seen = {}, r = (() => { let k = 1; return () => (k = k * 16807 % 2147483647) / 2147483647 })()
  for (let i = 0; i < 200; i++) { const l = C.offers(c, eats, doors, n), o = l[r() * l.length | 0]; seen[o.food] = (seen[o.food] || 0) + 1; const falls = r() < .2 ? 1 : 0, q = C.settle(o, { secs: o.secs * (.75 + r() * .5), falls }); low = Math.min(low, q.total); high = Math.max(high, q.total); c = C.after(c, o, q) }
  check(c.done === 200 && isFinite(c.money) && low > 9 && c.stars.length === 20, '200 orders', `${c.money.toFixed(0)} zl, ${low.toFixed(2)} to ${high.toFixed(2)} each, rating ${C.rating(c).toFixed(1)}, ${Object.entries(seen).map(e => e.join(' ')).join(', ')}`) }
{ const o = C.order('pizza', eats[0], doors[0], 500, 800), a = C.settle(o, { secs: o.secs - 10 }), b = C.settle(o, { secs: o.secs + 40 }), d = C.settle(o, { secs: o.secs - 10, falls: 1 }), e = C.settle(o, { secs: o.secs - 10, falls: 3 }); check(a.total > b.total && b.total > e.total && a.total > d.total && e.tip === 0 && a.stars === 5 && e.stars < 3, 'pay', `in time ${a.total}, 40 s late ${b.total}, one fall ${d.total}, three falls ${e.total}`) }

{ const a = C.buy(C.fresh(), 'one'), b = C.buy(C.fresh(), 'mten'), d = C.buy({ ...a, money: 5000 }, 'mten'); check(a?.wheel === 'one' && a.money === C.START - C.PRICE.one && !b && d.own.join() === 'one,mten' && C.buy(d, 'one').money === d.money && Object.keys(specs).every(k => C.PRICE[k]), 'shop', `${Object.keys(C.PRICE).filter(k => C.PRICE[k] <= C.START).join(' or ')} on the first day, the next one after ${Math.ceil((C.PRICE.mten - a.money) / 75)} orders or so`) }

{ // parts: cost money, make the wheel better, go no further than three steps; a sold wheel is gone
  let c = { ...C.buy(C.fresh(), 'one'), money: 9000 }; const m = c.money; for (const p in C.PARTS) for (let i = 0; i < 5; i++) c = C.improve(c, 'one', p) || c; const { feel } = await import('../src/euc.js'), a = feel(specs.one), t = C.tuned(specs.one, c.up.one, feel), b = feel(t), two = C.buy(c, 'mten'), s = C.sell(two, 'one')
  check(Object.keys(C.PARTS).every(p => C.level(c, 'one', p) === 3 && C.costOf(c, 'one', p) === null) && t.topMph > specs.one.topMph * 1.2 && b.push > a.push * 1.2 && b.grip[0] > a.grip[0] * 1.14 && C.condition(1, 3) > .85 && !C.sell(two, 'mten') && s.own.join() === 'mten' && !s.up.one && s.money > two.money && C.tuned(specs.one, null, feel) === specs.one, 'workshop', `all parts for ${m - c.money} zl: ${(specs.one.topMph * 1.609).toFixed(1)} to ${(t.topMph * 1.609).toFixed(1)} km/h, sells for ${C.worth(two, 'one')}`) }

// a careful rider does ten orders in a row: rides to the ring, stops in it, goes on
{ let c = C.fresh(), falls = 0, t = 0; const dt = 1 / 120, late = [], traffic = new Traffic(new THREE.Scene(), R.PLACE.cars); traffic.reset(c.at, true)
  for (let i = 0; i < 10; i++) { const o = C.offers(c, eats, doors, n, PACE)[i % 2], r = new Ride(specs.one), p = new Pilot({ skill: .6 }); r.reset(c.at); let secs = 0
    for (const to of [o.from, o.to]) { let held = 0; while (held < 1.2 && secs < 900) { const d = C.ahead(r.s, to.s, n), gap = d > n / 2 ? d - n : d; p.lane = gap < 26 ? KERB * R.HALF / R.frame(r.s).half : R.LANE; p.top = Math.max(0, Math.sqrt(2 * 1.7 * Math.max(0, gap - .8))); const inp = p.drive(r, dt, traffic.cars); if (gap < 1.5) { inp.brake = 1; inp.punch = 0 } else if (r.v < 1) inp.punch = Math.max(inp.punch, .3); traffic.step(dt, r, [], false); r.step(dt, inp); const hit = traffic.hit(r); if (hit || r.crash) { falls++; r.reset(r.s, R.LANE, 3); traffic.reset(r.s, true); r.crash = null } secs += dt; const f = R.frame(to.s); if (Math.hypot(r.x - f.x + f.tz * KERB, r.z - f.z - f.tx * KERB) < 4.5 && r.v < 1.2) held += dt } }
    late.push(Math.round(secs - o.secs)); t += secs; c = C.after(c, o, C.settle(o, { secs })) }
  check(falls < 2 && late.every(l => l < 40) && late.some(l => l > -60), 'ridden', `10 orders in ${(t / 60).toFixed(1)} min, ${falls} falls, seconds late: ${late.join(' ')}, ${c.money} zl`) }
console.log(bad ? bad + ' failed' : 'all ok'); process.exit(bad ? 1 : 0)
