import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { clamp, lerp, damp, smooth, wrapAngle } from './util.js'
import { makeSky, makeSun } from './sky.js'
import { loadGround, makeLand, makeRoad, makeLake } from './terrain.js'
import { makeFlora } from './flora.js'
import { loadSpecs, makeWheel } from './wheel.js'
import { RiderMesh, loadRider, LOOKS, riderMaterials, Poser } from './rider.js'
import { Ride, Pilot, BEEP, bendAhead } from './euc.js'
import { ICON } from './icons.js'
import { Ragdoll } from './ragdoll.js'
import { Traffic } from './traffic.js'
import { Fx } from './fx.js'
import { Sound } from './audio.js'
import { Input } from './input.js'
import { Post } from './post.js'
import { Meter, bench } from './meter.js'
import { Tour } from './tour.js'
import { App, drawHud, drawRace, drawBend, drawTrip, W as AW, H as AH } from './app.js'
import { makePhone } from './phone.js'

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** what the browser remembers: units, sound, quality, best laps */
function saved(k) { try { return JSON.parse(localStorage.getItem('euc') || '{}')[k] } catch { return undefined } }
function keep(o) { try { localStorage.setItem('euc', JSON.stringify({ ...JSON.parse(localStorage.getItem('euc') || '{}'), ...o })) } catch { /* private window */ } }
const phone = matchMedia('(pointer: coarse)').matches, want = Q.get('q') || saved('q')
const TIERS = { high: { px: 1.5, grass: 1, trees: 1, near: 2048, far: 8192, post: {}, reach: 1 }, medium: { px: 1, grass: .6, trees: 1, near: 2048, far: 4096, post: { gloom: false }, reach: .8 }, low: { px: 1, grass: .3, trees: .6, near: 1024, far: 4096, post: { gloom: false, rays: false, taps: 5, samples: 4 }, reach: .6 } }
const tier = TIERS[want] ? want : phone ? 'low' : 'high', TIER = TIERS[tier]
const START = 60, LAP = R.LENGTH, MPH = .44704
let units = Q.get('units') || saved('units') || (/^en-(US|GB|LR|MM)/.test(navigator.language) ? 'mph' : 'km/h')

// ------------------------------------------------------------------ scene
const canvas = $('c'), renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: Q.has('webgl') })
const fail = e => { document.body.classList.remove('ready'); $('load').querySelector('b').textContent = 'Could not start'; $('lt').textContent = String(e?.message || e); console.error(e) }
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .12, 8000), input = new Input(canvas), sound = new Sound()
let sky, sun, flora, traffic, fx, post, specs, meter, app, held3, ready = false
const mats = {}, wheels = {}, wheels2 = {}
const me = { poser: new Poser() }, foe = { poser: new Poser(), pilot: new Pilot({ skill: .72, lane: R.LANE * .55 }) }
const S = { mode: 'menu', wheel: Q.get('wheel') === 'p6' ? 'p6' : 'v14', clock: 0, slow: 1, foeT: 0, meT: 0, msg: 0, said: '', cam: { yaw: 0, d: 4, h: 1.5, fov: 60, shake: 0, roll: 0, p: V(), t: V(), hard: true }, crashes: 0, t: 0, best: 0, auto: Q.has('auto'), link: null, intro: 1, hist: [], trip: [], hudT: 0, hudN: 0, histT: 0, topV: 0, bank: 0, mute: !!saved('mute') }

