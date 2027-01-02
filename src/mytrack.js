// Tracks that players draw themselves (editor.js). A track is a small piece of text that can be sent to anybody:
//   { euc: 1, name, by, place, sky, line: [[x, z], ...] in metres, high: [metres, ...] evenly round the lap, rival, cars, road, tune }
// or, when its maker does not want it changed: { euc: 1, name, by, pack: '...' }, which loads but does not open in the editor.
// Nothing here trusts such a text: every value is checked and brought within bounds before the game sees it.
import { clamp, lerp } from './util.js'
export const MINE = 99, MAXP = 60, BOX = 660
export const PLACES9 = { desert: 'Desert', forest: 'Forest', circuit: 'Racetrack', city: 'City', suburbs: 'Suburbs' }, SKIES = { sun: 'Sunny', rain: 'After rain', snow: 'Snow' }, ROADS = { road: 'Asphalt', mix: 'Mixed', path: 'Gravel' }
/** which weather a place can have */
export const CAN = { desert: ['sun', 'rain'], forest: ['sun', 'rain', 'snow'], circuit: ['sun', 'rain'], city: ['rain', 'sun'], suburbs: ['snow'] }
export const RIVALS9 = ['', 'gio', 'xan', 'landy', 'wrongway', 'ilya']
const BASE = { desert: 47, forest: 30, circuit: 60, city: 38, suburbs: 30 }, HALF9 = { desert: 4.1, forest: 4.6, circuit: 5.4, city: 4.2, suburbs: 4.0 }, KEEPS = ['desert', 'suburbs', 'city']      // where the road is always asphalt
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f<>&"`\\\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, n), num = (v, a, b, d = 0) => { const n = Number(v); return Number.isFinite(n) ? clamp(n, a, b) : d }, one = (v, l, d) => l.includes(v) ? v : d, r1 = v => Math.round(v * 10) / 10

