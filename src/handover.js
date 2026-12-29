// Putting the food into the bag and taking it out again: a few quick pictures, not a polished film. The courier squats behind the bag on the pavement.
// Local space: metres, the bag stands at 0, the rider behind it at +z looks to -z. The lid opens to the left.
import * as THREE from 'three/webgpu'
import { positionGeometry as pg, normalGeometry, uv, vec3, float, abs, max, min, length, vec2, mix, smoothstep, step, mx_noise_float, texture, fract, normalLocal, transformNormalToView, normalize } from 'three/tsl'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, lerp, smooth, noise } from './util.js'
import { squat } from './rider.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), B = { w: .43, h: .42, d: .36, t: .013 }, col = c => { const q = new THREE.Color(c); return vec3(q.r, q.g, q.b) }
const mesh = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; return q }, plain = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q }
/** a bumpy surface: h is a height made from a place, k how strong */
const bumpy = (h, k, e = .0022) => { const p = pg, a = h(p), g = vec3(h(p.add(vec3(e, 0, 0))).sub(a), h(p.add(vec3(0, e, 0))).sub(a), h(p.add(vec3(0, 0, e))).sub(a)).div(e).mul(k); return transformNormalToView(normalize(normalLocal.sub(g.sub(normalLocal.mul(g.dot(normalLocal)))))) }
const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }

/** the bag with its lid: cloth outside, silver foil inside */
function openBag({ name, color, ink }) {
  const g = new THREE.Group(), T = col(color), weave = mx_noise_float(pg.mul(420)).mul(.5).add(.5), fold = mx_noise_float(pg.mul(vec3(9, 5, 9))), W = B.w / 2, D = B.d / 2, cloth = T.mul(weave.mul(.18).add(.56)).mul(fold.mul(.16).add(1))
  const crease = p => abs(mx_noise_float(p.mul(vec3(21, 13, 21)))).pow(.6).add(abs(mx_noise_float(p.mul(vec3(64, 40, 64)).add(3))).pow(.7).mul(.30)), foil = vec3(.74, .76, .78).mul(crease(pg).mul(.22).add(.80))
  const mat = inside => { const m = new THREE.MeshStandardNodeMaterial(); m.colorNode = mix(cloth, foil, inside); m.metalnessNode = inside.mul(.72); m.roughnessNode = mix(float(.72).add(weave.mul(.14)), float(.34), inside); m.normalNode = bumpy(crease, inside.mul(.0052)); return m }
  const ring = (w, d, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.quadraticCurveTo(w, -d, w, -d + r); s.lineTo(w, d - r); s.quadraticCurveTo(w, d, w - r, d); s.lineTo(-w + r, d); s.quadraticCurveTo(-w, d, -w, d - r); s.lineTo(-w, -d + r); s.quadraticCurveTo(-w, -d, -w + r, -d); return s }
  const sleeve = (h, t = B.t) => { const s = ring(W, D, .035), i = ring(W - t, D - t, .025); s.holes.push(new THREE.Path(i.getPoints(8).reverse())); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2) }
  const edge = (x, z) => { const q = vec2(abs(x).sub(W - .035), abs(z).sub(D - .035)); return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(.035) }, within = step(edge(pg.x, pg.z), -B.t * .6), slab = (y, h, r = .035) => new THREE.ExtrudeGeometry(ring(W, D, r), { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(0, y, 0)
  g.add(mesh(mergeGeometries([plain(sleeve(B.h)), plain(slab(0, .012).scale(.97, 1, .97))]), mat(within)))
  const black = new THREE.MeshStandardNodeMaterial({ color: 0x121315, roughness: .8 }), loop = (y, r) => { const a = W + .003, d = D + .003, q = .03, p = [[-a + q, -d], [a - q, -d], [a, -d + q], [a, d - q], [a - q, d], [-a + q, d], [-a, d - q], [-a, -d + q]].map(([x, z]) => V(x, y, z)); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true, 'catmullrom', .2), 90, r, 6, true) }
  g.add(mesh(mergeGeometries([loop(B.h - .003, .0055), loop(.03, .004), new THREE.BoxGeometry(.03, B.h - .10, .004).translate(-.12, B.h / 2, D + .004), new THREE.BoxGeometry(.03, B.h - .10, .004).translate(.12, B.h / 2, D + .004)].map(plain)), black))
  const t = paint(512, 256, q => { q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '800 168px Roboto, Arial, sans-serif'; q.fillText(name, 256, 132, 490) }), word = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); word.colorNode = col(ink).mul(.60); word.opacityNode = texture(t, uv()).a; const label = mesh(new THREE.PlaneGeometry(.30, .15).rotateY(Math.PI).translate(0, .22, -D - .002), word); label.castShadow = false; g.add(label)
  // the lid turns about its left edge
  const lid = new THREE.Group(); lid.position.set(-W, B.h, 0); g.add(lid); const top = mergeGeometries([plain(sleeve(.040)), plain(slab(.034, .012))]).translate(W, .003, 0), low = step(pg.y, .036).mul(step(edge(pg.x.sub(W), pg.z), -B.t * .6)); lid.add(mesh(top, mat(low)))
  lid.add(mesh(mergeGeometries([new THREE.TorusGeometry(.052, .008, 7, 22, Math.PI).translate(W, .046, 0), new THREE.BoxGeometry(.012, .010, .05).translate(2 * W + .006, .012, 0)].map(plain)), black)); g.userData.lid = lid; return g
}

