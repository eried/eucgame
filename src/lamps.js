// The street lamps of the winter district: where they stand, which still burn, and the light they throw. The ground works that light out itself, point by point, so nothing lies on top of it.
import { attribute, varying, vec3, positionWorld, cameraPosition, length, smoothstep } from 'three/tsl'
import * as R from './road.js'
import { smooth, noise } from './util.js'
const EVERY = 42, HEAD = 2.35, REACH = 9
/** every mast: s along the road, and whether it burns. head: x, z of the light */
export const MASTS = []
if (R.PLACE.snow) for (let s0 = 24, i = 0; s0 < R.N - 10; s0 += EVERY, i++) { const s = [700, 1960, 2650].map(s => R.scaled(s, 3401)).reduce((a, b) => Math.abs(a - b) < 9 ? b + (a < b ? -10 : 10) : a, s0) /* none against the roof of a bus stop (kvartal.js) */, f = R.frame(s), l = -(R.HALF + 2.2), x = f.x - f.tz * l, z = f.z + f.tx * l; if (Math.abs(R.project(x, z).lat) < R.HALF + 1.4) continue; const t = l + HEAD; MASTS.push({ s, on: noise(i * 7.3 + 2, 41) > .36, x: f.x - f.tz * t, z: f.z + f.tx * t }) }
/** the lit windows of the kiosks throw their light on the snow before them. Where they stand: planKvartal in kvartal.js */
const ON = MASTS.filter(m => m.on).concat(R.PLACE.snow ? [[70, 1], [585, -1], [1030, 1], [1700, -1], [2580, -1], [3130, -1]].map(([s, side]) => [R.scaled(s, 3401), side]).map(([s, side]) => { const f = R.frame(s), l = side * 8.3; return { s, on: true, x: f.x - f.tz * l, z: f.z + f.tx * l } }) : [])
/** the two nearest burning lamps for every corner of a mesh, [x, y, z, x, y, z ...]: four numbers each, x and z of both */
export function nearest(P, n = P.length / 3) { const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const x = P[i * 3], z = P[i * 3 + 2]; let d = 1e9, d2 = 1e9, p = ON[0], q = ON[1]; for (const m of ON) { const e = (m.x - x) ** 2 + (m.z - z) ** 2; if (e < d) { d2 = d; q = p; d = e; p = m } else if (e < d2) { d2 = e; q = m } } a[i * 4] = p.x; a[i * 4 + 1] = p.z; a[i * 4 + 2] = q.x; a[i * 4 + 3] = q.z } return a }
/** the same light for things that are lit corner by corner, 0 to 1 */
export const lightAt = (x, z, L = ON) => { let k = 0; for (const m of L) { const d = Math.hypot(m.x - x, m.z - z); if (d < REACH) k += (d * d / 26 + 1) ** -2 * smooth(REACH, 5, d) } return k }
/** what a lit surface is multiplied by. Needs the attribute 'lamp', see nearest */
export const lampLight = () => { const l = varying(attribute('lamp', 'vec4')).setInterpolation('flat') /* one place for a whole triangle: where the nearest lamp changed, it slid from one to the other and drew a zigzag of light */, one = m => { const d = length(positionWorld.xz.sub(m)); return d.mul(d).div(26).add(1).pow(-2).mul(smoothstep(REACH, 5, d)) }, k = one(l.xy).add(one(l.zw)); return vec3(1, .58, .29) /* any deeper and lit snow was sand */.mul(k.mul(3)).mul(length(positionWorld.sub(cameraPosition)).mul(-.006).exp()).add(1) }
