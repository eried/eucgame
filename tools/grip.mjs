// Finds a natural grip: bends every joint until the fingers hold the phone without going through it. Prints GRIP for src/phone.js.
import fs from 'node:fs'
import { Vector3 } from 'three'
import { makeRig, skin, FINGERS as F } from '../src/hand.js'
const h = JSON.parse(fs.readFileSync(new URL('../public/assets/hand/hand.json', import.meta.url))), pose = makeRig(h), V = (x, y, z) => new Vector3(x, y, z), W = .0725, H = .156, D = .0084, N = 27
const sd = p => { const r = .004, x = Math.abs(p.x) - W / 2 + r, y = Math.abs(p.y) - H / 2 + r, z = Math.abs(p.z) - D / 2 + r; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(Math.max(x, y, z), 0) - r }
const R = { index: [.0098, .0088, .0076], middle: [.0100, .0090, .0078], ring: [.0095, .0084, .0074], pinky: [.0082, .0073, .0064] }, RT = [.0150, .0115, .0098]
const TIP = { index: V(W / 2 + .0055, .040, .004), middle: V(W / 2 + .0050, .016, .0055), ring: V(W / 2 + .0050, -.008, .0055), pinky: V(W / 2 + .0050, -.031, .0045) }, TH = V(-W / 2 + .0030, .040, D / 2 + .0085), NAIL = V(-.62, .12, .78).normalize(), UP = V(.30, .94, .12).normalize()
export function cost(p) {
  const o = pose(p); let c = 0; const pen = (q, r, w = 1) => { const d = sd(q) - r; if (d < 0) c += w * d * d * 4e6 }, touch = (q, r, w) => { const d = sd(q) - r; c += w * d * d * 1e5 }, at = (a, b, u) => a.clone().lerp(b, u)
  for (const g of F) { const J = o.J[g], r = R[g]; for (let k = 0; k < 3; k++) for (let u = 0; u <= 1; u += .25) pen(at(J[k], J[k + 1], u), r[k] * (k === 2 ? 1 - u * .15 : 1)); c += J[3].distanceToSquared(TIP[g]) * 1e5; touch(at(J[0], J[1], .7), r[0], .25); touch(at(J[1], J[2], .5), r[1], .4); touch(J[3], r[2] * .9, 1) }
  o.meta.forEach((m, i) => { for (const u of [.4, .7, 1]) pen(at(m, o.J[F[i]][0], u), .0135) }); touch(at(o.meta[0], o.J.index[0], .8), .0135, .5)
  const J = o.J.thumb; for (let k = 0; k < 3; k++) for (let u = 0; u <= 1; u += .25) pen(at(J[k], J[k + 1], u), RT[k]); c += J[3].distanceToSquared(TH) * 5e5 + 24 * (1 - o.nail.thumb.dot(NAIL)) + 14 * (1 - J[3].clone().sub(J[1]).normalize().dot(UP)); touch(at(J[2], J[3], .8), RT[2], 1); c += (J[1].x + .053) ** 2 * 3e5 + (J[2].x + .046) ** 2 * 2e5
  const lim = (v, a, b, w = 60) => { if (v < a) c += w * (a - v) ** 2; if (v > b) c += w * (v - b) ** 2 }
  for (let i = 0; i < 4; i++) { const [m, pi, d, s] = p.slice(6 + i * 4, 10 + i * 4); lim(m, -.35, 1.3); lim(pi, -.1, 1.7); lim(d, -.15, 1.0); c += 1.2 * (d - pi * .5) ** 2; lim(s, -.2, .2, 400); c += 5 * s * s; if (i) c += 1.5 * (m - p[2 + i * 4]) ** 2 + 1.2 * (pi - p[3 + i * 4]) ** 2 }
  const [sw, ab, ro, m, ip] = p.slice(22); lim(sw, -.5, .8); lim(ab, -.6, .6); lim(ro, -1.2, 1.2); lim(m, -.25, .8); lim(ip, -.35, .9); c += .7 * (sw * sw + ab * ab + m * m + ip * ip) + .5 * ro * ro + 1.5 * (ip - .12) ** 2
  lim(p[3], .35, .85, 300); c += 4 * (p[4] ** 2 + p[5] ** 2); return c
}
/** the real skin against the phone: [deepest point in mm, points inside, cost]. The glove adds 1.6 mm; only the thumb may lie over the screen */
const P = []; for (let i = 0; i < h.p.length / 3; i++) { const w = h.w[i].slice().sort((a, b) => b[1] - a[1]), b = h.bones[w[0][0]]; if (b !== 'arm') P.push({ p: V(h.p[i * 3], h.p[i * 3 + 1], h.p[i * 3 + 2]), w, bare: /[12]$/.test(b), thumb: /thumb[12]/.test(b) }) }
function real(p) { const M = {}, o = pose(p, M), S = skin(h, M), v = V(), w = V(); let d = 0, n = 0, c = 0; for (const q of P) { w.set(0, 0, 0); let s = 0; for (const [b, k] of q.w) { w.addScaledVector(v.copy(q.p).applyMatrix4(S[b]), k); s += k } w.multiplyScalar(1 / s).applyMatrix4(o.W); const e = sd(w) - (q.bare ? -.0004 : .0016); if (e < 0) { n++; d = Math.min(d, e); c += e * e * 1.2e6 } if (!q.bare && w.z > -.002 && w.x > -W / 2 - .002 && Math.abs(w.y) < H / 2 + .01) c += (w.x + W / 2 + .002) ** 2 * 2e5 + .02 } return [+(d * 1000).toFixed(1), n, c] }
const rnd = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) / 1.2 }
let best = null, bc = 1e9; const t0 = Date.now()
for (let run = 0; run < 40 && Date.now() - t0 < 38000; run++) {
  let p = [-.02 + rnd() * .01, -.01 + rnd() * .01, -.025, .7, 0, 0]; for (let i = 0; i < 4; i++) p.push(.2, .4, .2, 0); p.push(0, 0, (run % 2 ? 1 : -1) * .4, .1, .1); let c = cost(p), k = 1; const sc = p.map((_, i) => i < 3 ? .006 : .12)
  for (let it = 0; it < 8000; it++) { const q = p.slice(), m = Math.random(); if (m < .3) { const g = 6 + 4 * Math.floor(Math.random() * 5); for (let i = g; i < (g === 22 ? 27 : g + 4); i++) q[i] += rnd() * sc[i] * k } else if (m < .6) for (let i = 0; i < 6; i++) q[i] += rnd() * sc[i] * k; else { const i = Math.floor(Math.random() * N); q[i] += rnd() * sc[i] * k * 1.5 } const d = cost(q); if (d < c) { p = q; c = d } if (it % 270 === 269) k *= .86 }
  if (c < bc) { bc = c; best = p }
}
{ let c = cost(best) + real(best)[2], k = .5; const t1 = Date.now(); for (let it = 0; Date.now() - t1 < 40000; it++) { const q = best.slice(); if (it % 2) for (let i = 0; i < N; i++) { if (Math.random() < .3) q[i] += rnd() * (i < 3 ? .003 : .06) * k } else { const i = Math.floor(Math.random() * N); q[i] += rnd() * (i < 3 ? .006 : .12) * k } const e = cost(q); if (e > c) continue; const d = e + real(q)[2]; if (d < c) { best = q; c = d } if (it % 400 === 399) k = Math.max(.03, k * .93) } }
const o = pose(best); console.log(JSON.stringify(best.map(v => +v.toFixed(4)))); console.log('cost', cost(best).toFixed(1), 'skin inside the phone, mm and points', real(best)); for (const g in o.J) console.log(g, o.J[g].map(v => v.toArray().map(x => (x * 1000).toFixed(0)) + ' d' + (sd(v) * 1000).toFixed(0)).join(' | ')); console.log('thumb nail', o.nail.thumb.toArray().map(x => x.toFixed(2)) + '', 'wrist', o.wrist.toArray().map(x => (x * 1000).toFixed(0)) + '')