/** brown paper with a folded top, two paper handles and the receipt stapled on */
function paperBag(name, k = 1) {
  const g = new THREE.Group(), W = .235 * k, H = .275 * k, D = .145 * k, box = new THREE.BoxGeometry(W, H, D, 26, 30, 16).translate(0, H / 2, 0), p = box.attributes.position
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const u = y / H, pinch = smooth(.62, .97, u), side = Math.abs(x) / (W / 2); z *= 1 - pinch * .86; x *= 1 + .02 * Math.sin(u * 3); if (side > .98) x -= Math.sign(x) * (1 - Math.abs(z) / (D / 2 * (1 - pinch * .86) + 1e-4)) * .020 * smooth(.15, .9, u)
    const n = (noise(x * 38 + 7, y * 31 + z * 23) - .5) * .008 + (noise(x * 90, y * 80 + z * 70 + 9) - .5) * .003; p.setXYZ(i, x + n * (side > .98 ? 1 : .3), y, z + n * (Math.abs(z) > .01 ? Math.sign(z) : 1)) } box.computeVertexNormals()
  const kraft = new THREE.MeshStandardNodeMaterial({ roughness: .86, side: THREE.DoubleSide }), fibre = mx_noise_float(pg.mul(vec3(260, 38, 260))).mul(.5).add(.5), crush = p => abs(mx_noise_float(p.mul(vec3(15, 10, 15)))).pow(.55).add(abs(mx_noise_float(p.mul(46))).pow(.7).mul(.28)); kraft.colorNode = vec3(.47, .315, .175).mul(fibre.mul(.16).add(.90)).mul(crush(pg).mul(.16).add(.90)); kraft.normalNode = bumpy(crush, .0034)
  const handle = z => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.045 * k, H - .015, z), V(-.043 * k, H + .035, z), V(-.022 * k, H + .062, z * .4), V(.022 * k, H + .062, z * .4), V(.043 * k, H + .035, z), V(.045 * k, H - .015, z)]), 40, .0032, 7)
  g.add(mesh(mergeGeometries([plain(box), plain(new THREE.BoxGeometry(W * 1.0, .020, .020).translate(0, H - .008, 0)), plain(handle(.012)), plain(handle(-.012))]), kraft))
  const t = paint(256, 380, (q, w, h) => { q.fillStyle = '#f3f1ea'; q.fillRect(0, 0, w, h); q.fillStyle = '#15161a'; q.textAlign = 'center'; q.font = '700 36px Roboto, Arial, sans-serif'; q.fillText(name, w / 2, 58, 228); q.font = '400 20px Roboto, Arial, sans-serif'; q.fillText('Order 1' + (name.length * 37 % 90 + 10), w / 2, 92); for (let i = 0; i < 8; i++) { q.fillStyle = '#7c7f86'; q.fillRect(26, 122 + i * 21, 86 + (i * 53) % 74, 6); q.fillRect(192, 122 + i * 21, 36, 6) } q.fillStyle = '#15161a'; for (let i = 0; i < 38; i++) q.fillRect(30 + i * 5.2, 308, (i * 7) % 3 + 1.3, 46) }), slip = new THREE.MeshStandardNodeMaterial({ roughness: .7, side: THREE.DoubleSide }); slip.colorNode = texture(t, uv()).rgb.mul(.82)
  const s = new THREE.PlaneGeometry(.078, .115, 8, 10), q = s.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, .006 * Math.sin(q.getY(i) * 28 + 1) ** 2 + .003); g.add(mesh(s.rotateY(Math.PI).rotateZ(.05).translate(.03, H * .50, -D / 2 - .004), slip)); g.userData = { h: H, w: W, grip: H + .050 }; return g
}
/** a flat box, 30 cm */
function pizzaBox(name, [back, ink], i) {
  const g = new THREE.Group(), S = .300, H = .042, box = new RoundedBoxGeometry(S, H, S, 2, .0035).translate(0, H / 2, 0), m = new THREE.MeshStandardNodeMaterial({ roughness: .78 }), flute = fract(pg.x.add(pg.z).mul(170)).sub(.5).abs().mul(2), side = smoothstep(.75, .5, abs(normalGeometry.y)), seam = smoothstep(.0016, .0006, abs(pg.y.sub(H * .72))).mul(side)
  m.colorNode = mix(vec3(.62, .57, .48), vec3(.50, .37, .235).mul(flute.mul(.10).add(.92)), side).mul(mx_noise_float(pg.mul(vec3(190, 30, 190))).mul(.05).add(1)).mul(seam.mul(-.72).add(1)); g.add(mesh(box, m))
  const t = paint(768, 768, (q, w) => { q.fillStyle = '#d9cfba'; q.fillRect(0, 0, w, w); q.fillStyle = back; q.beginPath(); q.arc(w / 2, w / 2, 300, 0, 7); q.fill(); q.strokeStyle = back; q.lineWidth = 10; q.beginPath(); q.arc(w / 2, w / 2, 330, 0, 7); q.stroke(); q.fillStyle = ink; q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = '800 124px Roboto, Arial, sans-serif'; q.fillText(name, w / 2, w / 2 - 14, 520); q.font = '500 38px Roboto, Arial, sans-serif'; q.fillText('hot from the oven', w / 2, w / 2 + 84); q.strokeStyle = '#1b2a5a'; q.lineWidth = 7; q.lineCap = 'round'; q.beginPath(); for (let a = 0; a < 3; a++) { q.moveTo(604 + a * 26, 690); q.lineTo(616 + a * 26 + i * 3, 648) } q.stroke() }), top = new THREE.MeshStandardNodeMaterial({ roughness: .62 }); top.colorNode = texture(t, uv()).rgb.mul(.86)
  g.add(mesh(new THREE.PlaneGeometry(S - .012, S - .012).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, H + .0006, 0), top)); g.userData = { h: H, w: S, flat: true }; return g
}
/** two paper cups in a cardboard tray */
function cups() {
  const g = new THREE.Group(), kraft = new THREE.MeshStandardNodeMaterial({ roughness: .9 }); kraft.colorNode = vec3(.40, .33, .27).mul(mx_noise_float(pg.mul(210)).mul(.16).add(.95)); g.add(mesh(new RoundedBoxGeometry(.21, .040, .115, 3, .012).translate(0, .020, 0), kraft))
  const paper = new THREE.MeshStandardNodeMaterial({ roughness: .55 }), band = smoothstep(.050, .052, pg.y).mul(smoothstep(.104, .102, pg.y)); paper.colorNode = mix(vec3(.78, .76, .72), vec3(.36, .235, .14).mul(fract(pg.y.mul(1).add(pg.x.atan(pg.z).mul(14))).sub(.5).abs().mul(.35).add(.85)), band); const lid = new THREE.MeshStandardNodeMaterial({ color: 0x17181a, roughness: .35 })
  for (const s of [-1, 1]) { const a = mesh(new THREE.CylinderGeometry(.041, .029, .125, 40).translate(0, .070, 0), paper), b = mesh(mergeGeometries([plain(new THREE.CylinderGeometry(.0425, .0435, .008, 40).translate(0, .135, 0)), plain(new THREE.CylinderGeometry(.034, .037, .010, 40).translate(0, .143, 0))]), lid); a.position.x = b.position.x = s * .052; g.add(a, b) } g.userData = { h: .148, w: .21 }; return g
}
const pile = (food, from) => food === 'coffee' ? [cups()] : food === 'pizza' || food === 'pizzas' ? Array.from({ length: food === 'pizza' ? 1 : 3 }, (_, i) => pizzaBox(from.name, from.sign || ['#c8102e', '#fff'], i)) : [paperBag(from.name, food === 'burger' ? .82 : food === 'hotdogs' ? .88 : 1)]

