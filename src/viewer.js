// Dev view of the rider and the wheels: /viewer.html?wheel=p6&lean=1&roll=0.4
import * as THREE from 'three/webgpu'
import { makeSky, makeSun, SUN } from './sky.js'
import { loadSpecs, makeWheel } from './wheel.js'
import { loadShoes } from './shoes.js'
import { PARTS, RiderMesh, loadRider, loadHelmet, LOOKS, FORMS, riderMaterials, Poser } from './rider.js'
const q = Object.fromEntries(new URLSearchParams(location.search)), n = (k, d) => +(q[k] ?? d)
const renderer = new THREE.WebGPURenderer({ canvas: document.getElementById('c'), antialias: true }); renderer.setSize(innerWidth, innerHeight, false); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.ACESFilmicToneMapping; await renderer.init()
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, .1, 9000), tl = new THREE.TextureLoader()
const load = (u, s) => tl.loadAsync(u).then(t => { if (s) t.colorSpace = THREE.SRGBColorSpace; return t })
await makeSky(scene, renderer, load); const sun = makeSun(scene, { near: 2048, far: 1024 })
const T = { leatherN: await load('assets/tex/leather_n.avif'), linenN: await load('assets/tex/linen_n.avif'), denimN: await load('assets/tex/denim_n.avif'), denimD: await load('assets/tex/denim_d.avif', true) }; for (const k in T) T[k].wrapS = T[k].wrapT = THREE.RepeatWrapping
const fl = new THREE.Mesh(new THREE.CircleGeometry(30, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: 0x55524e, roughness: .9 })); fl.receiveShadow = true; scene.add(fl)
await loadRider(); await loadHelmet(); const specs = await loadSpecs(), t0 = performance.now(), mats = riderMaterials(T, LOOKS[q.look || 'black'], await loadShoes(q.look, load, !!q.low, n('used', 0))), wheels = {}, rm = new RiderMesh(scene, mats)
for (const k in specs) { wheels[k] = makeWheel(k, { ...specs[k], livery: k === 'p6' && q.look === 'gio' && 'gio' }); scene.add(wheels[k].root) }
for (const [k, o] of Object.entries(JSON.parse(q.more || '{}'))) { wheels[k] = makeWheel(o.id, { ...specs[o.id], ...o }); wheels[k].spec ||= specs[o.id]; scene.add(wheels[k].root) }   // the same wheel in other paint
console.log('build', performance.now() - t0 | 0, 'tris', rm.meshes.map(m => m.geometry.index.count / 3 | 0).join())
window.rm = rm; window.THREE = THREE; window.TSL = await import('three/tsl')
window.view = async (o) => {
  const w = wheels[o.wheel || 'v14'], P = new Poser(), r = { spec: w.spec, v: 10, lean: 0, roll: 0, wheelRoll: 0, wheelYaw: 0, wobble: 0, wobPhase: 0, yawRate: 0, bump: 0, squash: 0, pitch: 0, heading: 0, x: 0, y: 0, z: 0, airborne: false, ...o, form: FORMS[o.form] }
  if (o.build) rm.build = o.build
  for (let i = 0; i < 200; i++) P.update(r, 1 / 60)
  if (o.arms !== undefined) for (const [i, k] of [[3, 1], [5, -1]]) { // arms out by this many degrees, straight, as after a fall
    const q = P.pose.q[1].clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), k * (o.arms - 40) * Math.PI / 180)), a = PARTS[i].a, b = PARTS[i].b; P.pose.q[i].copy(q); P.pose.q[i + 1].copy(q); P.pose.p[i + 1].set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).applyQuaternion(q).add(P.pose.p[i]) }
  rm.apply(P.pose); rm.air.wind.value.set(0, 0, r.v); rm.air.blow.value = o.t ?? 3; rm.group.visible = !o.bare; rm.meshes.forEach(m => { m.visible = !(o.hide || []).includes(m.name) && (!o.only || o.only.includes(m.name)) }); for (const k in wheels) wheels[k].root.visible = wheels[k] === w; w.root.quaternion.copy(r.wheelQ); w.fold(o.fold ?? 0, o.fold ?? 0); w.set(o.spin ?? 0, r.squash, o.brake ?? .1)
  const a = o.az ?? .6, d = o.d ?? 4.2, h = o.h ?? 1.2; camera.position.set(Math.sin(a) * d, h, Math.cos(a) * d); camera.lookAt(0, o.ty ?? .85, 0); sun.follow(new THREE.Vector3(0, 0, 0))
  renderer.render(scene, camera); await renderer.backend.device.queue.onSubmittedWorkDone()
}
if (q.phone) { const { App } = await import('./app.js'), { makePhone } = await import('./phone.js'); await Promise.all([400, 500, 700].map(w => new FontFace('Roboto', `url(assets/font/roboto-latin-${w}-normal.woff2)`, { weight: w }).load().then(f => document.fonts.add(f))))
  const app = window.app = new App(specs, { play() { app.go('scan') }, connect() {}, sound() {}, units() {}, quality() {} }, () => ({ units: 'km/h', best: '--', top: '--', last: '--', rides: '0', falls: '0', trip: '0.0 km', odo: '0 km', quality: 'High', sound: ['volume_up', 'Sound on'], tracks: [], phone: false })), ph = window.ph = await makePhone(T, app.c, renderer); scene.add(ph.root); ph.root.position.set(0, 1.4, 0)
  window.hold = async (o = {}) => { if (o.grip) ph.fit(o.grip); rm.group.visible = false; for (const k in wheels) wheels[k].root.visible = false; app.update(o.t ?? 0); app.dirty = true; app.update(0); ph.tex.needsUpdate = true; ph.root.rotation.set(-(o.tilt ?? .35), o.yaw ?? 0, 0, 'YXZ'); const d = o.d ?? .30, a = o.az ?? 0, e = o.el ?? .35; camera.near = .02; camera.fov = 40; camera.updateProjectionMatrix(); camera.position.set(Math.sin(a) * Math.cos(e) * d, 1.4 + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d); camera.lookAt(o.x ?? 0, 1.4 + (o.y ?? 0), 0); sun.follow(new THREE.Vector3(0, 1.2, 0)); renderer.render(scene, camera); await renderer.backend.device.queue.onSubmittedWorkDone() } }
window.ready = true
