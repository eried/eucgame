// Smooth shapes from distance functions: used for the rider's clothes and the cars.
import * as THREE from 'three/webgpu'

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25 }
export const smax = (a, b, k) => -smin(-a, -b, k)
/** capsule with two radii; sx,sz squash the section */
export const cone = (a, b, r1, r2) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; return (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2]; let t = (px * d[0] + py * d[1] + pz * d[2]) / l; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - d[0] * t, py - d[1] * t, pz - d[2] * t) - (r1 + (r2 - r1) * t) } }
export const ball = (c, r) => { const m = Math.min(...r); return (x, y, z) => (Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * m } // ellipsoid, close enough near the surface
export const box = (c, h, r) => (x, y, z) => { const a = Math.abs(x - c[0]) - h[0] + r, b = Math.abs(y - c[1]) - h[1] + r, d = Math.abs(z - c[2]) - h[2] + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(Math.max(a, b, d), 0) - r }

/** naive surface nets */
export function surfaceNets(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0]) / h) + 1, ny = Math.ceil((hi[1] - lo[1]) / h) + 1, nz = Math.ceil((hi[2] - lo[2]) / h) + 1
  const F = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[at(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h)
  const V = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], e = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], c = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (let q = 0; q < 8; q++) { c[q] = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) m |= 1 << q }
    if (m === 0 || m === 255) continue
    let x = 0, y = 0, z = 0, n = 0
    for (const [a, b] of e) if ((m >> a & 1) !== (m >> b & 1)) { const t = c[a] / (c[a] - c[b]); x += (a & 1) + t * ((b & 1) - (a & 1)); y += (a >> 1 & 1) + t * ((b >> 1 & 1) - (a >> 1 & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); n++ }
    V[at(i, j, k)] = P.length / 3; P.push(lo[0] + (i + x / n) * h, lo[1] + (j + y / n) * h, lo[2] + (k + z / n) * h)
  }
  const quad = (a, b, c2, d, flip) => flip ? I.push(a, c2, b, a, d, c2) : I.push(a, b, c2, a, c2, d)
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[at(i, j, k)] < 0
    if (s !== F[at(i + 1, j, k)] < 0) quad(V[at(i, j - 1, k - 1)], V[at(i, j, k - 1)], V[at(i, j, k)], V[at(i, j - 1, k)], !s)
    if (s !== F[at(i, j + 1, k)] < 0) quad(V[at(i - 1, j, k - 1)], V[at(i - 1, j, k)], V[at(i, j, k)], V[at(i, j, k - 1)], !s)
    if (s !== F[at(i, j, k + 1)] < 0) quad(V[at(i - 1, j - 1, k)], V[at(i, j - 1, k)], V[at(i, j, k)], V[at(i - 1, j, k)], !s)
  }
  const N = new Float32Array(P.length), d = h * .5
  for (let v = 0; v < P.length; v += 3) { const x = P[v], y = P[v + 1], z = P[v + 2], a = f(x + d, y, z) - f(x - d, y, z), b = f(x, y + d, z) - f(x, y - d, z), g = f(x, y, z + d) - f(x, y, z - d), l = Math.hypot(a, b, g) || 1; N[v] = a / l; N[v + 1] = b / l; N[v + 2] = g / l }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setIndex(I)
  return geo
}
