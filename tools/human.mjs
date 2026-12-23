// Loads the MakeHuman base mesh (CC0) as an adult man: body faces, joints and bone weights.
import fs from 'node:fs'
import { Vector3 } from 'three'
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
/** mix: { target file under macrodetails: amount } */
export function human(folder, mix) {
  const D = folder + '/makehuman/data/', read = f => fs.readFileSync(D + f, 'utf8'), v = [], faces = []; let g = ''
  for (const l of read('3dobjs/base.obj').split('\n')) { const w = l.trim().split(/\s+/); if (w[0] === 'v') v.push(w.slice(1, 4).map(Number)); else if (w[0] === 'g') g = w[1]; else if (w[0] === 'f' && g === 'body') faces.push(w.slice(1).map(c => c.split('/')[0] - 1)) }
  for (const t in mix) for (const l of read(`targets/${t}.target`).split('\n')) { const w = l.trim().split(/\s+/); if (w.length === 4 && !l.startsWith('#')) { const p = v[+w[0]]; for (let k = 0; k < 3; k++) p[k] += +w[k + 1] * mix[t] } }
  const sk = JSON.parse(read('rigs/default.mhskel')), W = JSON.parse(read('rigs/default_weights.mhw')).weights
  const joint = n => sk.joints[n].reduce((s, i) => s.add(V(...v[i])), V()).multiplyScalar(1 / sk.joints[n].length)
  return { v: v.map(p => V(...p)), faces, W, bones: sk.bones, head: b => joint(sk.bones[b].head), tail: b => joint(sk.bones[b].tail) }
}
