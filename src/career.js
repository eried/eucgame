// The courier's job: what is offered, what it pays, how it went. Rules only, no graphics: tools/career-test.mjs plays it without a screen.
// A place is { name, s }, s in metres along the road, which is a closed loop of n metres. Money is in zloty.
import { clamp, rng } from './util.js'

/** kg: what is on your back. ride: said on the card */
export const FOOD = {
  coffee: { name: '2 coffees', kg: .8, ride: 'Light, but it spills' }, burger: { name: '1 burger', kg: .4, ride: 'You hardly notice it' }, hotdogs: { name: '3 hot dogs', kg: .7, ride: 'Light' }, burgers: { name: '3 burgers and fries', kg: 1.6, ride: 'Easy' },
  sushi: { name: 'Sushi for two', kg: .9, ride: 'Calm hands, please' }, soups: { name: '2 soups', kg: 1.6, ride: 'They slop' }, pizza: { name: '1 pizza', kg: 1.2, ride: 'Flat and wide' }, pizzas: { name: '3 pizzas', kg: 3.6, ride: 'High and unsteady' }
}
export const COMPANY = { name: 'Matfart', color: '#f4600c', ink: '#ffffff' }, BANK = { name: 'Sparegris', color: '#c42e62', ink: '#ffffff' }
/** base and perKm: the fixed part. tip: at most. pace: metres a second a customer finds normal, stop: seconds for each stop. fall: how much of the food one fall costs */
export const PAY = { base: 32, perKm: 18, tip: 20, pace: 8.6, stop: 18, fall: .35 }
/** the shop: zloty, made up. START is what you have on the first day: enough for one of the two slow ones */
export const START = 900, PRICE = { onec: 590, one: 890, mten: 1490, s22: 2900, v14: 3600, aeon: 3900, extreme: 4400, lynx: 5200, blitz: 5600, apex: 5900, panther: 6200, sherman: 6800, p6: 7900, oryx: 8900 }
/** the only way money moves: it goes on the account and into its list. k: start, buy, sell, part, job. a: zloty, minus is spent */
const pay = (c, a, k, more) => ({ ...c, money: round(c.money + a), log: [...c.log || [], { d: c.day || 1, k, a: round(a), ...more }].slice(-60) })
/** the courier with a new wheel, or null: not enough money */
export const buy = (c, id) => c.own.includes(id) ? { ...c, wheel: id } : c.money < PRICE[id] ? null : { ...pay(c, -PRICE[id], 'buy', { n: id }), own: [...c.own, id], wheel: id }
/** the workshop in EUC Planet: three steps each. share: of the wheel's price, per step */
export const PARTS = {
  motor: { name: 'Motor tune', what: 'More power, higher top speed', share: [.12, .20, .30] },
  tyre: { name: 'Better tyre', what: 'Holds on in bends and on wet road', share: [.06, .10, .16] },
  pads: { name: 'Power pads', what: 'Harder starts, shorter braking', share: [.05, .08, .12] },
  bag: { name: 'Padded bag', what: 'The food survives a fall', cost: [150, 300, 600] }
}
/** how far a part is: 0 to 3. The bag goes along to every wheel */
export const level = (c, id, part) => (part === 'bag' ? c.bag : c.up?.[id]?.[part]) || 0
/** what the next step costs, or null when there is none */
export const costOf = (c, id, part) => { const p = PARTS[part], n = level(c, id, part); return n > 2 ? null : p.cost ? p.cost[n] : Math.max(20, Math.round(PRICE[id] * p.share[n] / 10) * 10) }
/** the courier with a better part, or null */
export function improve(c, id, part) { const k = costOf(c, id, part), n = level(c, id, part) + 1; return k === null || c.money < k || !c.own.includes(id) ? null : { ...pay(c, -k, 'part', { n: id, p: part }), ...part === 'bag' ? { bag: n } : { up: { ...c.up, [id]: { ...c.up?.[id], [part]: n } } } } }
/** a wheel you don't ride can go back to the shop, parts and all */
export const worth = (c, id) => Math.round((PRICE[id] + ['motor', 'tyre', 'pads'].reduce((s, p) => s + PARTS[p].share.slice(0, level(c, id, p)).reduce((a, b) => a + b, 0) * PRICE[id], 0)) * .6 / 10) * 10
export function sell(c, id) { if (c.wheel === id || !c.own.includes(id)) return null; const up = { ...c.up }; delete up[id]; return { ...pay(c, worth(c, id), 'sell', { n: id }), own: c.own.filter(k => k !== id), up } }
/** the wheel's numbers with its parts on. feel: from euc.js */
export function tuned(sp, up, feel) {
  const { motor: m = 0, tyre: t = 0, pads: p = 0 } = up || {}; if (!(m + t + p)) return sp; const k = 1 + .07 * m, s = { ...sp, torque: sp.torque * k, peak: sp.peak * k, topMph: sp.topMph * k, freeSpinMph: sp.freeSpinMph * k, wobbleMph: sp.wobbleMph * k }, f = feel(s)
  return { ...s, feel: { ...sp.feel, grip: f.grip.map(g => g * (1 + .05 * t)), push: f.push * (1 + .07 * p), brake: f.brake * (1 + .07 * p) } }
}
/** metres a second a customer may expect from a wheel with this top speed (m/s) */
export const paceOf = top => Math.min(PAY.pace, top * .9)
const KEEP = 20, round = x => Math.round(x * 100) / 100

