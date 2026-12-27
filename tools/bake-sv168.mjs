// Assembles the SV168 CAD (svland exploded OBJs, millimetres) into a GLB the game can load.
// CAD: axle +Z, up +X (the lid and the radiator sit there), forward +Y (front fender).
// Game: metres, origin on the tyre contact, up +Y, front -Z. The spinning part is named tire.
// The right pedal is stored folded against the wheel; it is laid out to match the left one.
// Run: node tools/bake-sv168.mjs [parts-dir]
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import * as THREE from 'three/webgpu'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
if (typeof FileReader === 'undefined') globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(b => { this.result = b; this.onloadend() }) } }

const dir = process.argv[2] || '/Users/eddubnitsky/svland/public/media/exploded/parts'
const out = new URL('../public/wheels/sv168.glb', import.meta.url)

const mat = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
const CARBON = mat(0x1c1e22, 0.28, 0.35)
const ALU = mat(0xa3a8ad, 0.38, 0.82)
const STEEL = mat(0x8e949a, 0.32, 0.9)
const BLACK = mat(0x141516, 0.55, 0.2)
const RUBBER = mat(0x141414, 0.9, 0)

function kind(name) {
  if (name === 'motor') return RUBBER
  if (/^korpus|^krylo|^bryzgovik|^bamper|^verhnyaya-kryshka/.test(name)) return CARBON
  if (/^pedal|^kronshtein/.test(name)) return BLACK
  if (/^controller|^bipper|^kontr-/.test(name)) return BLACK
  if (/^homut|^kreplenie|^shtucer|^radiator|^arka|^stoika|^pero|^ugolok|^verhnyaya-plita/.test(name)) return ALU
  return STEEL
}

function parseObj(file) {
  const pos = [], ix = []
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (line.startsWith('v ')) pos.push(line.trim().split(/\s+/).slice(1, 4).map(Number))
    else if (line.startsWith('f ')) {
      const v = line.trim().split(/\s+/).slice(1).map(s => parseInt(s, 10) - 1)
      for (let i = 1; i < v.length - 1; i++) ix.push(v[0], v[i], v[i + 1])
    }
  }
  return { pos, ix }
}

const left = parseObj(join(dir, 'pedal-2.obj'))
let leftTop = -Infinity
for (const p of left.pos) leftTop = Math.max(leftTop, p[0])

/** the right pedal is a vertical plate. Lay it out to +Z, then lift it to the left pedal's top */
function unfoldRight(pos) {
  let hx = Infinity, hz = Infinity
  for (const p of pos) { hx = Math.min(hx, p[0]); hz = Math.min(hz, p[2]) }
  const out = pos.map(([x, y, z]) => [hx - (z - hz), y, hz + (x - hx)])
  let top = -Infinity
  for (const p of out) top = Math.max(top, p[0])
  const lift = leftTop - top
  for (const p of out) p[0] += lift
  return out
}

// motor disc: axle at CAD origin, up is +X, ground is the bottom of the tyre, midline of the disc on Z
const motor = parseObj(join(dir, 'motor.obj'))
let ground = Infinity, z0 = Infinity, z1 = -Infinity
for (const p of motor.pos) { ground = Math.min(ground, p[0]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]) }
const midZ = (z0 + z1) / 2
const toGame = (x, y, z) => [((z - midZ) / 1000), ((x - ground) / 1000), (-y / 1000)]

function meshFrom(file, material, name) {
  let { pos, ix } = parseObj(file)
  if (name === 'pedal') pos = unfoldRight(pos)
  const g = new THREE.BufferGeometry()
  const arr = new Float32Array(pos.length * 3)
  for (let i = 0; i < pos.length; i++) { const q = toGame(...pos[i]); arr[i * 3] = q[0]; arr[i * 3 + 1] = q[1]; arr[i * 3 + 2] = q[2] }
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, material)
  m.name = name
  m.castShadow = m.receiveShadow = true
  return m
}

const root = new THREE.Group()
root.name = 'sv168'
let tris = 0
for (const file of readdirSync(dir)) {
  if (!file.endsWith('.obj')) continue
  const name = file.replace(/\.obj$/, '')
  const m = meshFrom(join(dir, file), kind(name), name === 'motor' ? 'tire' : name)
  tris += m.geometry.index.count / 3
  root.add(m)
}

/** mirror in game space. odd number of axis flips reverses the winding */
function mirror(mesh, name, axes) {
  const g = mesh.geometry.clone(), p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setXYZ(i, axes[0] * p.getX(i), axes[1] * p.getY(i), axes[2] * p.getZ(i))
  if (axes.reduce((n, a) => n * a, 1) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const a = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = a } }
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, mesh.material); m.name = name; m.castShadow = m.receiveShadow = true
  return m
}
const handle = root.getObjectByName('bamper-ruchka'), corner = root.getObjectByName('nizhnii-bamper')
root.add(mirror(handle, 'bamper-ruchka-rear', [1, 1, -1]))
for (const [nx, nz] of [[-1, 1], [1, -1], [-1, -1]]) root.add(mirror(corner, `nizhnii-bamper-${nx}${nz}`, [nx, 1, nz]))
const box = new THREE.Box3().setFromObject(root)
console.log('parts', root.children.length, 'tris', tris)
console.log('size m', box.getSize(new THREE.Vector3()).toArray().map(v => +v.toFixed(3)))
console.log('min', box.min.toArray().map(v => +v.toFixed(3)), 'max', box.max.toArray().map(v => +v.toFixed(3)))

const exporter = new GLTFExporter()
const glb = await exporter.parseAsync(root, { binary: true })
writeFileSync(out, Buffer.from(glb))
console.log('wrote', out.pathname, (glb.byteLength / 1e6).toFixed(2), 'MB')
