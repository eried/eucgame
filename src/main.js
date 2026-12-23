import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { clamp, lerp, damp, smooth, wrapAngle } from './util.js'
import { makeSky, makeSun } from './sky.js'
import { loadGround, makeLand, makeRoad, makeLake } from './terrain.js'
import { makeFlora } from './flora.js'
import { loadSpecs, makeWheel } from './wheel.js'
import { RiderMesh, riderMaterials, Poser } from './rider.js'
import { Ride, Pilot } from './euc.js'
import { Ragdoll } from './ragdoll.js'
import { Traffic } from './traffic.js'
import { Fx } from './fx.js'
import { Sound } from './audio.js'
import { Input } from './input.js'
import { Post } from './post.js'
import { Meter, bench } from './meter.js'
import { Tour } from './tour.js'

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const phone = matchMedia('(pointer: coarse)').matches, tier = Q.get('q') || (phone ? 'low' : 'high')
const TIER = { high: { px: 1.5, grass: 1, trees: 1, near: 2048, far: 8192, post: {}, reach: 1 }, medium: { px: 1, grass: .6, trees: 1, near: 2048, far: 4096, post: { gloom: false }, reach: .8 }, low: { px: 1, grass: .3, trees: .6, near: 1024, far: 4096, post: { gloom: false, rays: false, taps: 5, samples: 4 }, reach: .6 } }[tier]
const START = 60, LAP = R.LENGTH, MPH = .44704
let units = Q.get('units') || (/^en-(US|GB|LR|MM)/.test(navigator.language) ? 'mph' : 'km/h')

// ------------------------------------------------------------------ scene
const canvas = $('c'), renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: Q.has('webgl') })
const fail = e => { $('go').textContent = 'Could not start'; $('tag').textContent = String(e?.message || e); console.error(e) }
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .12, 8000), input = new Input(canvas), sound = new Sound()
let sky, sun, flora, traffic, fx, post, specs, meter, ready = false
const mats = {}, wheels = {}, wheels2 = {}
const me = { poser: new Poser() }, foe = { poser: new Poser(), pilot: new Pilot({ skill: .72, lane: R.LANE * .55 }) }
const S = { mode: 'menu', wheel: Q.get('wheel') === 'p6' ? 'p6' : 'v14', clock: 0, slow: 1, foeT: 0, meT: 0, msg: 0, said: '', cam: { yaw: 0, d: 4, h: 1.5, fov: 60, shake: 0, roll: 0, p: V(), t: V(), hard: true }, crashes: 0, t: 0, best: 0, auto: Q.has('auto') }

async function boot() {
  await renderer.init(); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const tl = new THREE.TextureLoader(), load = (u, s) => tl.loadAsync(u).then(t => { if (s) t.colorSpace = THREE.SRGBColorSpace; return t })
  const step = s => { $('go').textContent = s; return new Promise(r => setTimeout(r, 0)) }
  const [T, sp, ln, dn, dd] = await Promise.all([loadGround(load), loadSpecs(), load('assets/tex/leather_n.jpg'), load('assets/tex/denim_n.jpg'), load('assets/tex/denim_d.jpg', true)])
  for (const t of [ln, dn, dd]) t.wrapS = t.wrapT = THREE.RepeatWrapping; specs = sp
  sky = await makeSky(scene, renderer, load); sun = makeSun(scene, TIER)
  await step('Shaping the land'); makeLand(scene, T); makeRoad(scene, T); makeLake(scene, T, sky.tex)
  await step('Growing trees'); flora = await makeFlora(scene, T, load, TIER)
  await step('Dressing riders'); const cloth = { leatherN: ln, denimN: dn, denimD: dd }
  me.mesh = new RiderMesh(scene, riderMaterials(cloth, { main: 0x1c1f24, trim: 0xf0560c, light: 0xe8e4dc, pants: 0x34373d })); foe.mesh = new RiderMesh(scene, riderMaterials(cloth, { main: 0xd8d6cf, trim: 0x0f6f8c, light: 0x16181c, pants: 0x23262b }))
  for (const k in specs) { wheels[k] = await makeWheel(k, specs[k]); wheels2[k] = await makeWheel(k, specs[k]); scene.add(wheels[k].root, wheels2[k].root) }
  traffic = new Traffic(scene, phone ? 5 : 7); fx = new Fx(scene); post = new Post(renderer, scene, camera, TIER.post); meter = new Meter(renderer, $('stats'), post, tier)
  buildMenu(); $('gpu').textContent = /^intel/i.test(meter.gpu) && !phone ? 'Running on Intel graphics. If this computer has a bigger GPU, set the browser to High performance in the Windows graphics settings.' : meter.gpu.startsWith('WebGL') ? 'No WebGPU here, so this runs on WebGL and is slower.' : ''; setWheel(S.wheel); size(); toMenu(); ready = true
  await step('Warming up'); frame(1 / 60); await renderer.backend.device?.queue.onSubmittedWorkDone(); $('go').textContent = 'Ride'; $('go').disabled = false
  window.ready = true; if (!Q.has('manual')) renderer.setAnimationLoop(loop)
  if (Q.has('tour')) tour = new Tour({ S, me, start, setWheel, want: S.wheel, solids: (x, z) => flora.near(x, z), report: t => { meter.toggle(false); $('stats').hidden = false; $('stats').textContent = t } }, Q.get('tour'))
  if (Q.has('bench')) bench({ S, start, post, renderer, meter, tier, el: $('stats'), seconds: +(Q.get('bench') || 40) })
}
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TIER.px)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post?.cut() }
addEventListener('resize', size)