/** metres from a to b in the direction you ride */
export const ahead = (a, b, n) => ((b - a) % n + n) % n
/** reg: the wheel is registered with the company. Before that there is no work */
export const fresh = () => ({ money: START, done: 0, at: 60, stars: [], best: 0, wheel: null, own: [], reg: false, day: 1, log: [{ d: 1, k: 'start', a: START }] })
/** a courier as the browser kept it, also from before there was a bank */
export const known = o => { if (!o) return fresh(); const money = (o.money || 0) + (o.own ? 0 : START), c = { ...fresh(), ...o, money }; return { ...c, reg: o.reg ?? c.done > 0, log: o.log || [{ d: 1, k: 'old', a: money }] } }
export const rating = c => c.stars.length ? c.stars.reduce((a, b) => a + b, 0) / c.stars.length : 5

/** up to three orders for a courier at c.at: from three different places that lie ahead, near ones first. The same courier at the same place gets the same offers. With a slow wheel (pace) the ways are short */
export function offers(c, eats, doors, n, pace = PAY.pace, many = 3) {
  const r = rng(977 + c.done * 131 + Math.round(c.at)), out = [], near = eats.map(e => ({ e, d: ahead(c.at, e.s, n) })).filter(o => o.d > 70 && o.d < n * .45).sort((a, b) => a.d - b.d), names = new Set()
  const seen = new Set(), rare = f => f.filter(k => !seen.has(k))
  for (const { e, d } of near) {
    if (out.length >= many) break; if (names.has(e.name)) continue; const to = doors.filter(q => { const k = ahead(e.s, q.s, n); return k > 200 && k < Math.max(420, 1500 * (pace / PAY.pace) ** 1.6) }); if (!to.length) continue
    names.add(e.name); const some = rare(e.food); if (!some.length && near.filter(o => !names.has(o.e.name) && rare(o.e.food).length).length >= many - out.length) continue; const pick = some.length ? some : e.food, food = pick[r() * pick.length | 0], door = to[r() * to.length | 0]; seen.add(food); out.push(order(food, e, door, d, ahead(e.s, door.s, n), pace))
  }
  return out
}
/** pick: metres to the shop, trip: from there to the door */
export function order(food, from, to, pick, trip, pace = PAY.pace) {
  const m = pick + trip, bulk = FOOD[food].kg > 3 ? 12 : 0; return { food, from, to, pick, trip, fixed: round(PAY.base + PAY.perKm * m / 1000 + bulk), secs: Math.round((m / pace + 2 * PAY.stop) / 5) * 5 }
}
/** what is left of the food, 0 to 1 */
export const condition = (falls, bag = 0) => clamp(1 - PAY.fall * (1 - .22 * bag) * falls)
/** how it went: secs it took, falls on the way with the food on the back */
export function settle(o, { secs, falls = 0, bag = 0 }) {
  const late = secs - o.secs, left = condition(falls, bag), time = clamp(1 - late / (o.secs * .5)), good = left > .3 && time > 0, tip = good ? round(PAY.tip * time * left) : 0
  const stars = clamp(Math.round(5 - (late > 0 ? 1 + 2 * (1 - time) : 0) - falls * 1.2), 1, 5); return { fixed: o.fixed, tip, total: round(o.fixed + tip), late, left, stars }
}
/** the courier after an order */
export const after = (c, o, r) => ({ ...pay(c, r.total, 'job', { n: o.food, p: o.from.name, tip: r.tip }), done: c.done + 1, at: o.to.s, stars: [...c.stars, r.stars].slice(-KEEP), best: Math.max(c.best || 0, r.total) })
/** what the customer says at the door */
export const thanks = r => r.left < .3 ? 'Is that my dinner, or was it?' : r.left < 1 && r.late > 0 ? 'Late, and it has been on the ground.' : r.left < 1 ? 'It looks as if it fell. Did you?' : r.late > 60 ? 'I had started cooking.' : r.late > 0 ? 'A little late, but thank you.' : r.late < -40 ? 'Already? It is still hot!' : 'Thank you, right on time.'
