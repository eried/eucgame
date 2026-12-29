// The courier's job: what is offered, what it pays, how it went. Rules only, no graphics: tools/career-test.mjs plays it without a screen.
// A place is { name, s }, s in metres along the road, which is a closed loop of n metres. Money is in zloty.
import { clamp, rng } from './util.js'

/** kg: what is on your back. ride: said on the card */
export const FOOD = {
  coffee: { name: '2 coffees', kg: .8, ride: 'Light, but it spills' }, burger: { name: '1 burger', kg: .4, ride: 'You hardly notice it' }, hotdogs: { name: '3 hot dogs', kg: .7, ride: 'Light' }, burgers: { name: '3 burgers and fries', kg: 1.6, ride: 'Easy' },
  sushi: { name: 'Sushi for two', kg: .9, ride: 'Calm hands, please' }, soups: { name: '2 soups', kg: 1.6, ride: 'They slop' }, pizza: { name: '1 pizza', kg: 1.2, ride: 'Flat and wide' }, pizzas: { name: '3 pizzas', kg: 3.6, ride: 'High and unsteady' }
}
export const COMPANY = { name: 'Wolt', color: '#00a5d6', ink: '#ffffff' }
/** base and perKm: the fixed part. tip: at most. pace: metres a second a customer finds normal, stop: seconds for each stop. fall: how much of the food one fall costs */
export const PAY = { base: 9, perKm: 6, tip: 8, pace: 8.6, stop: 18, fall: .35 }
export const WHEEL = 'mten'      // the company lends you a small one
const KEEP = 20, round = x => Math.round(x * 100) / 100

/** metres from a to b in the direction you ride */
export const ahead = (a, b, n) => ((b - a) % n + n) % n
export const fresh = () => ({ money: 0, done: 0, at: 60, stars: [], best: 0 })
export const rating = c => c.stars.length ? c.stars.reduce((a, b) => a + b, 0) / c.stars.length : 5

/** up to three orders for a courier at c.at: from three different places that lie ahead, near ones first. The same courier at the same place gets the same offers */
export function offers(c, eats, doors, n, many = 3) {
  const r = rng(977 + c.done * 131 + Math.round(c.at)), out = [], near = eats.map(e => ({ e, d: ahead(c.at, e.s, n) })).filter(o => o.d > 70 && o.d < n * .45).sort((a, b) => a.d - b.d), names = new Set()
  for (const { e, d } of near) {
    if (out.length >= many) break; if (names.has(e.name)) continue; const to = doors.filter(q => { const k = ahead(e.s, q.s, n); return k > 260 && k < 1500 }); if (!to.length) continue
    names.add(e.name); const food = e.food[r() * e.food.length | 0], door = to[r() * to.length | 0]; out.push(order(food, e, door, d, ahead(e.s, door.s, n)))
  }
  return out
}
/** pick: metres to the shop, trip: from there to the door */
export function order(food, from, to, pick, trip) {
  const m = pick + trip, bulk = FOOD[food].kg > 3 ? 4 : 0; return { food, from, to, pick, trip, fixed: round(PAY.base + PAY.perKm * m / 1000 + bulk), secs: Math.round((m / PAY.pace + 2 * PAY.stop) / 5) * 5 }
}
/** what is left of the food, 0 to 1 */
export const condition = falls => clamp(1 - PAY.fall * falls)
/** how it went: secs it took, falls on the way with the food on the back */
export function settle(o, { secs, falls = 0 }) {
  const late = secs - o.secs, left = condition(falls), time = clamp(1 - late / (o.secs * .5)), good = left > .3 && time > 0, tip = good ? round(PAY.tip * time * left) : 0
  const stars = clamp(Math.round(5 - (late > 0 ? 1 + 2 * (1 - time) : 0) - falls * 1.2), 1, 5); return { fixed: o.fixed, tip, total: round(o.fixed + tip), late, left, stars }
}
/** the courier after an order */
export const after = (c, o, r) => ({ ...c, money: round(c.money + r.total), done: c.done + 1, at: o.to.s, stars: [...c.stars, r.stars].slice(-KEEP), best: Math.max(c.best || 0, r.total) })
/** what the customer says at the door */
export const thanks = r => r.left < .3 ? 'Is that my dinner, or was it?' : r.left < 1 && r.late > 0 ? 'Late, and it has been on the ground.' : r.left < 1 ? 'It looks as if it fell. Did you?' : r.late > 60 ? 'I had started cooking.' : r.late > 0 ? 'A little late, but thank you.' : r.late < -40 ? 'Already? It is still hot!' : 'Thank you, right on time.'