// ------------------------------------------------------------------ menu and state
const show = v => units === 'mph' ? v / MPH : v * 3.6
function buildMenu() {
  $('pick').innerHTML = Object.entries(specs).map(([k, s]) => `<button role="radio" data-k="${k}"><b>${s.name}</b><span>${units === 'mph' ? s.topMph + ' mph' : Math.round(s.topMph * 1.609) + ' km/h'}, ${s.mass} kg, ${s.torque} N·m</span></button>`).join('')
  $('pick').onclick = e => { const b = e.target.closest('button'); if (b) setWheel(b.dataset.k) }
  $('go').onclick = () => { input.askTilt(); start() }; $('again').onclick = () => { input.askTilt(); again() }; $('home').onclick = toMenu
}
function setWheel(k) {
  S.wheel = k; document.querySelectorAll('#pick button').forEach(b => b.setAttribute('aria-checked', b.dataset.k === k)); me.w = wheels[k]; foe.w = wheels2[k]
  for (const j in wheels) { wheels[j].root.visible = j === k; wheels2[j].root.visible = j === k } me.ride = new Ride(specs[k]); foe.ride = new Ride(specs[k]); place(START)
}
function place(s, lat = R.LANE, v = 0, heading) { me.ride.soc = foe.ride.soc = 1; me.ride.reset(s, lat, v); if (heading !== undefined) me.ride.heading = heading; foe.ride.reset(s + 5, R.LANE * .3); me.doll = null; for (const a of [me, foe]) { a.poser = new Poser(); for (let i = 0; i < 60; i++) a.poser.update(a.ride, 1 / 60) } traffic.reset(s); S.cam.hard = true }
function toMenu() { S.mode = 'menu'; document.body.className = 'menu'; $('end').hidden = true; place(START); post?.cut() }
function start(s = START, lat, v, heading) { sound.start(); sound.next = 0; place(s, lat, v, heading); S.mode = 'ride'; S.clock = S.t = 0; S.meT = S.foeT = 0; S.crashes = 0; S.slow = 1; S.dist0 = 0; document.body.className = ''; $('end').hidden = true; document.activeElement?.blur(); say('') }
/** get up where you fell, on the lane */
function again() { if (S.mode === 'done') return start(); const d = me.ride.dist, soc = me.ride.soc, s = me.ride.s; me.ride.reset(s, R.LANE); me.ride.dist = d; me.ride.soc = soc; me.doll = null; me.poser = new Poser(); for (let i = 0; i < 30; i++) me.poser.update(me.ride, 1 / 60); traffic.reset(s); S.mode = 'ride'; S.slow = 1; S.cam.hard = true; document.body.className = ''; $('end').hidden = true; document.activeElement?.blur() }
input.on.key = c => {
  if (c === 'KeyF') meter?.toggle(); if (c === 'KeyU') { units = units === 'mph' ? 'km/h' : 'mph'; if (specs) { buildMenu(); setMenuChecks() } } if (!ready) return
  if (S.mode === 'menu') { if (c === 'ArrowLeft' || c === 'ArrowRight') setWheel(S.wheel === 'v14' ? 'p6' : 'v14'); if (c === 'Enter' || c === 'Space') start() }
  else if ((S.mode === 'crash' && S.t > 1.4) || S.mode === 'done') { if (c === 'Enter' || c === 'Space') again() } if (c === 'KeyR' && S.mode !== 'menu') start(); if (c === 'KeyN' || c === 'Escape') toMenu()
}
const setMenuChecks = () => document.querySelectorAll('#pick button').forEach(b => b.setAttribute('aria-checked', b.dataset.k === S.wheel))
function say(t, bad, hold = 1.2) { if (t !== S.said) { $('say').textContent = t; S.said = t } $('say').className = t ? 'on' + (bad ? ' bad' : '') : ''; S.msg = hold }

