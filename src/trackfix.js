// Makes a road that can be ridden out of one that cannot, and out of a line drawn with a finger.
import { clamp } from './util.js'
import { BOX, MAXP, check, curve, tidy } from './mytrack.js'

const near = (L, p) => { let b = 1e9, k = 0; L.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < b) { b = d; k = i } }); return k }
/** takes the crossings out: where two pieces cut each other the part between them is turned round */
function uncross(L) {
  const cut = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b) }, n = L.length
  for (let t = 0; t < 400; t++) { let did = false; for (let i = 0; i < n && !did; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; if (cut(L[i], L[i + 1], L[j], L[(j + 1) % n])) { const part = L.slice(i + 1, j + 1).reverse(); L.splice(i + 1, part.length, ...part); did = true; break } } if (!did) return L } return L
}
/** the same track with the least change that makes it rideable */
export function heal(o) {
  const q = { ...o, line: uncross(o.line.map(p => [...p])), high: [...o.high] }, L = q.line, mid = i => { const n = L.length, a = L[(i + n - 1) % n], b = L[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }, size = k => { const x = L.reduce((s, p) => s + p[0], 0) / L.length, z = L.reduce((s, p) => s + p[1], 0) / L.length; for (const p of L) { p[0] = x + (p[0] - x) * k; p[1] = z + (p[1] - z) * k } }
  const into = () => { const X = L.map(p => p[0]), Z = L.map(p => p[1]), fit = (v, k) => { const a = Math.min(...v), b = Math.max(...v), m = clamp(0, b - BOX, a + BOX); if (b - a <= BOX * 2) for (const p of L) p[k] -= b > BOX || a < -BOX ? (b > BOX ? b - BOX : a + BOX) : 0; return m }; if (Math.max(...X) - Math.min(...X) > BOX * 2 || Math.max(...Z) - Math.min(...Z) > BOX * 2) size(.95); fit(X, 0); fit(Z, 1) }
  for (let t = 0; t < 900; t++) {
    const s = tidy(q), c = check(s); if (!c.why.length) return s
    // points that lie on top of one another
    for (let i = 0; i < L.length && L.length > 5; i++) { const p = L[i], r = L[(i + 1) % L.length]; if (Math.hypot(p[0] - r[0], p[1] - r[1]) < 16) { L.splice((i + 1) % L.length, 1); i-- } }
    const hit = new Map(); for (const b of c.bad) { const i = near(L, c.P[b]); hit.set(i, (hit.get(i) || 0) + 1) }
    if (c.why.includes('Too tight') || c.why.includes('Too close')) { const all = t > 140, w = all ? .12 : .3, M = L.map((_, i) => mid(i)); L.forEach((p, i) => { const k = all ? w : hit.has(i) ? w : hit.has((i + 1) % L.length) || hit.has((i + L.length - 1) % L.length) ? w * .35 : 0; p[0] += (M[i][0] - p[0]) * k; p[1] += (M[i][1] - p[1]) * k }); if (all && t % 2) uncross(L) }
    if (c.why.includes('Too close')) { /* two parts that run side by side move away from each other */ const B = new Set(c.bad), n = c.P.length, d9 = c.all / n; for (const i of c.bad) { let b = 1e9, j = -1; for (const k of B) { if (Math.min(Math.abs(i - k), n - Math.abs(i - k)) * d9 < 70) continue; const d = Math.hypot(c.P[i][0] - c.P[k][0], c.P[i][1] - c.P[k][1]); if (d < b) { b = d; j = k } } if (j < 0 || b < .5) continue; const p = L[near(L, c.P[i])], f = Math.min(1.2, 30 / b) * .5 / b; p[0] += (c.P[i][0] - c.P[j][0]) * f; p[1] += (c.P[i][1] - c.P[j][1]) * f } }
    if (c.why.includes('Too steep')) { const H = q.high, n = H.length, was = [...H]; for (let i = 0; i < n; i++) H[i] += ((was[(i + n - 1) % n] + was[(i + 1) % n]) / 2 - H[i]) * .25 }
    if (c.all < 560 || (t > 140 && c.why.includes('Too tight') && c.all < 1500)) size(1.05); if (c.all > 6900) size(.96); into(); for (const p of L) { p[0] = clamp(p[0], -BOX, BOX); p[1] = clamp(p[1], -BOX, BOX) }
  }
  return null
}
/** a line drawn in one go, in metres, as a track: few points, closed, rideable. null when it is only a dash */
export function traced(S, o) {
  const at = [0]; for (let i = 1; i < S.length; i++) at.push(at[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1])); const ends = Math.hypot(S[0][0] - S.at(-1)[0], S[0][1] - S.at(-1)[1]), all = at.at(-1); if (S.length < 8 || all < 260) return null
  /* a loop that runs past its own start stops where it met it */ let last = S.length - 1, b = ends; for (let i = S.length - 1; i > 0 && at[i] > all * .75; i--) { const d = Math.hypot(S[i][0] - S[0][0], S[i][1] - S[0][1]); if (d < b) { b = d; last = i } } const P = S.slice(0, last + 1), L = at.slice(0, last + 1); if (b > 1) { P.push([...S[0]]); L.push(L.at(-1) + b) }
  const len = L.at(-1), pos = s => { let j = 0; while (j < L.length - 2 && L[j + 1] < s) j++; const f = clamp((s - L[j]) / (L[j + 1] - L[j] || 1)); return [P[j][0] + (P[j + 1][0] - P[j][0]) * f, P[j][1] + (P[j + 1][1] - P[j][1]) * f] }, soft = s => { let x = 0, z = 0; for (let k = -2; k <= 2; k++) { const p = pos(((s + k * 9) % len + len) % len); x += p[0]; z += p[1] } return [x / 5, z / 5] }
  const fine = [...Array(160)].map((_, i) => soft(i / 160 * len)); let line; for (let n = 7; n <= Math.min(30, MAXP); n++) { line = [...Array(n)].map((_, i) => soft(i / n * len)); let worst = 0; for (const p of fine) { let d = 1e9; for (let i = 0; i < n * 12; i++) { const c = curve(line, i / 12); d = Math.min(d, Math.hypot(c[0] - p[0], c[1] - p[1])) } worst = Math.max(worst, d) } if (worst < 7) break }
  return heal({ ...o, line })
}
