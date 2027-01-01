// Draws the bark of the firs and of the leafy trees: art/plants/spruce_n.webp and oak_n.webp (red, green: how the surface leans; blue: how high it stands, which also gives the colour).
// Plates with deep furrows between them, thin flakes lying over one another on the plates, fine grain. Every picture goes on at its edges. Then run: node tools/pack-art.mjs plants
import sharp from 'sharp'
const N = 1024, OUT = 768
const h2 = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296 }
const mod = (a, n) => ((a % n) + n) % n, S = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, mix = (a, b, k) => a + (b - a) * k
/** noise that repeats after nx by ny cells; u, v from 0 to 1 */
const noise = (u, v, nx, ny, s) => { const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), q = (p, r) => h2(mod(i + p, nx), mod(j + r, ny), s); return mix(mix(q(0, 0), q(1, 0), a), mix(q(0, 1), q(1, 1), a), b) }
const fbm = (u, v, nx, ny, s, o = 4) => { let n = 0, w = .5, t = 0; for (let k = 0; k < o; k++) { n += w * noise(u, v, nx << k, ny << k, s + k); t += w; w *= .5 } return n / t }
/** the nearest plates: how far it is to the seam between the first two, and the number of the first. An honest distance to the line half way, so a furrow is as wide everywhere */
const cells = (u, v, nx, ny, s, tall, shut = 0) => { /* shut: how nearly the seams are closed that run across. A trunk grows wider, not taller: the furrows run up, and across the plates there are only thin cracks. All of them alike were dry mud */ const x = u * nx, y = v * ny, i = Math.floor(x), j = Math.floor(y), P = [] /* every column begins at a height of its own: in rows they were a wall of bricks */; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const p = mod(i + a, nx), q = mod(j + b, ny), px = i + a + .1 + .8 * h2(p, q, s) - x, py = (j + b + .05 + .9 * h2(p, q, s + 1) + h2(p, 7, s + 5) * .9 - .45 - y) * tall; P.push([px * px + py * py, px, py, h2(p, q, s + 2), h2(p, q, s + 3)]) } P.sort((a, b) => a[0] - b[0]); let e = 9; for (let k = 1; k < 7; k++) { const dx = P[k][1] - P[0][1], dy = P[k][2] - P[0][2], l = Math.hypot(dx, dy); const m = ((P[k][1] + P[0][1]) / 2 * dx + (P[k][2] + P[0][2]) / 2 * dy) / l * (1 + Math.abs(dy) / l) + shut * S(.25, .95, Math.abs(dy) / l); e = Math.min(e, m) } return { e, id: P[0][3], id2: P[0][4], x: P[0][1], y: P[0][2] } }

function bark({ seed, nx, ny, tall, furrow, steps, strength }) {
  const H = new Float32Array(N * N), C = new Float32Array(N * N)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u0 = i / N, v0 = j / N
    const u = u0 + (fbm(u0, v0, 6, 3, seed) - .5) * .15 + (fbm(u0, v0, 28, 20, seed + 9, 3) - .5) * .026 + (fbm(u0, v0, 90, 50, seed + 12, 2) - .5) * .008, v = v0 + (fbm(u0, v0, 5, 5, seed + 20) - .5) * .07 + (fbm(u0, v0, 30, 24, seed + 29, 3) - .5) * .022 + (fbm(u0, v0, 90, 70, seed + 32, 2) - .5) * .007
    const c = cells(u, v, nx, ny, seed + 40, tall, furrow * .62), wide = furrow * (.25 + 1.5 * fbm(u0, v0, 11, 7, seed + 50, 2) ** 1.3) , plate = S(wide * .05, wide, c.e), deep = S(0, wide * .5, c.e)
    // smaller cracks, across the plates more than along them, and not everywhere
    const d = cells(u, v, nx * 3, ny * 2, seed + 60, tall * 1.3), some = S(.36, .62, fbm(u0, v0, 8, 8, seed + 70, 3)), crack = 1 - some * (1 - S(.01, .11, d.e))
    // flakes: the height goes up in steps with a sharp rim, each flake a little tilted
    const f = fbm(u * 1, v * 1, nx * 2, ny * 2, seed + 80, 4) * steps + c.id * 3, k = Math.floor(f), r = f - k, flake = (k + S(.86, .97, r)) / steps, tone = h2(k, Math.floor(c.id * 999), seed + 90)
    const grain = fbm(u0, v0, 96, 40, seed + 100, 3), fine = noise(u0, v0, 256, 180, seed + 110)
    H[j * N + i] = (plate * (.52 + .20 * c.id2 + .10 * (c.x * (c.id - .5) + c.y * (c.id2 - .5)) + .34 * (flake - c.id * 3 / steps)) - (1 - crack) * .13 * plate) + deep * .12 + (grain - .5) * .10 * plate + (fine - .5) * .03
    C[j * N + i] = (.20 + .22 * plate + .08 * deep) + plate * ((tone - .5) * .26 + (c.id - .5) * .16 + .44 * (grain - .5) + .18 * (fine - .5) + .10 * S(.80, .97, r)) - (1 - crack) * .16 * plate }
  let lo = 1, hi = 0, mean = 0; for (const v of C) mean += v / C.length; const out = Buffer.alloc(N * N * 3)
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const at = (a, b) => H[mod(j + b, N) * N + mod(i + a, N)], dx = (at(1, 0) - at(-1, 0)) * strength, dy = (at(0, 1) - at(0, -1)) * strength, l = Math.hypot(dx, dy, 1), o = (j * N + i) * 3; out[o] = Math.round(127.5 - dx / l * 127); out[o + 1] = Math.round(127.5 + dy / l * 127); out[o + 2] = Math.round(255 * Math.min(1, Math.max(0, (C[j * N + i] - mean) * 1.15 + .5))) }
  return sharp(out, { raw: { width: N, height: N, channels: 3 } }).resize(OUT, OUT, { kernel: 'lanczos3' }) }
const which = process.argv[2] || 'all'
if (which !== 'oak') await bark({ seed: 11, nx: 16, ny: 6, tall: 3, furrow: .36, steps: 11, strength: 7 }).webp({ quality: 94 }).toFile('art/plants/spruce_n.webp')
if (which !== 'spruce') await bark({ seed: 77, nx: 13, ny: 4, tall: 4, furrow: .44, steps: 6, strength: 8 }).webp({ quality: 94 }).toFile('art/plants/oak_n.webp')
