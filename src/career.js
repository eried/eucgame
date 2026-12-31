// The courier's job: what is offered, what it pays, how it went. Rules only, no graphics: tools/career-test.mjs plays it without a screen.
// A place is { name, s, side }: s in metres along the streets of the town (streets.js), side 1 is the right hand side. Money is in dollars. Metres are real ones; the phone shows them FAR times as long.
import { clamp, rng } from './util.js'

/** kg: what is on your back. ride: said on the card. cost: what the food is worth, to be paid when it never arrives */
export const FOOD = {
  coffee: { name: '2 coffees', kg: .8, cost: 12, ride: 'Spills easily' }, burger: { name: '1 burger', kg: .4, cost: 16, ride: 'Very light' }, hotdogs: { name: '3 hot dogs', kg: .7, cost: 18, ride: 'Light' }, burgers: { name: '3 burgers and fries', kg: 1.6, cost: 44, ride: 'Easy to carry' },
  sushi: { name: 'Sushi for two', kg: .9, cost: 48, ride: 'Handle with care' }, soups: { name: '2 soups', kg: 1.6, cost: 26, ride: 'Spills easily' }, pizza: { name: '1 pizza', kg: 1.2, cost: 22, ride: 'Keep it flat' }, pizzas: { name: '3 pizzas', kg: 3.6, cost: 62, ride: 'Tall and heavy' }
}
export const COMPANY = { name: 'Mat-a-dør', color: '#f4600c', ink: '#ffffff' }, BANK = { name: 'Sparegris', color: '#c42e62', ink: '#ffffff' }
/** base and perKm: the fixed part; the way to the kitchen counts less (empty). heavy: for the big orders. tip: at most this share of it. pace: metres a second a customer finds normal, stop: seconds for each stop. fall: how much of the food one fall costs */
export const PAY = { base: 11, perKm: 22, empty: .5, heavy: 6, tip: .45, pace: 8.6, stop: 18, fall: .35 }
/** the shop: dollars, made up. START is what you have on the first day: enough for one of the two slow ones. All fourteen take a good rider five hours or more (tools/career-test.mjs counts it) */
export const START = 160, PRICE = { onec: 99, one: 149, mten: 229, aeon: 349, s18: 389, s22: 429, v14: 479, extreme: 529, lynx: 579, blitz: 619, apex: 649, sherman: 699, panther: 749, p6: 849, oryx: 949 }
/** the only way money moves: it goes on the account and into its list. k: start, buy, sell, part, job, tip, taxi, fee, food, rent (interest). a: dollars, minus is spent */
const pay = (c, a, k, more) => ({ ...c, money: round(c.money + a), log: [...c.log || [], { d: c.day || 1, k, a: round(a), ...more }].slice(-60) })
/** the courier with a new wheel, or null: not enough money */
export const buy = (c, id) => c.own.includes(id) ? { ...c, wheel: id } : c.money < PRICE[id] ? null : { ...pay(c, -PRICE[id], 'buy', { n: id }), own: [...c.own, id], wheel: id }
/** the workshop in EUC Planet: three steps each. share: of the wheel's price, per step */
export const PARTS = {
  motor: { name: 'Motor tune', what: 'More power, higher top speed', share: [.14, .24, .36] },
  tyre: { name: 'Better tyre', what: 'Holds on in bends and on wet road', share: [.07, .12, .20] },
  pads: { name: 'Power pads', what: 'Harder starts, shorter braking', share: [.06, .10, .16] },
  bag: { name: 'Padded bag', what: 'The food survives a fall', cost: [35, 75, 140] }
}
/** how far a part is: 0 to 3. The bag goes along to every wheel */
export const level = (c, id, part) => (part === 'bag' ? c.bag : c.up?.[id]?.[part]) || 0
/** what the next step costs, or null when there is none */
export const costOf = (c, id, part) => { const p = PARTS[part], n = level(c, id, part); return n > 2 ? null : p.cost ? p.cost[n] : Math.max(9, Math.round(PRICE[id] * p.share[n])) }
/** the courier with a better part, or null */
export function improve(c, id, part) { const k = costOf(c, id, part), n = level(c, id, part) + 1; return k === null || c.money < k || !c.own.includes(id) ? null : { ...pay(c, -k, 'part', { n: id, p: part }), ...part === 'bag' ? { bag: n } : { up: { ...c.up, [id]: { ...c.up?.[id], [part]: n } } } } }
/** a wheel you don't ride can go back to the shop, parts and all */
export const worth = (c, id) => Math.round((PRICE[id] + ['motor', 'tyre', 'pads'].reduce((s, p) => s + PARTS[p].share.slice(0, level(c, id, p)).reduce((a, b) => a + b, 0) * PRICE[id], 0)) * .55)
export function sell(c, id) { if (c.wheel === id || !c.own.includes(id)) return null; const up = { ...c.up }; delete up[id]; return { ...pay(c, worth(c, id), 'sell', { n: id }), own: c.own.filter(k => k !== id), up } }
/** the wheel's numbers with its parts on. feel: from euc.js */
export function tuned(sp, up, feel) {
  const { motor: m = 0, tyre: t = 0, pads: p = 0 } = up || {}; if (!(m + t + p)) return sp; const k = 1 + .07 * m, s = { ...sp, torque: sp.torque * k, peak: sp.peak * k, topMph: sp.topMph * k, freeSpinMph: sp.freeSpinMph * k, wobbleMph: sp.wobbleMph * k }, f = feel(s)
  return { ...s, feel: { ...sp.feel, grip: f.grip.map(g => g * (1 + .05 * t)), push: f.push * (1 + .07 * p), brake: f.brake * (1 + .07 * p) } }
}
/** metres a second a customer may expect from a wheel with this top speed (m/s) */
export const paceOf = top => Math.min(PAY.pace, top * .9)
/** the town is small and the day short: a metre you ride counts as FAR metres, on the phone and for the battery */
export const FAR = 5
/** the way home when the battery is flat: dollars to begin with, and per metre */
export const TAXI = { base: 9, perM: .009 }
/** the bank: what your money earns in a night, but only after a day with work in it */
export const RATE = .005
/** an order you give back: a fee before you have the food, all of the food after that; and its stars */
export const CANCEL = { fee: 6, stars: 2, lost: 1 }
const KEEP = 20, round = x => Math.round(x * 100) / 100
/** money as it is written. d: digits after the point */
export const usd = (n, d = 2) => (n < 0 ? '−' : '') + '$' + Math.abs(n).toFixed(d).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** reg: the wheel is registered with the company. Before that there is no work. due: tips and stars on their way to you. cur: the money of this account */
export const fresh = () => ({ money: START, done: 0, at: null, home: null, soc: {}, stars: [], best: 0, wheel: null, own: [], reg: false, day: 1, due: [], cur: '$', log: [{ d: 1, k: 'start', a: START }] })
/** a courier as the browser kept it. One who was paid in another money: his wheels stay, the money is worth less by as much as the wheels are */
export const known = o => {
  if (!o) return fresh(); const old = o.cur !== '$', money = round(((o.money || 0) + (o.own ? 0 : 900)) * (old ? .2 : 1)), c = { ...fresh(), ...o, money, cur: '$' }
  return { ...c, reg: o.reg ?? c.done > 0, best: old ? 0 : c.best, log: old || !o.log ? [{ d: c.day || 1, k: 'old', a: money }] : o.log }
}
export const rating = c => c.stars.length ? c.stars.reduce((a, b) => a + b, 0) / c.stars.length : 5
/** what the company thinks of you. most: orders you may see at the same time, slow: how much longer you wait for one, more: what it adds to the pay */
export const standing = c => { const r = rating(c), n = c.stars.length; return n < 5 ? { most: 2, slow: 1, more: 0, name: 'New courier' } : r >= 4.7 && n > 9 ? { most: 2, slow: .7, more: .1, name: 'Top courier +10%' } : r >= 3.8 ? { most: 2, slow: 1, more: 0, name: 'Good courier' } : r >= 2.8 ? { most: 1, slow: 1.5, more: 0, name: 'Low rating' } : { most: 1, slow: 2.2, more: -.15, name: 'Very low rating' } }

