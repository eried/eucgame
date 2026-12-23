// The wheels. A placeholder is built from public/wheels/wheels.json; set "model" there to use a GLB instead (see docs/wheels.md).
import * as THREE from 'three/webgpu'
import { positionLocal, vec3, vec4, float, smoothstep, mix, sin, uniform, normalLocal, texture, uv } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const loadSpecs = () => fetch('wheels/wheels.json').then(r => r.json())
const M = {}
const mat = (k, o) => M[k] ||= new THREE.MeshStandardNodeMaterial(o)
const black = () => mat('black', { color: 0x17181a, roughness: .62, metalness: .15 }), grey = () => mat('grey', { color: 0x4a4d50, roughness: .42, metalness: .55 })
const rubber = () => mat('rubber', { color: 0x141414, roughness: .86 }), white = () => mat('white', { color: 0xd9dcdc, roughness: .36, metalness: .1 })
const blue = () => mat('blue', { color: 0x1c4fd0, roughness: .3, metalness: .25 }), orange = () => mat('orange', { color: 0xf0560c, roughness: .5 }), red = () => mat('red', { color: 0xc4161a, roughness: .4 })
const amber = () => mat('amber', { color: 0xf0a010, roughness: .35 }), steel = () => mat('steel', { color: 0x8d9094, roughness: .32, metalness: .9 }), copper = () => mat('copper', { color: 0xc9713f, roughness: .3, metalness: .85 })

const rbox = (w, h, d, r, x, y, z, rx = 0, ry = 0, rz = 0) => new RoundedBoxGeometry(w, h, d, 2, r).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z))
/** plate from a side outline [z,y]; z runs backwards, so -z is the front */
const plate = (pts, x0, x1, bevel = .006) => {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), g = new THREE.ExtrudeGeometry(s, { depth: Math.abs(x1 - x0) - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, steps: 1 })
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, Math.min(x0, x1) + bevel, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1))
  if (g.attributes.position) { const p = g.index ? g : g; const idx = []; for (let i = 0; i < p.attributes.position.count; i += 3) idx.push(i, i + 2, i + 1); p.setIndex(idx) } // the swap above mirrors the faces
  return g
}
const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'catmullrom', .25), pts.length * 7, r, 8)

