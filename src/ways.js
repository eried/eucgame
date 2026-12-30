// The way through the town, from anywhere to one place, along streets that really meet (KNOTS in streets.js). Worked out once from the goal outward,
// so the way from wherever you are is only read off: a wrong turn costs nothing but the metres. No graphics: tools/career-test.mjs uses it too.
import { KNOTS, ROAD, ROADS, KIND, frame } from './streets.js'
import { clamp } from './util.js'

// all crossings in one row, street after street
const FIRST = [], AT = [], OWN = [], WHO = []; for (const [r, k] of KNOTS.entries()) { FIRST.push(AT.length); for (const [id, s] of k) { AT.push(s); OWN.push(id); WHO.push(r) } } FIRST.push(AT.length)
const NODE = new Map(), of = OWN.map(id => { let n = NODE.get(id); if (n === undefined) NODE.set(id, n = NODE.size); return n }), MEET = Array.from({ length: NODE.size }, () => []); of.forEach((n, q) => MEET[n].push(q))
/** a metre on a cycle path or in a lane counts a little more: a rider with food takes the street if there is one */
const dear = i => { const k = KIND[Math.floor(i)]; return k === 11 ? 1.25 : k === 8 ? 1.15 : k === 0 ? 1.1 : 1 }
/** the crossings before and after a place on the line: numbers in the row */
const beside = s => { const r = ROAD[Math.floor(s)]; let a = FIRST[r], b = FIRST[r + 1] - 1; while (b - a > 1) { const m = a + b >> 1; AT[m] <= s ? a = m : b = m } return [a, b] }

export class Guide {
  /** goal: the s of a place */
  constructor(goal) {
    this.goal = goal; const n = NODE.size, cost = this.cost = new Float64Array(n).fill(Infinity), far = this.far = new Float64Array(n).fill(Infinity); this.out = new Int32Array(n).fill(-1); this.next = new Int32Array(n).fill(-1)
    const heap = [], push = (c, v) => { let i = heap.length; heap.push([c, v]); while (i) { const p = i - 1 >> 1; if (heap[p][0] <= c) break; heap[i] = heap[p]; i = p } heap[i] = [c, v] }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[i] = heap[c]; i = c } heap[i] = l } return t }
    for (const q of new Set(this.ends = beside(goal))) { const l = Math.abs(AT[q] - goal), v = of[q], c = l * dear(goal); if (c < cost[v]) { cost[v] = c; far[v] = l; this.out[v] = q; push(c, v) } }
    while (heap.length) { const [c, v] = pop(); if (c > cost[v]) continue; for (const q of MEET[v]) for (const p of [q - 1, q + 1]) { if (p < FIRST[WHO[q]] || p >= FIRST[WHO[q] + 1]) continue; const l = Math.abs(AT[p] - AT[q]), u = of[p], k = c + l * dear((AT[p] + AT[q]) / 2) + 4; if (k < cost[u]) { cost[u] = k; far[u] = far[v] + l; this.out[u] = p; this.next[u] = q; push(k, u) } } }
  }
  /** which crossing to make for from s, or -1: the goal lies before the next one */
  first(s) { const [a, b] = beside(s); let best = -1, c = ROAD[Math.floor(s)] === ROAD[Math.floor(this.goal)] && this.goal >= AT[a] && this.goal <= AT[b] ? Math.abs(this.goal - s) : Infinity; for (const q of [a, b]) { const k = this.cost[of[q]] + Math.abs(AT[q] - s) * dear(s); if (k < c - .001) { c = k; best = q } } return best }
  /** metres to ride from s. Infinity: no street leads there */
  metres(s) { const q = this.first(s); return q < 0 ? this.cost[of[beside(s)[0]]] === Infinity ? Infinity : Math.abs(this.goal - s) : this.far[of[q]] + Math.abs(AT[q] - s) }
  /** the way as stretches of streets, [from, to] on the line, no longer than about max metres */
  way(s, max = Infinity) {
    const l = [], add = (a, b) => { if (Math.abs(b - a) < .01) return; const p = l.at(-1); if (p && ROAD[Math.floor(p[1])] === ROAD[Math.floor(a)] && Math.abs(p[1] - a) < .01 && Math.sign(p[1] - p[0]) === Math.sign(b - a)) p[1] = b; else l.push([a, b]) }
    let q = this.first(s), m = 0; if (q < 0) { add(s, this.goal); return l } add(s, AT[q]); m = Math.abs(AT[q] - s)
    for (let v = of[q], n = 0; n < 5000 && m < max; n++) { const o = this.out[v], t = this.next[v], to = t < 0 ? this.goal : AT[t]; add(AT[o], to); m += Math.abs(to - AT[o]); if (t < 0) break; v = of[t] } return l
  }
  /** the next thing to do for a rider at s who faces h: { d metres to it, a angle, right is positive } or null: straight on for a while. Riding away from the goal is a half turn, now */
  turn(s, h, max = 400) {
    const W = this.way(s, max); if (!W.length) return null; const look = (i, sg) => { const f = frame(i); return Math.atan2(f.tx * sg, -f.tz * sg) }, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sign = w => Math.sign(w[1] - w[0]); let d = 0
    if (Math.abs(W[0][1] - W[0][0]) > 6 && Math.abs(wrap(look(s, sign(W[0])) - h)) > 2) return { d: 0, a: Math.PI }
    for (let i = 0; i < W.length - 1; i++) { d += Math.abs(W[i][1] - W[i][0]); if (d > max) break; const p = W[i], n = W[i + 1], r = ROADS[ROAD[Math.floor(n[0])]], g = sign(n), a = wrap(look(clamp(n[0] + g * Math.min(9, Math.abs(n[1] - n[0])), r.a, r.b), g) - look(p[1] - sign(p) * Math.min(9, Math.abs(p[1] - p[0])), sign(p))); if (Math.abs(a) > .55) return { d, a } } return null
  }
}
/** the streets you can get to from s: a test for a place */
export const reach = s => { const g = new Guide(s); return q => g.metres(q) < Infinity }
/** the streets that meet where street r ends: [street, where on the line]. end: false its beginning, true its end */
export const meets = (r, end) => { const q = end ? FIRST[r + 1] - 1 : FIRST[r]; return MEET[of[q]].filter(p => p !== q).map(p => [WHO[p], AT[p]]) }