async function boot() {
  await renderer.init(); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const tl = new THREE.TextureLoader(), load = (u, s) => tl.loadAsync(u).then(t => { if (s) t.colorSpace = THREE.SRGBColorSpace; return t })
  const step = s => { $('lt').textContent = s; return new Promise(r => setTimeout(r, 0)) }
  const [T, sp, ln, dn, dd, , wn] = await Promise.all([loadGround(load), loadSpecs(), load('assets/tex/leather_n.jpg'), load('assets/tex/denim_n.jpg'), load('assets/tex/denim_d.jpg', true), loadRider(), load('assets/tex/linen_n.jpg')])
  for (const t of [ln, dn, dd]) t.wrapS = t.wrapT = THREE.RepeatWrapping; specs = sp
  sky = await makeSky(scene, renderer, load); sun = makeSun(scene, TIER)
  await step('Shaping the land'); makeLand(scene, T); makeRoad(scene, T); makeLake(scene, T, sky.tex)
  await step('Growing trees'); flora = await makeFlora(scene, T, load, TIER)
  await step('Dressing riders'); const cloth = { leatherN: ln, denimN: dn, denimD: dd, linenN: wn }
  me.mesh = new RiderMesh(scene, riderMaterials(cloth, LOOKS.black)); foe.mesh = new RiderMesh(scene, riderMaterials(cloth, LOOKS.white))
  for (const k in specs) { wheels[k] = await makeWheel(k, specs[k]); wheels2[k] = await makeWheel(k, specs[k]); scene.add(wheels[k].root, wheels2[k].root) }
  await step('Charging the phone'); await Promise.all([400, 500, 700].map(w => document.fonts.load(w + ' 20px Roboto')))
  if (phone && saved('steer') === 'tilt') input.mode = 'tilt'
  app = new App(specs, { play: () => app.go('scan'), connect, sound: () => { S.mute = !S.mute; sound.mute(S.mute); keep({ mute: S.mute }) }, units: () => { units = units === 'mph' ? 'km/h' : 'mph'; keep({ units }) }, quality: () => { const o = Object.keys(TIERS), u = new URL(location.href); keep({ q: o[(o.indexOf(tier) + 1) % o.length] }); u.searchParams.delete('q'); u.href === location.href ? location.reload() : location.assign(u) }, steer: async () => { const t = input.mode === 'touch' && await input.tiltOn(); if (!t) input.tiltOff(); keep({ steer: input.mode }); app.dirty = true } }, stats)
  held3 = await makePhone(cloth, app.c, renderer); scene.add(held3.root)
  traffic = new Traffic(scene, phone ? 5 : 7); fx = new Fx(scene); post = new Post(renderer, scene, camera, TIER.post); meter = new Meter(renderer, $('stats'), post, tier)
  $('gpu').textContent = /^intel/i.test(meter.gpu) && !phone ? 'Running on Intel graphics. If this computer has a bigger GPU, set the browser to High performance in the Windows graphics settings.' : meter.gpu.startsWith('WebGL') ? 'No WebGPU here, so this runs on WebGL and is slower.' : ''; setWheel(S.wheel); size(); toMenu(); ready = true
  await step('Warming up'); if (!Q.has('manual') || Q.has('warm')) warm(); frame(1 / 60); await renderer.backend.device?.queue.onSubmittedWorkDone(); document.body.classList.add('ready')
  window.ready = true; if (!Q.has('manual')) renderer.setAnimationLoop(loop)
  if (Q.has('tour')) tour = new Tour({ S, me, start, setWheel, want: S.wheel, solids: (x, z) => flora.near(x, z), report: t => { meter.toggle(false); $('stats').hidden = false; $('stats').textContent = t } }, Q.get('tour'))
  if (Q.has('bench')) bench({ S, start, post, renderer, meter, tier, el: $('stats'), seconds: +(Q.get('bench') || 40) })
}
/** draw everything once, on the road too, so the first launch does not wait for shaders */
function warm() {
  const cut = [], vis = []; scene.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; cut.push(o) } }); for (const w of [wheels, wheels2]) for (const k in w) { vis.push([w[k].root, w[k].root.visible]); w[k].root.visible = true }
  S.mode = 'ride'; S.intro = 1; mode(''); tick(1 / 60); look(1 / 60); draw(1 / 60); S.intro = .5; look(1 / 60); draw(1 / 60); for (const o of cut) o.frustumCulled = true; for (const [o, v] of vis) o.visible = v; toMenu()
}
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TIER.px)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post?.cut() }
addEventListener('resize', size)

