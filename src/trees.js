// Grows the trees and bushes: a trunk, limbs, and small cards with a drawn twig on each (assets/plants/twigs, made by tools/bake-twigs.mjs).
// Plain lists of numbers, so tools/bake-twigs.mjs can draw the far versions from the same shapes. fine: close to the eye, else the version for further away
import { rng, clamp, lerp, smooth } from './util.js'

const W = 2048, H = 1536, FIR = [[0, 0], [1024, 0], [0, 512], [1024, 512]], LEAF = [[0, 1024], [512, 1024], [1024, 1024], [1536, 1024]]      // where each twig stands in the picture: firs 1024 x 512 lying from left to right, leaves 512 x 512 growing upwards
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, mixv = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
const list = () => ({ P: [], N: [], U: [], C: [], I: [] })

/** a round limb along points [x, y, z, radius] */
function limb(g, pts, sides) {
  const o = g.P.length / 3; let u = unit(cross([.13, .21, .97], unit(add(pts[1], pts[0], -1))))
  pts.forEach((p, i) => { const d = unit(add(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)], -1)), v = unit(cross(d, u)); u = unit(cross(v, d)); for (let k = 0; k < sides; k++) { const a = k / sides * Math.PI * 2, n = add([0, 0, 0].map((_, j) => u[j] * Math.cos(a)), v, Math.sin(a)); g.P.push(...add(p, n, p[3])); g.N.push(...n); g.U.push(k / sides, i) } })
  for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < sides; k++) { const a = o + i * sides + k, b = o + i * sides + (k + 1) % sides; g.I.push(a, b, a + sides, b, b + sides, a + sides) }
}
/** a trunk: thicker where the roots leave it, with folds between them */
function trunk(g, axis, sides, flare, foot = 0) {
  const o = g.P.length / 3; limb(g, axis, sides)
  axis.forEach((p, i) => { const k = Math.exp(-Math.max(p[1] - foot, 0) / (flare * .55)); if (k < .03) return; for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, s = 1 + k * (.50 + .42 * Math.cos(a * 3 + 1.3) + .16 * Math.cos(a * 2)) * (p[1] < foot ? 1 + (foot - p[1]) * 2.4 : 1) /* they run out flat into the earth: a steep foot was a column set down on the moss.*/ /* three broad roots that go on spreading below: five narrow ones on so few sides were a star with corners */, q = (o + i * sides + j) * 3; for (const c of [0, 2]) g.P[q + c] = p[c] + (g.P[q + c] - p[c]) * s } })
}

