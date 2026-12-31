// Reads the riders packed by tools/pack-art.mjs.
import { MeshoptDecoder as D } from 'three/addons/libs/meshopt_decoder.module.js'
import { get } from './util.js'

/** the parts of a file by name, each { n points, l triangles per version, mn, sc, q places 16 bit, m normals 8 bit with a fourth value, I bones, W weights, pat, idx } */
export async function unpack(url) {
  const [b] = await Promise.all([get(url).then(r => r.arrayBuffer()), D.ready]), u = new Uint8Array(b), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + n))), at = ([o, l]) => u.subarray(4 + n + o, 4 + n + o + l)
  for (const k in H) { const h = H[k], V = new Uint8Array(h.n * h.st), I = new Uint32Array(h.t); D.decodeVertexBuffer(V, h.n, h.st, at(h.v)); D.decodeIndexBuffer(new Uint8Array(I.buffer), h.t, 4, at(h.i))
    let from = 0; const take = w => { const a = new Uint8Array(h.n * w); for (let i = 0, s = from, o = 0; i < h.n; i++, s += h.st - w) for (let j = 0; j < w; j++) a[o++] = V[s++]; from += w; return a }
    h.q = new Uint16Array(take(8).buffer); h.m = new Int8Array(take(4).buffer); if (h.bones) { h.I = take(4); h.W = take(4) } if (h.pat) h.pat.q = new Uint16Array(take(8).buffer); h.idx = h.n > 65535 ? I : Uint16Array.from(I) }
  return H
}