// ------------------------------------------------------------------ menu and state
const show = v => units === 'mph' ? v / MPH : v * 3.6
const dist = m => units === 'mph' ? (m / 1609.344).toFixed(1) + ' mi' : (m / 1000).toFixed(1) + ' km', log = f => { const p = saved('st') || {}; keep({ st: { ...p, ...f(p) } }) }
/** numbers for the phone's start screen */
function stats() { const o = saved('st') || {}, n = v => v ? v.toFixed(1) + ' s' : '--'; return { units, phone, steer: input.mode, sound: !S.mute, quality: tier[0].toUpperCase() + tier.slice(1), best: n(Object.values(o.best || {}).sort((a, b) => a - b)[0]), last: n(o.last), top: o.top ? Math.round(show(o.top)) + ' ' + units : '--', rides: String(o.rides || 0), falls: String(o.falls || 0), trip: dist(o.trip || 0), odo: dist(o.odo || 0) } }
/** add what was ridden since the last call; tests do not count */
function bank() { const d = me.ride.dist - S.bank; if (d < 1 || S.auto || S.script || S.solo) return; S.bank = me.ride.dist; log(p => ({ odo: (p.odo || 0) + d, trip: me.ride.dist, top: Math.max(p.top || 0, S.topV) })) }
$('again').onclick = () => { if (input.mode === 'tilt') input.tiltOn(); again() }; $('home').onclick = () => toMenu()
/** a wheel was tapped on the phone: link to it, then pull the camera back and ride. Runs inside the tap, so sound and the motion question are allowed */
function connect(k) { if (input.mode === 'tilt') input.tiltOn(); sound.start(); sound.mute(S.mute); setWheel(k); S.link = 0 }
function setWheel(k) {
  S.wheel = k; me.w = wheels[k]; foe.w = wheels2[k]
  for (const j in wheels) { wheels[j].root.visible = j === k; wheels2[j].root.visible = j === k } me.ride = new Ride(specs[k]); foe.ride = new Ride(specs[k]); place(START)
}
function place(s, lat = R.LANE, v = 0, heading) { me.ride.soc = foe.ride.soc = 1; me.ride.reset(s, lat, v); if (heading !== undefined) me.ride.heading = heading; foe.ride.reset(s + 5, R.LANE * .3); foe.ride.dist = 5; me.doll = null; for (const a of [me, foe]) { a.poser = new Poser(); for (let i = 0; i < 60; i++) a.poser.update(a.ride, 1 / 60) } traffic.reset(s); S.cam.hard = true }
const mode = c => { document.body.className = (document.body.classList.contains('ready') ? 'ready ' : '') + c }
function toMenu() { bank(); S.mode = 'menu'; S.link = null; S.slow = S.intro = 1; mode('menu'); app.go('home'); say(''); $('end').hidden = true; place(START); S.bank = 0; post?.cut() }
/** from the phone to the road */
function launch() { start(); S.intro = 0; mode('intro'); S.cam.hard = true }
function start(s = START, lat, v, heading) { sound.start(); sound.mute(S.mute); sound.next = 0; bank(); place(s, lat, v, heading); S.bank = 0; log(p => S.auto || S.solo ? p : { rides: (p.rides || 0) + 1 }); S.mode = 'ride'; S.clock = S.t = 0; S.meT = S.foeT = 0; S.crashes = 0; S.slow = S.intro = 1; S.topV = 0; S.hist = []; S.trip = []; S.hudN = S.hudT = 0; mode(''); $('end').hidden = true; canvas.focus(); say('') }
/** get up where you fell, on the lane */
function again() { if (S.mode === 'done') return start(); const d = me.ride.dist, soc = me.ride.soc, s = me.ride.s; me.ride.reset(s, R.LANE); me.ride.dist = d; me.ride.soc = soc; me.doll = null; me.poser = new Poser(); for (let i = 0; i < 30; i++) me.poser.update(me.ride, 1 / 60); traffic.reset(s); S.mode = 'ride'; S.slow = 1; S.cam.hard = true; mode(''); $('end').hidden = true; canvas.focus() }
input.on.key = c => {
  if (c === 'KeyF') meter?.toggle(); if (c === 'KeyU') { units = units === 'mph' ? 'km/h' : 'mph'; keep({ units }); if (app) app.dirty = true } if (!ready) return
  if (S.mode === 'menu') return app.key(c)
  else if ((S.mode === 'crash' && S.t > 1.4) || S.mode === 'done') { if (c === 'Enter' || c === 'Space') again() } if (c === 'KeyR' && S.mode !== 'menu') start(); if (c === 'KeyN' || c === 'Escape') toMenu()
}
// taps on the phone's screen
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), look2 = { x: 0, y: 0 }
function onScreen(x, y) { ptr.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.near = 0; ray.setFromCamera(ptr, camera); const h = ray.intersectObject(held3.screen)[0]; return h ? [h.uv.x * AW, (1 - h.uv.y) * AH] : [] }
addEventListener('pointermove', e => { if (!ready) return; if (S.mode !== 'menu') { canvas.style.cursor = ''; return } if (e.pointerType !== 'mouse') return; look2.x = e.clientX / innerWidth * 2 - 1; look2.y = e.clientY / innerHeight * 2 - 1; canvas.style.cursor = app.hover(...onScreen(e.clientX, e.clientY)) ? 'pointer' : '' })
canvas.addEventListener('click', e => { if (ready && S.mode === 'menu') app.tap(...onScreen(e.clientX, e.clientY)) })
input.on.tap = (x, y) => { if (ready && S.mode === 'menu') app.tap(...onScreen(x, y)) }
function say(t, kind = '', hold = 1.2) { const e = $('say'); if (t !== S.said) { if (t) { e.lastElementChild.textContent = t; e.querySelector('path').setAttribute('d', ICON[kind ? 'warning' : 'play_arrow']) } S.said = t } e.className = t ? 'on ' + kind : ''; S.msg = hold }

