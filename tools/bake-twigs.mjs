// Draws the twigs all trees and bushes are made of (art/plants/twigs_d.webp), and from those shapes the pictures of trees far away (public/assets/plants/trees_far.webp). Both are stored bottom-up, as leafMat in src/flora.js reads them. Then run pack-art.mjs plants.
import fs from 'node:fs'
import sharp from 'sharp'
import { rng } from '../src/util.js'
import { KINDS } from '../src/trees.js'
const W = 2048, H = 1536, r = rng(4), out = { bark: [], back: [], front: [] }, n1 = v => v.toFixed(1), hsl = (h, s, l) => `hsl(${n1(h)} ${n1(s)}% ${n1(l)}%)`
const line = (to, x, y, X, Y, w, c) => to.push(`<path d="M${n1(x)} ${n1(y)}L${n1(X)} ${n1(Y)}" stroke="${c}" stroke-width="${n1(w)}"/>`)

// ---- spruce: a bough lying from left to right, flat side shoots with shoots of their own, needles on all of them
for (const [ox, oy] of [[0, 0], [1024, 0], [0, 512], [1024, 512]]) {
  const shoot = (x, y, a, len, w, level) => { // bends a little; needles stand forward on both sides
    const n = Math.max(2, Math.round(len / 5)), bend = (r() - .5) * .5; let X = x, Y = y, A = a
    for (let i = 0; i < n; i++) { const k = i / n, nx = X + Math.cos(A) * len / n, ny = Y + Math.sin(A) * len / n; if (nx < ox + 6 || nx > ox + 1016 || ny < oy + 8 || ny > oy + 504) return; line(out.bark, X, Y, nx, ny, Math.max(1.1, w * (1 - k * .8)), hsl(24 + r() * 8, 30, 17 + r() * 8))
      if (level || k > .22) for (const s of [-1, 1]) for (let j = 0; j < (level ? 2 : 5); j++) { const t = r(), N = (level ? 14 : 19) * (.75 + r() * .5) * (k > .85 ? .8 : 1), b = A + s * (.55 + r() * .5), px = X + (nx - X) * t, py = Y + (ny - Y) * t, tip = k > .7 && level ? 6 : 0; line(r() < .5 ? out.back : out.front, px, py, px + Math.cos(b) * N, py + Math.sin(b) * N, 1.7 + r() * .9, hsl(70 + r() * 26, 15 + r() * 13, 25 + r() * 17 + tip)) }
      X = nx; Y = ny; A += bend / n }
  }
  const main = 985; let sd = 1
  for (let x = 40; x < main; x += 15 + r() * 9) { sd = -sd; const k = x / main, len = 232 * Math.min(1, .35 + k * 2.4) * Math.pow(1 - k, .62) * (.72 + r() * .45) + 14, a = sd * (1.02 - k * .40 + (r() - .5) * .24), y = oy + 256 + Math.sin(k * 5 + ox) * 7
    shoot(ox + x, y, a, len, 3.4, 1); for (let q = 26 + r() * 14; q < len * .86; q += 24 + r() * 14) for (const s of [-1, 1]) { const l = (len - q) * .46 * (.6 + r() * .6); if (l > 12) shoot(ox + x + Math.cos(a) * q, y + Math.sin(a) * q, a + s * (.62 + r() * .2), l, 1.8, 2) } }
  shoot(ox + 4, oy + 256, 0, main, 9, 0)
}
// ---- leaves: shoots growing upwards, each leaf with lobes, a rib and its own turn in the light
for (const [i, [ox, oy]] of [[0, 1024], [512, 1024], [1024, 1024], [1536, 1024]].entries()) {
  const leaf = (x, y, a, L) => { const wide = L * (.24 + r() * .10) * (.45 + r() * .55), up = [], dn = [], lobes = 4, dark = r(), h = 66 + r() * 22, s = 24 + r() * 12, l = 25 + dark * 17
    if (x < ox + 6 + L * .9 && Math.cos(a) < 0 || x > ox + 506 - L * .9 && Math.cos(a) > 0 || y < oy + 6 + L * .9 && Math.sin(a) < 0) return; for (let k = 0; k <= 26; k++) { const t = k / 26, e = Math.sin(Math.PI * Math.pow(t, .74)) ** .8 * (.84 + .16 * Math.cos((t + .06) * lobes * 6.283)); up.push([t * L, -e * wide]); dn.push([t * L, e * wide]) }
    const at = ([u, v]) => { const X = x + Math.cos(a) * u - Math.sin(a) * v, Y = y + Math.sin(a) * u + Math.cos(a) * v; return `${n1(Math.min(ox + 507, Math.max(ox + 5, X)))} ${n1(Math.min(oy + 507, Math.max(oy + 5, Y)))}` }, to = dark < .45 ? out.back : out.front
    to.push(`<path d="M${up.map(at).join('L')}L${dn.reverse().map(at).join('L')}Z" fill="${hsl(h, s, l)}"/><path d="M${dn.map(at).join('L')}L${at([0, 0])}Z" fill="${hsl(h, s, l * .84)}"/><path d="M${at([0, 0])}L${at([L * .92, 0])}" stroke="${hsl(h - 8, s * .8, l * 1.45)}" stroke-width="1.3"/>`) }
  const shoot = (x, y, a, len, w, level) => { const n = Math.max(3, Math.round(len / 27)); let A = a, X = x, Y = y; for (let k = 0; k < n; k++) { const nx = X + Math.cos(A) * len / n, ny = Y + Math.sin(A) * len / n; if (nx < ox + 12 || nx > ox + 500 || ny < oy + 12) break; line(out.bark, X, Y, nx, ny, w * (1 - k / n * .7), hsl(28, 24, 22 + r() * 8)); X = nx; Y = ny; A += (r() - .5) * .34
      if (k > (level ? 0 : 1)) { leaf(X, Y, A + (k % 2 ? 1 : -1) * (.6 + r() * .6), 44 + r() * 16); if (r() < .10) leaf(X, Y, A + (r() - .5) * 2.4, 40 + r() * 20) } if (!level && k > 0 && k < n - 2) shoot(X, Y, A + (k % 2 ? 1 : -1) * (.55 + r() * .45), len * (.34 + r() * .30), 3, 1) } leaf(X, Y, A, 54); leaf(X, Y, A + .6, 46); leaf(X, Y, A - .6, 46) }
  shoot(ox + 256, oy + 506, -Math.PI / 2 + (r() - .5) * .2, 420, 6, 0); for (const s of [-1, 1]) shoot(ox + 256 + s * 4, oy + 470, -Math.PI / 2 + s * (.70 + r() * .25), 330, 4, 1)
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" fill="none" stroke-linecap="round">${out.back.join('')}${out.bark.join('')}${out.front.join('')}</svg>`
const { data } = await sharp(Buffer.from(svg), { unlimited: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
// the empty places take the colour of what is near, so the smaller versions of the picture keep clean edges
let f = new Float32Array(W * H * 4); for (let i = 0; i < W * H; i++) { const a = data[i * 4 + 3] / 255; for (let c = 0; c < 3; c++) f[i * 4 + c] = data[i * 4 + c] * a; f[i * 4 + 3] = a }
const levels = [[f, W, H]]; while (levels.at(-1)[1] > 16) { const [q, w, h] = levels.at(-1), w2 = w >> 1, h2 = h >> 1, o = new Float32Array(w2 * h2 * 4); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) for (let c = 0; c < 4; c++) o[(y * w2 + x) * 4 + c] = (q[(y * 2 * w + x * 2) * 4 + c] + q[(y * 2 * w + x * 2 + 1) * 4 + c] + q[((y * 2 + 1) * w + x * 2) * 4 + c] + q[((y * 2 + 1) * w + x * 2 + 1) * 4 + c]) / 4; levels.push([o, w2, h2]) }
const full = Buffer.alloc(W * H * 4); let cover = 0
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; full[i + 3] = data[i + 3]; cover += data[i + 3] > 128; if (data[i + 3] > 200) { for (let c = 0; c < 3; c++) full[i + c] = data[i + c]; continue } for (let k = 0; k < levels.length; k++) { const [q, w, h] = levels[k], j = (Math.min(h - 1, y >> k) * w + Math.min(w - 1, x >> k)) * 4; if (q[j + 3] > .04 || k === levels.length - 1) { for (let c = 0; c < 3; c++) full[i + c] = q[j + c] / Math.max(q[j + 3], .001); break } } }
await sharp(full, { raw: { width: W, height: H, channels: 4 } }).flip().webp({ quality: 94, alphaQuality: 100, exact: true, effort: 5 }).toFile('art/plants/twigs_d.webp'); console.log('twigs', (svg.length / 1e6).toFixed(1), 'MB of drawing, covered', (cover / W / H * 100).toFixed(0) + ' %')

// ---- bark that repeats without a seam. red and green: which way the surface leans, blue: how high it stands
{ const B = 512, frac = x => x - Math.floor(x), h2 = (x, y, s) => frac(Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453), wrap = (a, n) => ((a % n) + n) % n
  const soft = (x, y, nx, ny, s) => { const X = x * nx, Y = y * ny, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, r) => h2(wrap(i + p, nx), wrap(j + r, ny), s); return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b }
  const cells = (x, y, nx, ny, s) => { const X = x * nx, Y = y * ny, i = Math.floor(X), j = Math.floor(Y); let a = 9, b = 9, id = 0; for (let p = -1; p < 2; p++) for (let r = -1; r < 2; r++) { const I = wrap(i + p, nx), J = wrap(j + r, ny), d = Math.hypot(i + p + .1 + .8 * h2(I, J, s) - X, j + r + .1 + .8 * h2(I, J, s + 5) - Y); if (d < a) { b = a; a = d; id = h2(I, J, s + 9) } else if (d < b) b = d } return [b - a, id] }, st = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  const many = (x, y, n, m, s) => soft(x, y, n, m, s) * .5 + soft(x, y, n * 2, m * 2, s + 1) * .28 + soft(x, y, n * 4, m * 4, s + 2) * .22
  const kinds = { spruce: (x, y) => { const wx = x + (many(x, y, 10, 10, 1) - .5) * .09, wy = y + (many(x, y, 10, 10, 4) - .5) * .09, [e, id] = cells(wx, wy, 24, 13, 3), [f, id2] = cells(wx, wy, 58, 36, 4), open = st(.30, .62, many(x, y, 12, 9, 11)); return .30 + (id - .5) * .22 + (st(0, .16, e) - 1) * .26 * open + (id2 - .5) * .16 + (st(0, .22, f) - 1) * .08 + many(x, y, 40, 26, 21) * .40 },      // thin plates that come off, cracks that open and close again
    oak: (x, y) => { const wx = x + (many(x, y, 5, 4, 1) - .5) * .17, wy = y + (many(x, y, 7, 5, 3) - .5) * .2, [e, id] = cells(wx, wy, 17, 4, 5), [f] = cells(wx, wy, 41, 12, 6); return .16 + st(.0, .40, e) * (.34 + .12 * id) + st(0, .4, f) * .12 + many(x, y, 54, 16, 21) * .30 } }        // long furrows
  for (const [k, f] of Object.entries(kinds)) { const H = new Float32Array(B * B), o = Buffer.alloc(B * B * 3), deep = k === 'oak' ? 7 : 6; for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) H[y * B + x] = f((x + .5) / B, (y + .5) / B); const at = (x, y) => H[wrap(y, B) * B + wrap(x, B)]
    for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const dx = (at(x + 1, y) - at(x - 1, y)) * deep, dy = (at(x, y - 1) - at(x, y + 1)) * deep, l = Math.hypot(dx, dy, 1), i = (y * B + x) * 3; o[i] = 127.5 - dx / l * 127; o[i + 1] = 127.5 - dy / l * 127; o[i + 2] = Math.min(255, at(x, y) * 255) } await sharp(o, { raw: { width: B, height: B, channels: 3 } }).webp({ quality: 95 }).toFile(`art/plants/${k}_n.webp`) } }

