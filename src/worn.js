// How used the wheels look. A coarse 3D picture of each wheel tells every pixel how much solid stuff is around it:
// little = an outer edge, which gets scuffed; much = a crevice, which is dark and collects dust. Works the same on phones, one texture for a wheel.
import * as THREE from 'three/webgpu'
import { attribute, positionGeometry, normalGeometry, vec3, float, mix, smoothstep, saturate, max, cos, sin, texture3D, mx_noise_float } from 'three/tsl'

const H = .014, PAD = 5
/** box blur, three times, along every axis: close to a round soft brush */
function blur(src, n, r) {
  let a = Float32Array.from(src), b = new Float32Array(a.length); const step = [1, n[0], n[0] * n[1]], w = 2 * r + 1
  for (let k = 0; k < 3; k++) for (let ax = 0; ax < 3; ax++) { const s = step[ax], L = n[ax], u = (ax + 1) % 3, v = (ax + 2) % 3
    for (let j = 0; j < n[v]; j++) for (let i = 0; i < n[u]; i++) { const o = i * step[u] + j * step[v]; let sum = 0; for (let q = 0; q < r; q++) sum += a[o + q * s]
      for (let q = 0; q < L; q++) { if (q + r < L) sum += a[o + (q + r) * s]; b[o + q * s] = sum / w; if (q >= r) sum -= a[o + (q - r) * s] } }
    [a, b] = [b, a] }
  return a
}
/** geos: everything on the wheel but the tyre. R, W: the tyre, y: its axle. Returns at(p) = (solid nearby, solid around, the same without the tyre) */
export function around(geos, { R, W, y }) {
  const box = new THREE.Box3(); for (const g of geos) { g.computeBoundingBox(); box.union(g.boundingBox) } box.min.y = Math.min(box.min.y, y - R)
  const o = box.min.clone().subScalar(PAD * H), n = box.max.clone().sub(o).toArray().map(s => Math.ceil(s / H) + PAD), N = n[0] * n[1] * n[2], full = new Uint8Array(N), cell = (x, y, z) => (x - o.x) / H + (((y - o.y) / H | 0) + ((z - o.z) / H | 0) * n[1]) * n[0] | 0
  for (const g of geos) { const p = g.attributes.position.array, ix = g.index?.array, m = ix ? ix.length : p.length / 3
    for (let i = 0; i < m; i += 3) { const a = (ix ? ix[i] : i) * 3, b = (ix ? ix[i + 1] : i + 1) * 3, c = (ix ? ix[i + 2] : i + 2) * 3, x = p[a], yy = p[a + 1], z = p[a + 2], X = p[b] - x, Y = p[b + 1] - yy, Z = p[b + 2] - z, U = p[c] - x, V = p[c + 1] - yy, T = p[c + 2] - z
      const nu = Math.ceil(Math.sqrt(X * X + Y * Y + Z * Z) / (H * .7)) || 1, nv = Math.ceil(Math.sqrt(U * U + V * V + T * T) / (H * .7)) || 1
      for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) { const f = u / nu, h = v / nv; if (f + h > 1.001) break; full[cell(x + X * f + U * h, yy + Y * f + V * h, z + Z * f + T * h)] = 1 } } }
  // what the air cannot reach from outside is solid
  const air = new Uint8Array(N), todo = new Int32Array(N), sy = n[0], sz = n[0] * n[1]; let k = 1; air[0] = 1; const go = c => { if (!air[c] && !full[c]) { air[c] = 1; todo[k++] = c } }
  while (k) { const c = todo[--k], x = c % sy, yy = (c / sy | 0) % n[1], z = c / sz | 0; if (x) go(c - 1); if (x < n[0] - 1) go(c + 1); if (yy) go(c - sy); if (yy < n[1] - 1) go(c + sy); if (z) go(c - sz); if (z < n[2] - 1) go(c + sz) }
  const body = air.map(a => 1 - a), all = body.slice(); for (let i = 0; i < N; i++) { const x = o.x + (i % sy + .5) * H, dy = o.y + ((i / sy | 0) % n[1] + .5) * H - y, dz = o.z + ((i / sz | 0) + .5) * H; if (Math.abs(x) < W / 2 && dy * dy + dz * dz < R * R) all[i] = 1 }
  const f = [blur(all, n, 1), blur(all, n, 3), blur(body, n, 3)], data = new Uint8Array(N * 4); for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = f[k][i] * 255 + .5; data[i * 4 + 3] = 255 }
  const t = new THREE.Data3DTexture(data, ...n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true
  return p => texture3D(t, p.sub(vec3(o.x, o.y, o.z)).div(vec3(...n).mul(H))).level(0)
}

/** one material for the whole body: colour ('tint'), roughness and metalness ('rm') come with the corners */
export function coat(at, dusty = float(0)) {
  const m = new THREE.MeshStandardNodeMaterial(), p = positionGeometry, g = normalGeometry, c = attribute('tint', 'vec3'), rm = attribute('rm', 'vec2'), n = mx_noise_float(p.mul(vec3(34, 13, 34))).mul(.5).add(.5).toVar(), f = mx_noise_float(p.mul(140)).mul(.5).add(.5).toVar()
  const here = at(p).r.toVar(), lit = float(1).sub(saturate(at(p.add(g.mul(.012))).r.sub(.26).mul(1.5))).mul(float(1).sub(saturate(at(p.add(g.mul(.045))).g.sub(.18).mul(1.7)))).max(.06).toVar()
  const worn = smoothstep(.48, .37, here).mul(smoothstep(.27, .35, here)).mul(smoothstep(.48, .66, f.mul(.7).add(n.mul(.35)))), deep = smoothstep(.72, .90, here)
  const d = smoothstep(.42, .08, p.y.add(n.mul(.22)).sub(.02)).mul(.17).add(smoothstep(.6, 1, g.y).mul(.05)).add(deep.mul(.07)).mul(mix(.55, 1.05, f)).add(dusty.mul(smoothstep(.62, .06, p.y).mul(.55).add(smoothstep(.55, 1, g.y).mul(.35)).add(deep.mul(.2))).mul(mix(.25, 1, n))).clamp(0, .62)
  m.colorNode = mix(mix(c, c.mul(.7).add(.05), worn.mul(.7)), mix(vec3(.30, .235, .165), vec3(.40, .335, .25), dusty), d); m.aoNode = lit
  m.roughnessNode = mix(rm.x.add(f.sub(.5).mul(.10)).add(n.sub(.5).mul(.16)).add(worn.mul(.12)).clamp(.1, 1), float(.95), d.mul(1.2).clamp(0, 1)); m.metalnessNode = rm.y.mul(d.oneMinus()); return m
}
/** the tyre turns, what shades it does not. turn: its angle, y: the height of its axle in the picture */
export function shade(at, turn, y) {
  const c = cos(turn), s = sin(turn), rot = v => vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c)))
  return max(float(1).sub(at(rot(positionGeometry.add(normalGeometry.mul(.03))).add(vec3(0, y, 0))).b.mul(1.9)), .05)
}