const WHY = { cutout: ['Cutout, 100% PWM', 'The motor had nothing left to hold you. Ease off at the first beeps.'], wobble: ['Wobble', 'Fast and straight builds wobble. Carve or brake to clear it.'], scrape: ['Pedal scrape', 'Leaned past the pedal. Let the wheel up when it sparks.'], bend: ['Too fast for the bend', 'Brake before the bend. The card shows the safe speed.'], slide: ['Tire slid', 'Braked too hard while leaning. Brake first, then turn.'], washout: ['Lost grip', 'Too much lean for loose ground.'], rail: ['Guard rail', 'Look through the bend and brake before it.'], car: ['Hit a car', 'Pass only when the other lane is clear.'], tree: ['Hit a tree', 'Stay on the road.'], rock: ['Hit a rock', 'Stay on the road.'], landing: ['Hard landing', 'Slow down before the drop.'] }
function crash(c) {
  S.mode = 'crash'; mode('down'); S.t = 0; bank(); log(p => S.auto || S.solo ? p : { falls: (p.falls || 0) + 1 }); S.crashes++; S.slow = .5; S.why = c.why === 'scrape' && c.fast ? 'bend' : c.why === 'washout' && c.braking ? 'slide' : c.why; if (c.why === 'cutout') { S.trip.push([show(c.v), 1]); S.hist.push(1) } dash(me.ride); const r = me.ride; me.doll = new Ragdoll(r.spec); if (!r.wheelQ) me.poser.update(r, 1 / 60); me.doll.start(me.poser, r, c); say(''); sound.hit(c.why === 'car' || c.why === 'rail' ? 12 : 7, c.why === 'car' || c.why === 'rail'); S.cam.shake = 1; S.side = Math.sign(r.lat) || 1
}
function summary() {
  const done = S.mode === 'done', r = me.ride, dl = done ? [['Time', S.meT.toFixed(1) + ' s'], ['Nova', S.foeT ? (S.foeT - S.meT > 0 ? '+' : '−') + Math.abs(S.foeT - S.meT).toFixed(1) + ' s' : '+' + (Math.max(0, me.ride.dist - foe.ride.dist) | 0) + ' m'], ['Falls', S.crashes]] : [['Speed', Math.round(show(r.crash.v)) + ' ' + units], ['PWM', Math.round(Math.min(1, r.crash.load) * 100) + '%'], ['Battery', Math.round(r.soc * 100) + '%']]
  $('ewhy').textContent = done ? (!S.foeT || S.foeT > S.meT ? 'You won' : 'Nova won') : WHY[S.why][0]; $('etip').textContent = done ? 'One lap on the ' + r.spec.name + '.' : WHY[S.why][1]
  $('esum').innerHTML = dl.map(([a, b]) => `<div class="${a.toLowerCase()}"><dt>${a}</dt><dd>${b}</dd></div>`).join(''); $('again').textContent = done ? 'Ride again' : 'Ride on'; $('end').hidden = false; mode('over'); paint('trip', 372, 112, (g, w, h) => drawTrip(g, w, h, S.trip, Math.max(20, ...S.trip.map(a => a[0])) * 1.05, done ? '' : '#EF5350'))
}

