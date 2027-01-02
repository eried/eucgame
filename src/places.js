// The places you ride in, by track number (tracks.js). Numbers only: road.js makes the ground from them, setting.js puts up what stands there.
// half, lane: half the paved width and the middle of your lane, m. line: the road seen from above, x east and z south, a closed curve; it starts at the first point
// rise: height along the road, u = 0 to 2 pi. base, hills, peaks: land far away, how hilly near, how high the mountains. woods: forest. green: 0 dry gold, 1 green. mow: how high the grass is. rails: guard rail [from, to, 0 left 1 right]
// lake: middle and radius, wild: how crooked the shore, deep and shore: where the bank ends and begins, as parts of the radius. paint: us (yellow middle), eu (white dashes), race (kerbs, no middle line). cars: how many are on the road. wet: rain has just stopped, the road mirrors the street. winter: the same with a grey sky and fog. wide: for tracks that change along the way, how far a part of the lap is a gravel path (0 to 1) and half its width. signs: us, eu, or none
import ROUND from './nordschleife.json' with { type: 'json' }
import { MINE, placeOf } from './mytrack.js'
import { current } from './mytracks.js'
const RING = ROUND.line, { sin, cos, PI } = Math, round = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * 2 * PI))
/** straights joined by round corners: [x, z, radius]. The first point only says where on the first straight the lap begins */
const corners = ([start, ...P]) => {
  const out = [], n = P.length, unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l] }, line = (a, b) => { const l = unit(a, b)[2], k = Math.max(1, Math.round(l / 9)); for (let i = 0; i < k; i++) out.push([a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k]) }
  let at = start; P.forEach((p, i) => {
    const u = unit(i ? P[i - 1] : start, p), v = unit(p, i === n - 1 ? start : P[i + 1]), turn = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), t = p[2] * Math.tan(Math.abs(turn) / 2), a = [p[0] - u[0] * t, p[1] - u[1] * t], side = Math.sign(turn), c = [a[0] - u[1] * side * p[2], a[1] + u[0] * side * p[2]]; line(at, a)
    const k = Math.max(2, Math.round(Math.abs(turn) * p[2] / (p[2] < 20 ? 4 : 7))); for (let j = 0; j < k; j++) { const w = turn * j / k, x = a[0] - c[0], z = a[1] - c[1]; out.push([c[0] + x * Math.cos(w) - z * Math.sin(w), c[1] + x * Math.sin(w) + z * Math.cos(w)]) }
    at = [p[0] + v[0] * t, p[1] + v[1] * t]
  }); line(at, start); return out
}
// Lake loop, parts of the lap: where the path runs, and where on it there is room for one only
const PATHS = [[.17, .36], [.47, .67], [.77, .94]], SINGLE = [[.235, .275], [.55, .60], [.835, .87]], ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, within = (l, t, w) => Math.max(...l.map(([a, b]) => ramp(a, a + w, t) * (1 - ramp(b - w, b, t))))
const woods = t => within(PATHS, t, .02), trail = t => ({ path: within(PATHS, t, .008), half: 4.6 + (1.75 - 4.6) * Math.max(...PATHS.map(([a, b]) => ramp(a - .013, a + .004, t) * (1 - ramp(b - .004, b + .013, t)))) /* the tarmac grows narrow first */ - .65 * within(SINGLE, t, .008) })
/** the paths climb over the ridge between road and lake: one long hill each, with short steep ups and downs on it, no two alike. Metres above the shore road */
const HILLS = [[9, 4.4, 1.9], [12, 6.2, 2.1], [8, 4.6, 2.0]], hilly = t => PATHS.reduce((h, [a, b], i) => { if (t <= a || t >= b) return h; const p = (t - a) / (b - a), [top, n, wave] = HILLS[i], edge = ramp(0, .16, p) * (1 - ramp(.84, 1, p)); return h + top * sin(p * PI) ** 1.5 * (.86 + .14 * cos(p * 9 + i)) + wave * edge * sin(p * PI * 2 * n + i * 2) * (.8 + .3 * sin(p * 14 + i)) }, 0)
export const PLACES = {
  2: { kind: 'desert', half: 4.1, lane: 1.85, base: 47, hills: 1, peaks: 1, woods: 1, green: 0, lake: { x: -60, z: 40, r: 330 }, paint: 'us', signs: 'us', cars: 7 },
  9: { kind: 'circuit', half: 5.4, lane: 1.6, base: 60, hills: .16, peaks: .3, alps: 1, pad: [RING[0][0] + 4, RING[0][0] + 358, RING[9][1] - 32, RING[9][1] - 6.6], woods: .8, /* the Nürburgring Nordschleife at about a quarter of its size, with its climbs (tools/bake-nordschleife.mjs). It was number 3 with a shape of its own */ green: .9, mow: .32, paint: 'race', signs: '', cars: 0, rails: [[10, 350, 0], [397, 560, 0], [0, 560, 1]] /* open on the left where the pit lane leaves and comes back */, parts: ROUND.parts,
    rise: u => { const n = RING.length, q = u / 2 / PI * n, i = Math.floor(q) % n, t = q - Math.floor(q); return RING[i][2] * (1 - t) + RING[(i + 1) % n][2] * t },
    line: RING.map(([x, z]) => [x, z]) },
  6: { kind: 'poland', half: 4.2, lane: 1.95, base: 38, hills: .02, peaks: 0, woods: .4, green: .8, mow: .3, paint: 'eu', signs: 'eu', cars: 9, modern: true, wet: true, square: true /* the Old Town, oldtown.js */,      // a city after rain, the low sun back out: short streets, corners of about 90 degrees, a thin film of water. It was number 4 with an older, gentler road
    rise: u => 38 + 1.1 * sin(u + .5) + .7 * sin(3 * u),
    line: corners([[-330, 334], [304, 326, 13], [298, 206, 12.5], [424, 212, 12], [418, 20, 12.5], [300, 24, 12], [306, -132, 13], [422, -126, 12.5], [418, -322, 14], [184, -318, 12.5], [176, -98, 12], [42, -104, 12.5], [46, -302, 12], [-158, -298, 13], [-164, -92, 12.5], [-304, -88, 12], [-298, -240, 12.5], [-452, -244, 14], [-446, 42, 12], [-212, 36, 12.5], [-206, 182, 12], [-448, 176, 12.5], [-454, 334, 14]]) },
  10: { kind: 'lake', half: 4.6, lane: 1.9, base: 34, hills: .55, peaks: .8, woods: 1, green: .9, lake: { x: 0, z: 0, r: 372, wild: 46, deep: .84, shore: 1.12 }, paint: 'eu', signs: '', cars: 0,      // road, then a gravel path that winds through the trees, then road again. It was number 5 with road all the way, and 7 without its hills
    rise: u => { const t = u / 2 / PI; return 20 + 1.6 * sin(u) + .8 * sin(2 * u + 1) + hilly(t) }, wide: trail,
    line: round(380, a => { const t = a / 2 / PI, k = woods(t), r = 432 + 26 * sin(2 * a + .4) + 14 * sin(3 * a + 2) + k * (22 + 6.4 * sin(t * 226) + 1.3 * sin(t * 371 + 1)); return [r * sin(a), -r * .92 * cos(a)] }) },
  11: { kind: 'russia', half: 4.0, lane: 1.85, base: 30, hills: .05, peaks: 0, woods: .45, green: .3, mow: .3, paint: 'eu', signs: '', cars: 9, winter: true, snow: true,      // panel houses at the edge of an invented town in deep winter (kvartal.js). snow: it lies on all the land
    rise: u => 30 + 1.5 * sin(u + 1) + .9 * sin(3 * u + 2),
    line: corners([[-300, 300], [330, 310, 46], [360, 110, 38], [180, 60, 34], [200, -90, 40], [400, -150, 36], [380, -340, 50], [120, -330, 44], [70, -170, 36], [-70, -160, 40], [-110, -330, 42], [-380, -310, 54], [-400, -70, 60], [-230, 20, 34], [-250, 150, 36], [-430, 180, 40], [-420, 310, 44]]) },
  8: { kind: 'town', half: 3.4, lane: 1.6, base: 0, hills: 0, peaks: 0, woods: 0, green: .5, paint: 'eu', signs: '', cars: 12, modern: true, winter: true, line: round(8, a => [90 * sin(a), 90 * cos(a)]) }      // Tromsø, all its streets: streets.js. The line is only there so that loop.js has something to chew on
}
/** the track that the player drew or was sent (mytrack.js) */
{ const own = current(); if (own) PLACES[MINE] = placeOf(own) }