const WHY = { cutout: ['Cutout', 'The motor ran out of torque. Ease off at the first beeps.'], wobble: ['Wobble', 'Fast and straight builds wobble. Carve or brake to clear it.'], scrape: ['Pedal scrape', 'Leaned past the pedal. Let the wheel up when it sparks.'], washout: ['Lost grip', 'Too much lean for loose ground.'], rail: ['Guard rail', 'Look through the bend and brake before it.'], car: ['Hit a car', 'Pass only when the other lane is clear.'], tree: ['Hit a tree', 'Stay on the road.'], rock: ['Hit a rock', 'Stay on the road.'], landing: ['Hard landing', 'Slow down before the drop.'] }
function crash(c) {
  S.mode = 'crash'; document.body.className = 'down'; S.t = 0; S.crashes++; S.slow = .5; S.why = c.why; const r = me.ride; me.doll = new Ragdoll(r.spec); if (!r.wheelQ) me.poser.update(r, 1 / 60); me.doll.start(me.poser, r, c); say(''); sound.hit(c.why === 'car' || c.why === 'rail' ? 12 : 7, c.why === 'car' || c.why === 'rail'); S.cam.shake = 1; S.side = Math.sign(r.lat) || 1
}
function summary() {
  const done = S.mode === 'done', r = me.ride, dl = done ? [['Time', S.meT.toFixed(1) + ' s'], ['Nova', S.foeT ? (S.foeT - S.meT > 0 ? '+' : '−') + Math.abs(S.foeT - S.meT).toFixed(1) + ' s' : '+' + (Math.max(0, me.ride.dist - foe.ride.dist) | 0) + ' m'], ['Falls', S.crashes]] : [['Speed', Math.round(show(r.crash.v)) + ' ' + units], ['Load', Math.round(Math.min(1, r.crash.load) * 100) + '%'], ['Battery', Math.round(r.soc * 100) + '%']]
  $('ewhy').textContent = done ? (!S.foeT || S.foeT > S.meT ? 'You won' : 'Nova won') : WHY[S.why][0]; $('etip').textContent = done ? 'One lap on the ' + r.spec.name + '.' : WHY[S.why][1]
  $('esum').innerHTML = dl.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); $('again').textContent = done ? 'Ride again' : 'Ride on'; $('end').hidden = false; document.body.className = 'over'
}