// ------------------------------------------------------------------ one tick
const near = []
function tick(dt) {
  const r = me.ride, f = foe.ride; S.t += dt
  if (S.mode === 'menu') { if (S.link !== null) { S.link += dt; if (app.screen === 'scan' && S.link > .95) { app.go2('link'); sound.chime() } if (S.link > 1.75) launch() } if (app.update(dt)) held3.tex.needsUpdate = true }
  if (S.intro < 1) { S.intro = Math.min(1, S.intro + dt / 2.2); if (S.intro > .8 && document.body.classList.contains('intro')) mode('') }
  const hands = S.mode === 'menu' ? 1 : S.intro < 1 ? 1 - smooth(.04, .55, S.intro) : 0, wait = S.intro < .72
  const riding = S.mode === 'ride' || S.mode === 'done', n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n
  let inp = S.force || input.read(dt); if (S.auto || S.mode === 'done') { me.pilot ||= new Pilot({ skill: .78 }); inp = me.pilot.drive(r, dt, traffic.cars) }
  if (S.script) { me.guide ||= new Pilot({ skill: .8, calm: false }); me.guide.lane = S.lane; inp = S.script(r, S.t, me.guide.drive(r, dt, [])) }
  if (S.mode !== 'menu' && !wait) {
    if (S.mode === 'ride') { S.clock += dt; S.topV = Math.max(S.topV, r.v) }
    for (let i = 0; i < n; i++) {
      if (riding && !r.crash) {
        r.step(h, inp); if (!r.crash) { const c = S.solo ? null : traffic.hit(r); if (c) { r.fall('car', { cv: V(c.vx, 0, c.vz) }) } }
        if (!r.crash && Math.abs(r.lat) > R.HALF + 2) for (const q of flora.near(r.x, r.z)) if (Math.hypot(q.x - r.x, q.z - r.z) < q.r + .28 && r.v > 2.5) { r.fall(q.kind); break }
      }
      if (!f.crash) f.step(h, foeIn)
    }
    const lead = f.dist - r.dist; foe.pilot.mate = S.solo || r.crash ? null : r; foeIn = foe.pilot.drive(f, dt, traffic.cars); foe.pilot.top = Math.min(f.spec.topMph * MPH * .92, lead > 45 ? 11 + 9 * smooth(140, 45, lead) : 99); foe.pilot.skill = lead < -25 ? .92 : .74
    if (f.crash) { foe.down = (foe.down || 0) + dt; if (foe.down > 2) { const d = f.dist, soc = f.soc; f.reset(f.s, R.LANE * .5, 5); f.dist = d; f.soc = soc; foe.down = 0 } }
    if (!f.crash && !r.crash && riding && !S.solo) { const dx = r.x - f.x, dz = r.z - f.z, d = Math.hypot(dx, dz); if (d < .72 && d > .01) { r.x += dx / d * (.72 - d) * .5; r.z += dz / d * (.72 - d) * .5; f.x -= dx / d * (.72 - d) * .5; f.z -= dz / d * (.72 - d) * .5; r.wobble = Math.min(.9, r.wobble + dt * 1.5) } }
    if (!S.foeT && f.dist >= LAP) S.foeT = S.clock; if (S.mode === 'ride' && r.dist >= LAP) { S.meT = S.clock; S.mode = 'done'; S.t = 0; bank(); log(p => S.auto || S.solo ? p : { last: S.meT, best: { ...p.best, [S.wheel]: Math.min(S.meT, p.best?.[S.wheel] || 1e9) } }); summary() }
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
    hold(hands); me.poser.update(r, dt); carry(r, hands); me.w.root.position.set(r.x, r.y, r.z); me.w.root.quaternion.copy(r.wheelQ); me.w.set(r.spin, r.squash, r.lean < -.1 ? 1 : .1)
    if (r.scraping && riding) { const a = r.wheelQ, p = V(Math.sign(r.roll) * .235, r.spec.pedal.height * .9, 0).applyQuaternion(a); fx.sparks(r.x + p.x, r.y + .03, r.z + p.z, 3, Math.sin(r.heading) * r.v, -Math.cos(r.heading) * r.v) }
    if (riding && r.surf !== 'road' && r.v > 3 && Math.random() < dt * r.v * 4) fx.dust(r.x, r.y, r.z, 1, .7, .8); if (r.landed) { if (r.landed > 1.5) { fx.dust(r.x, r.y, r.z, 5, .8, .7); sound.hit(r.landed, false) } r.landed = 0 }
  }
  me.mesh.apply(me.poser.pose, dt); foe.poser.update(f, dt); foe.mesh.apply(foe.poser.pose, dt); foe.w.root.position.set(f.x, f.y, f.z); foe.w.root.quaternion.copy(f.wheelQ); foe.w.set(f.spin, f.squash, f.lean < -.1 ? 1 : .1)
  const gone = S.mode === 'menu' || S.solo || !!f.crash; foe.mesh.group.visible = foe.w.root.visible = !gone
  fx.step(dt); hud(dt, r, f)
}
// the phone in the rider's hand, in rider space (metres, forward is -z)
const PH = V(-.035, 1.385, -.415), TILT = .36, Yq = new THREE.Quaternion(), Tq = new THREE.Quaternion(), Lq = new THREE.Quaternion(), READ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-TILT, 0, 0)), DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.5, .5, .3)), wv = V(), UPV = V(0, 1, 0)
/** aim the rider's left wrist so the phone sits in front of the eyes */
function hold(k) { const p = me.poser; p.hold = k; if (k) p.wrist.copy(held3.wrist).applyQuaternion(READ).add(PH).add(wv.set(Math.sin(S.t * .9) * .0012, Math.sin(S.t * 1.4) * .0016, 0)) }
/** hang the phone and the detailed hand on that wrist; the arm goes down as the ride begins */
function carry(r, k) {
  const on = k > .5; held3.root.visible = on; me.mesh.noLeft.value = on ? 1 : 0; if (!on) return
  const o = held3.root; Yq.setFromAxisAngle(UPV, -r.heading); Tq.copy(READ).slerp(DOWN, 1 - k); o.quaternion.copy(Yq).multiply(Tq)
  o.position.copy(me.poser.reached).applyQuaternion(Yq).sub(wv.copy(held3.wrist).applyQuaternion(o.quaternion)); o.position.x += r.x; o.position.y += r.y; o.position.z += r.z
}
let foeIn = { punch: 0, brake: 0, steer: 0 }

