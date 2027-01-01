// Trees without leaves, for the places with deep snow: a trunk that splits again and again down to thin twigs. Every piece is a ribbon that turns to the eye and is lit like a round branch, so a whole tree is one draw: about 5000 triangles near by, 1300 further away.
import * as THREE from 'three/webgpu'
import { cutOut, EDGE } from './leaf.js'
import { attribute, cameraPosition, cameraViewMatrix, cross, float, fwidth, max, min, mix, mx_noise_float, normalize, normalLocal, positionLocal, positionWorld, smoothstep, varying, vec2, vec3 } from 'three/tsl'
import { rng } from './util.js'

/** height in metres, how steeply the branches go up (0 to 1), how often it splits. The random numbers of a branch come from its own seed, so the simple tree has the same limbs as the full one */
export function bareTree(seed, height, up, deep = 4) {
  const P = [], A = [], K = [], I = [], piece = (a, b, wa, wb) => { const d = b.clone().sub(a).normalize(), v = P.length / 3; for (const [p, w] of [[a, wa], [b, wb]]) for (const s of [-1, 1]) { P.push(p.x, p.y, p.z); A.push(d.x, d.y, d.z); K.push(s, w) } I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2) }
  const grow = (a, d, len, w, level, own) => { const r = rng(own), n = level === 0 ? 7 : level < 3 ? 4 - (deep < 4 && level === 2) * 2 : level < 4 ? 2 - (deep < 4) : 1; if (level === deep) w *= 1.35; let p = a.clone(), v = d.clone()
    for (let i = 0; i < n; i++) { const t = i / n, w1 = w * (1 - (i + 1) / n * (level === 0 ? .72 : .62)); v.x += (r() - .5) * (level ? .34 : .10); v.z += (r() - .5) * (level ? .34 : .10); v.y += level ? up * .16 : .05; v.normalize(); const q = p.clone().addScaledVector(v, len / n); piece(p, q, w * (1 - t * (level === 0 ? .72 : .62)), w1)
      const kids = level === 0 ? 2 + (r() < .5) : 1 + (r() < (level < 3 ? .75 : .4)); const more = level < deep && (level || i > 1); if (more) for (let k = kids; k--;) { const s = r() * 6.283, o = new THREE.Vector3(Math.cos(s), 0, Math.sin(s)), out = v.clone().multiplyScalar(.35 + up * .7).add(o.multiplyScalar(.55 + r() * .3)); if (level) out.y -= .06 * level; grow(p.clone().lerp(q, r()), out.normalize(), len * (level === 0 ? .46 * (1.25 - t * .7) : .56) * (.7 + r() * .5), w1 * (level === 0 ? .42 : .55), level + 1, own * 7 + i * 31 + k * 3 + 1 & 0xfffffff) }
      p = q } }
  grow(new THREE.Vector3(0, -.3, 0), new THREE.Vector3(0, 1, 0), height * .92, height * .0125, 0, seed)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A, 3)); g.setAttribute('rib', new THREE.Float32BufferAttribute(K, 2)); g.setIndex(I); return g
}
/** birch: white bark with black marks; else a grey poplar. Snow lies on everything that is not steep */
export function bareBark(birch) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: .9, side: THREE.DoubleSide }), rib = attribute('rib', 'vec2'), axis = normalize(normalLocal), eye = cameraPosition.sub(positionLocal), far = eye.length(), across = normalize(cross(axis, eye)), w = max(rib.y, far.mul(EDGE.one ? .0010 : .00042) /* a phone looks at every pixel once: thinner, and a twig is a row of dots */), side = varying(rib.x), thin = varying(rib.y.div(w)), wide = varying(rib.y), a = varying(across), t = varying(normalize(cross(across, axis))), ax = varying(axis)
  m.positionNode = positionLocal.add(across.mul(rib.x).mul(w)); const n = normalize(a.mul(side).add(t.mul(float(1).sub(side.mul(side)).max(0).sqrt()))), q = positionWorld
  const marks = smoothstep(.18, .42, mx_noise_float(vec3(q.x.mul(3), q.y.mul(16), q.z.mul(3)))).max(smoothstep(.05, .5, mx_noise_float(q.mul(vec3(5, 1.6, 5)))).mul(smoothstep(2.4, .2, q.y.sub(q.y.floor()).add(1))).mul(.3)), dark = vec3(.052, .040, .036), bark = birch ? mix(vec3(.50, .48, .44), vec3(.035), marks) : vec3(.155, .145, .125).mul(marks.oneMinus().mul(.6).add(.4))
  const snow = smoothstep(.25, .6, n.y).mul(smoothstep(.93, .6, ax.y.abs())).mul(smoothstep(.25, .5, mx_noise_float(q.mul(1.7)).add(.75)))
  m.colorNode = mix(mix(dark, bark, smoothstep(.018, .05, wide)), mix(vec3(.42, .45, .50), vec3(.78, .81, .86), smoothstep(.012, .045, wide)), snow.mul(thin.mul(.65).add(.35))) /* on the finest twigs the snow is half shade: as white as on the boughs they were a cloud of bright dots */; m.normalNode = cameraViewMatrix.transformDirection(n)
  m.opacityNode = EDGE.one ? min(thin, 1).pow(.55) /* as dense as four points for every pixel make it */ : min(thin, 1); return cutOut(m, .04, true)
}
