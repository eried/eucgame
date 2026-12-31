// The street lamps of the winter district: where they stand, which still burn, and the light they throw. The ground works that light out itself, point by point, so nothing lies on top of it.
import { attribute, varying, vec3, positionWorld, cameraPosition, length, smoothstep } from 'three/tsl'
import * as R from './road.js'
import { smooth, noise } from './util.js'
const EVERY = 42, HEAD = 2.35, REACH = 9
/** every mast: s along the road, and whether it burns. head: x, z of the light */
export const MASTS = []
if (R.PLACE.snow) for (let s = 24, i = 0; s < R.N - 10; s += EVERY, i++) { const f = R.frame(s), l = -(R.HALF + 2.2), x = f.x - f.tz * l, z = f.z + f.tx * l; if (Math.abs(R.project(x, z).lat) < R.HALF + 1.4) continue; const t = l + HEAD; MASTS.push({ s, on: noise(i * 7.3 + 2, 41) > .36, x: f.x - f.tz * t, z: f.z + f.tx * t }) }
const ON = MASTS.filter(m => m.on)
/** the nearest burning lamp for every corner of a mesh, [x, y, z, x, y, z ...]: two numbers each */
export function nearest(P, n = P.length / 3) { const a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = P[i * 3], z = P[i * 3 + 2]; let d = 1e9; for (const m of ON) { const e = (m.x - x) ** 2 + (m.z - z) ** 2; if (e < d) { d = e; a[i * 2] = m.x; a[i * 2 + 1] = m.z } } } return a }
/** the same light for things that are lit corner by corner, 0 to 1 */
export const lightAt = (x, z, L = ON) => { let k = 0; for (const m of L) { const d = Math.hypot(m.x - x, m.z - z); if (d < REACH) k += (d * d / 26 + 1) ** -2 * smooth(REACH, 5, d) } return k }
/** what a lit surface is multiplied by. Needs the attribute 'lamp', see nearest */
export const lampLight = () => { const d = length(positionWorld.xz.sub(varying(attribute('lamp', 'vec2')))), k = d.mul(d).div(26).add(1).pow(-2).mul(smoothstep(REACH, 5, d)); return vec3(1, .50, .17).mul(k.mul(3)).mul(length(positionWorld.sub(cameraPosition)).mul(-.006).exp()).add(1) }