const paint = (id, w, h, f) => { const c = $(id), q = Math.min(2.5, (devicePixelRatio || 1) * Math.max(1, c.clientWidth / w)); if (c.width !== Math.round(w * q) || c.height !== Math.round(h * q)) { c.width = Math.round(w * q); c.height = Math.round(h * q) } const g = c.getContext('2d'); g.setTransform(q, 0, 0, q, 0, 0); f(g, w, h) }
const dash = r => paint('dash', 236, 310, (g, w, h) => drawHud(g, w, h, { v: show(r.v), max: Math.round(show(r.spec.topMph * MPH)), units, load: r.load, soc: r.soc, hist: S.hist })), bend = {}
function hud(dt, r, f) {
  if (S.mode !== 'ride' || S.intro < .7) return; S.histT += dt; if (S.histT > .1) { S.histT = 0; S.hist.push(clamp(r.load)); if (S.hist.length > 60) S.hist.shift(); S.trip.push([show(r.v), clamp(r.load)]); if (S.trip.length > 200) S.trip.shift() }
  const now = performance.now(), b = bendAhead(r, bend), close = b && b.d < 20 + r.v * 3.4; if (now - S.hudT > 15) { // at most 60 a second
    S.hudT = now; dash(r); const left = Math.max(0, LAP - r.dist)
    if (S.hudN++ % 6 === 0) paint('race', 300, 96, (g, w, h) => drawRace(g, w, h, { t: S.clock, gap: f.dist - r.dist, left: units === 'mph' ? (left / 1609.344).toFixed(1) + ' mi' : (left / 1000).toFixed(1) + ' km', me: r.dist / LAP, foe: f.dist / LAP }))
    if (close) paint('bend', 196, 88, (g, w, h) => drawBend(g, w, h, { v: Math.floor(show(b.v) / 5) * 5, kmh: b.v * 3.6, units, d: b.d, dir: b.dir, over: b.over })); $('bend').className = close ? 'on' : ''
  }
  const late = close && b.over > 1.05 && b.d < Math.max(8, (r.v * r.v - b.v * b.v) / (2 * 4.2) + r.v * .5)
  S.msg -= dt; if (r.tilt > .25) say('Tiltback, ease off', 'bad', .3); else if (late) say('Too fast, brake now', 'bad', .3); else if (r.load > BEEP + .05) say(`PWM ${Math.round(r.load * 100)}%, ease off`, r.load > .92 ? 'bad' : 'warn', .3); else if (r.wobble > .35) say('Wobble, carve it out', 'warn', .3); else if (r.scraping) say('Pedal scraping, stand it up', 'bad', .3); else if (r.grip > .9) say('Tire sliding, ease the brake', 'bad', .3); else if (S.clock < 4 && r.v < 1) say(input.phone ? 'Hold the upper half to go' : 'Hold ↑ to go', '', .3); else if (S.msg < 0) say('')
}

