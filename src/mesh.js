// Reads the riders packed by tools/pack-art.mjs.
import { MeshoptDecoder as D } from 'three/addons/libs/meshopt_decoder.module.js'
import { get } from './util.js'

/** the points of the coarse versions first, in the order they are drawn: a phone fetched them from all over the fine one */
function order(h, I) {
  const to = new Int32Array(h.n).fill(-1); let n = 0, end = h.t; for (let k = h.l.length - 1; k >= 0; k--) { for (let i = end - h.l[k]; i < end; i++) if (to[I[i]] < 0) to[I[i]] = n++; end -= h.l[k] } for (let i = 0; i < h.n; i++) if (to[i] < 0) to[i] = n++
  const move = (a, w) => { const o = new a.constructor(a.length); for (let i = 0; i < h.n; i++) for (let j = 0; j < w; j++) o[to[i] * w + j] = a[i * w + j]; return o }
  h.q = move(h.q, 4); h.m = move(h.m, 4); if (h.I) { h.I = move(h.I, 4); h.W = move(h.W, 4) } if (h.pat) h.pat.q = move(h.pat.q, 4); for (let i = 0; i < h.t; i++) I[i] = to[I[i]]
}

/** the parts of a file by name, each { n points, l triangles per version, mn, sc, q places 16 bit, m normals 8 bit with a fourth value, I bones, W weights, pat, idx } */
export async function unpack(url) {
  const [b] = await Promise.all([get(url).then(r => r.arrayBuffer()), D.ready]), u = new Uint8Array(b), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + n))), at = ([o, l]) => u.subarray(4 + n + o, 4 + n + o + l)
  for (const k in H) { const h = H[k], V = new Uint8Array(h.n * h.st), I = new Uint32Array(h.t); D.decodeVertexBuffer(V, h.n, h.st, at(h.v)); D.decodeIndexBuffer(new Uint8Array(I.buffer), h.t, 4, at(h.i))
    let from = 0; const take = w => { const a = new Uint8Array(h.n * w); for (let i = 0, s = from, o = 0; i < h.n; i++, s += h.st - w) for (let j = 0; j < w; j++) a[o++] = V[s++]; from += w; return a }
    h.q = new Uint16Array(take(8).buffer); h.m = new Int8Array(take(4).buffer); if (h.bones) { h.I = take(4); h.W = take(4) } if (h.pat) h.pat.q = new Uint16Array(take(8).buffer); if (h.l?.length > 1) order(h, I); h.idx = h.n > 65535 ? I : Uint16Array.from(I) }
  return H
}