/** whatever came in, as a track that can be ridden. Throws words for the player when it is none */
export function tidy(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw Error('This is not a track'); if (o.pack !== undefined) { const q = tidy(open9(o)); q.lock = true; return q }
  if (!Array.isArray(o.line) || o.line.length < 4) throw Error('This is not a track'); if (o.line.length > MAXP) throw Error('This track has too many points')
  const line = o.line.map(p => Array.isArray(p) ? [r1(num(p[0], -BOX, BOX)), r1(num(p[1], -BOX, BOX))] : null); if (line.some(p => !p)) throw Error('This is not a track')
  const place = one(o.place, Object.keys(PLACES9), 'desert'), high = (Array.isArray(o.high) ? o.high : []).slice(0, 48).map(v => r1(num(v, -20, 60))); while (high.length < 4) high.push(0)
  return { euc: 1, name: text(o.name, 24) || 'My track', by: text(o.by, 20), place, sky: one(o.sky, CAN[place], CAN[place][0]), line, high, rival: one(o.rival, RIVALS9, ''), cars: Math.round(num(o.cars, 0, 9)), road: KEEPS.includes(place) ? 'road' : one(o.road, Object.keys(ROADS), 'road'), tune: text(o.tune, 20).replace(/[^a-z0-9-]/g, '') }
}
/** a smooth closed curve through points, t from 0 to their number */
export const curve = (P, t) => { const n = P.length, i = Math.floor(t), f = t - i, [a, b, c, d] = [-1, 0, 1, 2].map(o => P[((i + o) % n + n) % n]); return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)) }
/** the road as points some four metres apart, each the same way on from the last */
export function walk(line, step = 4) { const raw = []; for (let i = 0; i < line.length * 40; i++) raw.push(curve(line, i / 40)); raw.push(raw[0]); const L = [0]; for (let i = 1; i < raw.length; i++) L.push(L[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1])); const all = L.at(-1), n = Math.max(8, Math.round(all / step)), out = []; for (let i = 0, j = 0; i < n; i++) { const s = i / n * all; while (L[j + 1] < s) j++; const f = (s - L[j]) / (L[j + 1] - L[j] || 1); out.push([lerp(raw[j][0], raw[j + 1][0], f), lerp(raw[j][1], raw[j + 1][1], f)]) } return { P: out, all } }
/** what is wrong with the road: { all: its length, bad: [index of points of P that are too tight, too near or too steep], why } */
export function check(o) {
  const { P, all } = walk(o.line), n = P.length, bad = new Set(), why = new Set(), at = i => P[(i % n + n) % n], half = HALF9[o.place], tight = o.place === 'city' ? 9.5 : 13, room = half * 2 + 15
  for (let i = 0; i < n; i++) { const a = at(i - 2), b = at(i), c = at(i + 2), A = Math.hypot(b[0] - a[0], b[1] - a[1]), B = Math.hypot(c[0] - b[0], c[1] - b[1]), C = Math.hypot(c[0] - a[0], c[1] - a[1]), K = 2 * Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (A * B * C || 1); if (K > 1 / tight) { bad.add(i); why.add('Too tight') } }
  const cell = new Map(), key = (x, z) => Math.floor(x / room) + ',' + Math.floor(z / room); P.forEach((p, i) => { const k = key(...p); (cell.get(k) || cell.set(k, []).get(k)).push(i) })
  const d = all / n; P.forEach((p, i) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const j of cell.get((Math.floor(p[0] / room) + a) + ',' + (Math.floor(p[1] / room) + b)) || []) { const g = Math.min(Math.abs(i - j), n - Math.abs(i - j)) * d; if (g > room * 1.9 && Math.hypot(p[0] - P[j][0], p[1] - P[j][1]) < room) { bad.add(i); why.add('Too close') } } })
  for (let i = 0; i < n; i++) if (Math.abs(rise(o.high, (i + 1) / n) - rise(o.high, i / n)) / d > .19) { bad.add(i); why.add('Too steep') }
  if (all < 500) why.add('Too short'); if (all > 7000) why.add('Too long'); return { all, P, bad: [...bad].sort((a, b) => a - b), why: [...why] }
}
/** height at a part of the lap, 0 to 1 */
export const rise = (high, t) => curve(high.map(h => [h]), (t % 1 + 1) % 1 * high.length)[0]
const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** the numbers that places.js has for every track */
export function placeOf(o) {
  const { place, line, high } = o, base = BASE[place], low = Math.min(0, ...high), up = high.map(h => h - Math.max(0, low + base < 16 ? low + base - 16 : 0)), half = HALF9[place], wet = o.sky === 'rain', snow = o.sky === 'snow', P = walk(line, 12).P
  const S = { half, base, rise: u => base + rise(up, u / 2 / Math.PI), line: walk(line, 9).P, cars: o.cars, mine: true, ...wet ? { wet: true } : {}, ...snow ? { winter: true, snow: true } : {} }
  if (o.road !== 'road') { const on = o.road === 'path' ? () => 1 : t => Math.max(...[[.15, .36], [.47, .66], [.77, .93]].map(([a, b]) => ramp(a, a + .01, t) * (1 - ramp(b - .01, b, t)))); S.wide = t => { const k = on(t); return { path: k, half: lerp(half, place === 'circuit' ? 3.5 : 1.9, k) } } }
  if (place === 'forest') { // a lake inside the loop, if there is room for one
    let best = { r: 0 }; const inside = (x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > z !== P[j][1] > z && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c }; for (let x = -BOX; x <= BOX; x += 24) for (let z = -BOX; z <= BOX; z += 24) { let r = 1e9; for (const p of P) { r = Math.min(r, Math.hypot(p[0] - x, (p[1] - z) * 1.12)); if (r <= best.r) break } if (r > best.r && inside(x, z)) best = { x, z, r } }
    const r = (best.r - 34) / 1.2; if (r > 55) S.lake = { x: best.x, z: best.z, r, wild: Math.min(46, r * .2), deep: .8, shore: 1.12 }
  }
  return Object.assign({ desert: { kind: 'desert', lane: 1.85, hills: 1, peaks: 1, woods: 1, green: 0, paint: 'us', signs: 'us' }, forest: { kind: 'lake', lane: 1.9, hills: .55, peaks: .8, woods: 1, green: snow ? .3 : .9, ...snow ? { mow: .3 } : {}, paint: 'eu', signs: '' }, circuit: { kind: 'circuit', lane: 1.6, hills: .16, peaks: .3, alps: 1, woods: .8, green: .9, mow: .32, paint: 'race', signs: '', parts: [] }, city: { kind: 'poland', lane: 1.95, hills: .02, peaks: 0, woods: .4, green: .8, mow: .3, paint: 'eu', signs: 'eu', modern: true }, suburbs: { kind: 'russia', lane: 1.85, hills: .05, peaks: 0, woods: .45, green: .3, mow: .3, paint: 'eu', signs: '' } }[place], S)
}