/** a spruce: whorls of drooping boughs round a straight trunk. tall and where the green starts in metres, wide = the longest bough */
export function spruce({ seed, tall, from, wide, core = true }, fine) {
  const r = rng(seed), g = list(), t = list(), R0 = tall * .0125 + .03, lean = [r() * .5 - .25, r() * .5 - .25], at = y => { const k = clamp(y / tall, 0, 1); return [lean[0] * k * k + Math.sin(y * .7) * .02, y, lean[1] * k * k, R0 * Math.pow(1 - k, .85) * (1 - .72 * smooth(.45, .80, k)) + .005] }
  trunk(t, (fine ? [-.6, -.12, .08, .20, .32, .46, .66, .95, 1.6, 3, 5, 8, 12, 16] : [-.6, .34, 1.2, 4, 11]).filter(y => y < tall * .93).concat(tall).map(at), fine ? 15 : 5, .55, .32)
  // below the green a fir keeps the dry ends of its dead boughs: without them the trunks were columns
  if (fine && from > 2 && tall > 8) { const d = rng(seed + 400), N = 11; for (let i = 0; i < N; i++) { const y = lerp(1.3, from + .9, (i + d() * .8) / N), b = at(y), a = i * 2.4 + d() * 1.3, l = .14 + d() ** 2 * .78, c = Math.cos(a), s = Math.sin(a), k = .008 + l * .008, e = b[3] * .8, v9 = (d() - .5) * .16; limb(t, [[b[0] + c * e, y, b[2] + s * e, k * 1.9], [b[0] + c * (e + .05), y - .004, b[2] + s * (e + .05), k], [b[0] + c * (e + l * .38) + s * l * v9, y - l * .03, b[2] + s * (e + l * .38) - c * l * v9, k * .8], [b[0] + c * (e + l * .7) - s * l * v9 * .6, y - l * (.09 + d() * .05), b[2] + s * (e + l * .7) + c * l * v9 * .6, k * .55] /* thick where it leaves the bark and bent more than once: it was a pipe with one kink */, [b[0] + c * (e + l) - s * l * .12, y - l * (.16 + d() * .2), b[2] + s * (e + l) + c * l * .12, .003]], 3) } }
  const gap = tall * .0225; let turn = 0, n = 0
  for (let y = from; y < tall - .12; y += gap * lerp(1.15, .62, y / tall)) {
    const k = (y - from) / (tall - from), up2 = fine && k > .42 ? 2 : 0, many = (k > .93 ? 4 : 6) + up2; turn += 1.1 + r() * .5
    for (let j = 0; j < many; j++) { const u = r(), v = r(), w = r(), h = r(), q = r(), id = n++; if (!fine && id % 3 === 1) continue
      const a = turn + (j + u * .55) / many * Math.PI * 2, L = Math.max(tall * .026 /* the tip has needles too: it was a bare stick */, wide * (k < .14 ? lerp(.62, 1, k / .14) : Math.pow(1 - (k - .14) / .86, .82)) * (.74 + v * .42)) * (h < .05 ? .55 : 1) * (j < many - up2 ? 1 : .62), y0 = y + (w - .5) * gap, base = at(y0), rise = lerp(-.12, .62, Math.pow(k, 1.6)) + (q - .5) * .30 + (j < many - up2 ? 0 : 1.15), sag = lerp(.36, .10, k), out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]], B = Math.min(L * .30, .66) * (fine ? 1 : 1.75), [tx, ty] = FIR[id % 4], roll = (h - .5) * (fine ? lerp(1.7, .7, smooth(.05, .4, k)) : lerp(2.1, 1.35, smooth(.05, .5, k))) /* from far off one looks at the boughs from the side: all of them flat they were the bones of a fish */, seg = fine ? 3 : 1, o = g.P.length / 3
      for (let i = 0; i <= seg; i++) { const e = i / seg, c = add(add(base, out, L * e), [0, 1, 0], L * (rise * e - sag * Math.sin(e * 2.7) * .9 + (e > .7 ? (e - .7) * .16 : 0)))    // hangs in the middle, the tip looks up again
        const B9 = fine && i < 3 ? B * lerp([.02, .24, .80][i], 1, smooth(.06, .36, k)) : !fine && !i ? B * lerp(.30, 1, smooth(.10, .5, k)) : B /* low boughs are bare where they leave the trunk: at more than a stick's width they lay across it like a shelf, and the trunk looked sawn off */; for (const s0 of fine ? [-1, 0, 1] : [-1, 1]) { const s = fine && s0 ? s0 * (.72 + .5 * Math.abs(Math.sin(id * 12.9 + i * 7.7 + s0 * 3.1))) : s0 /* no bough has a straight edge: they were feathers cut from paper */; const p = add(add(c, side, s * B9 * Math.cos(roll)), [0, 1, 0], s * B9 * Math.sin(roll) - (s ? B9 * .38 : 0)); g.P.push(p[0], p[1], p[2]); g.N.push(...unit(add(add(add([0, 0, 0], out, .62), side, s * .42), [0, 1, 0], .72))); g.U.push((tx + 4 + 1016 * e) / W, 1 - (ty + 256 + s0 * 186) / H); g.C.push(clamp(.10 + e * .92 * lerp(.86, 1.05, k), 0, 1), k * e, u) } }
      const c = fine ? 3 : 2; for (let i = 0; i < seg; i++) for (let s = 0; s + 1 < c; s++) { const a0 = o + i * c + s; g.I.push(a0, a0 + 1, a0 + c, a0 + 1, a0 + c + 1, a0 + c) } } }
  // the dark inside: dense twigs round the trunk that no light reaches. Without it sky and bare trunk show between the boughs. uv above 1.5 tells the bark to be needles
  if (!fine && core) { const o = t.P.length / 3, rings = [] /* only in trees some way off: near by it was a dark barrel round the trunk */, S = fine ? 9 : 6, r2 = rng(seed + 400); for (let y = from + .35, i = 0; y < tall - .5; y += fine ? .62 : 1.25, i++) { const k = (y - from) / (tall - from), R1 = wide * .17 * smooth(-.02, .5, k) * Math.pow(1 - k, .8) + .02 /* slim where the green begins: a wide one was a dark ball on the stem */ /* begins inside the trunk: a ring round it looked like a sleeve */; rings.push([y, R1 * (i % 2 ? .62 : 1)]) } rings.push([tall - .35, .01])
    rings.forEach(([y, R1], i) => { const b = at(y); for (let j = 0; j < S; j++) { const a = j / S * 6.28318 + y, q = R1 * (.72 + r2() * .5); t.P.push(b[0] + Math.cos(a) * q, y + (r2() - .5) * (i ? .3 : 1.7), b[2] + Math.sin(a) * q); t.N.push(Math.cos(a), .35, Math.sin(a)); t.U.push(2, y) } })
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < S; j++) { const a = o + i * S + j, b = o + i * S + (j + 1) % S; t.I.push(a, a + S, b, b, a + S, b + S) } }
  if (fine) for (let i = 0; i < 9; i++) { const y = lerp(Math.min(2.7, from), from + .8, r()), b = at(y), a = r() * 6.283, L = .16 + r() * r() * .55, a2 = a + (r() - .5) * .8, m = .5; limb(t, [[...b.slice(0, 3), .015], [b[0] + Math.cos(a) * L * m, y - L * .10, b[2] + Math.sin(a) * L * m, .010], [b[0] + Math.cos(a) * L * m + Math.cos(a2) * L * .5, y - L * (.18 + r() * .3), b[2] + Math.sin(a) * L * m + Math.sin(a2) * L * .5, .003]], 3) }     // dead twigs below the green
  return { cards: g, trunk: t }
}

