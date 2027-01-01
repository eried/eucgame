/** the triangles of a square of land with n x n cells, and the skirt round it */
export function netIndex(n) {
  const V = n + 1, l = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * V + i, b = a + 1, c = a + V, d = c + 1; l.push(a, c, b, b, c, d) }      // cut the same way as ground() in streets.js
  ;[k => k, k => n * V + k, k => k * V, k => k * V + n].forEach((f, e) => { const o = V * V + e * V; for (let k = 0; k < n; k++) { const a = f(k), b = f(k + 1), c = o + k, d = c + 1; e === 0 || e === 3 ? l.push(a, b, c, b, d, c) : l.push(a, c, b, b, c, d) } }); return l
}