// ---- far away: every tree from two sides, 128 pixels wide
const S = 6, FW = 512, FH = 384, far = Buffer.alloc(FW * FH * 4), bark = [58, 46, 36]
for (const [k, [tx, ty, tw, th]] of Object.entries({ firA: [0, 0, 128, 256], firB: [256, 0, 128, 256], oakA: [0, 256, 128, 128], oakB: [256, 256, 128, 128] })) {
  const { cards, trunk } = KINDS[k](true); let hw = 0, top = 0; for (let i = 0; i < cards.P.length; i += 3) { hw = Math.max(hw, Math.abs(cards.P[i]), Math.abs(cards.P[i + 2])); top = Math.max(top, cards.P[i + 1]) }
  for (const v of [0, 1]) { const w = tw * S, h = th * S, Z = new Float32Array(w * h).fill(-1e9), px = new Float32Array(w * h * 3), on = new Uint8Array(w * h)
    const draw = (g, wood) => { for (let i = 0; i < g.I.length; i += 3) { const q = [0, 1, 2].map(j => { const a = g.I[i + j], x = g.P[a * 3], y = g.P[a * 3 + 1], z = g.P[a * 3 + 2]; return { x: ((v ? -z : x) / hw + 1) / 2 * w, y: (1 - y / top) * h, z: v ? x : z, u: g.U[a * 2], v: g.U[a * 2 + 1], d: wood ? .5 : g.C[a * 3] } }), [A, B, C] = q, D = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y); if (Math.abs(D) < 1e-6) continue
      for (let y = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y))); y <= Math.min(h - 1, Math.max(A.y, B.y, C.y)); y++) for (let x = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x))); x <= Math.min(w - 1, Math.max(A.x, B.x, C.x)); x++) { const a = ((B.y - C.y) * (x + .5 - C.x) + (C.x - B.x) * (y + .5 - C.y)) / D, b = ((C.y - A.y) * (x + .5 - C.x) + (A.x - C.x) * (y + .5 - C.y)) / D, c = 1 - a - b; if (a < 0 || b < 0 || c < 0) continue
        const z = a * A.z + b * B.z + c * C.z, o = y * w + x; if (z < Z[o]) continue; let col = bark; if (!wood) { const s = (Math.min(H - 1, (1 - (a * A.v + b * B.v + c * C.v)) * H | 0) * W + Math.min(W - 1, (a * A.u + b * B.u + c * C.u) * W | 0)) * 4; if (full[s + 3] < 110) continue; col = [full[s], full[s + 1], full[s + 2]] }
        const l = .55 + .5 * (a * A.d + b * B.d + c * C.d); Z[o] = z; on[o] = 1; for (let j = 0; j < 3; j++) px[o * 3 + j] = col[j] * l } } }
    draw(trunk, true); draw(cards, false)
    let mean = [0, 0, 0], m = 0; for (let i = 0; i < w * h; i++) if (on[i]) { m++; for (let c = 0; c < 3; c++) mean[c] += px[i * 3 + c] } mean = mean.map(x => x / m)
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let n = 0; const c = [0, 0, 0]; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = (y * S + j) * w + x * S + i; if (on[o]) { n++; for (let q = 0; q < 3; q++) c[q] += px[o * 3 + q] } } const o = ((ty + y) * FW + tx + v * tw + x) * 4; for (let q = 0; q < 3; q++) far[o + q] = n ? c[q] / n : mean[q]; far[o + 3] = n / S / S * 255 } } }
await sharp(far, { raw: { width: FW, height: FH, channels: 4 } }).flip().webp({ quality: 88, alphaQuality: 95, exact: true }).toFile('public/assets/plants/trees_far.webp')
for (const k in KINDS) console.log(k, ['near', 'far'].map((n, i) => { const g = KINDS[k](!i); return `${n}: leaves ${g.cards.I.length / 3}, wood ${(g.trunk?.I.length || 0) / 3}` }).join(' | '))