/** a leafy tree: the trunk forks into limbs, limbs into branches, and twigs of leaves stand all round their ends. size: half width and half height of the crown, up: its middle, thick: the trunk */
export function broad({ seed, size, up, thick, first, twig = .33, count }, fine) {
  const r = rng(seed), g = list(), t = list(), tips = [], mid = [0, up, 0], inside = p => Math.hypot((p[0] - mid[0]) / size[0], (p[1] - mid[1]) / size[1], (p[2] - mid[2]) / size[0])
  const grow = (p, d, len, rad, level) => { const pts = [[...p, rad]], n = level ? 3 : 5; let q = p, e = d; for (let i = 1; i <= n; i++) { e = unit(add(e, [(r() - .5) * .55, .10 + (r() - .5) * .35, (r() - .5) * .55], level ? .8 : .30)); if (level > 1 && inside(q) > .92) e = unit(add(e, unit(add(mid, q, -1)), .9)) /* a twig that leaves the crown bends back into it: it stood out as a bare wire */; q = add(q, e, len / n); pts.push([...q, rad * lerp(1, .55, i / n)]) }
    if (!level) { pts.unshift([p[0], -.35, p[2], rad * 1.05]); pts.splice(2, 0, [...add(p, add(pts[2], p, -1), .22), rad * .97]); trunk(t, fine ? pts : [pts[0], pts[1], pts[4], pts.at(-1)], fine ? 12 : 5, thick * 1.6, .08) } else if (fine || level < 3) limb(t, fine ? pts : [pts[0], pts.at(-1)], fine ? [0, 6, 4, 3][level] : 3)
    if (level === 3) return tips.push(...pts.slice(1).map(x => x.slice(0, 3))); if (level) tips.push(q)
    const kids = level ? 3 : 5, a0 = r() * 6.283; for (let i = 0; i < kids; i++) { const a = a0 + i / kids * 6.283 + r() * .7, tilt = level ? .62 + r() * .4 : i ? .75 + r() * .45 : .12, s = unit(cross(e, [.31, .17, .93])), b = cross(e, s), dir = unit(add(add(add([0, 0, 0], e, Math.cos(tilt)), s, Math.sin(tilt) * Math.cos(a)), b, Math.sin(tilt) * Math.sin(a))), k = pts[pts.length - 1 - (i % 3 === 1 && level ? 1 : 0)]; grow(k.slice(0, 3), dir, len * (level ? .66 : .74) * (.8 + r() * .4), k[3] * (level ? .62 : .68), level + 1) } }
  grow([0, 0, 0], unit([r() * .16 - .08, 1, r() * .16 - .08]), first, thick, 0)
  const own = tips.filter(p => inside(p) < 1.35) /* a branch that reaches out of the crown has leaves too, or it is a bare wire against the sky */, lumps = Array.from({ length: 15 }, (_, i) => { const y = 1 - (i + .5) / 15 * 1.72, a = i * 2.4 + r(), q = Math.sqrt(1 - Math.min(1, y * y)), k = .60 + r() * .16; return [mid[0] + Math.cos(a) * q * size[0] * k, mid[1] + y * size[1] * k, mid[2] + Math.sin(a) * q * size[0] * k] })      // a crown is a heap of round clumps, not a ball
  const clumps = lumps.flatMap(c => Array.from({ length: Math.ceil(own.length / 11) }, () => { const d = unit([r() - .5, r() - .32, r() - .5]), k = .30 + r() * .22; const p = add(c, [d[0] * size[0], d[1] * size[1], d[2] * size[0]], k); let q = own[0], m = 1e9; for (const t of own) { const e = Math.hypot(t[0] - p[0], t[1] - p[1], t[2] - p[2]); if (e < m) { m = e; q = t } } return m > .34 ? mixv(q, p, .34 / m) : p /* leaves hang on a branch, never by themselves in the air */ }))
  leaves(g, r, [...own, ...clumps], mid, size, twig, count, fine, tips.filter(p => inside(p) > .86)); return { cards: g, trunk: t }
}
/** cards round the ends of the branches; what stands further out in the crown is lighter */
function leaves(g, r, tips, mid, size, twig, count, fine, must = []) {
  const step = fine ? 1 : 2, big = fine ? 1 : 1.36
  for (let i = 0; i < count + must.length * 2; i++) { const q = i < count ? tips[r() * tips.length | 0] : must[(i - count) >> 1] /* the ends at the rim of the crown get theirs for certain */, a = [r(), r(), r(), r(), r(), r(), r()]; if (i % step) continue
    const c = add(q, [(a[0] - .5), (a[1] - .5) * .8, (a[2] - .5)], twig * 1.25), out = unit([(c[0] - mid[0]) / size[0], (c[1] - mid[1]) / size[1], (c[2] - mid[2]) / size[0]]), far = Math.hypot((c[0] - mid[0]) / size[0], (c[1] - mid[1]) / size[1], (c[2] - mid[2]) / size[0])
    const upw = unit(add(mixv(out, [0, 1, 0], .35), [a[3] - .5, a[4] - .5, a[5] - .5], 1.3)), sd = unit(cross(upw, [a[4] - .5, a[5] - .5, a[3] - .5])), h = twig * big * (.78 + a[6] * .5), [tx, ty] = LEAF[i % 4], o = g.P.length / 3, f = cross(sd, upw)
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const p = add(add(add(c, sd, x * h * .5), upw, (y - .42) * h), f, (y - .5) * (y - .5) * h * .3), n = unit(add(add(out, sd, x * .28), [0, 1, 0], .30)); g.P.push(...p); g.N.push(...n); g.U.push((tx + 256 + x * 253) / W, 1 - (ty + 508 - y * 504) / H); g.C.push(clamp(smooth(.25, 1.02, far) * .8 + .2 * smooth(-.6, .7, out[1]), 0, 1), clamp((p[1] - mid[1]) / size[1] * .5 + .5, 0, 1), a[6]) }
    g.I.push(o, o + 1, o + 2, o, o + 2, o + 3) }
}
/** a bush: stems from one foot, leaves down to the ground */
export function bush({ seed, size, up, twig, count, stems = 7 }, fine) {
  const r = rng(seed), g = list(), t = list(), tips = [], mid = [0, up, 0]
  for (let i = 0; i < stems; i++) { const a = (i + r() * .6) / stems * 6.283, l = .55 + r() * .45, e = [Math.cos(a) * size[0] * l * .8, up + size[1] * (.95 - l * .6), Math.sin(a) * size[0] * l * .8], m = [e[0] * .4, e[1] * .55, e[2] * .4]; if (fine) limb(t, [[0, -.06, 0, .030], [...m, .021], [...e, .009]], 3); tips.push(e, m, mixv(m, e, .5), [e[0] * 1.1, e[1] * .45, e[2] * 1.1], [e[0] * .7, e[1] * 1.12, e[2] * .7], [e[0] * .86, twig * .22, e[2] * .86], [e[0] * .55, twig * .18, e[2] * .55], [Math.cos(a + .45) * size[0] * .66, twig * .16, Math.sin(a + .45) * size[0] * .66], [e[0] * .30, twig * .5, e[2] * .30]) }      // four of nine tufts stand on the ground, one between every two stems: with gaps down there the bush hung in the air in loose balls
  leaves(g, r, tips, mid, size, twig, count, fine); return { cards: g, trunk: fine ? t : null }
}

export const KINDS = {
  firA: f => spruce({ seed: 21, tall: 19, from: 4.4, wide: 3.1 }, f), firB: f => spruce({ seed: 58, tall: 14, from: 2.3, wide: 2.7 }, f),
  oakA: f => broad({ seed: 7, size: [1.75, 1.35], up: 2.35, thick: .10, first: 1.05, count: 860 }, f), oakB: f => broad({ seed: 33, size: [1.6, 1.85], up: 3.0, thick: .095, first: 1.3, count: 960 }, f),
  bushA: f => bush({ seed: 5, size: [.75, .55], up: .55, twig: .34, count: 138 }, f), bushB: f => bush({ seed: 6, size: [.95, .42], up: .42, twig: .36, count: 138, stems: 9 }, f), bushC: f => bush({ seed: 9, size: [.42, .30], up: .28, twig: .20, count: 108 }, f)
}