// ------------------------------------------------------------------ camera
const tmp = V(), tmp2 = V()
function look(dt) {
  const c = S.cam, r = me.ride; c.shake = Math.max(0, c.shake - dt * 1.8)
  let near = .12
  if (S.mode === 'menu' || S.intro < 1) { // a little in front of the rider's eyes, the phone fits the window
    const t = performance.now() * .001, d = Math.max(.268, .0830 / (.689 * innerWidth / innerHeight)), q = Yq.setFromAxisAngle(UPV, -r.heading), lx = c.lx = damp(c.lx || 0, look2.x, 3, dt), ly = c.ly = damp(c.ly || 0, look2.y, 3, dt)
    c.p.set(PH.x + lx * .050 + Math.sin(t * .5) * .003, PH.y + Math.sin(TILT) * d - ly * .03 + Math.sin(t * .7) * .002, PH.z + Math.cos(TILT) * d).applyQuaternion(q); c.q ||= V(); c.q.copy(PH).applyQuaternion(q); for (const v of [c.p, c.q]) { v.x += r.x; v.y += r.y; v.z += r.z }
    if (S.mode === 'menu') { camera.near = .03; camera.position.copy(c.p); camera.up.set(0, 1, 0); camera.lookAt(c.q); camera.fov = 38; camera.updateProjectionMatrix(); c.mode = 'menu'; return }
  }
  if (me.doll) {
    const p = me.doll.b[1].p, v = me.doll.b[0].v; if (c.mode !== 'doll') { c.mode = 'doll'; c.t.copy(p); c.a = Math.atan2(camera.position.x - p.x, camera.position.z - p.z); c.dd = camera.position.distanceTo(p); c.hh = camera.position.y - p.y }
    c.a += dt * .16 * (S.side || 1); c.dd = damp(c.dd, 6, 1.2, dt); c.hh = damp(c.hh, 1.25, 1.5, dt); c.t.x = damp(c.t.x, p.x, 9, dt); c.t.y = damp(c.t.y, p.y, 7, dt); c.t.z = damp(c.t.z, p.z, 9, dt)
    camera.position.set(c.t.x + Math.sin(c.a) * c.dd, c.t.y + c.hh, c.t.z + Math.cos(c.a) * c.dd); camera.position.y = Math.max(camera.position.y, R.height(camera.position.x, camera.position.z) + .45); c.roll = damp(c.roll, 0, 3, dt); c.fov = damp(c.fov, 40, 2, dt); tmp.copy(c.t); void v
  } else {
    if (c.mode !== 'ride') { c.mode = 'ride'; c.hard = true } const k = clamp(r.v / 32); if (c.hard) { c.yaw = r.heading; c.y = r.y; c.lat = 0 }
    c.yaw += wrapAngle(r.heading + r.yawRate * .10 - c.yaw) * (1 - Math.exp(-dt * 6.5)); c.y = c.hard ? r.y : damp(c.y, r.y, 14, dt); c.lat = damp(c.lat, -r.roll * .55, 4, dt); c.lean = damp(c.lean || 0, r.lean, 3, dt)
    const d = 5.5 + k * .5 + c.lean * .35, sx = Math.sin(c.yaw), sz = -Math.cos(c.yaw), px = r.x - sx * d - sz * c.lat, pz = r.z - sz * d + sx * c.lat; c.hard = false
    camera.position.set(px, Math.max(c.y + 1.86 - k * .24, R.height(px, pz) + .5), pz); tmp.set(r.x + sx * 5, c.y + .98 + R.frame(r.s + 6).grade * 3, r.z + sz * 5); c.fov = damp(c.fov, 38 + k * 13 + Math.max(0, r.lean) * 3, 3, dt); c.roll = damp(c.roll, -r.roll * .30, 6, dt); c.shake = Math.max(c.shake, r.wobble * .30, k * k * .05, r.surf !== 'road' ? clamp(r.v / 14) * .22 : 0, r.scraping ? .18 : 0)
  }
  let fov = c.fov
  if (S.intro < 1 && !me.doll) { // swing out over the right shoulder
    const e = smooth(0, 1, S.intro), u = 1 - e, a = c.p, z = camera.position, sx = Math.sin(r.heading), cx = Math.cos(r.heading), m = wv.set(a.x + cx * 1.5 + sx * .1, a.y + .46, a.z + sx * 1.5 - cx * .1)
    for (const k of ['x', 'y', 'z']) z[k] = u * u * a[k] + 2 * u * e * m[k] + e * e * z[k]; tmp2.copy(tmp); tmp.lerpVectors(c.q, tmp2, smooth(.15, 1, S.intro)); fov = lerp(38, c.fov, e); near = lerp(.03, .12, e)
  }
  const t = performance.now() * .001, s = c.shake * c.shake * .09; camera.position.x += Math.sin(t * 61) * s; camera.position.y += Math.sin(t * 73 + 1) * s; camera.up.set(0, 1, 0); camera.lookAt(tmp); camera.rotateZ(c.roll + Math.sin(t * 47) * s * .35); if (Math.abs(camera.fov - fov) > .01 || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix() }
}

