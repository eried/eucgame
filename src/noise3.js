// Noise in space. On a phone it is looked up in a small block worked out once; everywhere else the card works it out at every point.
import * as THREE from 'three/webgpu'
import { mx_noise_float, texture3D } from 'three/tsl'
import { EDGE } from './leaf.js'

const C = 8, K = 8, N = C * K      // it comes back after 8 waves, 8 points to a wave: with fewer the folds of cloth had facets
let block = null
function make() {
  const G = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]], grad = new Int8Array(C * C * C * 3); let s = 9
  for (let i = 0; i < C * C * C; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; grad.set(G[(s >> 12) % 12], i * 3) }
  const at = [], d = new Uint16Array(N * N * N), half = THREE.DataUtils.toHalfFloat; for (let i = 0; i < K; i++) { const f = i / K; at.push([f, f * f * f * (f * (f * 6 - 15) + 10)]) }
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = x / K | 0, Y = y / K | 0, Z = z / K | 0, [fx, u] = at[x % K], [fy, v] = at[y % K], [fz, w] = at[z % K]; let n = 0
    for (let k = 0; k < 8; k++) { const a = k & 1, b = k >> 1 & 1, c = k >> 2, g = (((Z + c) % C * C + (Y + b) % C) * C + (X + a) % C) * 3; n += (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w) * (grad[g] * (fx - a) + grad[g + 1] * (fy - b) + grad[g + 2] * (fz - c)) }
    d[o++] = half(n * .982) }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t
}
/** soft noise round 0, one wave to every unit */
export const noise3 = p => EDGE.one ? texture3D(block ||= make(), p.div(C)).level(0).r : mx_noise_float(p)
