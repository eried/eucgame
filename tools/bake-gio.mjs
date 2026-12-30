// Bakes Gio's helmet: motocross shell with a long chin bar, sun peak, goggles and strap, shaped after pictures of his own. No brand marks. Writes public/assets/rider/gio.bin
// node tools/bake-gio.mjs   then: node tools/bake-lod.mjs
globalThis.self ??= globalThis
import fs from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'
const THREE = await import('three/webgpu'), { HU } = await import('../src/rider.js'), { cone, ball, smin, smax, surfaceNets } = await import('../src/sdf.js'), { trim } = await import('./drape.mjs')
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }, { abs, max, min, hypot } = Math

// all in the head's rest place, forward -z; y without the extra neck, added at the end
const crown = ball([0, 1.680, .008], [.122, .130, .148]), low = ball([0, 1.622, .028], [.113, .088, .122]), brow = ball([0, 1.728, -.056], [.096, .046, .084])
const jaw = cone([.092, 1.612, -.015], [.027, 1.573, -.184], .031, .024), chin = ball([0, 1.583, -.188], [.037, .033, .030]), keel = cone([.052, 1.560, -.090], [0, 1.544, -.190], .026, .015)
/** lower edge of the eye port: low at the nose, up towards the cheeks */
const lowEdge = x => 1.620 + .036 * (abs(x) / .1) ** 1.35
const solid = (x, y, z) => { const a = abs(x); let d = smin(crown(x, y, z), low(x, y, z), .05); d = smin(d, brow(x, y, z), .03); let c = smin(jaw(a, y, z), chin(x, y, z), .030); c = smin(c, keel(a, y, z), .035); return smin(d, c, .036) }
const port = (x, y, z) => smax(smax(z + .040 - .10 * (y - 1.67), y - 1.724 + .10 * x * x * 10 * .10, .012), lowEdge(x) - y, .014)
const strapAt = z => 1.672 + .05 * z
function shell(x, y, z) {
  let d = solid(x, y, z); const a = abs(x)
  d -= .0022 * ss(.004, -.004, port(x, y, z) - .010) * ss(-.03, -.05, z)                                             // a raised lip round the port
  d += .0030 * ss(.006, 0, abs(a - (.052 + .10 * (y - 1.72))) - .003) * ss(1.735, 1.755, y) * ss(-.01, .03, z)                 // two creases over the back
  d += .0045 * ss(.003, -.002, max(abs(a - .064 + .35 * (z + .12)) - .012, abs(lowEdge(x) - .037 - y) - .0065)) * ss(-.09, -.11, z)   // side intakes in the chin bar
  d += .0060 * ss(.0025, -.0015, max(a - .017, abs(y - 1.583) - .0055)) * ss(-.15, -.17, z)                               // the mouth vent
  d += .0050 * ss(.003, -.002, max(abs(a - .045) - .013, abs(z - .118 + .25 * (y - 1.70)) - .02, abs(y - 1.712) - .006)) * ss(.05, .08, z)   // outlets at the back
  d = smax(d, min(-port(x, y, z), d + .036), .004); return smax(d, 1.540 + .17 * max(0, z + .09) - .10 * max(0, z - .05) - y, .014)
}
const inside = (x, y, z) => port(x, y, z) < .0012 && solid(x, y, z) < -.0035 ? 1 : 0

// goggles: a bent frame in the port, a nose notch, the lens set in
const bend = ball([0, 1.672, -.004], [.110, .150, .136]), area = (x, y, k) => { const a = abs(x), notch = 1.634 + .026 * ss(.030, .004, a) - .006 * ss(.03, .08, a) + .016 * ss(.075, .10, a); return smax(smax(y - 1.716 + .008 * ss(.05, .1, a), notch - y, .012), a - .099, .016) + k }
const frame = (x, y, z) => smax(smax(smax(bend(x, y, z), -(bend(x, y, z) + .030), .004), area(x, y, 0), .004), -max(area(x, y, .0095), -(bend(x, y, z) + .0050)), .0015)
const strap = (x, y, z) => smax(smax(solid(x, y, z) - .0034, abs(y - strapAt(z)) - .0195, .003), -z - .044, .004)