/** one order for a courier at c.at, or null. band: 0 a short way, 1 a longer one, 2 a far one. live: the ones he sees already, this one is another place and other food. turn: any number, the same one gives the same order. With a slow wheel (pace) all ways are shorter.
 *  eats, doors: the places. guide(s): the way to s, asked with metres(from). Nothing here says whether the battery will do */
export const BANDS = [[250, 800], [900, 1900], [2000, 4500]]
export function offer(c, eats, doors, guide, pace = PAY.pace, turn = 0, band = 0, live = []) {
  const r = rng(977 + c.done * 131 + turn * 7919 + Math.round(c.at)), k = clamp((pace / PAY.pace) ** 1.5, .3, 1), G = guide(c.at), near = eats.map(e => ({ e, d: G.metres(e.s) })).filter(o => o.d > 60 && o.d < 1e6).sort((a, b) => a.d - b.d), all = near.filter((o, i) => i < 6 || o.d < near[0].d + 900 * k), names = new Set(live.map(o => o.from.name)), seen = new Set(live.map(o => o.food)), up = standing(c)
  const close = q => q.near ??= Math.min(...eats.map(e => Math.hypot(e.x - q.x, e.z - q.z)))      // from a door far out the way to the next kitchen is long: only the far order goes there
  for (const n of [band, ...[0, 1, 2].filter(n => n !== band)]) { const [lo, hi] = BANDS[n]
    for (let t = 0; t < 12; t++) {
      const { e, d } = all[(r() ** 1.5 * all.length) | 0]; if (names.has(e.name) && t < 9) continue; const some = e.food.filter(f => !seen.has(f)); if (!some.length && t < 7) continue
      const E = guide(e.s), fit = q => { const a = Math.hypot(q.x - e.x, q.z - e.z); return a > lo * k * .4 && a < hi * k && close(q) < (n < 2 ? 450 : 1100) }; let to = null, trip = 0; for (let n = 0; n < 500 && !to; n++) { const q = doors[r() * doors.length | 0]; if (!fit(q)) continue; const m = E.metres(q.s); if (m >= lo * k && m <= hi * k) { to = q; trip = m } } if (!to) continue
      const l = some.length ? some : e.food; return order(l[r() * l.length | 0], e, to, d, trip, pace, up.more, r())
    }
  } return null
}
/** how scarce work is, all in seconds: first: until an order comes when you open the app, stay: how long one waits for you before another courier has it, gap: nothing at all after that, second: until another one comes on top, both: how often that happens, after: a pause when you have delivered */
export const RUSH = { first: [3, 6], stay: [26, 42], gap: [12, 30], second: [8, 16], both: .35, after: [7, 18] }
/** the orders as they come and go. make(live) gives a new one or null. list is a new array after every change */
export class Shift {
  constructor(make, r = Math.random) { this.make = make; this.r = r; this.list = []; this.on = false; this.next = 0 }
  some([a, b]) { return a + (b - a) * this.r() }
  /** the courier looks for work */
  open() { if (!this.on) { this.on = true; this.list = []; this.next = this.some(RUSH.first) } }
  close() { if (this.on || this.list.length) { this.on = false; this.list = [] } }
  /** dt seconds go by. held: the one under your finger does not go away just then. Gives { come } or { gone }: an order, or null */
  step(dt, up, held) {
    if (!this.on) return null; for (const o of this.list) o.wait -= dt; const lost = this.list.find(o => o.wait <= (o === held ? -3 : 0)); if (lost) { this.list = this.list.filter(o => o !== lost); return { gone: lost } }
    if ((this.next -= dt) > 0) return null; const o = this.list.length < up.most ? this.make(this.list) : null; if (o) { o.stay = o.wait = this.some(RUSH.stay); this.list = [...this.list, o] }
    this.next = o && this.list.length < up.most && this.r() < RUSH.both ? this.some(RUSH.second) : Math.max(0, ...this.list.map(o => o.wait)) + this.some(RUSH.gap) * up.slow; return o && { come: o }
  }
  /** not this one. Saying no does not bring the next one sooner */
  decline(o, up) { this.list = this.list.filter(q => q !== o); if (!this.list.length) this.next = Math.max(6, Math.min(this.next, this.some(RUSH.gap) * up.slow)) }
  /** this one it is: the others go to somebody else, and after the delivery there is a pause */
  take() { this.list = []; this.next = this.some(RUSH.after) }
}
/** nothing on your back, only home */
export const homeward = (c, guide) => ({ home: true, food: null, from: null, to: { ...c.home, name: 'Home' }, pick: 0, trip: guide(c.home.s).metres(c.at), fixed: 0, secs: 0 })
/** out of battery, m metres from home: what the driver gets, never more than you have. order: 1 the kitchen waits for you, 2 the food is on your back; either way somebody goes hungry and says so */
export function stranded(c, m, order = 0) { const cost = round(TAXI.base + TAXI.perM * m), paid = Math.min(cost, c.money), n = { ...pay(c, -paid, 'taxi'), at: c.home.s }; return { cost, paid, courier: order ? { ...n, stars: [...n.stars, order > 1 ? CANCEL.lost : CANCEL.stars].slice(-KEEP) } : n } }
/** a day with work in it */
export const worked = c => (c.log || []).some(e => e.k === 'job' && e.d === c.day)
/** a night at the socket: the wheels are full, late tips are in, and the bank has thought of you if you did anything for it */
export function rested(c) { const got = worked(c), n = paidOut(c), rent = got ? round(n.money * RATE) : 0, m = { ...n, day: n.day + 1, soc: {}, at: n.home?.s ?? n.at }; return rent >= .01 ? pay(m, rent, 'rent') : m }
/** pick: metres to the shop, trip: from there to the door. mood: 0 to 1, the customer's: some give nothing, a few give double. Nobody tells you */
export function order(food, from, to, pick, trip, pace = PAY.pace, more = 0, mood = .5) {
  const fixed = (PAY.base + PAY.perKm * (trip + PAY.empty * pick) / 1000 + (FOOD[food].kg > 3 ? PAY.heavy : 0)) * (1 + more); return { food, from, to, pick, trip, mood, fixed: round(fixed), secs: Math.round(((pick + trip) * 1.15 / pace + 2 * PAY.stop) / 5) * 5 }
}
export const kind = mood => mood < .18 ? 0 : mood > .92 ? 2 : .45 + .75 * (mood - .18)
/** what is left of the food, 0 to 1 */
export const condition = (falls, bag = 0) => clamp(1 - PAY.fall * (1 - .22 * bag) * falls)
/** how it went: secs it took, falls on the way with the food on the back */
export function settle(o, { secs, falls = 0, bag = 0 }) {
  const late = secs - o.secs, left = condition(falls, bag), time = clamp(1 - late / (o.secs * .5)), good = left > .3 && time > 0, tip = good ? round(PAY.tip * o.fixed * kind(o.mood ?? .5) * time * left) : 0
  const stars = clamp(Math.round(5 - (late > 0 ? 1 + 2 * (1 - time) : 0) - falls * 1.2), 1, 5); return { fixed: o.fixed, tip, total: round(o.fixed + tip), late, left, stars }
}
/** the courier after an order: the pay is there at once, the tip and the stars come when the customer has eaten */
export const after = (c, o, r) => ({ ...pay(c, r.fixed, 'job', { n: o.food, p: o.from.name }), done: c.done + 1, at: o.to.s, due: [...c.due || [], { n: o.food, p: o.to.name, tip: r.tip, stars: r.stars, say: thanks(r) }], best: Math.max(c.best || 0, r.total) })
/** the customers have eaten */
export const paidOut = c => (c.due || []).reduce((c, q) => ({ ...q.tip > 0 ? pay(c, q.tip, 'tip', { n: q.n, p: q.p }) : c, stars: [...c.stars, q.stars].slice(-KEEP), word: { say: q.say, stars: q.stars, n: q.n }, due: [] }), c)
/** an order given back. got: the food is on your back already: you pay it, and eat it cold. Never more than you have */
export function cancelled(c, o, got) { const cost = got ? FOOD[o.food].cost : CANCEL.fee, paid = Math.min(cost, c.money); return { cost, paid, courier: { ...pay(c, -paid, got ? 'food' : 'fee', { n: o.food, p: o.from.name }), stars: [...c.stars, got ? CANCEL.lost : CANCEL.stars].slice(-KEEP) } } }
/** the same order for one who has ridden on meanwhile: the way to the kitchen is another one */
export const moved = (o, pick, pace = PAY.pace) => Object.assign(o, { pick, secs: order(o.food, o.from, o.to, pick, o.trip, pace).secs })
/** what the customer writes afterwards */
export const thanks = r => r.left < .3 ? 'Is that my dinner, or was it?' : r.left < 1 && r.late > 0 ? 'Late, and it has been on the ground.' : r.left < 1 ? 'It looks as if it fell. Did you?' : r.late > 60 ? 'I had started cooking.' : r.late > 0 ? 'A little late, but thank you.' : r.late < -40 ? 'Already? It was still hot!' : 'Thank you, right on time.'
