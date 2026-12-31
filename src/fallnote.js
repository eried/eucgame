// A fall as text, to paste into a chat: "Copy" on the card after a fall, in nightly. It holds how he stood, how he rode and the seed of the chances, so tools/fall.mjs can play the same fall again.
import * as THREE from 'three/webgpu'
import { PARTS } from './rider.js'

const N = PARTS.length, n3 = v => Math.round(v * 1000) / 1000, n5 = v => Math.round(v * 1e5) / 1e5, V = (x, y, z) => new THREE.Vector3(x, y, z)
const RIDE = ['s', 'lat', 'v', 'vy', 'heading', 'roll', 'spin', 'load', 'grip', 'have', 'wobble', 'acc', 'lean', 'soc'], CAR = ['h', 'hw', 'hl', 'hh', 'vx', 'vz', 'g']
const shut = a => { let s = ''; for (const b of new Uint8Array(a.buffer)) s += String.fromCharCode(b); return btoa(s) }, open = s => new Int16Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer)

/** the moment the fall begins. Places are metres from the wheel; solids: what stands near */
export function take(poser, ride, crash, seed, cars, solids) {
  const a = new Int16Array(N * 14 + 4); let i = 0; const q = o => { for (const v of [o.x, o.y, o.z, o.w]) a[i++] = Math.round(v * 32767) }
  for (const P of [poser.pose, poser.prev]) for (let k = 0; k < N; k++) { const p = P.p[k]; for (const v of [p.x - ride.x, p.y - ride.y, p.z - ride.z]) a[i++] = Math.max(-32767, Math.min(32767, Math.round(v * 1000))); q(P.q[k]) } q(ride.wheelQ)
  const at = o => ({ x: n3(o.x - ride.x), y: n3((o.y ?? ride.y) - ride.y), z: n3(o.z - ride.z) }), o = { seed, dt: n5(poser.dt), at: [ride.x, ride.y, ride.z].map(n3) }
  for (const k of RIDE) if (Number.isFinite(ride[k])) o[k] = n5(ride[k]); o.surf = ride.surf; o.crash = { why: crash.why, what: crash.what, side: crash.side, into: crash.into && n3(crash.into), braking: crash.braking, fast: crash.fast, cv: crash.cv && [crash.cv.x, crash.cv.y, crash.cv.z].map(n3) }
  o.cars = cars.map(c => ({ ...at(c), ...Object.fromEntries(CAR.filter(k => Number.isFinite(c[k])).map(k => [k, n3(c[k])])), hit: c === crash.c || undefined })); o.solids = solids.map(s => ({ ...at(s), r: n3(s.r), kind: s.kind, box: s.box && Object.fromEntries(Object.entries(s.box).map(([k, v]) => [k, n5(v)])) })); o.pose = shut(a); return o
}
/** what take() wrote, as the poser, ride and crash that Ragdoll.start() wants */
export function give(o, spec) {
  const a = open(o.pose), [x, y, z] = o.at; let i = 0; const q = () => new THREE.Quaternion(a[i++], a[i++], a[i++], a[i++]).normalize(), one = () => { const P = { p: [], q: [] }; for (let k = 0; k < N; k++) { P.p.push(V(a[i++] / 1000 + x, a[i++] / 1000 + y, a[i++] / 1000 + z)); P.q.push(q()) } return P }
  const poser = { pose: one(), prev: one(), dt: o.dt }, ride = { spec, x, y, z, wheelQ: q() }; for (const k of RIDE) ride[k] = o[k] ?? 0; const move = c => ({ ...c, x: c.x + x, y: c.y + y, z: c.z + z }), cars = o.cars.map(move)
  return { poser, ride, cars, solids: o.solids.map(move), crash: { ...o.crash, v: ride.v, cv: o.crash.cv && V(...o.crash.cv), c: cars.find(c => c.hit) } }
}
/** the limbs that moved fastest against the hips, from the tape: [seconds, part, m/s] */
export function wild(tape) {
  const best = {}; let was = null
  for (let j = tape.n; j < tape.count; j++) { const [a, i] = tape.row(j), t = a[i], p = PARTS.map((_, k) => V(a[i + 1 + k * 7] - a[i + 1], a[i + 2 + k * 7] - a[i + 2], a[i + 3 + k * 7] - a[i + 3])); if (was && t > was.t && t < 3) p.forEach((v, k) => { const l = v.distanceTo(was.p[k]) / (t - was.t); if (k && !(best[k]?.[2] >= l)) best[k] = [n3(t), PARTS[k].n, Math.round(l * 10) / 10] }); was = { t, p } }
  return Object.values(best).sort((a, b) => b[2] - a[2]).slice(0, 5)
}
/** the text itself. head: a line people can read, look: the moment on the slider */
export const text = (head, look, o) => `EUC Game fall\n${head}\nLooking at ${look.toFixed(2)} s\n${JSON.stringify(o)}`
export const read = s => JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1))