// the peak: a deep wedge from the crown to well past the chin, level or falling a little; its sides fold down to the temples
const zf = x => -.254 + .017 * (abs(x) / .1) ** 2.4, W = z => lerp(.116, .1255, ss(-.235, -.10, z)), spine = z => lerp(.012, .031, ss(.02, -.20, z))
function top(x, z) {
  const a = abs(x), out = ss(-.235, -.045, z), side = lerp(.018, .098, out), r = a / .122
  let y = 1.8150 - .112 * max(0, .02 - z) - .30 * max(0, z - .02) ** 1.5 - side * r ** lerp(2.0, 2.5, out)
  y += .0042 * ss(spine(z) + .005, spine(z) - .001, a) * ss(.03, 0, z) * ss(-.232, -.205, z)                              // the spine
  y -= .0085 * ss(spine(z) + .003, spine(z) + .013, a) * ss(.092, .070, a + .05 * ss(-.12, -.2, z)) * ss(-.030, -.060, z) * ss(-.215, -.190, z)   // a hollow on each side of it
  return y - .004 * ss(.010, 0, z - zf(x))
}
function peak(x, y, z) {
  const a = abs(x), T = top(x, z), th = lerp(.0062, .052, ss(-.250, -.120, z)) * lerp(1, .55, ss(.04, .10, a)), slope = hypot(1, (top(x + .002, z) - top(x - .002, z)) / .004, (top(x, z + .002) - top(x, z - .002)) / .004)
  let d = smax((y - T) / slope, (T - th - y) / slope, .0035); d = smax(d, a - W(z), .006); d = smax(d, zf(x) - z, .004); d = smax(d, z - .034 + .040 * (a / .12) ** 2, .005); d = smax(d, 1.7005 + .34 * max(0, -.045 - z) - y, .005)
  const hole = smax(abs(z + .062) - .024 * (1 - (a - .088) / .030), .088 - a, .003); return smax(d, -hole, .003)       // an open vent at each temple
}
const under = (x, y, z) => { const T = top(x, z); return ss(-.0030, -.0060, y - T) }

await MeshoptSimplifier.ready; const G = {}
function add(name, f, lo, hi, h, err, tag = () => 0, cut) {
  let g = surfaceNets(f, lo, hi, h), P = Float32Array.from(g.attributes.position.array), I = Uint32Array.from(g.index.array); if (cut) { const m = trim(P, I, cut); P = Float32Array.from(m.P); I = Uint32Array.from(m.I) }
  const before = I.length / 3, [J] = MeshoptSimplifier.simplify(I, P, 3, 0, err, ['LockBorder', 'ErrorAbsolute']), id = new Map(), Q = []; const K = Array.from(J, i => { if (!id.has(i)) { id.set(i, Q.length / 3); Q.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) } return id.get(i) })
  const n = Q.length / 3, N = new Float32Array(n * 3), t = new Float32Array(n), e = h * .35; for (let i = 0; i < n; i++) { const [x, y, z] = Q.slice(i * 3, i * 3 + 3), a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = hypot(a, b, c) || 1; N.set([a / l, b / l, c / l], i * 3); t[i] = tag(x, y, z) }
  G[name] = { P: Q, N, t, I: K }; console.log(name, before, 'to', K.length / 3, 'triangles,', n, 'points')
}
add('mxshell', shell, [-.15, 1.52, -.225], [.15, 1.83, .175], .0042, .00035, inside)
add('mxpeak', peak, [-.14, 1.68, -.27], [.14, 1.83, .05], .0036, .0003, under)
add('mxframe', frame, [-.12, 1.61, -.155], [.12, 1.74, -.01], .0036, .0003)
add('mxlens', (x, y, z) => bend(x, y, z) + .0046, [-.12, 1.61, -.155], [.12, 1.74, -.01], .0050, .00012, () => 0, (x, y, z) => max(area(x, y, .0078), z + .01))
add('mxstrap', strap, [-.14, 1.63, -.06], [.14, 1.72, .175], .0040, .0003)

const head = {}, buf = []; let off = 0; const put = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4; buf.push(b, Buffer.alloc(pad)); const o = off; off += b.length + pad; return o }
for (const k in G) { const g = G[k], n = g.P.length / 3, mn = [9, 9, 9], mx = [-9, -9, -9]; g.P.forEach((v, i) => { mn[i % 3] = min(mn[i % 3], v); mx[i % 3] = max(mx[i % 3], v) }); const sc = mx.map((v, c) => v - mn[c]), p = new Uint16Array(n * 4), m = new Int8Array(n * 4); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { p[i * 4 + c] = Math.round((g.P[i * 3 + c] - mn[c]) / sc[c] * 65535); m[i * 4 + c] = Math.round(g.N[i * 3 + c] * 127) } m[i * 4 + 3] = Math.round(g.t[i] * 127) } mn[1] += HU; head[k] = { n, t: g.I.length, mn, sc, p: put(p), m: put(m), i: put(Uint16Array.from(g.I)) } }
const hj = Buffer.from(JSON.stringify(head)), hp = Buffer.alloc((4 - hj.length % 4) % 4, 32), out = Buffer.concat([Buffer.from(Uint32Array.of(hj.length + hp.length).buffer), hj, hp, ...buf]); fs.writeFileSync(new URL('../public/assets/rider/gio.bin', import.meta.url), out); console.log((out.length / 1024 | 0) + ' KB')
