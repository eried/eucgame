// The rider's detailed left hand: joints, posing and smoothing. No drawing here, so tools/grip.mjs can use it too.
// Rest space: metres, wrist at 0, fingers along -y, thumb side -z, palm facing +x. Phone space: x right, y up, z out of the screen.
import { Vector3, Quaternion, Matrix4, Euler } from 'three'
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), Q = (a, t) => new Quaternion().setFromAxisAngle(a, t), X = V(1, 0, 0)
export const FINGERS = ['index', 'middle', 'ring', 'pinky'], MID = V(.004, -.075, 0)

export function makeRig(h) {
  const J = {}, dir = {}, nail = {}, bend = {}, side = {}
  for (const f of ['thumb', ...FINGERS]) { J[f] = h.j[f].map(p => V(...p)); nail[f] = V(...h.n[f].slice(0, 3)); dir[f] = J[f][3].clone().sub(J[f][2]).normalize(); bend[f] = V().crossVectors(dir[f], nail[f].clone().negate()).normalize(); side[f] = V().crossVectors(J[f][1].clone().sub(J[f][0]), bend[f]).normalize() }
  /** p: palm x y z, turn in the phone's plane, tilt x y | per finger 3 bends and spread | thumb swing in, swing out, roll, 2 bends */
  return (p, M = {}) => {
    const a = p[3], f = V(Math.sin(a), Math.cos(a), 0), t = V().crossVectors(V(0, 0, 1), f), H = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(V(0, 0, 1), f.clone().negate(), t.clone().negate())).premultiply(new Quaternion().setFromEuler(new Euler(p[4], p[5], 0)))
    const W = new Matrix4().compose(V(p[0], p[1], p[2]), H, V(1, 1, 1)).multiply(new Matrix4().makeTranslation(-MID.x, -MID.y, -MID.z)), out = { W, J: {}, nail: {}, wrist: V().applyMatrix4(W), dir: V(0, -1, 0).transformDirection(W) }
    const put = (name, from, to, q) => { M[name] = new Matrix4().makeTranslation(to.x, to.y, to.z).multiply(new Matrix4().makeRotationFromQuaternion(q)).multiply(new Matrix4().makeTranslation(-from.x, -from.y, -from.z)) }
    const run = (g, q, bends, k0) => { const j = J[g], o = j[0].clone(), pts = [o.clone()]; for (let k = 0; k < 3; k++) { const b = bends[k - k0]; if (k >= k0 && b !== undefined) q.multiply(Q(bend[g], b)); put(g + k, j[k], o, q); o.add(j[k + 1].clone().sub(j[k]).applyQuaternion(q)); pts.push(o.clone()) } out.J[g] = pts.map(v => v.applyMatrix4(W)); out.nail[g] = nail[g].clone().applyQuaternion(q).transformDirection(W) }
    FINGERS.forEach((g, i) => { const [m, pi, d, s] = p.slice(6 + i * 4, 10 + i * 4); run(g, Q(side[g], s), [m, pi, d], 0) })
    const [sw, ab, ro, m, ip] = p.slice(22), d0 = J.thumb[1].clone().sub(J.thumb[0]).normalize(); run('thumb', Q(V().crossVectors(d0, X).normalize(), sw).premultiply(Q(X, ab)).multiply(Q(d0, ro)), [m, ip], 1)
    out.meta = h.j.meta.map(p => V(...p).applyMatrix4(W)); return out
  }
}

/** bone matrices for one pose; arm, wrist and palm stay with the hand */
export function skin(h, M) { const I = new Matrix4(); return h.bones.map(b => M[b] || I) }

/** Catmull-Clark: every channel of every point at once */
export function smoothMesh({ n, ch, data, quads, tag }) {
  const E = new Map(), nq = quads.length, F = new Float32Array(nq * ch), nf = Array.from({ length: n }, () => []), ne = Array.from({ length: n }, () => [])
  for (let q = 0; q < nq; q++) { const f = quads[q]; for (let c = 0; c < ch; c++) F[q * ch + c] = (data[f[0] * ch + c] + data[f[1] * ch + c] + data[f[2] * ch + c] + data[f[3] * ch + c]) / 4; for (let k = 0; k < 4; k++) { const a = f[k], b = f[(k + 1) % 4], key = a < b ? a * n + b : b * n + a; let e = E.get(key); if (!e) { e = { a, b, f: [], i: n + nq + E.size }; E.set(key, e); ne[a].push(e); ne[b].push(e) } e.f.push(q); nf[a].push(q) } }
  const D = new Float32Array((n + nq + E.size) * ch), out = [], tags = []; D.set(F, n * ch)
  for (const e of E.values()) for (let c = 0; c < ch; c++) D[e.i * ch + c] = e.f.length < 2 ? (data[e.a * ch + c] + data[e.b * ch + c]) / 2 : (data[e.a * ch + c] + data[e.b * ch + c] + F[e.f[0] * ch + c] + F[e.f[1] * ch + c]) / 4
  for (let v = 0; v < n; v++) { const k = nf[v].length, rim = ne[v].filter(e => e.f.length < 2); for (let c = 0; c < ch; c++) { const p = data[v * ch + c]; if (rim.length) { let s = 0; for (const e of rim) s += data[(e.a === v ? e.b : e.a) * ch + c]; D[v * ch + c] = p * .75 + s / rim.length * .25; continue } let f = 0, m = 0; for (const q of nf[v]) f += F[q * ch + c]; for (const e of ne[v]) m += (data[e.a * ch + c] + data[e.b * ch + c]) / 2; D[v * ch + c] = (f / k + 2 * m / k + (k - 3) * p) / k } }
  for (let q = 0; q < nq; q++) { const f = quads[q], ed = k => { const a = f[k], b = f[(k + 1) % 4]; return E.get(a < b ? a * n + b : b * n + a).i }; for (let k = 0; k < 4; k++) { out.push([f[k], ed(k), n + q, ed((k + 3) % 4)]); tags.push(tag[q]) } }
  return { n: n + nq + E.size, ch, data: D, quads: out, tag: tags }
}
