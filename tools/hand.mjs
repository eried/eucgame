// Cuts the left hand out of the MakeHuman base mesh (CC0) and writes public/assets/hand/hand.json: quads, bone weights and joints, in metres, fingers along -y, thumb side -z, palm facing +x.
// node tools/hand.mjs <folder of a clone of github.com/makehumancommunity/makehuman>
import fs from 'node:fs'
import * as THREE from 'three'
const D = process.argv[2] + '/makehuman/data/', read = f => fs.readFileSync(D + f, 'utf8'), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const v = [], faces = [], uv = []; let g = ''
for (const l of read('3dobjs/base.obj').split('\n')) { const w = l.trim().split(/\s+/); if (w[0] === 'v') v.push(w.slice(1, 4).map(Number)); else if (w[0] === 'vt') uv.push(w.slice(1, 3).map(Number)); else if (w[0] === 'g') g = w[1]; else if (w[0] === 'f' && g === 'body') faces.push(w.slice(1).map(c => c.split('/').map(n => n - 1))) }
for (const t of ['caucasian-male-young', 'universal-male-young-averagemuscle-averageweight']) for (const l of read(`targets/macrodetails/${t}.target`).split('\n')) { const w = l.trim().split(/\s+/); if (w.length === 4 && !l.startsWith('#')) { const p = v[+w[0]]; for (let k = 0; k < 3; k++) p[k] += +w[k + 1] } }
const sk = JSON.parse(read('rigs/default.mhskel')), W = JSON.parse(read('rigs/default_weights.mhw')).weights
const joint = n => sk.joints[n].reduce((s, i) => s.add(V(...v[i])), V()).multiplyScalar(1 / sk.joints[n].length), head = b => joint(sk.bones[b].head), tail = b => joint(sk.bones[b].tail)
const F = ['thumb', 'index', 'middle', 'ring', 'pinky'], bones = ['arm', 'wrist', ...F.slice(1).map(f => f + '-m'), ...F.flatMap(f => [0, 1, 2].map(k => f + k))]
const src = { 'lowerarm01.L': 'arm', 'lowerarm02.L': 'arm', 'wrist.L': 'wrist' }; for (let i = 1; i < 5; i++) src[`metacarpal${i}.L`] = F[i] + '-m'; F.forEach((f, i) => { for (let k = 0; k < 3; k++) src[`finger${i + 1}-${k + 1}.L`] = f + k })
const J = {}; F.forEach((f, i) => { J[f] = [1, 2, 3].map(k => head(`finger${i + 1}-${k}.L`)).concat(tail(`finger${i + 1}-3.L`)) }); J.meta = [1, 2, 3, 4].map(i => head(`metacarpal${i}.L`)); J.wrist = head('wrist.L')
// hand frame
const f = J.middle[0].clone().sub(J.wrist).normalize(), s0 = J.index[0].clone().sub(J.pinky[0]), n = V().crossVectors(s0, f).negate().normalize(), s = V().crossVectors(n, f).normalize(), M = new THREE.Matrix4().makeBasis(n, f.clone().negate(), s.clone().negate()).invert(), O = J.wrist.clone(), to = p => p.clone().sub(O).applyMatrix4(M).multiplyScalar(.095)                                   // decimetres to metres, 19 cm hand
if (s.dot(s0) < 0) throw new Error('mirrored')
// vertices: everything past 9 cm up the forearm
const wt = new Map(); for (const b in src) for (const [i, w] of W[b]) { if (!wt.has(i)) wt.set(i, {}); const o = wt.get(i), k = src[b]; o[k] = (o[k] || 0) + w }
const pos = v.map(p => to(V(...p))), ok = i => wt.has(i) && pos[i].y < .09, keep = faces.filter(q => q.every(c => ok(c[0]))), id = new Map(), P = [], S = [], Q = []
for (const q of keep) { const r = q.map(([i]) => { if (!id.has(i)) { id.set(i, P.length); P.push(pos[i]); const o = wt.get(i), t = Object.values(o).reduce((a, b) => a + b, 0); S.push(Object.entries(o).filter(([, x]) => x / t > .004).map(([k, x]) => [bones.indexOf(k), +(x / t).toFixed(4)])) } return id.get(i) }); Q.push(r) }
// nails: start on the back of each tip and spread until the surface folds
const own = i => bones[S[i].slice().sort((x, y) => y[1] - x[1])[0][0]], fN = Q.map(q => V().crossVectors(P[q[2]].clone().sub(P[q[0]]), P[q[3]].clone().sub(P[q[1]])).normalize()), fC = Q.map(q => q.reduce((m, i) => m.add(P[i]), V()).multiplyScalar(.25)), nb = Q.map(() => []), ed = new Map()
Q.forEach((q, k) => q.forEach((a, i) => { const b = q[(i + 1) % 4], key = Math.min(a, b) + '_' + Math.max(a, b); if (ed.has(key)) { nb[k].push(ed.get(key)); nb[ed.get(key)].push(k) } else ed.set(key, k) }))
const nail = [], N = {}, FOLD = 40 * Math.PI / 180, RISE = f => f === 'index' ? .075 : .025, WIDE = { thumb: .0085, index: .0068, middle: .0068, ring: .0062, pinky: .0052 }, Jt = Object.fromEntries(F.map(f => [f, J[f].map(to)]))
for (const f of F) {
  const j = Jt[f], al = j[3].clone().sub(j[2]).normalize(), own2 = Q.map((q, k) => k).filter(k => own(Q[k][0]) === f + 2), top = Math.max(...own2.map(k => fC[k].clone().sub(j[2]).dot(al))), back = f === 'thumb' ? V(-.35, -.35, -.87) : V(-1, 0, 0)
  const sd = V().crossVectors(al, back).normalize(), seed = own2.filter(k => { const u = top - fC[k].clone().sub(j[2]).dot(al); return u > .003 && u < .011 }).sort((a, b) => fN[b].dot(back) - fN[a].dot(back))[0], mid = own2.filter(k => fN[k].dot(back) > 0 && top - fC[k].clone().sub(j[2]).dot(al) < .014).reduce((m, k, i, a) => m.addScaledVector(fC[k], 1 / a.length), V()), set = new Set([seed]), go = [seed], n = fN[seed]; while (go.length) { const k = go.pop(); for (const m of nb[k]) { const e = fC[m].clone().sub(fC[k]); if (!set.has(m) && e.normalize().dot(fN[k]) < RISE(f) && fN[m].dot(fN[k]) > Math.cos(FOLD) && fN[m].dot(n) > .42 && top - fC[m].clone().sub(j[2]).dot(al) > .0014 && fC[m].distanceTo(fC[seed]) < .0105 && Math.abs(fC[m].clone().sub(f === 'ring' || f === 'pinky' ? fC[seed] : mid).dot(sd)) < WIDE[f]) { set.add(m); go.push(m) } } }
  const q = N[f] = { n: V(), c: V(), k: set.size }; for (const k of set) { nail.push(k); q.n.add(fN[k]); q.c.add(fC[k]) }
}
const out = { from: 'MakeHuman base mesh, CC0 1.0, github.com/makehumancommunity/makehuman', bones, p: P.flatMap(p => p.toArray().map(x => +x.toFixed(6))), q: Q, nail, w: S, n: Object.fromEntries(F.map(f => [f, [...N[f].n.normalize().toArray(), ...N[f].c.multiplyScalar(1 / N[f].k).toArray()].map(x => +x.toFixed(5))])), j: Object.fromEntries(Object.entries(J).map(([k, a]) => [k, Array.isArray(a) ? a.map(p => to(p).toArray().map(x => +x.toFixed(5))) : to(a).toArray().map(x => +x.toFixed(5))])) }
fs.writeFileSync(new URL('../public/assets/hand/hand.json', import.meta.url), JSON.stringify(out)); console.log(P.length, 'points', Q.length, 'faces', Q.filter(q => q.length === 3).length, 'triangles', fs.statSync(new URL('../public/assets/hand/hand.json', import.meta.url)).size >> 10, 'KB'); console.log(nail.length, 'nail faces', JSON.stringify(out.n))