const mv = [], tiltAt = (x, z) => ({ gx: (R.height(x + .7, z) - R.height(x - .7, z)) / 1.4, gz: (R.height(x, z + .7) - R.height(x, z - .7)) / 1.4 })
function draw(dt) {
  const r = me.ride, f = foe.ride, p = me.doll ? me.doll.b[0].p : r; sun.follow(tmp2.set(p.x + Math.sin(r.heading) * 11, p.y, p.z - Math.cos(r.heading) * 11)); flora.cull(camera.position, TIER.reach); sky.dome.position.copy(camera.position)
  const vel = (q, h) => ({ x: q.x, y: q.y, z: q.z, r: .72, h, vx: Math.sin(q.heading) * q.v, vy: 0, vz: -Math.cos(q.heading) * q.v, ...tiltAt(q.x, q.z) }); mv.length = 0
  if (me.doll) { const b = me.doll.b[0]; mv.push({ x: b.p.x, y: Math.max(b.p.y - .9, R.height(b.p.x, b.p.z)), z: b.p.z, r: 1.15, h: 1.2, vx: b.v.x, vy: b.v.y, vz: b.v.z, ...tiltAt(b.p.x, b.p.z) }) } else mv.push(vel(r, 1.7)); mv.push(vel(f, 1.7)); for (const c of [...traffic.cars].sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z)).slice(0, 3)) mv.push({ x: c.x, y: c.y, z: c.z, r: 2.5, h: .5, vx: c.vx, vy: 0, vz: c.vz, ...tiltAt(c.x, c.z) })
  { const near = S.mode === 'menu' || S.intro < .35; post.dof.value = S.mode === 'menu' ? 1 : near ? 1 - smooth(0, .35, S.intro) : .17 * smooth(.35, 1, S.intro); near ? post.focus.value.set(.55, 2.6) : post.focus.value.set(9, 90) } post.hurt.value = damp(post.hurt.value, S.mode === 'crash' ? 1 : 0, 3, dt); post.render(dt, mv)
}
let tour = null
function frame(raw) { tour?.step(raw); const dt = raw * S.slow; tick(dt); look(raw); draw(raw); sound.frame(me.ride, S.mode === 'ride' || S.mode === 'done', traffic.cars, me.doll ? me.doll.slide : 0) }
let last = 0, held = false
addEventListener('visibilitychange', () => { held = document.hidden; last = 0; if (sound.c) document.hidden ? sound.c.suspend() : sound.c.resume() })
function loop(t) { if (held) return; const raw = last ? Math.min((t - last) / 1000, .1) : 1 / 60; const real = last ? t - last : 0; last = t; meter.begin(); frame(Math.min(raw, 1 / 20)); meter.end(real) }

/** hooks for tools/ride-test.mjs and for screenshots */
window.game = { S, input, me, foe, get traffic() { return traffic }, get tour() { return tour }, R, start, again, toMenu, setWheel, camera, frame, tick, look, draw, renderer, get post() { return post }, get app() { return app }, get phone() { return held3 }, onScreen, run(sec, inp, dt = 1 / 60) { S.force = inp || null; for (let t = 0; t < sec; t += dt) { tick(dt * S.slow); look(dt) } S.force = null }, async shot(n = 2) { for (let i = 0; i < n; i++) { await new Promise(requestAnimationFrame); frame(1 / 60) } await renderer.backend.device?.queue.onSubmittedWorkDone() } }
boot().catch(fail)
