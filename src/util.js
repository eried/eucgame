/** a dropped connection is tried again: after .6, 1.2 and 2.4 s */
export const tries = async (f, n = 4) => { for (let i = 1; ; i++) try { return await f() } catch (e) { if (i >= n) throw e; await new Promise(r => setTimeout(r, 300 * 2 ** i)) } }
export const get = u => tries(() => fetch(u).then(r => r.ok ? r : Promise.reject(Error(r.status + ' ' + u))))
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt))
/** moves o[k] to a target with a soft start and a soft stop; w: how quick, 1/s */
export const glide = (o, k, to, w, dt) => { const v = o[k + 'V'] || 0, x = o[k] - to, e = Math.exp(-w * dt), t = (v + w * x) * dt; o[k + 'V'] = (v - w * t) * e; return o[k] = to + (x + t) * e }
export const wrapAngle = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI }
export const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
export function noise(x, y) { // value noise, 0..1, C2
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v)
}
export function fbm(x, y, o = 4) { let s = 0, a = .5, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y); n += a; a *= .5; const t = x * 1.62 + y * 1.18 + 17.3; y = y * 1.62 - x * 1.18 + 9.1; x = t } return s / n }
export function ridge(x, y, o = 5) { let s = 0, a = .5, n = 0, w = 1; for (let i = 0; i < o; i++) { const r = 1 - Math.abs(noise(x, y) * 2 - 1); s += a * r * r * w; n += a; w = clamp(r * 1.3); a *= .5; const t = x * 1.62 + y * 1.18 + 5.7; y = y * 1.62 - x * 1.18 + 3.3; x = t } return s / n }

/** joins a skinned mesh to its bones with the bones measured from the mesh, not from the middle of the world: kilometres out, 32 bits are a quarter of a millimetre, and a hand near the eye shakes */
export function steady(mesh, sk) {
  const one = mesh.matrixWorld.clone().identity(), inv = one.clone(), m = one.clone(); mesh.bindMode = 'detached'; mesh.bind(sk, one)
  if (sk.from) return; sk.from = mesh; sk.update = function () { inv.copy(this.from.matrixWorld).invert(); for (let i = 0; i < this.bones.length; i++) m.multiplyMatrices(inv, this.bones[i].matrixWorld).multiply(this.boneInverses[i]).toArray(this.boneMatrices, i * 16); if (this.boneTexture) this.boneTexture.needsUpdate = true }
}
