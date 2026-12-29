// Where a courier stops in the city: the places that sell food and the doors it goes to. Worked out from the houses (setting.js), without graphics, so tests can use it.
// The names are real ones, in plain letters. What they pay and how they work is made up for the game.
import * as R from './road.js'
import { BENDS } from './roadside.js'

/** the places that cook. food: what they send out, see FOOD in career.js. sign: board, letters */
const KITCHENS = [
  { name: 'Pasibus', food: ['burger', 'burgers'], sign: ['#17181a', '#ffd200'] },
  { name: 'Pizza Hut', food: ['pizza', 'pizzas'], sign: ['#c8102e', '#ffffff'] },
  { name: '77 Sushi', food: ['sushi'], sign: ['#111214', '#f2f2f0'] },
  { name: 'Bar Bambino', food: ['soups'], sign: ['#e9e4d6', '#24457a'] }
], ZABKA = { name: 'Żabka', food: ['hotdogs'] }, CAFE = { name: 'Orlen Stop Cafe', food: ['hotdogs', 'coffee'] }
/** one name a street, from corner to corner */
const STREETS = ['Marszałkowska', 'Hoża', 'Krucza', 'Wilcza', 'Puławska', 'Żurawia', 'Mokotowska', 'Nowogrodzka', 'Piękna', 'Chmielna', 'Solec', 'Dobra', 'Tamka', 'Złota', 'Browarna', 'Wspólna', 'Koszykowa', 'Polna', 'Lwowska', 'Bracka', 'Górskiego', 'Foksal']
export const street = s => { let i = 0; for (const b of BENDS) if (s > (b.a + b.e) / 2) i++; return STREETS[(i % BENDS.length) % STREETS.length] }
/** the ring on the pavement where you stop, metres from the middle of the road */
export const KERB = R.HALF + 1.9

/** plan: the houses, { kind, x, z, r, d }. All stops are on the right hand side of the road: nobody has to ride against the traffic */
export function findStops(plan) {
  const at = (p, name, more) => { const s = Math.round(R.project(p.x + Math.sin(p.r) * p.d / 2, p.z + Math.cos(p.r) * p.d / 2).s) % R.N; return { name, s, house: p, ...more } }
  const right = k => plan.filter(p => k.test(p.kind)).map(p => ({ p, q: R.project(p.x, p.z) })).filter(({ p, q }) => q.lat > 0 && q.lat - p.d / 2 < R.HALF + 14.5 && BENDS.every(b => q.s < b.a - 14 || q.s > b.e + 14)).sort((a, b) => a.q.s - b.q.s).map(o => o.p)
  const kam = right(/^kam/), eats = [], used = new Set()
  KITCHENS.forEach((k, i) => { const want = (i + .35) / KITCHENS.length * R.N; let best = null, d0 = 1e9; for (const p of kam) { const d = Math.abs(R.project(p.x, p.z).s - want); if (!used.has(p) && d < d0) { d0 = d; best = p } } if (best) { used.add(best); eats.push(at(best, k.name, { food: k.food, sign: k.sign })) } })
  let last = -1e9; for (const p of right(/^zab$/)) { const e = at(p, ZABKA.name, { food: ZABKA.food }); if (e.s - last > 1000) { eats.push(e); last = e.s } }
  for (const p of right(/^orlen$/)) eats.push(at(p, CAFE.name, { food: CAFE.food }))
  const doors = []; for (const p of kam) { if (used.has(p)) continue; const d = at(p); if (doors.length && d.s - doors.at(-1).s < 45) continue; d.name = `${street(d.s)} ${2 + 2 * Math.floor(d.s / 9 % 60)}`; doors.push(d) }
  return { eats: eats.sort((a, b) => a.s - b.s), doors }
}