// ------------------------------------------------------------------ one tick
const near = []
function tick(dt) {
  const r = me.ride, f = foe.ride; S.t += dt
  const riding = S.mode === 'ride' || S.mode === 'done', n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n
  let inp = S.force || input.read(dt); if (S.auto || S.mode === 'done') { me.pilot ||= new Pilot({ skill: .78 }); inp = me.pilot.drive(r, dt, traffic.cars) }
  if (S.script) { me.guide ||= new Pilot({ skill: .8, calm: false }); me.guide.lane = S.lane; inp = S.script(r, S.t, me.guide.drive(r, dt, [])) }
  if (S.mode !== 'menu') {
    if (S.mode === 'ride') S.clock += dt
    for (let i = 0; i < n; i++) {
      if (riding && !r.crash) {
        r.step(h, inp); if (!r.crash) { const c = S.solo ? null : traffic.hit(r); if (c) { r.fall('car', { cv: V(c.vx, 0, c.vz) }) } }
        if (!r.crash && Math.abs(r.lat) > R.HALF + 2) for (const q of flora.near(r.x, r.z)) if (Math.hypot(q.x - r.x, q.z - r.z) < q.r + .28 && r.v > 2.5) { r.fall(q.kind); break }
      }
      if (!f.crash) f.step(h, foeIn)
    }
    foeIn = foe.pilot.drive(f, dt, traffic.cars); const lead = f.dist - r.dist; foe.pilot.top = Math.min(f.spec.topMph * MPH * .92, lead > 45 ? 11 + 9 * smooth(140, 45, lead) : 99); foe.pilot.skill = lead < -25 ? .92 : .74
    if (f.crash) { foe.down = (foe.down || 0) + dt; if (foe.down > 2) { const d = f.dist, soc = f.soc; f.reset(f.s, R.LANE * .5, 5); f.dist = d; f.soc = soc; foe.down = 0 } }
    if (!f.crash && !r.crash && riding && !S.solo) { const dx = r.x - f.x, dz = r.z - f.z, d = Math.hypot(dx, dz); if (d < .72 && d > .01) { r.x += dx / d * (.72 - d) * .5; r.z += dz / d * (.72 - d) * .5; f.x -= dx / d * (.72 - d) * .5; f.z -= dz / d * (.72 - d) * .5; r.wobble = Math.min(.9, r.wobble + dt * 1.5) } }
    if (!S.foeT && f.dist >= LAP) S.foeT = S.clock; if (S.mode === 'ride' && r.dist >= LAP) { S.meT = S.clock; S.mode = 'done'; S.t = 0; summary() }
    traffic.step(dt, r, [f], S.mode === 'crash'); if (S.solo) for (const c of traffic.cars) c.o.visible = false; if (S.mode === 'ride' && r.crash) crash(r.crash); else if (S.mode === 'done' && r.crash) { r.reset(r.s, R.LANE, 4) }
  }
  // bodies
  if (me.doll) {
    near.length = 0; if (!S.solo) for (const c of traffic.cars) if (Math.hypot(c.x - r.x, c.z - r.z) < 90) near.push(c); const p = me.doll.b[0].p
    me.doll.step(dt, near, flora.near(p.x, p.z)); me.doll.out(me.poser.pose); me.doll.wheelTo(me.w.root)
    for (const k of me.doll.hits) { sound.hit(k.v, k.part === 'wheel'); if (k.v > 3) S.cam.shake = Math.min(1, S.cam.shake + k.v * .035); const pr = R.project(k.p.x, k.p.z, r.s); if (Math.abs(pr.lat) > R.HALF) fx.dust(k.p.x, k.p.y, k.p.z, 5, 1.5, 1.2); else if (k.part === 'wheel') fx.sparks(k.p.x, k.p.y, k.p.z, 8, me.doll.wheel.v.x, me.doll.wheel.v.z); else fx.dust(k.p.x, k.p.y, k.p.z, 2, .6, .6) }
    if (me.doll.slide > 3 && Math.random() < dt * 24) fx.dust(p.x, R.height(p.x, p.z), p.z, 1, .8, .9)
    S.slow = damp(S.slow, S.t > 1.0 ? 1 : .5, 5, dt); if (S.mode === 'crash' && S.t > 2.6 && $('end').hidden) summary()
  } else {
    me.poser.update(r, dt); me.w.root.position.set(r.x, r.y, r.z); me.w.root.quaternion.copy(r.wheelQ); me.w.set(r.spin, r.squash, r.lean < -.1 ? 1 : .1)
    if (r.scraping && riding) { const a = r.wheelQ, p = V(Math.sign(r.roll) * .235, r.spec.pedal.height * .9, 0).applyQuaternion(a); fx.sparks(r.x + p.x, r.y + .03, r.z + p.z, 3, Math.sin(r.heading) * r.v, -Math.cos(r.heading) * r.v) }
    if (riding && r.surf !== 'road' && r.v > 3 && Math.random() < dt * r.v * 4) fx.dust(r.x, r.y, r.z, 1, .7, .8); if (r.landed) { if (r.landed > 1.5) { fx.dust(r.x, r.y, r.z, 5, .8, .7); sound.hit(r.landed, false) } r.landed = 0 }
  }
  me.mesh.apply(me.poser.pose); foe.poser.update(f, dt); foe.mesh.apply(foe.poser.pose); foe.w.root.position.set(f.x, f.y, f.z); foe.w.root.quaternion.copy(f.wheelQ); foe.w.set(f.spin, f.squash, f.lean < -.1 ? 1 : .1)
  const gone = S.mode === 'menu' || S.solo || !!f.crash; foe.mesh.group.visible = foe.w.root.visible = !gone
  fx.step(dt); hud(dt, r, f)
}
let foeIn = { punch: 0, brake: 0, steer: 0 }