/** how it is filmed. above: one steady look down into the bag. cuts: lid, food, lid, each from its own side. inside: the camera lies in the bag and looks up */
export const STYLES = ['above', 'cuts', 'inside']
const OPEN = .50, SHUT = .46, OUTSIDE = [V(.40, .80, .10), V(.02, .62, .0)], path = (a, b, c, u) => { const v = 1 - u; return V(v * v * a.x + 2 * u * v * b.x + u * u * c.x, v * v * a.y + 2 * u * v * b.y + u * u * c.y, v * v * a.z + 2 * u * v * b.z + u * u * c.z) }
export class Handover {
  constructor(scene, company) { this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.bag = openBag(company); this.root.add(this.bag); this.items = []; this.on = false }
  /** the things of an order, kept for the next time */
  made(food, from) { const key = food + from.name, m = this.all ||= new Map(); if (!m.has(key)) { const p = pile(food, from); for (const o of p) this.root.add(o); m.set(key, p) } return m.get(key) }
  /** one of everything in sight, so the graphics card knows it all before the first scene */
  warm(on) { this.root.visible = on; this.root.scale.setScalar(1); for (const f of ['burgers', 'pizza', 'coffee']) for (const o of this.made(f, { name: 'Pizza Hut' })) o.visible = on }
  /** out: false puts the food in, true takes it out. at: { x, y, z, h } on the ground, h: which way the rider looks */
  play({ food, from, out = false, style = 'cuts', at }) {
    for (const o of this.items) o.visible = false; this.items = this.made(food, from)
    this.root.position.set(at.x, at.y, at.z); this.root.rotation.set(0, -at.h, 0); this.root.updateMatrixWorld(true); this.out = out; this.style = style; this.t = 0; this.each = this.items.length > 1 ? .66 : 1.12; this.end = OPEN + this.items.length * this.each + SHUT; this.on = this.root.visible = true; this.shot = -1; this.floor = this.items.map((o, i) => .014 + this.items.slice(0, i).reduce((s, q) => s + q.userData.h + .001, 0)); this.fist = !this.items[0].userData.flat && food !== 'coffee'; this.step(0); return this.end
  }
  stop() { this.on = this.root.visible = false; for (const o of this.items) o.visible = false }
  /** true while it runs */
  step(dt) {
    if (!this.on) return false; const t = this.t += dt, n = this.items.length, k = clamp(Math.floor((t - OPEN) / this.each), 0, n - 1), u = clamp((t - OPEN - k * this.each) / this.each), late = t - (this.end - SHUT), W = B.w / 2
    const a = Math.min(smooth(.04, OPEN - .04, t), 1 - smooth(.02, SHUT - .10, late)) * 3.55; this.bag.userData.lid.rotation.z = a; const edge = V(-W + B.w * Math.cos(a), B.h + B.w * Math.sin(a), .02)
    const R = this.hR = V(.26, .55, .20), L = this.hL = V(-.30, .52, .20); this.bow = .35; this.k = k
    for (let i = 0; i < n; i++) { const j = this.out ? n - 1 - i : i, o = this.items[j], q = o.userData, rest = V((j % 2 ? 1 : -1) * .006 * (n > 1), this.floor[j], (j % 3 - 1) * .005), over = V(0, .66, .02), away = V(this.fist ? .46 : .10, .80, this.fist ? .02 : .60); let at = rest, seen = true, held = false
      if (!this.out) { const drop = q.flat ? .20 : .06; if (i > k || t < OPEN) seen = i === 0 && t > OPEN - .02; if (i >= k) { const top = V(rest.x, rest.y + drop, rest.z), e = smooth(0, .66, u); held = i === k && u < .66 && late < 0; at = u < .66 ? path(away, over, top, e) : V(rest.x, Math.max(rest.y, top.y - 9.81 * .5 * ((u - .66) * this.each) ** 2 * 1.6), rest.z) } }
      else if (i < k || late > 0) seen = false; else if (i === k && t > OPEN) { held = u > .30 && u < 1; at = u < .34 ? rest : path(rest, over, away, smooth(.34, 1, u)) }
      o.visible = seen; o.position.copy(at); o.rotation.set(0, q.flat ? (j - 1) * .03 : -.05, held && this.fist ? Math.sin(t * 9) * .035 : 0)
      if (i === k && late < 0 && t > OPEN - .16) { const h = held ? 1 : 0, s = q.w / 2 + .012, g = q.flat ? q.h * .5 : q.h * .45, far = this.out ? u < .34 ? smooth(.34, 0, u) : 0 : smooth(.66, .92, u); const lift = V(0, far * .34, far * .16)
        if (this.fist) { R.set(at.x, at.y + q.grip, at.z).add(lift.multiplyScalar(.6)); L.set(-W - .02, B.h + .03, .10) } else { R.set(at.x + s, at.y + g, at.z + .03).add(lift); L.set(at.x - s, at.y + g, at.z + .03).add(lift); R.x += far * .03; L.x -= far * .03 } this.bow = lerp(.35, 1, smooth(.70, .20, R.y)); this.h = h } }
    if (a > .02 && a < 2.1 && (t < OPEN || late > 0)) L.copy(edge).add(V(.0, .015, .05)); else if (late > SHUT - .16) L.set(.02, B.h + .07, .06); if (late > SHUT - .14) this.bag.scale.y = 1 - .02 * Math.sin(Math.PI * clamp((late - SHUT + .14) / .14)); else this.bag.scale.y = 1
    if (t >= this.end) { this.stop(); return false } return true
  }
  /** puts the body behind the bag */
  pose(P) { squat(P, { R: this.hR, L: this.hL, bow: this.bow, t: this.t }); const q = this.root.quaternion, o = this.root.position; for (let i = 0; i < P.p.length; i++) { P.p[i].applyQuaternion(q).add(o); P.q[i].premultiply(q) } }
  /** the camera; true when the picture jumps to another side */
  look(cam) {
    const t = this.t, late = t > this.end - SHUT, tall = smooth(1.15, .65, cam.aspect), low = [V(.62, .60, -.98), V(-.02, .40, .05), 38], high = [V(.20, 1.10, -.60), V(0, .27, .02), 40], from = [V(-.72, .84, -.72), V(.02, .34, .04), 38]; let s, i
    const u = (t - OPEN - this.k * this.each) / this.each, in1 = this.style === 'inside' && (this.out ? this.k === this.items.length - 1 && t > OPEN + this.k * this.each && u > .30 && !late : this.k === 0 && u < .70)      // until the food lies on the lens
    if (in1) { s = [V(.03, .030, -.02), V(0, 1, .05), 88]; i = 0 } else if (this.style === 'above') { s = high; i = 0 } else if (t < OPEN) { s = low; i = 0 } else if (late) { s = low; i = 9 } else { i = 1 + this.k; s = this.k % 2 ? from : high }
    const jump = i !== this.shot; this.shot = i; const p = s[0].clone(), a = s[1].clone(), sway = .008; p.x += (noise(t * 1.3, 2) - .5) * sway * 2; p.y += (noise(t * 1.1, 5) - .5) * sway; if (!in1) p.sub(a).multiplyScalar(1 - .05 * t / this.end + tall * .80).add(a)
    cam.position.copy(this.root.localToWorld(p)); cam.up.set(0, 1, 0); if (in1) cam.up.set(0, 0, 1).applyQuaternion(this.root.quaternion).negate(); cam.lookAt(this.root.localToWorld(a)); cam.fov = s[2]; cam.near = .012; cam.updateProjectionMatrix(); return jump
  }
}