class Kit { // gathers geometry by material, one mesh each
  constructor() { this.m = new Map() }
  add(mt, ...gs) { const l = this.m.get(mt) || this.m.set(mt, []).get(mt); for (const g of gs) { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal'].includes(k)) n.deleteAttribute(k); l.push(n) } return this }
  both(mt, f) { return this.add(mt, f(1), f(-1)) }
  build(name) { const o = new THREE.Group(); o.name = name; for (const [mt, l] of this.m) { const h = new THREE.Mesh(mergeGeometries(l), mt); h.castShadow = h.receiveShadow = true; o.add(h) } return o }
}

function tyre({ radius: R, width: W, knobby }, rimMat) {
  const k = new Kit(), pts = [], rim = R * (knobby ? .72 : .70), hw = W / 2
  for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI, c = Math.cos(a), s = Math.sin(a); pts.push(new THREE.Vector2(rim + (R - rim) * Math.pow(s, .62) * (knobby ? .955 : 1), -c * hw * (.82 + .18 * s))) }
  k.add(rubber(), new THREE.LatheGeometry(pts, 56).rotateZ(Math.PI / 2))
  if (knobby) { // tread blocks
    const n = 30, step = Math.PI * 2 / n
    for (let i = 0; i < n; i++) for (const [x, off, w, rr] of [[0, 0, .019, 0], [.021, .5, .015, .004], [-.021, .5, .015, .004], [.034, 0, .012, .014], [-.034, 0, .012, .014]]) k.add(rubber(), new THREE.BoxGeometry(w, .014, .022).translate(x, R - .006 - rr, 0).rotateX((i + off) * step))
  } else { // thin grooves show as raised bands
    for (let i = 0; i < 36; i++) for (const s of [1, -1]) k.add(black(), new THREE.BoxGeometry(.020, .002, .004).rotateZ(-s * .30).rotateY(s * .6).translate(s * .017, R - .0045, 0).rotateX((i + (s > 0 ? .5 : 0)) / 36 * Math.PI * 2))
  }
  k.add(rimMat, new THREE.TorusGeometry(rim * .985, .007, 8, 48).rotateY(Math.PI / 2).translate(hw * .72, 0, 0), new THREE.TorusGeometry(rim * .985, .007, 8, 48).rotateY(Math.PI / 2).translate(-hw * .72, 0, 0))
  k.add(black(), new THREE.CylinderGeometry(rim * .97, rim * .97, W * .55, 40).rotateZ(Math.PI / 2), new THREE.CylinderGeometry(rim * .62, rim * .72, W * .95, 32).rotateZ(Math.PI / 2))
  for (let i = 0; i < 8; i++) for (const s of [1, -1]) k.add(grey(), rbox(.006, rim * .3, .03, .003, s * W * .29, rim * .82, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(i / 8 * Math.PI * 2)))
  return k.build('tire')
}

const lights = () => {
  const head = new THREE.MeshStandardNodeMaterial({ color: 0x222222, roughness: .2 }), tail = new THREE.MeshStandardNodeMaterial({ color: 0x300000, roughness: .3 }), glow = uniform(.5)
  head.emissiveNode = vec3(1, .95, .84).mul(5); tail.emissiveNode = vec3(1, .03, .015).mul(glow.mul(9).add(.6)); return { head, tail, glow }
}

/** Body heights below are measured from the ground with the suspension at rest. Front is -z, right is +x. */
function v14(sp) {
  const { head, tail, glow } = lights(), k = new Kit(), w = sp.size.width / 2
  k.both(black(), s => plate([[-.10, .20], [-.125, .47], [-.09, .56], [.13, .555], [.165, .50], [.165, .20], [.10, .165], [-.05, .165]], s * .052, s * .092))     // battery boxes
  k.add(black(), rbox(.10, .20, .25, .02, 0, .50, .02), rbox(.082, .05, .24, .02, 0, .445, .0))
  k.both(white(), s => plate([[-.175, .33], [-.235, .49], [-.205, .585], [-.12, .605], [-.055, .60], [-.10, .47], [-.115, .335], [-.15, .30]], s * .070, s * .104))  // angled front shell
  k.both(blue(), s => plate([[-.095, .475], [-.055, .600], [.115, .600], [.185, .535], [.185, .475]], s * .062, s * .100))
  k.add(white(), rbox(.15, .02, .26, .008, 0, .607, .03), rbox(.13, .03, .05, .01, 0, .575, -.20, .5))
  k.add(red(), tube([[-.058, .585, -.20], [-.058, .672, -.225], [-.04, .681, -.205], [.04, .681, -.205], [.058, .672, -.225], [.058, .585, -.20]], .0115))
  k.both(red(), s => rbox(.016, .02, .11, .006, s * .05, .575, .215, -.15))
  for (let i = 0; i < 6; i++) k.add(black(), rbox(.10, .004, .05, .001, 0, .552 - i * .011, -.215))
  k.add(black(), rbox(.075, .085, .05, .02, 0, .478, -.205)); k.add(head, rbox(.052, .046, .02, .012, 0, .482, -.228)); k.add(tail, rbox(.10, .022, .014, .005, 0, .553, .197))
  k.both(steel(), s => tube([[s * .062, .48, -.20], [s * .058, .37, -.17], [s * .056, .24, -.11]], .009))
  k.both(black(), s => plate([[-.07, .30], [-.105, .40], [-.10, .475], [-.055, .50], [-.02, .46], [-.03, .37], [-.045, .30]], s * .092, s * .145, .014))                 // pads
  k.both(orange(), s => plate([[-.085, .40], [-.09, .468], [-.055, .487], [-.045, .45], [-.06, .39]], s * .138, s * .153, .004))
  k.both(black(), s => plate([[.055, .37], [.06, .46], [.10, .485], [.135, .46], [.125, .37]], s * .092, s * .14, .014)); k.both(orange(), s => plate([[.105, .39], [.10, .465], [.125, .455], [.122, .39]], s * .132, s * .147, .004))
  k.both(black(), s => rbox(.03, .05, .07, .01, s * .095, .19, 0))
  k.both(black(), s => rbox(.125, .016, .235, .005, s * .165, sp.pedal.height - .008, 0, 0, 0, s * .09)); for (let i = -4; i <= 4; i++) k.both(steel(), s => rbox(.11, .004, .004, .001, s * .165, sp.pedal.height + .003, i * .025, 0, 0, s * .09))
  k.add(black(), plate([[-.17, .435], [-.10, .452], [.10, .452], [.16, .43], [.16, .422], [.10, .441], [-.10, .441], [-.17, .424]], -.045, .045, .002))
  return { body: k.build('body'), rim: copper(), glow }
}
function p6(sp) {
  const { head, tail, glow } = lights(), k = new Kit()
  k.both(grey(), s => plate([[-.165, .235], [-.215, .40], [-.215, .60], [-.17, .628], [.18, .612], [.222, .56], [.205, .22], [.12, .185], [-.11, .185]], s * .050, s * .088))
  k.both(black(), s => plate([[-.13, .245], [-.175, .41], [-.175, .555], [-.15, .575], [.155, .565], [.18, .54], [.165, .235], [.11, .21], [-.09, .21]], s * .086, s * .097, .003))
  k.add(black(), rbox(.10, .17, .34, .02, 0, .555, .0), rbox(.13, .03, .36, .01, 0, .632, .0), rbox(.085, .30, .05, .015, 0, .47, .19))
  k.add(black(), tube([[-.062, .56, -.225], [-.060, .685, -.255], [-.04, .710, -.25], [.04, .710, -.25], [.060, .685, -.255], [.062, .56, -.225]], .014))
  k.both(black(), s => tube([[s * .06, .60, .19], [s * .055, .632, .245], [s * .03, .636, .265]], .012))
  k.both(amber(), s => plate([[-.182, .25], [-.222, .385], [-.205, .385], [-.165, .25]], s * .060, s * .091, .002)); k.both(amber(), s => plate([[.197, .26], [.216, .385], [.226, .385], [.208, .26]], s * .060, s * .091, .002))
  k.add(black(), rbox(.09, .20, .04, .015, 0, .53, -.215)); k.add(head, rbox(.056, .052, .02, .014, 0, .585, -.236)); k.add(amber(), rbox(.024, .024, .012, .004, 0, .522, -.238)); k.add(tail, rbox(.095, .03, .014, .006, 0, .565, .222))
  k.both(black(), s => plate([[-.03, .32], [-.095, .40], [-.12, .49], [-.10, .525], [-.045, .525], [-.02, .46], [.005, .40], [.0, .345]], s * .095, s * .142, .015)); k.both(orange(), s => rbox(.006, .10, .010, .002, s * .144, .455, -.085, -.35))
  k.both(black(), s => plate([[.035, .42], [.055, .52], [.085, .53], [.115, .50], [.125, .425], [.09, .405]], s * .095, s * .138, .015)); k.both(black(), s => plate([[-.05, .275], [-.055, .31], [-.01, .335], [.03, .325], [.02, .29]], s * .095, s * .135, .01))
  k.both(black(), s => rbox(.03, .045, .09, .01, s * .092, .205, 0))
  k.both(black(), s => rbox(.125, .016, .25, .005, s * .160, sp.pedal.height - .008, 0, 0, 0, s * .16)); k.both(orange(), s => rbox(.006, .008, .23, .002, s * .222, sp.pedal.height + .006, 0)); for (let i = -4; i <= 4; i++) k.both(steel(), s => rbox(.10, .004, .004, .001, s * .160, sp.pedal.height + .003, i * .026, 0, 0, s * .16))
  k.add(black(), plate([[-.19, .505], [-.11, .528], [.11, .528], [.20, .50], [.20, .49], [.11, .517], [-.11, .517], [-.19, .492]], -.046, .046, .002))
  return { body: k.build('body'), rim: orange(), glow }
}

/** root: origin at the tyre contact point, upright. tire spins about x at axle height, body rides on the suspension. */
export async function makeWheel(id, sp) {
  const root = new THREE.Group(), r = sp.tire.radius; let tire, body, glow = { value: 0 }
  if (sp.model) {
    const g = (await new GLTFLoader().loadAsync('wheels/' + sp.model)).scene
    g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
    const t = g.getObjectByName('tire'); tire = new THREE.Group(); body = new THREE.Group(); g.updateMatrixWorld(true)
    if (t) { tire.position.y = r; root.add(tire); tire.updateMatrixWorld(true); tire.attach(t) }
    body.add(g)
  } else { const b = id === 'p6' ? p6(sp) : v14(sp); body = b.body; glow = b.glow; tire = tyre(sp.tire, b.rim) }
  tire.position.y = r; root.add(tire, body)
  let spin = 0
  return {
    id, root, tire, body, spec: sp,
    /** squash: suspension travel in metres, + = compressed */
    set(roll, squash, brake) { spin = roll; tire.rotation.x = -(roll / r) % (Math.PI * 2); body.position.y = -squash; glow.value = brake }
  }
}