function hud(dt, r, f) {
  if (S.mode !== 'ride') return; const l = clamp(r.load, 0, 1.1); $('num').textContent = Math.round(show(r.v)); $('unit').textContent = units; $('bar').style.width = l / 1.1 * 100 + '%'; $('lnum').textContent = Math.round(l * 100); $('bat').textContent = Math.round(r.soc * 100)
  const cls = r.tilt > .2 ? 'tilt' : r.load > .8 ? 'beep' : ''; if (document.body.className !== cls) document.body.className = cls
  $('clock').textContent = S.clock.toFixed(1); const g = f.dist - r.dist; $('gap').textContent = g > 0 ? `Nova ${g | 0} m ahead` : `Nova ${-g | 0} m behind`; $('left').textContent = `${(Math.max(0, LAP - r.dist) / 1000).toFixed(1)} km to go`
  S.msg -= dt; if (r.tilt > .25) say('Tiltback, ease off', true, .3); else if (r.wobble > .35) say('Wobble, carve it out', true, .3); else if (r.scraping) say('Pedal scrape', true, .3); else if (S.clock < 4 && r.v < 1) say(input.phone ? 'Hold the upper half' : 'Hold ↑ to punch', false, .5); else if (S.msg < 0) say('', false)
}

// ------------------------------------------------------------------ camera
const tmp = V(), tmp2 = V()
function look(dt) {
  const c = S.cam, r = me.ride; c.shake = Math.max(0, c.shake - dt * 1.8)
  if (S.mode === 'menu') { const a = r.heading + 2.62 + Math.sin(performance.now() * .00012) * .22, side = innerWidth > innerHeight ? 1.05 : 0; c.p.set(r.x + Math.sin(a) * 4.0, r.y + 1.15, r.z - Math.cos(a) * 4.0); tmp.set(r.x, r.y + .98 - (side ? 0 : .5), r.z); tmp2.subVectors(tmp, c.p).normalize(); camera.position.copy(c.p); camera.up.set(0, 1, 0); tmp.addScaledVector(V(-tmp2.z, 0, tmp2.x), -side); camera.lookAt(tmp); camera.fov = side ? 40 : 52; camera.updateProjectionMatrix(); return }
  if (me.doll) {
    const p = me.doll.b[1].p, v = me.doll.b[0].v; if (c.mode !== 'doll') { c.mode = 'doll'; c.t.copy(p); c.a = Math.atan2(camera.position.x - p.x, camera.position.z - p.z); c.dd = camera.position.distanceTo(p); c.hh = camera.position.y - p.y }
    c.a += dt * .16 * (S.side || 1); c.dd = damp(c.dd, 4.6, 1.2, dt); c.hh = damp(c.hh, 1.25, 1.5, dt); c.t.x = damp(c.t.x, p.x, 9, dt); c.t.y = damp(c.t.y, p.y, 7, dt); c.t.z = damp(c.t.z, p.z, 9, dt)
    camera.position.set(c.t.x + Math.sin(c.a) * c.dd, c.t.y + c.hh, c.t.z + Math.cos(c.a) * c.dd); camera.position.y = Math.max(camera.position.y, R.height(camera.position.x, camera.position.z) + .45); c.roll = damp(c.roll, 0, 3, dt); c.fov = damp(c.fov, 52, 2, dt); tmp.copy(c.t); void v
  } else {
    if (c.mode !== 'ride') { c.mode = 'ride'; c.hard = true } const k = clamp(r.v / 32); if (c.hard) { c.yaw = r.heading; c.y = r.y; c.lat = 0 }
    c.yaw += wrapAngle(r.heading + r.yawRate * .10 - c.yaw) * (1 - Math.exp(-dt * 6.5)); c.y = c.hard ? r.y : damp(c.y, r.y, 14, dt); c.lat = damp(c.lat, -r.roll * .55, 4, dt); c.lean = damp(c.lean || 0, r.lean, 3, dt)
    const d = 3.55 + k * .35 + c.lean * .35, sx = Math.sin(c.yaw), sz = -Math.cos(c.yaw), px = r.x - sx * d - sz * c.lat, pz = r.z - sz * d + sx * c.lat; c.hard = false
    camera.position.set(px, Math.max(c.y + 1.52 - k * .22, R.height(px, pz) + .5), pz); tmp.set(r.x + sx * 5, c.y + .98 + R.frame(r.s + 6).grade * 3, r.z + sz * 5); c.fov = damp(c.fov, 57 + k * 34 + Math.max(0, r.lean) * 4, 3, dt); c.roll = damp(c.roll, -r.roll * .30, 6, dt); c.shake = Math.max(c.shake, r.wobble * .30, k * k * .05, r.surf !== 'road' ? clamp(r.v / 14) * .22 : 0, r.scraping ? .18 : 0)
  }
  const t = performance.now() * .001, s = c.shake * c.shake * .09; camera.position.x += Math.sin(t * 61) * s; camera.position.y += Math.sin(t * 73 + 1) * s; camera.up.set(0, 1, 0); camera.lookAt(tmp); camera.rotateZ(c.roll + Math.sin(t * 47) * s * .35); if (Math.abs(camera.fov - c.fov) > .01) { camera.fov = c.fov; camera.updateProjectionMatrix() }
}

