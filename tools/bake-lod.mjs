// Lighter versions of the rider for when he is further away and for his shadow: the same points, fewer triangles. Adds them to the end of the triangles in rider.bin and gio.bin. Run after bake-rider.mjs and bake-gio.mjs; running it twice does no harm.
import fs from 'fs'
import { MeshoptSimplifier as S } from 'meshoptimizer'
await S.ready
const LEVELS = [[.0005, .004], [.0025, .02], [.008, .08]]          // how far the surface may move in metres, how much a normal weighs
for (const name of ['rider', 'gio']) {
  const url = new URL(`../public/assets/rider/${name}.bin`, import.meta.url), b = fs.readFileSync(url), n = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + n).toString()), body = b.subarray(4 + n), out = [], sum = [0, 0, 0, 0]
  let off = 0; const add = a => { const q = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - q.length % 4) % 4, o = off; out.push(q, Buffer.alloc(pad)); off += q.length + pad; return o }
  for (const k in H) {
    const h = H[k], T = h.big ? Uint32Array : Uint16Array, own = h.l ? h.l[0] : h.t, take = (A, at, c) => { const a = new A(c); Buffer.from(a.buffer).set(body.subarray(at, at + a.byteLength)); return a }, q = take(Uint16Array, h.p, h.n * 4), m = take(Int8Array, h.m, h.n * 4), I = Uint32Array.from(take(T, h.i, h.t).subarray(0, own))
    const P = new Float32Array(h.n * 3), N = new Float32Array(h.n * 3); for (let i = 0; i < h.n; i++) for (let c = 0; c < 3; c++) { P[i * 3 + c] = h.mn[c] + q[i * 4 + c] / 65535 * h.sc[c]; N[i * 3 + c] = m[i * 4 + c] / 127 }
    const all = [I]; for (const [err, w] of LEVELS) { const [J] = S.simplifyWithAttributes(I, P, 3, N, 3, [w, w, w], null, 0, err, ['ErrorAbsolute']); all.push(J) }
    all.forEach((l, i) => { sum[i] += l.length / 3 }); console.log(name, k.padEnd(9), all.map(l => l.length / 3).join(' '))
    const idx = new T(all.reduce((s, l) => s + l.length, 0)); let at = 0; for (const l of all) { idx.set(l, at); at += l.length }
    const keep = (o, bytes) => add(new Uint8Array(body.subarray(o, o + bytes))); h.p = keep(h.p, h.n * 8); h.m = keep(h.m, h.n * 4); if (h.I !== undefined) { h.I = keep(h.I, h.n * 4); h.W = keep(h.W, h.n * 4) } if (h.pat) h.pat.p = keep(h.pat.p, h.n * 8); h.i = add(idx); h.t = idx.length; h.l = all.map(l => l.length)
  }
  const hj = Buffer.from(JSON.stringify(H)), hp = Buffer.alloc((4 - hj.length % 4) % 4, 32), file = Buffer.concat([Buffer.from(Uint32Array.of(hj.length + hp.length).buffer), hj, hp, ...out]); fs.writeFileSync(url, file); console.log(name, 'triangles', sum.join(' '), '|', (b.length / 1024 | 0) + ' KB to ' + (file.length / 1024 | 0) + ' KB')
}
