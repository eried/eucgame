// Where a courier stops in the town: the places that sell food, the front doors, and a home. From the map (streets.js), without graphics, so tests can use it.
// The places stand where the town has places to eat; their names are jokes. A house number is made up: the map's own are not in the file.
import * as R from './streets.js'
import { Guide } from './ways.js'
import { clamp, rng } from './util.js'

const NAMES = {
  pizza: ['Pizza Hytta', "Dominoh's", 'Crust Issues', 'Pepperphony'], sushi: ['Rice & Shine', 'Soy Sorry', 'Miso Hungry', 'Bad Tempura', 'Fishy Business'],
  grill: ['Spit Happens', 'Kebab Marley', 'Garlic Breath', 'Abra Kebabra', 'Wrap Battle'], fish: ['Cod Almighty', 'Fish & Chill', 'Fifty Shades of Whale', 'Mackerel Jackson', 'Frost Bitten'],
  baker: ['Bun Intended', 'Bread Pitt', 'Loaf Actually', 'Glutenberg', 'Roll With It', 'Midnight Sunburn', 'Aurora Bore-Alice'], soup: ['Cold Borscht', 'Beets Me', 'Pierogi Rodeo', 'Comrade Dumpling', 'Bar Bambi-No', 'Troll Toll']
}
const FOOD = { pizza: ['pizza', 'pizzas'], sushi: ['sushi'], grill: ['burger', 'burgers', 'hotdogs'], fish: ['burgers', 'soups'], baker: ['coffee', 'hotdogs', 'burger'], soup: ['soups'] }
const KIND = [[/pizz/i, 'pizza'], [/sushi|wok|thai|asia|china|shanghai|japan|noodle/i, 'sushi'], [/burg|grill|kebab|king|donald|egon|steak/i, 'grill'], [/caf|kaffe|baker|konditori|coffee|kiosk/i, 'baker'], [/fisk|fish|skip|brygg|sjø|hav/i, 'fish']]
const REST = ['soup', 'fish', 'grill', 'sushi', 'soup', 'baker']
/** can a car and a wheel stop here: an ordinary street on the ground with a name */
const good = s => { const i = Math.round(s), k = R.KIND[i]; return k >= 1 && k <= 8 && !R.LEVEL[i] && R.NAMES[R.NAME[i]] }
/** where the street with this name begins, going back from s */
const begins = s => { const a = R.ROADS[R.ROAD[s]].a, n = R.NAME[s]; let i = s; while (i > a && R.NAME[i - 1] === n) i--; return i }
/** a place on the pavement: the street it is on, which side, its address */
const stop = (x, z, far) => { const q = R.project(x, z), s = Math.round(q.s); if (!good(s) || Math.abs(q.lat) > far) return null; const side = q.lat < 0 ? -1 : 1, road = R.ROADS[R.ROAD[s]]; if (s - road.a < 14 || road.b - s < 14) return null; return { s, side, x, z, name: `${R.NAMES[R.NAME[s]]} ${2 * Math.floor((s - begins(s)) / 16) + (side > 0 ? 2 : 1)}` } }
/** where the ring lies, metres from the middle of the street */
export const kerb = s => R.WIDE[Math.floor(s)] + 1.7

let kitchens, homes; const guides = new Map()
/** the way to a place; the last few are kept, for the phone asks for the same ones again */
export const guide = s => { const k = Math.round(s); let g = guides.get(k); if (!g) { if (guides.size > 24) guides.clear(); guides.set(k, g = new Guide(k)) } return g }
/** the places that cook: { name, food, s, side } */
export function eats() {
  if (kitchens) return kitchens; const n = {}; kitchens = []
  R.FOOD.forEach(([x, z, real], i) => { const p = stop(x, z, 70); if (!p) return; const kind = KIND.find(([k]) => k.test(real))?.[1] || REST[i % REST.length], l = NAMES[kind]; let j = n[kind] = (n[kind] ?? -1) + 1; const free9 = t => kitchens.reduce((m, q) => q.name === l[(j + t) % l.length] ? Math.min(m, Math.hypot(q.x - x, q.z - z)) : m, 260); let best = 0; for (let t = 1; t < l.length; t++) if (free9(t) > free9(best)) best = t; j += best; /* where every name is taken near by, the one whose twin is furthest away: two of the same stood wall to wall */ kitchens.push({ ...p, street: p.name, name: l[j % l.length], food: FOOD[kind] }) }); return kitchens
}
/** a wall so close to the kerb that nobody can stop there */
const tight = d => { const f = R.frame(d.s), k = d.side * (kerb(d.s) - 1.6), x = f.x - f.tz * k, z = f.z + f.tx * k, I = Math.floor(x / R.TILE), J = Math.floor(z / R.TILE); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const { p } of R.HOUSES.get(R.key(I + a, J + b)) || []) { if (Math.abs(p[0] - x) > 90 || Math.abs(p[1] - z) > 90) continue; for (let i = 0, n = p.length; i < n; i += 2) { const u = p[(i + 2) % n] - p[i], w = p[(i + 3) % n] - p[i + 1], t = clamp(((x - p[i]) * u + (z - p[i + 1]) * w) / (u * u + w * w || 1)); if (Math.hypot(p[i] + u * t - x, p[i + 1] + w * t - z) < .95) return true } } return false }
/** front doors: about one house in five, the same ones every time */
export function doors() {
  if (homes) return homes; homes = []; const r = rng(4711)
  for (const l of R.HOUSES.values()) for (const h of l) { if (r() > .22) continue; const p = h.p; let a = 0, x = 0, z = 0; for (let i = 0, n = p.length; i < n; i += 2) { a += p[i] * p[(i + 3) % n] - p[(i + 2) % n] * p[i + 1]; x += p[i]; z += p[i + 1] } if (Math.abs(a) < 130) continue; const d = stop(x / p.length * 2, z / p.length * 2, 42); if (d && !tight(d)) homes.push(d) }
  return homes
}
/** a home for a new courier, in a quiet street with a few kitchens around the corner, not too far from the middle of the town. roll: 0 to 1 */
export function home(roll) {
  const g = guide(R.START), E = eats(), far = (e, d) => Math.hypot(e.x - d.x, e.z - d.z), l = doors().filter(d => R.KIND[d.s] === 5 && Math.hypot(d.x - R.X[R.START], d.z - R.Z[R.START]) < 3600 && E.filter(e => far(e, d) < 750).length > 3 && !E.some(e => far(e, d) < 90)).filter(d => { const m = g.metres(d.s); return m > 300 && m < 4200 })
  const { s, side, name } = l[Math.floor(roll * l.length) % l.length]; return { s, side, name }
}
