// The way of a film camera: places in time, and how it gets from one to the next. Every place is a point to look at and, seen from there, a direction and a distance, so between two of them the camera swings round the rider and not through him.
//   ride    the camera rides along: the point lies beside the rider and turns with the road
//   still   it stands in the world
//   watch   it stands in the world and turns with the rider, like somebody at the side of the road
// A place: { t, cut, mode, at: [x, y, z], yaw, pitch, dist, mm, from: [x, y, z] (watch: where it stands) }
import { clamp, wrapAngle } from './util.js'
export const LENSES = [16, 24, 35, 50, 85, 135], MODES = ['ride', 'still', 'watch']
/** half the height of the picture at one metre, for a lens on full-frame film */
export const half = (mm, aspect) => (aspect >= 1 ? 12 : Math.min(20, 12 / aspect)) / mm
/** where a place is at a moment. who: { c: [x, y, z], h: heading } of the rider: [point, yaw, pitch, ln distance, ln lens] as seven numbers */
export function spot(k, who) {
  const { c, h } = who, low = who.low ?? 1, a = k.mode === 'still' ? k.at : [k.at[0], k.at[1] * low /* beside his shoulders while he rides, beside his shoulders when he lies */, k.at[2]]; if (k.mode === 'ride') { const s = Math.sin(h), q = Math.cos(h); return [c[0] + q * a[0] + s * a[2], c[1] + a[1], c[2] + s * a[0] - q * a[2], k.yaw + h, k.pitch, Math.log(k.dist), Math.log(k.mm)] }
  if (k.mode === 'still') return [...a, k.yaw, k.pitch, Math.log(k.dist), Math.log(k.mm)]
  const far = Math.hypot(c[0] - k.from[0], c[1] - k.from[1], c[2] - k.from[2]), most = 7 / k.mm * far, o = Math.hypot(...a), m = o > most ? most / o : 1 /* it follows him: he may stand beside the middle of the picture, never outside it */
  const P = [c[0] + a[0] * m, c[1] + a[1] * m, c[2] + a[2] * m], d = P.map((v, i) => v - k.from[i]), l = Math.max(.3, Math.hypot(...d)); return [...P, Math.atan2(d[0], -d[2]), Math.asin(clamp(d[1] / l, -1, 1)), Math.log(l), Math.log(k.mm)]
}
export const way = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]
/** seven numbers to a camera: { pos, dir, mm } */
export const lens = v => { const d = way(v[3], v[4]), l = Math.exp(v[5]); return { pos: [0, 1, 2].map(i => v[i] - d[i] * l), dir: d, mm: Math.exp(v[6]), dist: l } }
/** the same picture as a place of another kind */
export function turnInto(mode, v, who, t) {
  const { c, h } = who, d = way(v[3], v[4]), l = Math.exp(v[5]), k = { t, mode, mm: Math.exp(v[6]), dist: l, pitch: v[4], yaw: v[3], at: [v[0], v[1], v[2]] }, o = [v[0] - c[0], (v[1] - c[1]) / (who.low ?? 1), v[2] - c[2]]
  if (mode === 'ride') { const s = Math.sin(h), q = Math.cos(h); k.at = [o[0] * q + o[2] * s, o[1], o[0] * s - o[2] * q]; k.yaw = v[3] - h } else if (mode === 'watch') { k.from = [0, 1, 2].map(i => v[i] - d[i] * l); k.at = o } return k
}
/** from one kind of camera to another: it flies from place to place, and he stays where he was in the picture */
function across(keys, i, t, who, when) {
  const a = keys[i], b = keys[i + 1], P = !a.cut && i > 0 ? keys[i - 1] : null, N = keys[i + 2] && !keys[i + 2].cut ? keys[i + 2] : null, T = b.t - a.t, u = clamp((t - a.t) / T), u2 = u * u, u3 = u2 * u, e = 3 * u2 - 2 * u3, pos = k => lens(spot(k, who)).pos, A = pos(a), B = pos(b), C = P && pos(P), D = N && pos(N)
  const aim = (c, p) => { const o = c.map((v, j) => v - p[j]), l = Math.max(.3, Math.hypot(...o)); return [Math.atan2(o[0], -o[2]), Math.asin(clamp(o[1] / l, -1, 1)), l] }, off = k => { const w = when(k.t), v = spot(k, w), q = aim(w.c, lens(v).pos); return [wrapAngle(v[3] - q[0]), v[4] - q[1], v[6]] }
  const p = A.map((v, j) => { const ma = C ? (B[j] - C[j]) / (b.t - P.t) * T : 0, mb = D ? (D[j] - v) / (N.t - a.t) * T : 0; return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * B[j] + (u3 - u2) * mb }), x = off(a), y = off(b), at = aim(who.c, p), m = [0, 1, 2].map(j => x[j] + (y[j] - x[j]) * e), yaw = at[0] + x[0] + wrapAngle(y[0] - x[0]) * e, pitch = clamp(at[1] + m[1], -1.5, 1.5), d = way(yaw, pitch)
  return [p[0] + d[0] * at[2], p[1] + d[1] * at[2], p[2] + d[2] * at[2], yaw, pitch, Math.log(at[2]), m[2]]
}
/** the seven numbers at t on the way through all places. keys: in order of time. piece: the shot it belongs to, another one means a cut */
export function along(keys, t, who, when = null) {
  const n = keys.length; if (!n) return null; let i = 0; while (i < n - 1 && keys[i + 1].t <= t) i++; let piece = 0; for (let j = 1; j <= i; j++) if (keys[j].cut) piece++
  const a = keys[i], b = keys[i + 1]; if (t <= a.t || !b || b.cut) return { v: spot(a, who), piece }
  if (when && a.mode !== b.mode) return { v: across(keys, i, t, who, when), piece }
  const A = spot(a, who), near = (k, from, v) => { const q = spot(k, who); if (k.mode !== from.mode || k.mode === 'watch') q[3] = v[3] + wrapAngle(q[3] - v[3]); return q }, B = near(b, a, A), P = !a.cut && i > 0 ? near(keys[i - 1], a, A) : null, N = keys[i + 2] && !keys[i + 2].cut ? near(keys[i + 2], b, B) : null
  const T = b.t - a.t, u = clamp((t - a.t) / T), u2 = u * u, u3 = u2 * u, out = []; for (let j = 0; j < 7; j++) { const ma = P ? (B[j] - P[j]) / (b.t - keys[i - 1].t) * T : 0, mb = N ? (N[j] - A[j]) / (keys[i + 2].t - a.t) * T : 0; out.push((2 * u3 - 3 * u2 + 1) * A[j] + (u3 - 2 * u2 + u) * ma + (-2 * u3 + 3 * u2) * B[j] + (u3 - u2) * mb) } return { v: out, piece }
}