const mv = []
function draw(dt) {
  const r = me.ride, f = foe.ride, p = me.doll ? me.doll.b[0].p : r; sun.follow(tmp2.set(p.x + Math.sin(r.heading) * 11, p.y, p.z - Math.cos(r.heading) * 11)); flora.cull(camera.position, TIER.reach); sky.dome.position.copy(camera.position)
  const vel = (q, h) => ({ x: q.x, y: q.y - .05, z: q.z, r: .72, h, vx: Math.sin(q.heading) * q.v, vy: 0, vz: -Math.cos(q.heading) * q.v }); mv.length = 0
  if (me.doll) { const b = me.doll.b[0]; mv.push({ x: b.p.x, y: b.p.y - .6, z: b.p.z, r: 1.15, h: .9, vx: b.v.x, vy: b.v.y, vz: b.v.z }) } else mv.push(vel(r, 1.7)); mv.push(vel(f, 1.7)); for (const c of [...traffic.cars].sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z)).slice(0, 3)) mv.push({ x: c.x, y: c.y + .1, z: c.z, r: 2.5, h: .5, vx: c.vx, vy: 0, vz: c.vz })
  post.hurt.value = damp(post.hurt.value, S.mode === 'crash' ? 1 : 0, 3, dt); post.render(dt, mv)
}
let tour = null
function frame(raw) { tour?.step(raw); const dt = raw * S.slow; tick(dt); look(raw); draw(raw); sound.frame(me.ride, S.mode === 'ride' || S.mode === 'done', traffic.cars, me.doll ? me.doll.slide : 0) }
let last = 0, held = false
addEventListener('visibilitychange', () => { held = document.hidden; last = 0; if (sound.c) document.hidden ? sound.c.suspend() : sound.c.resume() })
function loop(t) { if (held) return; const raw = last ? Math.min((t - last) / 1000, .1) : 1 / 60; const real = last ? t - last : 0; last = t; meter.begin(); frame(Math.min(raw, 1 / 20)); meter.end(real) }

/** hooks for tools/ride-test.mjs and for screenshots */
window.game = { S, me, foe, get traffic() { return traffic }, get tour() { return tour }, R, start, again, toMenu, setWheel, camera, frame, tick, look, draw, renderer, get post() { return post }, run(sec, inp, dt = 1 / 60) { S.force = inp || null; for (let t = 0; t < sec; t += dt) { tick(dt * S.slow); look(dt) } S.force = null }, async shot(n = 2) { for (let i = 0; i < n; i++) { await new Promise(requestAnimationFrame); frame(1 / 60) } await renderer.backend.device?.queue.onSubmittedWorkDone() } }
boot().catch(fail)
