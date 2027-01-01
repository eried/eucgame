// The wheels. Built from code, or a GLB model if wheels.json names one (docs/wheels.md). Metres, origin where the tyre touches the ground, forward is -Z.
import { get } from './util.js'
import * as THREE from 'three/webgpu'
import { positionLocal, positionGeometry, vec3, float, length, smoothstep, mix, uniform, fract, abs, atan, fwidth, max, mx_noise_float } from 'three/tsl'
import { Kit, rbox } from './kit.js'
import { BODIES } from './bodies.js'
import { around, coat, shade, filth } from './worn.js'

export const loadSpecs = async () => { const s = await (await get('wheels/wheels.json')).json(); for (const k in s) if (s[k].model) { const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'); s[k].scene = (await new GLTFLoader().loadAsync('wheels/' + s[k].model)).scene } return s }

/** a tread block: the top is smaller than the foot, so its edges catch the light */
const lug = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * .84, p.getY(i), p.getZ(i) * .82); g.computeVertexNormals(); return g }
const own = (color, roughness, metalness = 0) => new THREE.MeshStandardNodeMaterial({ color, roughness, metalness })
/** fast: 0 = you can count the blocks, 1 = they run into each other, as they do for the eye and on film */
function tyre({ radius: R, width: W, knobby }, { rim: kr, hub: kh, spokes = 0, mat, line, stripe }, fast, lit, on) {
  const k = new Kit(), pts = [], rim = R * kr, hub = R * kh, hw = W / 2, p = positionGeometry, rad = length(p.yz), x = abs(p.x), T2 = Math.PI * 2, about = (g, a) => g.applyMatrix4(new THREE.Matrix4().makeRotationX(a))
  const rubber = own(0x141414, .88), block = own(0x141414, .84), dark = own(0x17181a, .5, .3), spoke = own(0x1d1f22, .42, .5), edge = mat ? own(mat.color, mat.roughness, mat.metalness) : own(0x1b1c1f, .38, .5)
  // at speed the blocks sink into the tyre, which grows to their mean height and shows rings where the rows of blocks ran
  const up = smoothstep(R * .86, R * .95, rad).mul(fast), row = c => smoothstep(.0095, .0045, abs(x.sub(c))), rows = max(row(.012), row(.031)), dust = mix(vec3(.018, .017, .016), vec3(.056, .048, .039), mx_noise_float(vec3(x.mul(60), rad.mul(60), 0)).mul(.25).add(.42).mul(smoothstep(R * .97, R * .84, rad).mul(.6).add(.4)))
  let skin = mix(dust, mix(vec3(.034, .030, .026), vec3(.056, .049, .041), rows), up.mul(knobby ? 1 : 0))
  if (!knobby) { // slanted grooves in a V, a plain band in the middle
    const u = atan(p.z, p.y).mul(34 / T2), cut = (a, from, to, w) => { const c = u.add(x.mul(a)), d = abs(fract(c).sub(.5)), e = max(fwidth(x.mul(a)).add(.012), .02); return smoothstep(float(w).add(e), float(w).sub(e), d).mul(smoothstep(from, from + .003, x)).mul(smoothstep(to, to - .004, x)) }
    skin = mix(skin, vec3(.0035), max(cut(46, .006, .030, .075), cut(-30, .022, .041, .06)).mul(smoothstep(R * .84, R * .90, rad)).mul(fast.oneMinus().mul(.9))); rubber.roughnessNode = mix(float(.90), float(.62), smoothstep(R * .97, R * .995, rad))
  }
  if (stripe) { const c = new THREE.Color(stripe[1]); skin = mix(skin, vec3(c.r, c.g, c.b).mul(.7), smoothstep(.0011, .0006, abs(p.x.sub(stripe[0]))).mul(smoothstep(R * .9, R * .93, rad))) }
  { const u = mx_noise_float(p.mul(95)).mul(.5).add(.5); skin = mix(skin, vec3(.52, .57, .64).mul(u.mul(.4).add(.6)), smoothstep(.34, .74, on.frost.mul(smoothstep(R * 1.0, R * .88, rad).mul(.62).add(.12)).add(u.sub(.5).mul(.42))).mul(.9)) }      // snow packs into the grooves, the crown stays bare
  const grow = up.mul(knobby ? R * .026 : 0); rubber.positionNode = vec3(positionLocal.x, positionLocal.yz.mul(grow.div(rad).add(1))); rubber.colorNode = skin; block.colorNode = mix(vec3(.020, .019, .018), vec3(.052, .045, .037), smoothstep(R * .97, R, rad).mul(.5).mul(mx_noise_float(p.mul(90)).mul(.4).add(.8)))
  if (knobby) block.positionNode = vec3(positionLocal.x, positionLocal.yz.mul(fast.mul(-.055).add(1)))
  for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI, c = Math.cos(a), s = Math.sin(a); pts.push(new THREE.Vector2(rim + (R - rim) * Math.pow(s, .62) * (knobby ? .945 : 1), -c * hw * (.80 + .20 * s))) }
  k.add(rubber, new THREE.LatheGeometry(pts, 72).rotateZ(Math.PI / 2))
  if (knobby) { // two rows of blocks in the middle, one on each shoulder, half a step apart
    const n = Math.round(T2 * R / .046), step = T2 / n, w = W / .078
    for (let i = 0; i < n; i++) for (const s of [1, -1]) {
      k.add(block, about(lug(.0205 * w, .015, .0235).translate(s * .0118 * w, R - .0072, s * .0030), i * step), about(lug(.0165 * w, .015, .0250).rotateZ(-s * .30).translate(s * .0300 * w, R - .0118, 0), (i + .5) * step))
      k.add(block, about(lug(.012, .010, .017).rotateZ(-s * 1.05).translate(s * hw * .985, R * .905, 0), (i + (i % 2 ? .5 : .42)) * step))
    }
  }
  const ring = (r, t, a) => new THREE.TorusGeometry(r, t, 8, 56).rotateY(Math.PI / 2).translate(a, 0, 0); k.add(edge, ring(rim * .985, .0065, hw * .74), ring(rim * .985, .0065, -hw * .74)); if (line) k.add(own(line.color, .4), ring(rim * 1.012, .0022, hw * .80), ring(rim * 1.012, .0022, -hw * .80))
  const barrel = [[rim * .99, -hw * .74], [rim * .93, -hw * .66], [rim * .90, -hw * .3], [rim * .90, hw * .3], [rim * .93, hw * .66], [rim * .99, hw * .74]].map(q => new THREE.Vector2(...q)); k.add(mat ? edge : dark, new THREE.LatheGeometry(barrel, 56).rotateZ(Math.PI / 2)); const dish = (r0, r1, x0, x1) => { const g = new THREE.CylinderGeometry(r1, r0, x1 - x0, 48).rotateZ(-Math.PI / 2).translate((x0 + x1) / 2, 0, 0); return g }
  dark.side = edge.side = THREE.DoubleSide
  k.add(dark, dish(hub, hub * .93, hw * .30, hw * .98), dish(hub * .93, hub, -hw * .98, -hw * .30), dish(hub, hub, -hw * .3, hw * .3)); for (let i = 0; i < 6; i++) for (const s of [1, -1]) k.add(spoke, about(rbox(.004, .012, .012, .002, s * hw * .99, hub * .86, 0), i / 6 * T2)); let haze = null
  if (!spokes) k.add(dark, dish(rim * .93, rim * .93, -hw * .28, hw * .28)); else { // open windows between the spokes; at speed the eye sees a grey haze there
    const L = rim * .92 - hub + .012, a = (rim * .92 + hub) / 2 - .003; for (let i = 0; i < spokes; i++) k.add(spoke, about(rbox(hw * .62, L, spokes > 12 ? .013 : .024, .003, 0, a, 0), i / spokes * T2))
    const m = new THREE.MeshStandardNodeMaterial({ color: 0x1a1b1d, roughness: .6, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.opacityNode = fast.mul(.8); haze = new THREE.Mesh(new THREE.RingGeometry(hub, rim * .92, 48).rotateY(Math.PI / 2), m)
  }
  for (const m of k.m.keys()) m.aoNode = lit
  const o = k.build('tire'); if (haze) o.add(haze); return o
}

/** What throws the shadow of a part: one rough shape in place of up to nine fine ones. Corners closer than 2 cm become one, finer than the shadow map can show. skip: groups that move by themselves */
const plainly = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
export function outline(group, layer, skip = []) {
  group.updateWorldMatrix(true, true); const back = group.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), P = [], I = [], ids = new Map(), seen = new Set(), C = .02
  const walk = o => { if (skip.includes(o)) return; if (o.isMesh && o.castShadow) { o.castShadow = false; M.multiplyMatrices(back, o.matrixWorld); const g = o.geometry, p = g.attributes.position, n = g.index ? g.index.count : p.count, at = i => { v.fromBufferAttribute(p, g.index ? g.index.getX(i) : i).applyMatrix4(M); const k = Math.round(v.x / C) + ',' + Math.round(v.y / C) + ',' + Math.round(v.z / C); let q = ids.get(k); if (q === undefined) { ids.set(k, q = ids.size); P.push(v.x, v.y, v.z) } return q }
      for (let i = 0; i < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((x, y) => x - y).join(); if (!seen.has(k)) { seen.add(k); I.push(a, b, c) } } } for (const c of o.children) walk(c) }
  walk(group); if (!I.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = new THREE.Mesh(g, plainly); m.name = 'outline'; m.castShadow = true; m.layers.set(layer); group.add(m)
}
const tv = new THREE.Vector3(), tq = new THREE.Quaternion()
export function makeWheel(id, sp) {
  const root = new THREE.Group(), r = sp.tire.radius, fast = uniform(0), turned = uniform(0), dusty = uniform(.15), on = filth(), body = new THREE.Group(); let tire, glow = { value: 0 }, shocks = [], links = [], feet = []; root.name = id; root.userData.dusty = dusty
  if (sp.model) {
    const g = sp.scene.clone()
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
    const t = g.getObjectByName('tire'); tire = new THREE.Group(); g.updateMatrixWorld(true)
    if (t) { tire.position.y = r; root.add(tire); tire.updateMatrixWorld(true); tire.attach(t) }
    body.add(g)
  } else {
    const b = (BODIES[id] || BODIES.v14)(sp); const y = r + sp.sag, F = b.body.fold, at = around([b.body, b.axle, ...F?.sides || []].flatMap(k => [...k.m.values()].flat()), { R: r, W: sp.tire.width, y }), skin = coat(at, dusty, on); body.add(b.body.build('body', skin, sp.paint)); if (F) feet = F.sides.map((k, i) => { const s = i ? -1 : 1, hinge = new THREE.Group(), o = k.build('pedal', skin, sp.paint); hinge.position.set(s * F.x, F.y, 0); o.position.set(-s * F.x, -F.y, 0); hinge.add(o); body.add(hinge); return { hinge, s, most: F.most } }); root.add(b.axle.build('axle', skin, sp.paint)); glow = b.glow; shocks = b.shocks || []; for (const s of shocks) root.add(s); tire = tyre(sp.tire, b.tire, fast, shade(at, turned, y), on)
    links = (b.links || []).map(l => { const g = l.kit.build('link'); g.position.set(...l.at); body.add(g); return { g, ...l } })
  }
  tire.position.y = r; root.add(tire, body)
  let spin = 0; const sag = sp.model ? 0 : sp.sag
  return {
    id, root, tire, body, spec: sp, /** the shadow of the whole wheel in four plain shapes */ plain(layer) { const own = feet.map(f => f.hinge); for (const h of own) outline(h, layer); outline(body, layer, own); for (const c of [...root.children]) if (c !== body) outline(c, layer) },
    on,
    /** it lies on the ground with the side n (the way the ground looks, in the world) and slides d metres */
    soil(n, d, snow = 0) { if (snow) { on.snowy.value = 1; d *= 1.6 } const v = tv.copy(n).negate().applyQuaternion(tq.copy(root.quaternion).invert()), k = d * .055; for (const a of ['x', 'y', 'z']) { const s = v[a] > 0 ? on.more.value : on.less.value; s[a] = Math.min(snow ? .52 : .62, s[a] + Math.abs(v[a]) * k) } },
    wash(k = 0) { on.more.value.multiplyScalar(k); on.less.value.multiplyScalar(k); on.fouled.value = 1; if (!k) on.snowy.value = on.frost.value = 0 },
    /** the pedals, right and left: 0 down, 1 folded up against the body */
    fold(a, b) { feet.forEach((f, i) => { f.hinge.rotation.z = f.s * f.most * (i ? b : a) }) },
    /** squash: suspension travel in metres from where it rests with a rider, + = compressed */
    set(roll, squash, brake) { const turn = Math.abs(roll - spin) / r, to = Math.min(1, Math.max(0, (turn - .05) / .22)), drop = Math.max(0, sag + squash); fast.value += (to - fast.value) * .2; spin = roll;   // turn: radians since the last picture
      turned.value = tire.rotation.x = -(roll / r) % (Math.PI * 2); body.position.y = -drop; for (const s of shocks) s.step(drop); for (const l of links) l.g.rotation.x = -Math.asin(Math.min(.8, drop * l.ratio / l.arm)); glow.value = brake }
  }
}