// ---- text, checksums
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', b32 = (v, n) => { let s = ''; for (let i = 0; i < n; i++) { s = ABC[Number(v & 31n)] + s; v >>= 5n } return s }, back32 = s => { let v = 0n; for (const c of s) { const i = ABC.indexOf(c); if (i < 0) return null; v = v << 5n | BigInt(i) } return v }
/** 53 bits out of a text */
export const hash = (s, seed = 0) => { let a = 0xdeadbeef ^ seed, b = 0x41c6ce57 ^ seed; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return 4294967296 * (2097151 & b) + (a >>> 0) }
/** what makes lap times comparable: the road and the weather, not the name, the song or who rides along */
export const stamp = o => b32(BigInt(hash(JSON.stringify([o.place, o.sky, o.line, o.high, o.road, o.cars]))) & 0x3fffffffn, 6)
const bytes = s => new TextEncoder().encode(s), b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), veil = (u, k) => { let x = hash(k) >>> 0 || 1; return u.map(v => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return v ^ x & 255 }) }
/** the track as text. lock: nobody can change it in the editor, and a changed letter makes it unreadable */
export function write(o, lock = false) { const { lock: _, id: _2, ...q } = o, s = JSON.stringify(q); return lock ? JSON.stringify({ euc: 1, name: o.name, by: o.by, pack: b64(veil(bytes(s), 'euc' + o.name)) + '.' + b32(BigInt(hash(s, 7)) & 0xffffffffffn, 8) }) : s }
function open9(o) { try { const [d, c] = String(o.pack).split('.'), s = new TextDecoder().decode(veil(un64(d), 'euc' + text(o.name, 24))); if (b32(BigInt(hash(s, 7)) & 0xffffffffffn, 8) !== c) throw 0; const q = JSON.parse(s); delete q.pack; return q } catch { throw Error('This track has been changed or cut off') } }
/** a text somebody sent: out of a message, with words around it */
export function read(s) { s = String(s).slice(0, 20000); const a = s.indexOf('{'), b = s.lastIndexOf('}'); if (a < 0 || b < a) throw Error('This is not a track'); let o; try { o = JSON.parse(s.slice(a, b + 1)) } catch { throw Error('This is not a track') } return tidy(o) }
/** a link that carries the whole track, and back again */
export const linkTo = (o, lock) => '#t=' + b64(bytes(write(o, lock)))
export const fromLink = s => { const m = /#t=([\w-]+)/.exec(String(s).slice(0, 30000)); if (!m) return null; let t; try { t = new TextDecoder().decode(un64(m[1])) } catch { throw Error('This link is cut off') } return read(t) }
/** a lap as a short code to read out, photograph or send: the time, the wheel and the falls are in it, and it only fits the track it was ridden on */
export function code(track, { ms, falls, wheel }, wheels) { const v = BigInt(Math.min(ms, 2097151)) << 11n | BigInt(Math.min(falls, 15)) << 7n | BigInt(Math.max(0, wheels.indexOf(wheel)) & 127), sum = BigInt(hash(track + ':' + v, 99)) & 0x3ffffffn /* 26 bits */, all = v << 26n | sum, s = b32(mix(all, track), 12); return s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8) }
const mix = (v, t) => { const m = BigInt(hash(t, 5)) << 7n; return (v ^ m) & 0xfffffffffffffffn }
export function decode(track, s, wheels) { const c = String(s).toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, ''); if (c.length !== 12) return null; const w = back32(c); if (w === null) return null; const all = mix(w, track), v = all >> 26n; if ((BigInt(hash(track + ':' + v, 99)) & 0x3ffffffn) !== (all & 0x3ffffffn)) return null; return { ms: Number(v >> 11n), falls: Number(v >> 7n & 15n), wheel: wheels[Number(v & 127n)] } }
