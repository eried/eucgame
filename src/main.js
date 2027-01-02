import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { clamp, lerp, damp, smooth, glide, wrapAngle, noise, tries } from './util.js'
import { SUN, LIT, setSun, makeSky, makeSun, STATIC, NEAR } from './sky.js'
import { loadGround, landShape, makeLand, makeRoad, makeLake, shades } from './terrain.js'
import { makeFlora } from './flora.js'
import { LAMPS } from './pits.js'
import { loadSpecs, makeWheel } from './wheel.js'
import { choose, ready as ready9 } from './pieces.js'
import { take as fallTake, text as fallText, wild } from './fallnote.js'
import { RIVALS } from './rivals.js'
import { tidy, onTrack, bests } from './scores.js'
import { TRACKS } from './tracks.js'
import { MINE, check as sound9, fromLink, read as readTrack, stamp } from './mytrack.js'
import { choose as chooseMine, current, keepTrack, mine as allMine } from './mytracks.js'
import { about, host, photo as photo9, shape } from './trackdraw.js'
import { Maker } from './maker.js'
import { OwnLaps } from './ownlaps.js'
import { loadShoes } from './shoes.js'
import { RiderMesh, loadRider, loadHelmet, LOOKS, riderMaterials, Poser, FORMS } from './rider.js'
import { Ride, feel as traits, Pilot, BEEP, bendAhead, duel, gentle, slowness } from './euc.js'
import { ICON } from './icons.js'
import { Ragdoll } from './ragdoll.js'
import { Tape, drawTime, drawTrack, timeAt, drawPane, marks, pace } from './replay.js'
import { loadBody } from './hurt.js'
import { Traffic, loadCars } from './traffic.js'
import { Shards } from './smash.js'
import { Glare } from './glare.js'
import { sunAt, MORNING, hands } from './clock.js'
import { Voice } from './voice.js'
import { joke } from './jokes.js'
import { Board, clock } from './board.js'
import { Fx, Rush, Debris, Track } from './fx.js'
import { Countdown } from './countdown.js'
import { SNOW, later } from './season.js'
import { dodge, meet, shove, FALL } from './clash.js'
import { Careful } from './careful.js'
import { AutoLens } from './autolens.js'
import { Studio } from './studio.js'
import { half } from './shotpath.js'
import { CRASH_TILT, PHONE_RIDE, CRASH_SLOWMO, SLOWMO, WHEEL_CAMERA, WHEELCAM, WHEELFILM, BOUNCE_DUST, NIGHTLY, CAREER, STORE, FOOT_DOWN, HANDOVER, PHONE_BRAKE, NUDGE, HOUR, YEAR, HEADLIGHTS, CRASH_REPLAY, JETS, HEIGHTS } from './settings.js'
import { Handover } from './handover.js'
import { Sound } from './audio.js'
import { Input } from './input.js'
import { Post, tag, pin } from './post.js'
import { EDGE } from './leaf.js'
import { Meter, bench } from './meter.js'
import { Tour } from './tour.js'
import { PARKED } from './city.js'
import { taken, walls, indoor } from './setting.js'
import { WALLS } from './walls.js'
import { FAR, homeward, stranded, rested, offer, Shift, standing, moved, settle, after, paidOut, cancelled, fresh, known, buy, sell, improve, tuned, paceOf, usd, COMPANY, BANK } from './career.js'
import { wingFork, piggy } from './logos.js'
import { makeBag, makePack, swingBag, Ring, BAGBOX } from './courier.js'
import { Home, UP as LOFT } from './home.js'
import { Stock } from './stock.js'
import { RoadMap } from './map.js'
import { Player, SONGS } from './songs.js'
import { Guide, Speaker, spoken } from './hints.js'
import { App, C, bendTo, drawHud, drawTop, drawTrip, W as AW, H as AH, WAY, FACE, JOB, short } from './app.js'
import { makePhone, SCREEN, SIZE } from './phone.js'

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** what the browser remembers: units, sound, quality, best laps */
let mem = null; const store = () => { if (!mem) try { mem = JSON.parse(localStorage.getItem(STORE) || '{}') || {} } catch { mem = {} } return mem }      // read once: the phone asks for it many times a second
addEventListener('storage', e => { if (!e.key || e.key === STORE) mem = null })                                                                   // another window of the game wrote
function saved(k) { return store()[k] }
function keep(o) { const t = JSON.stringify({ ...store(), ...o }); mem = JSON.parse(t); try { localStorage.setItem(STORE, t) } catch { /* private window */ } }
/** every track keeps its own laps, splits, wins and rival's best, see scores.js */
try { const o = tidy(JSON.parse(localStorage.getItem(STORE) || '{}'), R.TRACK); if (o) localStorage.setItem(STORE, JSON.stringify(o)) } catch { /* private window */ }
const boards = {}      // the laps of the other tracks: their lists need none of the world of that track
/** a track of one's own that is ridden now. Its laps are kept under the stamp of its road: change the road and they start again. LONE: nobody races you on it */
const OWN = R.TRACK === MINE ? current() : null, LONE = !!OWN && !OWN.rival, road = onTrack(OWN ? 'x' + stamp(OWN) : R.TRACK, saved, keep)
const phone = matchMedia('(pointer: coarse)').matches, want = Q.get('q') || saved('q')
const TIERS = { high: { px: 1.5, grass: 1, trees: 1, near: 2048, far: 8192, post: {}, reach: 1 }, medium: { px: 1, grass: .6, trees: 1, near: 2048, far: 4096, post: { gloom: false }, reach: .8 }, low: { px: 2, inner: 1.7, grass: .3, trees: .6, near: 1024, far: 4096, post: { gloom: false, rays: false, taps: 5, samples: 0, smooth: true, film: false, crisp: .55 }, reach: .6, small: false } }
const tier = TIERS[want] ? want : phone ? 'low' : 'high', TIER = TIERS[tier]; if (Q.get('aa') === '4' && tier === 'low') { TIER.inner = 1.35; Object.assign(TIER.post, { samples: 4, smooth: false }) } /* ?aa=4: the old way, to compare */ EDGE.one = TIER.post.samples === 0
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, START = R.START, LAP = R.TOWN ? Infinity : R.LENGTH, MPH = .44704
let units = Q.get('units') || saved('units') || (/^en-(US|GB|LR|MM)/.test(navigator.language) ? 'mph' : 'km/h')

// ------------------------------------------------------------------ scene
/** a browser whose WebGPU could not draw the game (iPhones) gets WebGL from then on; another browser version or another build of the game tries again */
const ENGINE = THREE.REVISION + ' ' + import.meta.url.split('/').pop() + ' ' + navigator.userAgent, NOGPU = saved('nogpu')
const canvas = $('c'), exact = r => { if (R.TOWN) r.highPrecision = true; return r }, renderer = exact(new THREE.WebGPURenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance', forceWebGL: Q.has('webgl') || NOGPU?.on === ENGINE }))
const HERE = OWN ? { id: MINE, name: OWN.name, rival: OWN.rival || host(OWN), tune: { desert: 'start-desert', suburbs: 'start-russia' }[OWN.place] } : TRACKS.find(t => t.id === R.TRACK), HOST = HERE.rival, TRY = Object.hasOwn(RIVALS, Q.get('rival') || '') && Q.get('rival') !== HOST, RIVAL = TRY ? Q.get('rival') : HOST, HE = RIVALS[RIVAL], HIM = HE.short || HE.name                        // who you race: the track's own rival. ?rival= is only to look at another one, nothing is recorded then
const HIS = () => ({ ...specs[HE.wheel], ...HE.tune })      // a rival may have a tuned wheel: the real S18 is too slow for a race
if (Q.get('webgl') === 'auto' && NOGPU?.on === ENGINE) { const u = new URL(location.href); u.searchParams.delete('webgl'); history.replaceState(history.state, '', u) }   // remembered, so the address stays clean
let leaving = false, shown = false                                             // shown: the first picture is there
/** true: the page loads again on WebGL. Only while loading, only for faults of the graphics, and only once */
function plainer(why) {
  if (leaving) return true; if (ready && S.mode !== 'menu') return false; if (shown || Q.has('webgl') || renderer.backend.isWebGLBackend || /fetch|load failed|network/i.test(why)) return false
  leaving = true; console.warn('WebGPU failed, loading again with WebGL: ' + why); keep({ nogpu: { on: ENGINE, why: String(why).slice(0, 300) } }); const u = new URL(location.href); u.searchParams.set('webgl', 'auto'); if (ready && S.career) try { sessionStorage.setItem('euc-go', 'career') } catch { /* the plain start */ } if (window.trip) try { sessionStorage.setItem('euc-stage', JSON.stringify(window.trip)) } catch { /* the plain start */ } location.replace(u); return true
}
const report = renderer.onError; renderer.onError = function (i) { report.call(this, i); plainer(i.message || i.type || 'error') }
THREE.setConsoleFunction((type, text, ...rest) => { console[type](text, ...rest); if (type === 'error' && /pipeline creation failed|shader/i.test(text)) plainer(text) })
const stopped = (a, b) => { document.body.classList.remove('ready'); $('load').className = 'bad'; $('lb').hidden = false; $('lb').textContent = a; $('lt').textContent = b }, fail = e => { stopped('Could not start', String(e?.message || e)); console.error(e) }
const scene = Object.assign(new THREE.Scene(), { matrixAutoUpdate: false }), camera = new THREE.PerspectiveCamera(60, 1, .12, 8000), input = new Input(canvas), sound = new Sound(), voice = new Voice(sound, $('gio'), HE.voice, { get: () => saved('heard'), put: heard => keep({ heard }) })
if (HERE.tune) sound.own = { start: Array.isArray(HERE.tune) ? HERE.tune[Math.random() * HERE.tune.length | 0] : HERE.tune }
let stock = null, sky, sun, flora, traffic, fx, bits, shards, glare, rush, post, specs, meter, app, held3, board, bag, ring, film, home, studio = null, ready = false
const mats = {}, wheels = {}
const me = { poser: new Poser() }, foe = { poser: new Poser(), pilot: new Pilot({ skill: .72, lane: R.LANE * .55 }) }
/** the courier: money, rating, where the last order ended */
const JOBS = 8, D = CAREER && R.TOWN ? await import('./doors.js') : null
let asKept = null, asKnown = null; const courier = () => { const k = saved('career'); if (k && k === asKept) return asKnown; const c = known(k); if (!D || c.home) { asKept = k; return asKnown = c } const h = D.home(Math.random()), n = { ...c, home: h, at: h.s }; keep({ career: n }); return n }, here = () => S.career && D ? courier().at : START
/** where the courier is now, also in the middle of a ride */
const whereAt = () => S.mode === 'menu' || !me.ride ? courier().at : Math.round(me.ride.s)
/** the courier is at home: only there are the socket, the other wheels and the workshop */
const athomeNow = () => { const c = courier(); return !D || !c.wheel || !!S.den || Math.abs(whereAt() - c.home.s) < 9 }, toHome = () => { const c = courier(); return D && c.home && c.at !== null ? D.guide(c.home.s).metres(whereAt()) : 0 }
const S = { mode: 'menu', replay: null, date: -4, career: false, job: null, wheel: Q.get('wheel') || 'v14', clock: 0, slow: 1, foeT: 0, meT: 0, msg: 0, said: '', up: false, out: 0, rise: 0, cam: { yaw: 0, d: 4, h: 1.5, fov: 60, shake: 0, roll: 0, p: V(), t: V(), hard: true, self: (saved('view') ?? 'auto') === 'auto', at: clamp(Math.round(+saved('view') || 0) + (saved('view') === undefined || saved('view') === null || saved('view') === 'auto' ? 1 : 0), 0, HEIGHTS.length - 1) }, crashes: 0, t: 0, best: 0, auto: Q.has('auto'), link: null, intro: 1, trip: [], hudT: 0, hudN: 0, histT: 0, topV: 0, bank: 0, split: [], bestSplit: [], mute: !!saved('mute'), music: saved('tune') ?? true }

async function boot() {
  await renderer.init(); ready9(renderer); { const q = renderer.backend.device?.queue, put = q?.writeTexture; if (put) q.writeTexture = function (to, d, at, size) { const from = at.offset || 0, n = at.bytesPerRow * (at.rowsPerImage || size.height) * (size.depthOrArrayLayers || 1); return put.call(this, to, from && d.buffer && from + n <= d.byteLength ? new Uint8Array(d.buffer, d.byteOffset + from, n) : d, from && d.buffer && from + n <= d.byteLength ? { offset: 0, bytesPerRow: at.bytesPerRow, rowsPerImage: at.rowsPerImage } : at, size) } }   // one tile of the town: only its own bytes, not the whole sheet (some browsers copy all they are given)
  renderer.onDeviceLost = i => { if (plainer('device lost: ' + (i?.message || ''))) return; renderer.setAnimationLoop(null); sound.c?.suspend(); stopped('The graphics stopped', 'Tap to load again'); $('load').onclick = () => location.reload() }; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
  const tl = new THREE.TextureLoader(), got = {}, lite = u => u.replace(/^assets\/(.*)\.\w+$/, 'assets/low/$1.webp'), small = u => tier !== 'low' ? u : lite(u), fetch1 = u => tries(() => tl.loadAsync(small(u))).catch(e => { if (!/\.avif$/.test(small(u))) throw e; return tl.loadAsync(lite(u)) })      // a browser that cannot read AVIF takes the pictures for phones
  // unpacked beside the page (an ImageBitmap), or the page stands still for each one when the card gets it. Upside down, because three.js cannot turn these; not for pictures that are read here
  const flips = await (async () => { try { const c = new OffscreenCanvas(1, 2).getContext('2d'); c.fillRect(0, 0, 1, 1); const b = await createImageBitmap(c.canvas, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }); c.clearRect(0, 0, 1, 2); c.drawImage(b, 0, 0); return c.getImageData(0, 1, 1, 1).data[3] === 255 && !c.getImageData(0, 0, 1, 1).data[3] } catch { return false } })()
  const load = (u, s) => got[u] ||= fetch1(u).then(async t => { if (s) t.colorSpace = THREE.SRGBColorSpace; if (flips && !/assets\/(sky|room)\./.test(u)) try { const b = await createImageBitmap(t.image, { imageOrientation: 'flipY', premultiplyAlpha: 'none' }); t.image = b; t.flipY = false; t.onUpdate = () => { t.onUpdate = null; t.source.data = { width: b.width, height: b.height }; b.close() } } catch { /* the plain picture does it too */ } return t })
  if (!R.TOWN) { load('assets/plants/twigs_d.avif', true); load('assets/plants/spruce_n.avif'); load('assets/plants/oak_n.avif'); for (const id of ['rock_a', 'rock_b', 'rock_c']) { load(`assets/plants/${id}_d.avif`, true); load(`assets/plants/${id}_n.avif`) } }   // everything starts at once
  const skyP = makeSky(scene, renderer, load, () => coming.then(a => a[0].noise), TIER.near > 1024)
  THREE.DefaultLoadingManager.onProgress = (u, a, b) => { fill(.08 + .26 * Math.min(1, a / Math.max(b, 42))) }
  const step = (s, to, pace, secs) => { $('load').dataset.step = s; return Promise.race([fill(to, pace, secs), new Promise(r => setTimeout(r, 160))]) }   // the logo must be on its way before the heavy part
  const coming = Promise.all([loadGround(load, tier === 'low' ? .5 : 1), loadSpecs(), load('assets/tex/leather_n.avif'), load('assets/tex/denim_n.avif'), load('assets/tex/denim_d.avif', true), loadRider(), load('assets/tex/linen_n.avif'), loadHelmet(), loadCars(tier === 'low'), loadShoes(null, load, tier === 'low'), loadShoes(RIVAL, load, tier === 'low', .3), document.fonts.load('40px Russo').catch(() => {})]); if (!R.TOWN) { await new Promise(r => setTimeout(r, 30)); landShape() }     // while it comes down
  const [T, sp, ln, dn, dd, , wn, , , myShoes, hisShoes] = await coming
  for (const t of [ln, dn, dd, wn]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4 } specs = sp; if (!Q.has('wheel')) S.wheel = saved('wheel'); if (!Object.hasOwn(specs, S.wheel)) S.wheel = 'v14'
  sky = await skyP; sun = makeSun(scene, TIER, T.noise); S.day = sun.sun.intensity; S.date = today()
  await step('Shaping the land', .41, .8); if (R.TOWN) { [T.rooms, T.names] = await Promise.all([load('assets/rooms.avif', true), load('assets/names.webp', true)]); T.names.anisotropy = 8 } if (R.TOWN) flora = await (await import('./town.js')).makeTown(scene, T, { ...TIER, load }); else { const land = makeLand(scene, T); makeRoad(scene, T); makeLake(scene, T, sky.tex); await step('Growing trees', .47, .8); flora = await makeFlora(scene, T, load, { ...TIER, ground: land.ground }) }
  await step('Dressing riders', .50, 1.2); const cloth = { leatherN: ln, denimN: dn, denimD: dd, linenN: wn }
  me.mesh = new RiderMesh(scene, riderMaterials(cloth, LOOKS.black, myShoes)); foe.mesh = new RiderMesh(scene, riderMaterials(cloth, LOOKS[RIVAL], hisShoes), HE.build); RiderMesh.ground = R.height; if (HE.pack) foe.mesh.bones[1].add(makePack())
  if (D) { const marks = await load('assets/marks.webp', true); marks.anisotropy = 8; bag = makeBag(COMPANY, marks); bag.visible = false; me.mesh.bones[1].add(bag); ring = new Ring(scene); if (HANDOVER) film = new Handover(scene, COMPANY, cloth, marks); home = new Home(scene, await load('assets/room.webp')) }
  if (CAREER && R.TRACK === JOBS && begun === 'career') S.wheel = courier().wheel || 'one'; wheel(S.wheel)
  $('gio').firstElementChild.textContent = HIM.toUpperCase(); foe.w = makeWheel(HE.wheel, { ...HIS(), livery: HE.livery, paint: HE.paint }); foe.w.plain(NEAR); scene.add(foe.w.root)   // Gio always rides his own P6
  await step('Charging the phone', .52, 1.2); await Promise.all([400, 500, 700].map(w => document.fonts.load(w + ' 20px Roboto')).concat(document.fonts.load('26px Russo'))).catch(() => {})
  if (phone && saved('steer') === 'tilt') input.mode = 'tilt'
  const radio = new Player(sound); radio.ready = () => { sound.start(); if (S.mute) { S.mute = false; keep({ mute: false }) } sound.mute(false) }; radio.say = () => { if (app) { app.dirty = true; if (!radio.on) tune() } }
  app = new App(specs, { laid: d => keep({ desk: d }), wall: id => keep({ wall: id }), play: () => app.go('modes'), race: (id, alone) => { S.practice = !!alone; S.career = false; app.on.track(id) }, sfx: k => { if (S.mute) return; sound.start(); sound.mute(false); sound.menu(k) }, mode: () => { S.practice = S.career = false; return courier().wheel ? app.go('career') : career(true) }, career: anew => { S.practice = false; career(anew) }, away: () => { if (engaged()) return app.go('live'); spend(); app.on.take(homeward(courier(), D.guide)) }, chart: (l, o, ms) => survey(l, o, ms), map: (...a) => ground(...a), cancel, stow, seen: () => { keep({ career: { ...courier(), unseen: 0 } }) }, taught: id => teach(id), buy: id => { if (!athomeNow() || engaged()) return app.go('away'); if (S.mode !== 'menu') return goHome('shop'); const had = courier().own.includes(id), c = buy(courier(), id); if (!c) return; keep({ career: c }); sound.start(); sound.mute(S.mute); if (had) return app.go('desk'); app.got = id; app.go('bought'); den('ring') }, sell: id => { if (!athomeNow() || engaged()) return app.go('away'); const c = sell(courier(), id); if (c) { keep({ career: c }); app.dirty = true; sound.chime() } }, tuned: id => mine(id), choose: id => { keep({ career: { ...courier(), wheel: id } }); sound.start(); sound.mute(S.mute); sound.chime(); app.dirty = true }, improve: p => { const c = courier(), n = improve(c, c.wheel, p); if (n) { keep({ career: n }); app.dirty = true; sound.chime() } }, home: s => engaged() ? app.go('away') : dim(() => { goHome(s) }), quit: () => leave(() => { if (engaged()) giveUp(); toMenu(S.career ? 'desk' : 'home', false) }), work: () => { const c = courier(); if (!c.wheel || !c.reg) return app.go('register'); if (S.job) return app.go('live'); app.offers = fetched(); app.go('orders') }, decline: o => { shift.decline(o, standing(courier())); app.offers = fetched() }, register: () => { keep({ career: { ...courier(), reg: true } }); sound.start(); sound.mute(S.mute); sound.chime(); app.offers = fetched(); app.go('orders') }, ride: () => app.on.take(null), take: o => { if (S.dark) return; if (input.mode === 'tilt') input.tiltOn(); sound.start(); voice.wake(); sound.mute(S.mute); sound.score(S.music); full(); if (o && !o.home) shift.take(); app.offers = shift.list; if (S.mode === 'ride') return !o ? stow() : S.pack || o.home ? assign(o) : dim(() => { if (S.mode === 'menu') return; assign(o); S.veil = .2 }, -1, .45); S.den || stock ? dim(() => { launch(o) }) : launch(o) }, track: (id, scores) => { if (scores) return records(id); if (id !== R.TRACK) return travel(id); app.go('scan'); if (saved('wheel')) app.show(saved('wheel')) }, connect, best: () => { if (S.career) toMenu(); app.list(true); board.places().then(() => { app.dirty = true }) }, draw: id => making(id), bring: () => making(null, true), mine: id => rideMine(id), sound: () => { hear(); tune() }, legal: () => { keep({ legal: !saved('legal') }); app.dirty = true }, hints: () => { S.hints = !S.hints; keep({ hints: S.hints }); app.dirty = true; if (S.hints) { teller.reset(); speech.say('Directions on') } else speech.say('Directions off') }, report: () => { readout(); app.dirty = true }, lens: i => i === 'auto' ? alone() : aloft(i), wide: () => whole(!S.wide), foot: () => { keep({ foot: footSide() > 0 ? 'left' : 'right' }); S.side2 = footSide(); app.dirty = true }, units: () => { units = units === 'mph' ? 'km/h' : 'mph'; keep({ units }) }, quality: () => { const o = Object.keys(TIERS), u = new URL(location.href); keep({ q: o[(o.indexOf(tier) + 1) % o.length] }); u.searchParams.delete('q'); u.href === location.href ? location.reload() : location.assign(u) }, steer: async () => { const t = input.mode === 'touch' && await input.tiltOn(); if (!t) input.tiltOff(); keep({ steer: input.mode }); app.dirty = true } }, stats, tier === 'low' ? 1.5 : 2); app.radio = radio
  app.laid = saved('desk') || {}; app.offers = []; app.paper = saved('wall'); board = new (OWN ? OwnLaps : Board)($('board'), road, { name: k => short(specs[k]?.name || k), track: R.TRACK, rival: RIVALS[HOST], phone, chime: () => sound.chime() }, OWN && { track: OWN, wheels: Object.keys(specs), units: () => units }); boards[R.TRACK] = board
  held3 = await makePhone(cloth, app.c, renderer, { lite: tier === 'low' }); scene.add(held3.root); { const p = held3.pair(); film?.wear(p); home?.wear(p) }
  traffic = new Traffic(scene, phone ? Math.min(5, R.PLACE.cars) : R.PLACE.cars); traffic.park(scene, phone ? PARKED.filter((p, i) => i % 2) : PARKED); if (flora.yards) traffic.home(scene, phone ? 5 : 14, flora.yards); fx = new Fx(scene, T, camera); if (!R.TOWN) count = new Countdown(scene, T.noise); if (JETS && R.PLACE.kind === 'russia') jets = new (await import('./jets.js')).Jets(scene); for (const w of [me, foe]) w.mark = new Track(scene, T); bits = new Debris(scene, phone ? 90 : 220); shards = new Shards(scene, SUN, phone ? 80 : 160); glare = new Glare(scene, traffic.cars.length || 1); rush = new Rush(scene, phone ? 70 : 130); post = new Post(renderer, scene, camera, { wet: R.WET, ...TIER.post }); meter = new Meter(renderer, $('stats'), post, tier); fit()
  $('gpu').textContent = /^intel/i.test(meter.gpu) && !phone ? 'Running on Intel graphics. If this computer has a bigger GPU, set the browser to High performance in the Windows graphics settings.' : meter.gpu.startsWith('WebGL') ? 'This device runs the game with simpler graphics (WebGL).' : ''; setWheel(S.wheel); size(); toMenu()
  scene.traverse(o => { if (o.isMesh && o.castShadow && !o.userData.own && o.parent?.name !== 'land' && (tier !== 'low' || !o.layers.isEnabled(STATIC))) o.layers.enable(NEAR) })   // phones: trees keep the big map's softer shadow
  for (const o of [me.mesh.group, foe.mesh.group, foe.w.root]) first(o); first(held3.root); pin(held3.root); held3.root.traverse(o => o.material && heldMats.add(o.material)); for (const c of traffic.cars) first(c.o, false)
  await step('Warming up', 1, 1, saved('warm') || 12); const began = performance.now(), early = begun === 'career'
  if (Q.has('manual') && !Q.has('warm')) { await brew(async () => { look(1 / 60); draw(1 / 60) }); ready = true; if (early) arrive() }
  else { for (const c of traffic.cars) c.o.traverse(o => { o.userData.later = true }); stock = new Stock(renderer, scene, wanted(early), early ? 0 : .5)
    if (stock.on) { await stock.noted(warm); ready = true; if (early) arrive(); else toMenu(); stock.ask(0); for (let i = 0, n; i < 6 && n !== 0; i++) { stock.now = true; n = stock.made = 0; await one(); stock.now = false; n = stock.made; while (stock.open) await new Promise(r => setTimeout(r, 8)); if (n || !i) sun.rebake() } }
    else { stock = null; await warm(); ready = true; if (early) arrive() } if (stock && (Q.has('tour') || Q.has('bench') || Q.has('auto'))) await stock.all() }
  frame(1 / 60); await renderer.backend.device?.queue.onSubmittedWorkDone(); if (leaving) return; shown = !stock; keep({ warm: +clamp((performance.now() - began) / 1000, 2, 40).toFixed(1) }); await step('Ready', 1, 9); document.body.classList.add('ready'); window.filled?.()
  if (!early) arrive(); window.ready = true; if (!Q.has('manual')) renderer.setAnimationLoop(loop)
  if (Q.has('tour')) tour = new Tour({ S, me, start, setWheel, want: S.wheel, solids: (x, z) => flora.near(x, z), report: t => { meter.toggle(false); $('stats').hidden = false; $('stats').textContent = t } }, Q.get('tour'))
  if (Q.has('bench')) bench({ S, start, post, renderer, meter, tier, el: $('stats'), seconds: +(Q.get('bench') || 40) })
}
/** the graphics card gets all its programs at the same time, not one after the other: what is not ready yet is left out of these first pictures, which nobody sees. The shadows are baked again afterwards, with everything in them. PMREM, the soft light of the sky, is worked out only once, so that one cannot wait */
async function brew(pictures) {
  const U = renderer.backend.device && renderer.backend.pipelineUtils, own = U?.createRenderPipeline; if (!own) return pictures()
  const all = []; U.createRenderPipeline = function (o, list) { return own.call(this, o, list || (/^PMREM/.test(o.material.name) || o.context.textures?.some(t => /^PMREM/.test(t.name)) ? null : all)) }; try { await pictures() } finally { delete U.createRenderPipeline } await Promise.all(all); sun.rebake()
}
const one = async () => { await new Promise(r => { const id = setTimeout(r, 400); requestAnimationFrame(() => { clearTimeout(id); r() }) }); look(1 / 60); if (!ready) me.mesh.group.visible = true; draw(1 / 60) }
/** how soon a thing is wanted (stock.js): 0 what the first picture needs, .5 the phone that comes up after the look round the room, 1 the next scenes at home, 1.5 the rider, whom you do not see while he holds the phone, then the street, then other riders and cars. early: the first picture is home */
const wanted = early => o => {
  for (let p = o; p; p = p.parent) { if (p === held3.root) return early ? .5 : 0; if (p === me.w.root) return 1; if (p === me.mesh.group) return 1.5; if (p === foe.mesh.group || p === foe.w.root || p.userData.later) return 3; if (p === film?.root || (home && (p === home.box || p === home.limbs || p === home.wow || p === home.plug || p === home.pour))) return early ? 1 : 3; if (p === home?.root) return early ? 0 : 3 } return early ? 2 : .5 }
/** the rest gets ready bit by bit: while you look at the phone and touch nothing, and at full speed when somebody waits in the dark for it */
let touched = 0, turn2 = 0; for (const n of ['pointerdown', 'pointermove', 'touchmove', 'keydown', 'wheel']) addEventListener(n, () => { touched = performance.now() }, { capture: true, passive: true })
function supply() {
  if (stock.has()) { stock = null; shown = true; S.bakes = 2; return } const need = S.dark ? S.dark.t > .7 ? S.dark.need : -1 : S.den?.out !== undefined ? 1 : S.link > 1.2 ? 9 : undefined; if (need !== undefined) return stock.work(40, need)
  if (S.mode !== 'menu') return stock.work(2); if (S.den?.at === 'look') return stock.work(2, .5); if (S.rise >= 1 && !S.glide && (!S.den || S.den.at === 'shop') && !app.anim && !app.glide && !app.press && !app.held && performance.now() - touched > 350 && ++turn2 % 2) stock.work(3)
}
/** draw everything once, on the road too, so the first launch does not wait for shaders. One picture per refresh, or three.js skips it */
async function warm() {
  const cut = [], vis = []; scene.traverse(o => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; cut.push(o) } }); for (const w of [wheels, { p6: foe.w }]) for (const k in w) { vis.push([w[k].root, w[k].root.visible]); w[k].root.visible = true }
  S.mode = 'ride'; S.intro = 1; mode(''); rush.warm = flora.whole = true; S.up = true; S.out = 1; S.solo = !!R.TOWN; if (ring) ring.o.visible = true; S.career = S.pack = !!bag; film?.warm(true); home?.warm(true, me.ride); me.mesh.bare(true); tick(1 / 60); await one(); film?.warm(false); home?.warm(false); me.mesh.bare(false); S.up = false; S.out = 0; S.intro = .5; tick(1 / 60); await one(); rush.warm = flora.whole = S.pack = false; ring?.hide(); for (const o of cut) o.frustumCulled = true; for (const [o, v] of vis) o.visible = v; toMenu(); tick(1 / 60); await one()
}
/** phones: the picture is drawn smaller than the canvas and sharpened */
const fit = () => { if (post && TIER.inner) { post.base = Math.min(1, TIER.inner / renderer.getPixelRatio()); post.scale() } }
function size() { if (studio?.on) return; const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TIER.px)); renderer.setSize(w, h, false); fit(); camera.aspect = w / h; camera.updateProjectionMatrix(); post?.cut(); if (S.paused) requestAnimationFrame(() => draw(1 / 60)) }
addEventListener('resize', size)

// ------------------------------------------------------------------ menu and state
const show = v => units === 'mph' ? v / MPH : v * 3.6
const dist = m => units === 'mph' ? (m / 1609.344).toFixed(1) + ' mi' : (m / 1000).toFixed(1) + ' km', log = f => { const p = saved('st') || {}; keep({ st: { ...p, ...f(p) } }) }
/** the sound button: sound, sound and music, nothing */
const heard = () => S.mute ? ['volume_off', 'Sound off'] : S.music ? ['music_note', 'Sound + music'] : ['volume_up', 'Sound on']
const hear = () => { if (S.mute) S.mute = false; else if (S.music) { S.music = false; S.mute = true } else S.music = true; sound.mute(S.mute); sound.score(S.music); keep({ mute: S.mute, tune: S.music }) }
/** numbers for the phone's start screen */
/** another track is another place: the page loads again with its number and carries on where you were */
/** the menu's music. Browsers allow sound only after a tap, so every tap on the menu asks for it */
const tune = () => { if (S.den || S.mode !== 'menu' || !S.music || S.mute || navigator.userActivation?.hasBeenActive === false) return; sound.start(); sound.mute(false); sound.score(true); sound.cue('menu') }
function travel(id, own) {
  if (S.going) return; S.going = true; const u = new URL(location), t = own ? { id, name: own.name, where: about(own, units), face: photo9(own), way: shape(own, 52, 130, 300, 340).map(p => p.map(v => +v.toFixed(1))) } : { ...list().find(t => t.id === id), ...S.career ? JOB : {} }; if (S.practice && !S.career && !t.free && !own) t.face = FACE(id + 'x'); const pic = t.face || FACE(id); u.searchParams.set('track', id); try { sessionStorage.setItem('euc-go', S.career ? 'career' : S.practice ? 'practice' : 'race') } catch { /* starts at home then */ }
  if (S.career && !courier().wheel) { try { sessionStorage.setItem('euc-stage', JSON.stringify({ id, career: true })) } catch { /* the plain start */ } return dim(() => { location.assign(u); return true }, -1) }      // no picture: the first thing you see of home is home
  app.to = t; app.go('stage')
  // the loading goes on inside the phone: the next page starts with this very picture and knows where the phone's screen is in it
  const go = () => { clearTimeout(late); if (S.going === 2) return; S.going = 2; location.assign(u) }, late = setTimeout(go, 1500)
  const face = app.pic(pic) || app.pics[pic], snap = () => { if (S.going !== 2) S.snap = { n: 4, f: () => { try { const c = renderer.domElement, k = Math.min(1, 1600 / Math.max(c.width, c.height)), o = Object.assign(document.createElement('canvas'), { width: Math.round(c.width * k), height: Math.round(c.height * k) }); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); held3.root.updateWorldMatrix(true, true); const at = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => { const p = held3.screen.localToWorld(V(x * SCREEN.w / 2, y * SCREEN.h / 2)).project(camera); return [p.x / 2 + .5, .5 - p.y / 2] }); sessionStorage.setItem('euc-stage', JSON.stringify({ id, name: t.name, pic: o.toDataURL('image/jpeg', .86), at, way: t.way || (t.free ? JOB.way : WAY(id)), size: [AW, AH] })) } catch { /* no room for it: the plain start */ } go() } } }; if (face.ok) snap(); else face.decode().then(snap, snap)   // with the photo in it
}
addEventListener('pageshow', e => { if (e.persisted && S.going) { S.going = false; app?.list() } })   // back again, and the page was only asleep
/** what the page before wanted here */
let sent = null; try { const o = fromLink(location.hash); if (o) sent = keepTrack(o) } catch { /* a broken link: the plain start */ } if (location.hash) history.replaceState(history.state, '', location.pathname + location.search)
let maker = null; const same9 = o => !!OWN && o && JSON.stringify({ ...o, id: 0 }) === JSON.stringify({ ...OWN, id: 0 })
/** a song to try, '' for silence again: the game's own music waits meanwhile */
let trial = null, paused9 = false
function tryOut(id) { const r = app.radio; if (!id && !trial) return; trial?.pause(); if (!id) { trial = null; sound.mute(S.mute); if (paused9) r.el?.play().catch(() => {}); paused9 = false; return } if (!trial && r?.on) { paused9 = true; r.el?.pause() } sound.mute(true); trial = new Audio(`assets/songs/${id}.mp3`); trial.volume = .7; trial.play().catch(() => {}) }
/** the editor. Its page lies over the game, which rests meanwhile */
function making(id, bring) {
  maker ||= new Maker({ units: () => units, hear: tryOut, take: s => keepTrack(fromLink(s) || readTrack(s)), ride: id => { maker.on = false; maker.o.hidden = true; document.body.classList.remove('making'); rideMine(id) }, close: () => { app.dirty = true; canvas.focus({ preventScroll: true }); if (history.state?.maker) history.back() }, laps: (box, q) => new OwnLaps(box, onTrack('x' + stamp(q), saved, keep), { name: k => short(specs[k]?.name || k), chime: () => sound.chime() }, { track: q, wheels: Object.keys(specs), units: () => units }).show() })
  if (!history.state?.maker) history.pushState({ maker: 1 }, ''); bring ? maker.bring() : maker.open(id)
}
function rideMine(id) { const o = allMine().find(t => t.id === id); if (!o || sound9(o).why.length) return; S.practice = S.career = false; chooseMine(id); if (!same9(o)) return travel(MINE, o); app.quick = true; app.go('scan'); if (saved('wheel')) app.show(saved('wheel')) }
function ownList() { const t = saved('tracks') || {}; return allMine().map(o => { const b = Math.min(...Object.values(t['x' + stamp(o)]?.laps || {}).map(l => l[0]?.[0] ?? 1e9)); return { ...o, best: b < 1e9 && clock(b), fine: !sound9(o).why.length } }) }
/** the song that belongs to the track, from GO on */
function ownSong(on) { const p = app?.radio; if (!OWN?.tune || !p) return; if (!on) { if (S.sung) p.stop(); S.sung = false; return } const i = SONGS.findIndex(s => s.id === OWN.tune); if (i < 0 || !S.music || S.mute || p.on || S.empty) return; p.play(i); S.sung = true }
const raced = () => !S.solo || (LONE && !S.empty && !S.career && !S.job)
let begun; try { begun = sessionStorage.getItem('euc-go'); sessionStorage.removeItem('euc-go') } catch { /* no memory */ }
function arrive() { if (sent) { app.go('mine'); return making(sent) } const go = begun; if (!go) return; if (go === 'career') return CAREER && R.TRACK === JOBS ? jobs() : undefined; S.practice = go === 'practice'; app.quick = true; app.opened(R.TRACK, S.practice); app.go('scan'); if (saved('wheel')) app.show(S.wheel) }
/** the rows of the track list */
function list() { const b = Object.fromEntries(bests(saved).map(l => [l.track, l])); return TRACKS.map(t => ({ ...t, id: t.free && !(NIGHTLY && S.practice) ? undefined : t.id, rival: RIVALS[t.rival]?.name, best: b[t.id] && clock(b[t.id].t), place: board?.place[t.id] })) }
function stats() {
  const o = saved('st') || {}, n = v => v ? clock(v) : '--', r = me.ride, on = S.mode !== 'menu', j = S.job, yd = units === 'mph' ? 1.0936 : 1, gap = (foe.ride?.dist - r?.dist) * yd, street = () => R.TOWN ? R.NAMES[R.NAME[Math.floor(r.s)]] || '' : ''
  return { now: S.career && R.TOWN ? hands(S.hour ?? courier().hour ?? MORNING) : null, date: S.career && R.TOWN ? new Date(2027, 0, 1 + Math.floor(S.date)) : null, riding: on, steady: S.mode !== 'menu' || (S.rise >= 1 && !S.glide && (!S.den || S.den.at === 'shop')), taught: saved('taught') || {}, get homeward() { return S.career ? toHome() : 0 }, busy: engaged(), get run() { return j && { home: !!j.o.home, leg: j.leg, name: (j.leg ? j.o.to : j.o.from)?.name, d: j.d || 0, left: j.o.secs - (S.clock - j.t0), food: j.o.food, fixed: j.o.fixed, falls: j.falls, me: 1 - clamp(j.d / (j.long || 1)), turn: j.turn, street: street() } },
    get live() { return on && { id: S.wheel, v: show(r.v), max: Math.round(show(r.spec.topMph * MPH)), load: clamp(r.load), soc: r.soc, trip: dist(r.dist * (S.career && D ? FAR : 1)), time: clock(S.clock).replace(/\.\d+$/, ''), top: show(S.topV), where: street(), gap: S.solo ? null : [HIM.toUpperCase() + (gap > 0 ? ' AHEAD' : ' BEHIND'), `${Math.round(Math.abs(gap))} ${units === 'mph' ? 'yd' : 'm'}`, gap > 0] } }, units, phone, legal: !!saved('legal'), hints: S.hints, voice: speech.there && !S.mute, talks: speech.busy && S.t < (S.talk || 0), lens: S.cam.at, lensAuto: S.cam.self, wide: whole.can ? S.wide : null, foot: footSide() > 0 ? 'Right' : 'Left', practice: S.practice, nightly: NIGHTLY, career: CAREER, courier: courier(), job: S.career, inside: !!S.den, home: athomeNow(), soc: on ? r.soc : S.career && D ? courier().soc[courier().wheel] ?? 1 : 1, far: (m, fine) => { const q = m * (S.career && D ? FAR : 1); return fine && q < 1000 ? `${Math.round(q * yd / 10) * 10} ${units === 'mph' ? 'yd' : 'm'}` : dist(q) }, lap: R.N, rival: HE.name, get tracks() { return list() }, own: !!OWN, get mine() { return ownList() }, steer: input.mode, sound: heard(), quality: tier[0].toUpperCase() + tier.slice(1), best: n(Object.values(road.get('best') || {}).sort((a, b) => a - b)[0]), last: n(road.get('last')), top: o.top ? Math.round(show(o.top)) + ' ' + units : '--', rides: String(o.rides || 0), falls: String(o.falls || 0), trip: dist(o.trip || 0), odo: dist(o.odo || 0) } }
/** add what was ridden since the last call; tests do not count */
function bank() { if (S.career && S.hour !== undefined && !S.auto && !S.script && !S.empty) { const c = courier(); if (Math.abs((c.hour ?? MORNING) - S.hour) > .02) keep({ career: { ...c, hour: +S.hour.toFixed(3) } }) } const d = me.ride.dist - S.bank; if (d < 1 || S.auto || S.script || S.empty) return; S.bank = me.ride.dist; log(p => ({ odo: (p.odo || 0) + d, trip: me.ride.dist, top: Math.max(p.top || 0, S.topV) })) }
/** the card has been up for a moment: a tap meant for the ride does not press its button */
const settled = () => performance.now() - S.card > 500
$('again').onclick = () => { if (!settled()) return; if (input.mode === 'tilt') input.tiltOn(); full(); again() }; $('home').onclick = () => S.mode === 'menu' ? shut() : settled() && out()
/** the back key (or Esc) while riding: everything stops behind a small menu */
function pause(on) {
  if (on) { voice.hush(); speech.hush() }
  if (!on && S.tell) { S.tell = 0; $('coach').className = ''; teach('phone') }
  if (!ready || on === !!S.paused || (on && (S.mode !== 'ride' || S.intro < 1))) return; S.paused = on; S.pausedAt = performance.now(); $('pause').hidden = !on; document.body.classList.toggle('still', on); input.k.clear(); input.finger = null; last = 0; if (S.mode === 'ride') awake(!on); if (!on) { sound.c?.resume(); if (S.mode === 'ride') { S.back = 0; canvas.focus() } return }
  $('pmenu').textContent = OUT(); $('pagain').hidden = S.career; $('pmenu').hidden = S.career && !!(film?.on || S.flat); sound.c?.suspend(); const j = S.job, time = `${Math.floor(S.clock / 60)}:${String(Math.floor(S.clock % 60)).padStart(2, '0')}`, soc = Math.round(me.ride.soc * 100); $('pinfo').textContent = S.career ? 'Day ' + courier().day + (j ? ', to ' + (j.leg ? j.o.to : j.o.from).name : '') : HERE.name + (S.solo ? ', practice' : ' against ' + HE.name)
  $('psum').innerHTML = [['Speed', Math.round(show(me.ride.v)) + ' ' + units], ['Time', time], ['Battery', soc + '%', soc <= 15 ? '#ef5350' : soc <= 30 ? '#ffa726' : '#66bb6a']].map(([a, b, c]) => `<div class="${a.toLowerCase()}"><dt>${a}</dt><dd${c ? ` style="color:${c}"` : ''}>${b}</dd></div>`).join(''); $('pfilm').hidden = tape.count < 20; pauseSound(); pauseLens(); pauseBar(); $('pgo').focus({ preventScroll: true })
}
/** what a round button does now, as its picture and its name; told: the name also shows for a moment beside it */
const named9 = (id, i, t, told) => { const e = $(id); e.querySelector('path').setAttribute('d', ICON[i]); e.setAttribute('aria-label', t); e.title = t; e.dataset.now = t; e.classList.remove('told'); if (told) { void e.offsetWidth; e.classList.add('told') } }
const pauseLens = told => named9('plens', 'videocam', 'Camera ' + (S.cam.self ? 'auto' : HEIGHTS[S.cam.at].name.toLowerCase()), told)
/** how far round the track, or how far to the shop */
function pauseBar() {
  const j = S.job, e = $('pbar'), part = j ? 1 - (j.d || 0) / (j.long || 1) : me.ride.dist / LAP; e.hidden = S.career && !j; if (e.hidden) return; const gap = foe.ride.dist - me.ride.dist, yd9 = units === 'mph' ? 1.0936 : 1
  paint('pbar', e.clientWidth || 376, 54, (g, w, h) => { const X = q => 14 + (w - 28) * clamp(q), y = h - 15, say = (t, x, c, a, b) => { g.font = `${b} 15px Roboto, sans-serif`; g.textAlign = a; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, 17) }; g.clearRect(0, 0, w, h); g.fillStyle = '#0c1019b0'; g.beginPath(); g.roundRect(0, 0, w, h, 12); g.fill(); g.lineCap = 'round'; g.lineWidth = 6
    for (const [b, c] of [[1, '#ffffff30'], [part, C.teal]]) { g.strokeStyle = c; g.beginPath(); g.moveTo(X(0), y); g.lineTo(X(b), y); g.stroke() } say(j ? dist((j.d || 0) * FAR) + ' to go' : `${dist(Math.max(0, me.ride.dist)).split(' ')[0]} of ${dist(LAP)}`, 14, C.teal, 'left', 700); const dot = (q, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X(q), y, r, 0, 7); g.fill() }
    if (!S.career && !S.solo) { say(`${HIM} ${Math.round(Math.abs(gap) * yd9)} ${units === 'mph' ? 'yd' : 'm'} ${gap > 0 ? 'ahead' : 'behind'}`, w - 14, C.orange, 'right', 500); dot(foe.ride.dist / LAP, 6, C.orange) } dot(part, 8, '#fff') }) }
/** another camera height while it stands still: the lens glides there, nothing else moves */
function lens9() { nextLens(); pauseLens(true); clearInterval(lens9.t); let n = 54; lens9.t = setInterval(() => { if (!S.paused || S.mode !== 'ride' || !n--) return clearInterval(lens9.t); look(1 / 60); draw(1 / 60) }, 16) }
const pauseSound = told => { const [i, t] = heard(); named9('psound', i, t, told) }, ridden = () => { if (touch()) for (let k = history.state?.ride || 0; k < 2; k++) history.pushState({ ride: k + 1 }, '') }   // two steps in the history: one Back opens the small menu, the next closes it, a touch arms both again
/** the whole screen, if the switch in EUC Planet is on: from the first tap on, in the menu too, and not only when a ride begins. On a phone it starts on, on a computer off. A browser only allows it inside a tap */
/** the page that holds the full screen: the one round the frame, if there is one (index.html), so the next track does not end it */
const OUTER = (() => { try { return window.frameElement?.id === 'frame' ? parent.document : document } catch { return document } })()
if (OUTER !== document) {
  const u = new URL(location.href); u.searchParams.delete('in'); parent.history.replaceState(parent.history.state, '', u.href.replace(/([?&])in=(&|$)/, '$1'))
  const safe = () => { const c = parent.getComputedStyle(OUTER.documentElement); for (const k of ['top', 'right', 'bottom', 'left']) document.documentElement.style.setProperty('--safe-' + k, c.getPropertyValue('--safe-' + k).trim() || '0px') }; safe(); addEventListener('resize', safe)
  addEventListener('pagehide', e => { if (e.persisted) return; OUTER.removeEventListener('fullscreenchange', shrunk); leaving = true; renderer.setAnimationLoop(null); renderer.backend.device?.destroy?.() /* two worlds at once are too much for a phone */ })
}
S.wide = saved('wide') ?? phone; const full = () => { if (S.wide && !OUTER.fullscreenElement && whole.can) try { OUTER.documentElement.requestFullscreen({ navigationUI: 'hide' })?.catch(() => {}) } catch { /* not in this frame */ } }
function whole(on) { S.wide = on; keep({ wide: on }); if (on) full(); else if (OUTER.fullscreenElement) OUTER.exitFullscreen?.()?.catch?.(() => {}); if (app) app.dirty = true }
whole.can = !!(OUTER.fullscreenEnabled && OUTER.documentElement.requestFullscreen)
// gone without the switch: on a phone in the middle of a ride it was the Back gesture, that is a pause, and Resume brings it back. Anywhere else he does not want it
function shrunk() { if (OUTER.fullscreenElement) return; if (S.mode === 'ride' && !S.paused) { stow(); pause(true) } if (phone && S.mode !== 'menu') return; if (S.wide) { S.wide = false; keep({ wide: false }); if (app) app.dirty = true } } OUTER.addEventListener('fullscreenchange', shrunk); $('hold').onclick = () => pause(true)
$('pagain').querySelector('path').setAttribute('d', ICON.replay)
$('pgo').onclick = () => { if (input.mode === 'tilt') input.tiltOn(); ridden(); full(); pause(false) }; $('pagain').onclick = () => { ridden(); full(); pause(false); S.line = raced() && !S.auto; start() }; $('pmenu').onclick = () => out(); $('psound').onclick = () => { hear(); if (app) app.dirty = true; pauseSound(true) }; $('plens').onclick = lens9; addEventListener('resize', () => { if (S.paused && !$('pause').hidden) pauseBar() })
/** a wheel was tapped on the phone: link to it, then pull the camera back and ride. Runs inside the tap, so sound and the motion question are allowed */
function connect(k) { if (input.mode === 'tilt') input.tiltOn(); sound.start(); voice.wake(); sound.mute(S.mute); sound.score(S.music); S.want = k; S.link = 0; keep({ wheel: k }); full() }
/** a wheel is built the first time somebody picks it, while the phone says "Connecting" */
const wheel = k => wheels[k] ||= (() => { const w = makeWheel(k, specs[k]); w.plain(NEAR); first(w.root); scene.add(w.root); S.fresh = 4; return w })()
/** what moves: marked for the blur, and drawn before the road and the land it hides */
const heldMats = new Set(), lit = new Set()      // what has a sky of its own: it must get dark by hand
const first = (o, order = true) => { tag(o); o.traverse(m => { const a = m.material; if (order && a?.isMeshStandardNodeMaterial && !a.envMap) { a.envMap = scene.environment; lit.add(a); a.envMapRotation.copy(scene.environmentRotation) } });   // riders get a third more sky light than the land, like a film crew's reflector
  if (order) o.traverse(m => { if (m.isMesh && !m.material.transparent) m.renderOrder = -2 }) }
/** a courier's wheel with the parts on it */
const mine = k => tuned(specs[k], courier().up?.[k], traits)
function setWheel(k, sp = specs[k]) {
  S.wheel = k; me.w = wheel(k)
  for (const j in wheels) wheels[j].root.visible = j === k; me.ride = new Ride(sp); foe.ride = new Ride(HIS()); foe.ride.form = FORMS[HE.style]; foe.pilot.line = HE.line; place(here())
}
function place(s, lat = R.LANE, v = 0, heading) { if (flora?.deer) flora.deer.only = null; me.ride.soc = S.career && D ? courier().soc[S.wheel] ?? 1 : 1; foe.ride.soc = 1; me.ride.least = S.career && D ? 0 : undefined; me.ride.reset(s, lat, v); if (heading !== undefined) me.ride.heading = heading; foe.ride.reset(s + 5, R.LANE * .3); foe.ride.dist = 5; me.doll = S.replay = null; tape.clear(); for (const a of [me, foe]) { a.poser = new Poser(); for (let i = 0; i < 60; i++) a.poser.update(a.ride, 1 / 60) } traffic.reset(s); S.cam.hard = true }
const mode = c => { document.body.className = (document.body.classList.contains('ready') ? 'ready ' : '') + c }
/** to black, then f. true from f: it stays black. need: what has to be ready before the light comes back (stock.js), T: how quick */
function dim(f, need = 9, T = 1) { if (S.dark && !S.dark.gone) return; S.dark = { t: 0, f, need, T }; app.busy = true }
/** out of a ride, through black */
const leave = f => { stow(); pause(false); dim(() => { f() }) }
/** out of a ride: in the career to the phone in your hand, never out of the career */
const out = () => { if (S.flat?.cost) return leave(bed); if (!S.career) return leave(toMenu); if (S.mode === 'crash') return again(); pause(false); phoneUp('desk') }, OUT = () => S.career ? 'My phone' : 'Main menu'
/** the work that comes to the courier where he is now: one order, sometimes two, and each only for a while */
const shift = new Shift(live => { const c = { ...courier(), at: whereAt() }, q = Math.random(); return offer(c, D.eats(), D.doors(), D.guide, paceOf(mine(c.wheel).topMph * MPH), Math.random() * 1e6 | 0, !c.done || q < .42 ? 0 : q < .82 ? 1 : 2, live) })
/** the ways to the kitchens are other ones while he rides about */
function fetched() { const at = whereAt(), f = fetched, l = shift.list; if (l.length && Math.abs(at - (f.at ?? 1e9)) > 30) { f.at = at; const p = paceOf(mine(courier().wheel).topMph * MPH); for (const o of l) moved(o, D.guide(o.from.s).metres(at), p) } return l }
/** time goes by for the orders, on the phone and in the street. Not while he carries one, nor in the scenes at home */
function dispatch(dt) {
  if (!D || !S.career || S.dark || S.job || S.flat || film?.on || !/^(menu|ride)$/.test(S.mode)) return; const c = courier(); if (!c.wheel || !c.reg || (S.den && S.den.at !== 'shop')) return shift.close()
  if (S.mode === 'ride' ? S.intro >= 1 : app.screen === 'orders') shift.open(); if (S.next && me.ride.v > 3) S.next = 0
  const e = shift.step(dt, standing(c), app.pull?.id === 'take' ? app.o : null); app.offers = fetched(); if (!e) return; const seen = S.mode === 'menu' || S.up; app.dirty = true
  if (e.gone) { app.lost(e.gone); if (ping.of === e.gone) $('ping').className = ''; return } sound.order(); shake([70, 60, 70], 200, .4, .4); if (seen) return app.come(e.come); if (S.next && me.ride.v < 1.2 && canLook()) { S.next = 0; return phoneUp('orders') } ping('work', `New order, ${usd(e.come.fixed)}`, `${e.come.from.name}, ${app.get().far(e.come.pick + e.come.trip)}`, 'orders'); ping.of = e.come
}
/** what the ride took out of the battery, and where it ended, stays in the career */
const engaged = () => !!S.job && !S.job.o.home, spend = () => { if (!D || !S.career || S.den || S.auto || !/^(ride|crash|done)$/.test(S.mode)) return; const c = courier(), r = me.ride; if (!c.wheel) return; if (S.flat?.cost) return; keep({ career: { ...c, soc: { ...c.soc, [S.wheel]: r.soc }, at: S.mode === 'done' ? c.at : Math.round(r.s) } }) }
function toMenu(screen = 'home', work = /orders|shop|desk|garage|register/.test(screen)) { spend(); if (S.mode !== 'menu') { S.rise = -.2; S.veil = 0 } S.up = false; S.out = 0; unpin(); S.flat = null; if (S.den) den(null); S.career = work; if (work) S.practice = false; S.job = null; ring?.hide(); voice.hush(); sound.still(); ownSong(false); board.hide(); awake(false); if (history.state?.ride) history.go(-history.state.ride); bank(); S.mode = 'menu'; pause(false); S.note = null; S.link = null; S.slow = S.intro = 1; tune(); mode('menu'); if (screen === 'orders') app.offers = fetched(); app.go(screen); app.still(); say(''); $('end').hidden = true; place(here()); S.bank = 0; post?.cut() }
/** from the phone to the road */
function launch(o) { if (S.den) den(null); if (S.career) { const w = courier().wheel; S.practice = false; setWheel(w, mine(w)) } S.job = o ? { o, t0: 0 } : null; S.flat = null; S.empty = !S.career && (!!S.practice || R.TOWN) && !o; S.solo = S.empty || S.career || !!o || LONE; S.due = courier().due?.length ? 25 : 0; S.next = 0; ridden(); awake(true); S.line = raced() && !S.auto; start(); S.intro = 0; mode('intro'); S.cam.hard = true }
function start(s = here(), lat, v, heading) { ownSong(false); S.up = false; S.out = 0; S.hudN = S.hudT = 0; $('top').getContext('2d').clearRect(0, 0, 9999, 9999) /* nothing of the ride before */; if (S.job) { Object.assign(S.job, { t0: 0, leg: S.job.o.home ? 1 : 0, hold: 0, falls: 0, d: S.job.o.pick, r: null }); aim(S.job.o.home ? S.job.o.to : S.job.o.from) } board.hide(); board = boards[R.TRACK]; me.mark.clear(); foe.mark.clear(); sound.start(); voice.wake(); voice.race(); S.was = undefined; S.apart = true; sound.mute(S.mute); sound.score(S.music); S.close = false; S.auto || S.line ? sound.still() : HERE.tune ? sound.cue('start', -2.9, 0, 0) : sound.cue('start'); S.count = S.line ? 0 : null; S.line = S.teased = S.cued = false; S.wait = 0; lights(0); sound.next = 0; bank(); { const st = saved('st') || {}; S.easy = (st.rides || 0) < 3; S.legal = !!saved('legal'); S.told = 0; S.level = Math.min(6, road.get('wins')?.[S.wheel] || 0); S.bestSplit = road.get('split_' + S.wheel) || []; S.best = road.get('best')?.[S.wheel] || 0; S.split = []; S.closest = 9; S.home = false; S.suck = null } S.go = Q.has('manual'); if (S.job && heading === undefined) { const w = S.job.guide.way(s, 40)[0]; if (w && w[1] < w[0]) { heading = R.heading(s) + Math.PI; lat = -R.LANE } } S.pack = !!S.job && !S.job.o.home; place(s, lat, v, heading); S.bank = 0; log(p => S.auto || S.empty ? p : { rides: (p.rides || 0) + 1 }); S.mode = 'ride'; S.clock = S.t = 0; S.meT = S.foeT = 0; S.crashes = 0; S.slow = S.intro = 1; S.topV = 0; S.trip = []; S.hudN = S.hudT = 0; mode(''); $('end').hidden = true; S.note = null; canvas.focus(); say(''); me.mesh?.wash(); me.w?.wash(); foe.w?.wash(); S.frost = undefined; flora.mend(); S.dust = .15 }
/** at home. at: 'look' round the room, 'shop' on the phone, 'ring' (ordered), 'wait' (the bell), 'box', 'wow', 'charge' (a night goes by); null: back to the street */
function den(at) {
  const was = S.den, glideOver = was?.at === 'look' && at === 'shop'; S.glide = glideOver && !CALM ? { p: camera.position.clone(), q: camera.quaternion.clone(), fov: camera.fov, dof: post.dof.value, t: 0, T: .62 } : null; if (!at) S.veil = 0; if (at === 'shop') S.rise = was?.at === 'look' ? -.6 : -.15; S.day ??= sun.sun.intensity; S.den = at ? { at, t: 0, s: was?.s || 0, dim: /ring|wait|box/.test(at) ? was?.at !== 'shop' : at === 'shop' && was?.at !== 'look' } : null; if (at === 'box') { if (S.wheel !== app.got) setWheel(app.got); mode('menu film') } if (at === 'wait') mode('menu film'); if (at === 'charge') sound.night(); if (at === 'shop' || at === 'ring') mode('menu')
  if (!at && was) S.bakes = 2; if (flora.land) flora.land.visible = !at   // indoors nobody sees the town
  if (at) { if (R.TOWN) setSun(null); home.show(me.ride); home.stage(at, film.root) } else { home.stage('', film.root); home.hide(); sound.inside(false); me.mesh.at.x = NaN; S.cam.hard = true; place(here()) } sun.sun.intensity = at ? at === 'wow' ? 2.4 : .5 : S.day; held3.root.traverse(o => { if (o.material?.envMapIntensity !== undefined) o.material.envMapIntensity = at ? o === held3.screen ? .12 : .55 : 1 }); post.indoors = !!at; if (post.bloom) post.bloom.strength.value = at ? /wow|charge/.test(at) ? .12 : .05 : .17; post.glare.value = at ? .1 : 1
  $('gpu').hidden = !!at; const w = $('won'); w.hidden = at !== 'wow'; w.firstElementChild.textContent = 'You got a'; if (at === 'wow') { mode('menu film'); me.mesh.at.x = NaN; const s = specs[S.wheel]; w.children[1].textContent = s.name + '!'; w.lastElementChild.textContent = `${units === 'mph' ? Math.round(s.topMph) + ' mph' : Math.round(s.topMph * 1.609) + ' km/h'} top speed`; sound.fanfare() } if (!S.glide) post.cut()
}
/** the scenes at home follow each other. LID: the light is back before the box opens; fade: through black into the next one */
const LID = .45, fade = next => { const d = S.den; d.out ??= d.t; if (d.t - d.out > .62 && (!stock || stock.has(1))) den(next) }
function athome(dt) {
  const d = S.den; sound.inside(true); d.t += dt; d.s += dt; if (d.at === 'charge') { if (d.t > 4.15 && $('won').hidden) { const w = $('won'); w.firstElementChild.textContent = ''; w.children[1].textContent = 'Day ' + courier().day; w.lastElementChild.textContent = 'Fully charged.'; w.hidden = false } }
  if (d.at === 'look' && d.t > 4.5) { if (!stock || stock.has(.5)) den('shop') } else if (d.at === 'ring') { if (d.t > .1 && S.wheel !== app.got) setWheel(app.got); if (d.t > 1.15) fade('wait') } else if (d.at === 'wait') { if (d.t > 1.15 && !d.rang) { d.rang = true; sound.door() } if (d.t > 3.1) fade('box') } else if (d.at === 'box' && d.t > 2.2 + LID) den('wow'); else if (/wow|charge/.test(d.at)) { if (d.t > (d.at === 'wow' ? 4.4 : 6)) d.out ??= d.t; if (d.t - d.out > .6) if (d.at === 'wow') { const c = courier(); if (c.own.length > 1) keep({ career: rested(c) }); den('charge') } else { const c = courier(); jobs(c.reg && c.done ? 'desk' : 'orders') } }   // out: the picture goes to black, then the next scene
}
/** a tap or key at home that is not for the phone. true: it was used */
const skip = () => { const d = S.den; if (!d || d.at === 'shop') return false; if (d.at === 'look' && d.t > .3 && (!stock || stock.has(.5))) den('shop'); if (d.at === 'wow' ? d.t > 1.2 : d.at === 'charge' && d.t > .5) d.out ??= d.t; return true }
/** the orders on the phone, where the last one ended */
/** into the career. anew: from nothing, so it opens at home without a wheel. Until there is a wheel every start is a new one. A page that was loaded for another wheel loads again, with the shop's wheels ready */
function career(anew) { S.career = true; if (anew) { const { start, phone, ...rest } = saved('taught') || {}; S.known = false; keep({ taught: rest }) } const had = courier().wheel; if (anew && had) keep({ career: fresh() }); S.date = today(); if (anew) { const w = WALLS.filter(w => w.id !== app.paper); app.paper = w[Math.random() * w.length | 0].id; keep({ wall: app.paper }) } R.TRACK !== JOBS || (anew && had) ? travel(JOBS) : dim(() => { jobs() }) }
function jobs(screen = 'orders') { const c = courier(), w = c.wheel; if (!w) return goHome(); setWheel(w, mine(w)); const s = c.reg ? screen : 'register'; if (c.at === c.home?.s) return goHome(s); toMenu(s) }
/** home, to buy a wheel. The first time you see the room before the phone */
function goHome(screen = 'desk') { if (!athomeNow() || engaged()) return app.go('away'); toMenu(screen); { const c = courier(); if (c.home && c.at !== c.home.s) keep({ career: { ...c, at: c.home.s } }) } sound.start(); sound.mute(S.mute); sound.still(); den(courier().wheel ? 'shop' : 'look') }
/** the ring of light goes to a stop, on the pavement where nothing is in the way */
function aim(p) {
  const at = [0, 2, -2, 4, -4, 6, -6, 9, -9, 12, -12].map(d => { const f = R.frame(R.along(p.s, d)), k = p.side * D.kerb(f.s); return { s: f.s, x: f.x - f.tz * k, z: f.z + f.tx * k } }), free = q => !flora.near(q.x, q.z).some(o => !o.gone && Math.hypot(o.x - q.x, o.z - q.z) < o.r + 1.3), q = at.find(free) || at[0]; ring.put(q.x, q.z, (x, z) => R.height(x, z)); ring.s = q.s; S.job.guide = D.guide(q.s); S.job.way = null; S.job.long = null
}
/** the way in words and as an arrow, for those who want it. The same voice reads out how the wheel does */
const speech = new Speaker(() => !S.mute, s => app?.radio?.duck(s)), teller = new Guide(); S.hints = !!saved('hints'); addEventListener('pointerup', () => { if (S.hints && !S.mute) speech.wake() }, { capture: true })
function guide(dt, r) {
  const j = S.job, on = !!(S.hints && j?.way && S.mode === 'ride' && !S.dark && !film?.on), e = $('way'); if (!on) { if (e.className) e.className = ''; if (teller.show) teller.reset(); return } if (teller.leg !== j.leg || teller.o !== j.o) { teller.reset(); teller.leg = j.leg; teller.o = j.o }
  const mph = units === 'mph', q = teller.step(dt, { turn: j.turn, left: j.d, near: ring.r + 2, v: r.v, far: m => spoken(m * FAR, mph) }), s = q.show; if (q.say) speech.say(q.say); if (!s) { if (e.className) e.classList.remove('on'); return } const far = s.d > 8 ? app.get().far(s.d, true) : '', sig = s.text + far + s.a?.toFixed(1); if (sig !== teller.sig || !e.classList.contains('on')) {
    teller.sig = sig; e.className = s.bad ? 'on bad' : 'on'; e.children[1].textContent = s.text; e.children[2].textContent = far; const g = e.firstChild.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 40, 40); bendTo(g, 20, 20, 32, s.a, s.bad ? '#fff' : C.teal) }
}
/** the Voice button */
function readout() { const r = me.ride, l = app.get().live, mph = units === 'mph', deg = mph ? Math.round(75 + l.load * 40) : Math.round(24 + l.load * 22), t = `Speed ${Math.round(l.v)} ${mph ? 'miles' : 'kilometers'} per hour. Battery ${Math.round(r.soc * 100)} percent. PWM ${Math.round(l.load * 100)} percent. Temperature ${deg} degrees. Trip ${l.trip.replace(' mi', ' miles').replace(' km', ' kilometers')}`; if (speech.say(t)) S.talk = S.t + 14 }
/** an order on the way: ride to the ring, stand still in it for a moment, and again at the door */
function errand(dt, r) {
  const j = S.job, o = j.o; j.d = j.guide.metres(r.s); j.long ??= Math.max(1, j.d); if (!j.way || S.clock - j.seen > .3) { j.seen = S.clock; j.way = j.guide.way(r.s, 2500); j.turn = j.guide.turn(r.s, r.heading) } j.back = j.turn && !j.turn.d && Math.abs(j.turn.a) > 3 ? (j.back || 0) + r.v * dt : 0; const off = Math.hypot(ring.x - r.x, ring.z - r.z), stand = off < ring.r && r.foot > .95; j.hold = clamp(j.hold + dt * (stand ? .8 : -2))
  if (off < ring.r + 14 && !stand) say(o.home ? 'Stop in the ring, you are home' : j.leg ? 'Stop in the ring to hand it over' : 'Stop in the ring to pick it up', .3)
  if (film?.on || S.dark) return; if (j.hold < 1 && !j.shown) return; if (o.home) return dim(bed, 9, .8); if (film && !j.shown) { j.hold = 0; return dim(() => { j.shown = true; serve(o, !!j.leg) }, 9, .4) } j.shown = false; j.hold = 0; jolt(.3); if (!j.leg) { j.leg = 1; aim(o.to); sound.chime(); return note('PICKED UP', '#26C6DA', 3) }
  j.r = settle(o, { secs: S.clock - j.t0, falls: j.falls, bag: courier().bag }); bank(); { const c = after(courier(), o, j.r); keep({ career: { ...c, soc: { ...c.soc, [S.wheel]: r.soc } } }) } S.job = null; ring.hide(); say(''); sound.chime(); ping('work', 'Delivered', `You earned ${usd(o.fixed)}`, 'orders'); S.due = 30 + Math.random() * 60; S.next = 1      // what the customer gives, and thinks, comes later
}
/** an order, or the way home, taken in the street: it begins where you are */
function assign(o) { if (!o.home) S.pack = true; S.job = { o, t0: S.clock, leg: o.home ? 1 : 0, hold: 0, falls: 0, d: o.home ? o.trip : o.pick, r: null }; S.next = 0; aim(o.home ? o.to : o.from); errand(0, me.ride); app.go('live'); sound.chime(); S.drop = 1.7 }
/** the order on the way is off. Says what it cost */
function giveUp() { const j = S.job; spend(); S.job = null; ring.hide(); say(''); const x = cancelled(courier(), j.o, !!j.leg); keep({ career: x.courier }); return x.paid }
/** an order given back costs money and stars; the way home costs nothing */
function cancel() {
  const j = S.job; if (!j) return; if (j.o.home) { S.job = null; ring.hide(); say('') } else { ping('work', 'Order cancelled', `${usd(-giveUp())}`, 'orders'); sound.cue('lost') } app.offers = fetched(); app.go('orders')
}
/** what customers gave after the meal, and what they wrote */
function meal() { const c = courier(), n = paidOut(c), got = n.money > c.money, w = n.word; keep({ career: { ...n, unseen: (c.unseen || 0) + (got ? 1 : 0) } }); if (S.up) app.dirty = true; got ? ping('bank', BANK.name, 'You got a payment', 'bank') : w && ping('work', 'New review ' + '★'.repeat(w.stars) + '☆'.repeat(5 - w.stars), w.say, 'orders'); sound.chime() }
/** a message at the top of the picture, like on a phone. A tap on it opens the app */
function ping(app2, title, line, screen) {
  const e = $('ping'), box = e.firstElementChild; e.hidden = false; e.children[1].textContent = title; e.lastElementChild.textContent = line; box.style.background = app2 === 'bank' ? BANK.color : COMPANY.color; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 80; app2 === 'bank' ? piggy(g, 40, 40, 58, '#fff') : wingFork(g, 40, 40, 56, '#fff'); box.replaceChildren(c); e.onclick = () => { e.className = ''; phoneUp(screen) }; void e.offsetWidth; ping.of = null; e.className = 'on'; clearTimeout(ping.id); ping.id = setTimeout(() => { e.className = '' }, 4600)
}
/** what was shown once is not shown again */
const teach = id => { const t = saved('taught') || {}; if (!t[id]) keep({ taught: { ...t, [id]: 1 } }) }

/** the battery is flat: the wheel leans back, slows down and is only luggage. A taxi takes both of you home */
function empty(r) {
  r.soc = 0; S.flat ??= { v: r.v, t: 0 }; if (r.v > .8) return; const c = courier(), m = D.guide(c.home.s).metres(r.s), t = stranded(c, m, engaged() ? S.job.leg ? 2 : 1 : 0); S.flat = { ...S.flat, ...t, m, food: engaged() && !!S.job.leg, lost: engaged() }; S.job = null; S.meT = S.clock; S.mode = 'done'; S.t = 0; bank(); keep({ career: { ...t.courier, soc: { ...c.soc, [S.wheel]: 0 } } }); ring.hide(); say(''); summary(); sound.cue('lost')
}
/** through the front door: everything on the charger, and it is morning */
function bed() { spend(); const c = courier(), n = { ...rested(c), hour: undefined, date: later(c.date ?? -4, (S.hour ?? c.hour ?? MORNING) - MORNING, HOUR, YEAR) }; S.hour = undefined; keep({ career: { ...n, unseen: (c.unseen || 0) + (n.money > c.money ? 1 : 0) } }); S.date = today(); S.due = 0; S.job = S.flat = null; S.mode = 'menu'; toMenu('desk'); sound.start(); sound.mute(S.mute); sound.still(); den('charge') }
/** the short scene at a stop: the bag on the pavement ahead of the wheel, the food goes in or out */
function serve(o, out, style = HANDOVER) { const r = me.ride, k = 1.75, x = r.x + Math.sin(r.heading) * k, z = r.z - Math.cos(r.heading) * k; film.play({ food: o.food, from: o.from, out, style, at: { x, y: R.height(x, z), z, h: Math.atan2(SUN.x, -SUN.z) + .25 } });      // the light falls on what you look at
  me.mesh.bare(true); me.mesh.at.x = NaN; say(''); document.body.classList.add('film') }
/** where a rider can go on after a fall: in the lane if nothing stands in the next 18 m, else in the middle of the road, else a little further back */
function clearing(s, lat = R.LANE, go = 1) {
  const free = (a, k) => { for (let d = -1; d < 18; d += .6) { const f = R.frame(R.along(a, d * go)), l = k * f.half / R.HALF, x = f.x - f.tz * l, z = f.z + f.tx * l; for (const q of flora.near(x, z)) if (!q.gone && Math.hypot(q.x - x, q.z - z) < q.r + .60) return false } return true }
  for (let back = 0; back < 60; back += 4) { const a = R.along(s, -back * go); for (const k of [lat, lat / 2, 0, -lat / 2]) if (free(a, k)) return { s: a, back, lat: k * R.frame(a).half / R.HALF } }
  return { s, back: 0, lat: 0 }
}
/** get up where you fell, on the lane */
function again() { if (flora.deer) flora.deer.only = null; if (S.mode === 'done') { if (S.t < .6) return; S.line = raced() && !S.auto; return S.flat ? leave(bed) : start() } const d = me.ride.dist, soc = me.ride.soc, go = R.TOWN && Math.cos(me.ride.heading - R.heading(me.ride.s)) < 0 ? -1 : 1, at = clearing(me.ride.s, R.LANE * go, go), s = at.s; me.ride.reset(s, at.lat, R.TOWN ? 2.5 : R.frame(s).path > .3 ? 3.5 : 5); if (go < 0) me.ride.heading += Math.PI; me.ride.dist = d - at.back; me.ride.soc = soc; const f = foe.ride; if (f.crash) { const fd = d + 7, fs = f.soc, a9 = clearing((s + 7) % R.N, R.LANE * .3); f.reset(a9.s, a9.lat, 5); f.dist = fd; f.soc = fs; foe.doll = null; foe.down = 0 } if (f.dist - d > 40 && !f.crash) { const fd = d + 40, fs = f.soc; f.reset((s + 40) % R.N, R.LANE * .5, 9); f.dist = fd; f.soc = fs } me.doll = S.replay = null; tape.clear(); me.mesh.wash(.6); me.w.wash(.6); me.poser = new Poser(); for (let i = 0; i < 30; i++) me.poser.update(me.ride, 1 / 60); traffic.reset(s, true, me.ride); S.suck = null; S.mode = 'ride'; S.slow = 1; S.clock += 3; S.cam.hard = true; mode(''); $('end').hidden = true; canvas.focus(); say(''); note('+3 S', '#FFA726', 1.8) }
input.on.key = c => {
  if (c === 'KeyC' && ready && S.mode === 'ride' && !S.paused) return nextLens(); if (c === 'KeyF') meter?.toggle(); if (c === 'KeyU') { units = units === 'mph' ? 'km/h' : 'mph'; keep({ units }); if (app) app.dirty = true } if (!ready) return; if (board.sign) return c === 'Escape' && board.back(); if (S.tell) return c === 'KeyM' ? $('coach').firstElementChild.click() : c === 'Escape' && pause(false)
  if (S.mode === 'menu') return skip() ? 0 : $('end').hidden ? app.key(c) : c === 'Escape' && shut()
  else if ((S.mode === 'crash' && !$('end').hidden && settled()) || (S.mode === 'done' && S.t > 1.4)) { if (c === 'Enter' || c === 'Space') again() } if (c === 'KeyM' && S.mode === 'ride' && !S.paused) return phoneUp(); if (S.up && c === 'Escape') return app.screen === 'desk' ? stow() : app.back(); if (S.up && c === 'Enter') return app.key(c); if (c === 'KeyR' && S.mode !== 'menu' && !S.career) { pause(false); S.line = raced() && !S.auto; start() } if ((c === 'Escape' || c === 'KeyP') && S.mode === 'ride' && S.intro >= 1) return pause(!S.paused); if (c === 'KeyN' || c === 'Escape') out()
}
// taps on the phone's screen
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), look2 = { x: 0, y: 0 }
const inHand = () => S.mode === 'menu' || (S.mode === 'ride' && S.up && S.out > .6 && !S.paused)
/** where a finger points on the plane of the phone, also beside it */
const flat3 = new THREE.Plane(), onFlat = (x, y) => { ptr.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ptr, camera); const m = held3.screen; m.updateWorldMatrix(true, false); flat3.setFromNormalAndCoplanarPoint(V(0, 0, 1).transformDirection(m.matrixWorld), V().setFromMatrixPosition(m.matrixWorld)); const p = ray.ray.intersectPlane(flat3, V()); if (!p) return null; m.worldToLocal(p); return [(p.x / SCREEN.w + .5) * AW, (.5 - p.y / SCREEN.h) * AH] }
function onScreen(x, y) { ptr.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.near = 0; ray.setFromCamera(ptr, camera); const h = ray.intersectObject(held3.screen)[0]; return h ? [h.uv.x * AW, (1 - h.uv.y) * AH] : [] }
addEventListener('pointermove', e => { if (!ready) return; if (!inHand()) { canvas.style.cursor = ''; return } if (e.pointerType !== 'mouse') return; look2.x = e.clientX / innerWidth * 2 - 1; look2.y = e.clientY / innerHeight * 2 - 1; canvas.style.cursor = app.hover(...onScreen(e.clientX, e.clientY)) ? 'pointer' : '' })
/** the list of wheels follows the finger or the mouse and glides on; what was dragged is no tap */
let pan = null, panned = false, lift = null; const inList = () => ready && inHand() && /^(scan|shop|bank|songs|help|walls)$/.test(app.screen)
/** an app on the phone's home screen comes along with the finger, but only after it was held for a while */
const raise = () => { if (lift && app.raise()) { lift.up = panned = true; shake(14, 20, 0, .4) } }
const loose = () => { if (!lift) return; clearTimeout(lift.wait); lift = null; app.drop() }
/** a knob that is being pulled: the pointer that has it */
let pull = null; canvas.addEventListener('pointerdown', e => { if (!ready || !inHand() || e.button || !$('end').hidden || pull !== null) return; S.drop = 0; const at = onScreen(e.clientX, e.clientY); if (at.length && app.down(...at)) { pull = e.pointerId; panned = true } })
addEventListener('pointermove', e => { if (pull === e.pointerId) { const at = onFlat(e.clientX, e.clientY); if (at) app.move(at[0]) } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (pull === e.pointerId) { pull = null; if (n === 'pointerup') app.up(); else if (app.pull) app.pull.on = false } })
canvas.addEventListener('pointerdown', e => { if (!ready || pull !== null || !inHand() || app.screen !== 'desk' || lift || (!e.isPrimary && !S.up) || e.button || !$('end').hidden) return; const [x, y] = onScreen(e.clientX, e.clientY); if (y !== undefined && app.grab(x, y)) panned = false, pan = null, lift = { x, y, p: e.pointerId, wait: setTimeout(raise, 750) } })
addEventListener('pointermove', e => { if (!lift || lift.p !== e.pointerId) return; const [x, y] = onScreen(e.clientX, e.clientY); if (y === undefined) return; if (!lift.up && Math.hypot(x - lift.x, y - lift.y) > 16) { panned = true; clearTimeout(lift.wait); lift = null; app.drop(); return } if (lift.up) app.carry(x, y) })
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (lift?.p === e.pointerId) loose() }); addEventListener('blur', loose)
canvas.addEventListener('pointerdown', e => { if (lift || pull !== null) return; panned = false; const y = inList() ? onScreen(e.clientX, e.clientY)[1] : undefined; pan = y === undefined ? null : { y, v: 0, t: e.timeStamp, p: e.pointerId } })
addEventListener('pointermove', e => { if (pan?.p !== e.pointerId) return; const y = onScreen(e.clientX, e.clientY)[1]; if (y === undefined || (!panned && Math.abs(y - pan.y) < 9)) return; if (panned) { pan.v = lerp(pan.v, (pan.y - y) * 1000 / Math.max(4, e.timeStamp - pan.t), .5); app.drag(pan.y - y) } panned = true; pan.y = y; pan.t = e.timeStamp })
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (pan?.p !== e.pointerId) return; if (panned) app.drag(0, e.timeStamp - pan.t > 90 ? 0 : clamp(pan.v, -2600, 2600)); pan = null })
canvas.addEventListener('wheel', e => { if (inList()) app.drag(e.deltaY * (e.deltaMode ? 26 : .7)) }, { passive: true })
canvas.addEventListener('click', e => { if (!ready || panned) return; if (S.mode === 'menu') press(e.clientX, e.clientY); else poke(e.clientX, e.clientY) }); const press = (x, y) => (full(), skip()) ? 0 : $('end').hidden ? app.tap(...onScreen(x, y)) : board.back() || shut()
/** a tap while riding: on the phone it is for the app, beside it the phone goes away; on the dial it comes. ours: the finger came down on the phone or the dial, so it is not the one that rides */
const poke = (x, y, ours = true) => { if (!inHand()) return onDash(x, y) ? phoneUp() : 0; const at = onScreen(x, y); at.length ? ours && app.tap(...at) : stow() }
input.on.lift = d => { if (S.mode === 'ride' && !S.paused && !S.up) aloft(clamp(S.cam.at + d, 0, HEIGHTS.length - 1)) }
/** how high the camera rides, a place in HEIGHTS */
const aloft = i => { S.cam.self = false; S.cam.at = i; keep({ view: i }); if (app) app.dirty = true }
/** the camera picks its height by itself (autolens.js); nextLens: all of them in turn, Auto after the highest */
const alone = () => { if (S.cam.self) return; S.cam.self = true; S.cam.pick?.reset(); keep({ view: 'auto' }); jolt(.15); if (app) app.dirty = true }, nextLens = () => S.cam.self ? aloft(0) : S.cam.at < HEIGHTS.length - 1 ? aloft(S.cam.at + 1) : alone()
input.on.aside = () => { if (S.mode === 'ride' && !S.paused && !S.up) alone() }
input.on.tap = (x, y, quick, ours) => { if (!ready || panned) return; if (S.mode === 'menu') press(x, y); else if (quick || ours) poke(x, y, ours) }
/** touches that do not ride: on the phone, and on the dial while another finger rides. That one just goes on, also when the phone comes up over it */
input.on.claim = (x, y) => S.mode === 'ride' && !S.paused && (inHand() ? onScreen(x, y).length > 0 : !!input.finger && onDash(x, y))
/** you feel the ride in your hands, on a phone or a gamepad: hits and bumps (jolt), and what lasts (feel). Not on iPhones: Safari has no vibration */
let quiet = 0, most = 0, side = false
const shake = (p, ms, a, b) => { if (p && touch()) navigator.vibrate?.(p); input.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(a), weakMagnitude: clamp(b) })?.catch(() => {}) }
function jolt(k) { k = clamp(k); const n = performance.now(), ms = Math.round(15 + 165 * k * k); if (k < .12 || (n < quiet && k <= most)) return; most = k; quiet = n + ms + 50; shake(k > .8 ? [ms, 35, ms >> 1, 50, 40] : ms, ms + 40, k, k * .7) }
function feel(r, late) {
  const n = performance.now(); if (n < quiet) return; const go = (p, every, a, b) => { shake(p, every + 20, a, b); quiet = n + every; most = 0 }, s = Math.sin(r.wobPhase) > 0, d = r.surf === 'road' || r.airborne ? 0 : (r.surf === 'grass' ? 1 : .6) * smooth(1, 10, r.v), q = Math.round(6 + 10 * d)
  if (r.tilt > .25) go([60, 40, 60], 260, 1, .6); else if (r.scraping) go([22, 14, 22, 14, 22], 110, .35, 1); else if (r.wobble > .3) { if (s !== side) { side = s; go(Math.round(12 + 28 * r.wobble), 40, r.wobble, .2) } } else if (r.load > BEEP) go(30, 160, 0, .5); else if (d > .1) go([q, 25 + Math.random() * 35 | 0, q], 140, .2 * d, .45 * d); else if (late) go(18, 90, 0, .3)
}
/** no screen sleep while riding. The phone's back key opens the small menu, or closes it; after a fall or a lap it goes to the wheels */
let lock = null
async function awake(on) { try { if (on && !lock && !document.hidden) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => lock = null) } else if (!on) await lock?.release() } catch { /* low battery */ } }
addEventListener('popstate', () => { if (maker?.on) { maker.close(); if (maker.on) history.pushState({ maker: 1 }, ''); return } if (!ready || S.mode === 'menu') return; if (studio?.on) { studio.close(); return ridden() } if (S.paused) return performance.now() - S.pausedAt < 400 ? ridden() : pause(false); if (S.up) { stow(); return ridden() } if (S.mode !== 'ride' || S.intro < 1) return out(); pause(true) })
/** a quiet line at the bottom. Warnings are lamps in the strip at the top, lap news takes the place of the word TIME */
/** Gio speaks from where he is */
const talk = (key, must = false) => { if (LONE) return false; const r = me.ride, f = foe.ride, dx = f.x - r.x, dz = f.z - r.z, far = Math.hypot(dx, dz); return voice.say(key, { far, must, now: { jets: !!jets?.a, hole: /cutout|landing|washout/.test(r.crash?.why) }, mute: S.mute, pan: clamp((dx * Math.cos(r.heading) + dz * Math.sin(r.heading)) / Math.max(4, far), -.8, .8) }) }
/** he reacts when you come close, when you pass him and when he passes you */
function chat(lead, r, f) {
  const a = Math.abs(lead), was = S.was; S.was = lead; if (f.crash) return; if (was === undefined) { S.greet = S.teased ? 0 : S.clock + 2.2; if (S.teased) S.apart = false; return }
  if (S.greet) { if (S.clock > S.greet) { S.greet = 0; S.apart = false; if (a < 30) talk('start', true) } return }
  const pit = R.SAND.findIndex(q => q.s - q.l - r.s > 30 && q.s - q.l - r.s < 105); if (pit < 0) S.pit = -1; else if (S.pit !== pit && a < 45) { S.pit = pit; talk('sand', true); return }      // he knows this road
  if (a < 5 && r.v > 4 && was > 0 !== lead > 0) { if (!S.close) sound.cue(lead < 0 ? 'pass' : 'passed', 0, 25); return void talk(lead > 0 ? 'pass' : 'passed') }
  if (a > 16) S.apart = true; else if (a < 8 && S.apart && r.v > 4) { S.apart = false; talk('near') }
}
function say(t, hold = 1.2) { const e = $('say'); if (t !== S.said) { if (t) e.textContent = t; S.said = t } e.className = t ? 'on' : ''; S.msg = hold }
function note(text, color, sec) { S.note = { text, color, until: S.clock + sec } }

const WHY = { cutout: 'Cutout, 100% PWM', wobble: 'Wobble', scrape: 'Pedal scrape', bend: 'Too fast for the bend', slide: 'Tire slid', washout: 'Lost grip', sand: 'Sand', bank: 'Hit the hill', rail: 'Guard rail', car: 'Hit a car', rider: 'Crashed with ' + HE.name, tree: R.TOWN ? 'Hit a wall' : 'Hit a tree', post: 'Hit a road post', rock: 'Hit a rock', landing: 'Hard landing' }
function crash(c) {
  S.close = false; S.looked = S.up || S.out > .5; S.up = false; S.out = 0; unpin(); held3.root.visible = false; me.mesh.noLeft.value = 0; me.mesh.phone(S.looked && held3.small()); app.pull = null; pull = null; $('keys').replaceChildren(); app.sig = null
  sound.cue('crash', 1.1)
  if (!S.solo && Math.abs(foe.ride.dist - me.ride.dist) < 60) talk(c.why === 'rider' ? 'ouch' : c.why === 'sand' ? 'told' : foe.ride.dist > me.ride.dist ? 'fall' : 'fallahead', true); if (S.job?.leg) S.job.falls++; S.mode = 'crash'; mode('down'); S.t = S.rt = 0; S.glassT = undefined; S.glassBig = false; bank(); log(p => S.auto || S.empty ? p : { falls: (p.falls || 0) + 1 }); S.crashes++; S.dust = Math.min(1, (S.dust || .15) + .22); S.cam.wheel = 0; S.cam.chose = S.cam.big = false; S.wheelT = undefined; S.slow = c.why === 'car' ? .35 : .5; S.film = CRASH_SLOWMO && c.v > SLOWMO.from ? 1 : 0; S.what = c.what; S.why = c.why === 'scrape' && c.fast ? 'bend' : c.why === 'washout' && c.braking ? 'slide' : c.why; if (c.why === 'cutout') S.trip.push([c.v, 1]); dash(me.ride); const r = me.ride; S.replay = null; if (CRASH_REPLAY) loadBody(); { const b = R.TOWN ? null : bendAhead({ ...r, s: r.s - 6, spec: r.spec, scrapeAt: r.scrapeAt, v: r.v }) ; tape.crash({ safe: b && b.d < 40 ? b.v : 0, limit: r.scrapeAt + (r.more || 0), surf: r.surf }); if (c.c) tape.part.add(c.c); if (c.deer) tape.part.add(c.deer); if (c.why === 'rider') tape.part.add(foe) } me.doll = new Ragdoll(r.spec, bag && S.career && S.pack ? BAGBOX : null); if (!r.wheelQ) me.poser.update(r, 1 / 60); { const at = me.w.root.position; const from = at.distanceToSquared(r) < 9 ? { ...r, x: at.x, y: at.y, z: at.z } : r, seed = Math.random() * 2 ** 31 | 0; if (NIGHTLY) S.fell = fallTake(me.poser, from, c, seed, S.empty ? [] : traffic.cars.filter(q => Math.hypot(q.x - r.x, q.z - r.z) < 14), hard9(r).filter(q => Math.hypot(q.x - r.x, q.z - r.z) < q.r + 5).slice(0, 9)); me.doll.start(me.poser, from, c, seed) } say(''); const close = c.why === 'car' ? Math.hypot(Math.sin(r.heading) * r.v - c.cv.x, -Math.cos(r.heading) * r.v - c.cv.z) : c.why === 'rail' ? 12 : Math.min(7, 2 + c.v * .5); sound.hit(close, c.why === 'car' || c.why === 'rail', { why: c.why }); S.cam.shake = (c.why === 'car' ? 1.7 : 1) * clamp(Math.max(c.v, close * .6) / NUDGE.full, .4, 1); most = 0; jolt(1); S.side = Math.sign(r.lat) || 1
}
/** what can stop a body and its wheel where they are: trunks, posts, and whole houses instead of the row of trunks behind their fronts */
const hard9 = (...at) => [...new Set(at.flatMap(p => [...flora.near(p.x, p.z, p.y - .5).filter(q => !q.wall), ...walls(p.x, p.z)]))]
/** the body meets a car. The first head or chest sets off everything: splinters, sound, shake, a long look in slow motion */
function smash(o) {
  const c = o.c, n = c.smash.indexOf(o), big = /head|chest/.test(o.part); if (n < 3) c.look?.['c' + n].set(o.x, o.y, o.z, clamp(.12 + o.v * .022, .16, .46) * (big ? 1 : .55)); if (n && !(big && !S.glassBig)) return
  S.glassBig ||= big; S.glassT = 0; S.glassCar = c; shards.burst(o); sound.glass(o.v); S.cam.shake = 1.4; c.dive = (c.dive || 0) + .03; most = 0; jolt(1)
}
/** the podium, from the phone's menu; a tap beside it puts it away */
function records(id = R.TOWN ? TRACKS[0].id : R.TRACK) { /* a town has no laps, so no scores */ if (board.track !== id) board = boards[id] ||= new Board($('board'), onTrack(id, saved, keep), { name: board.name, track: id, rival: RIVALS[TRACKS.find(t => t.id === id).rival], phone, chime: () => sound.chime() }); $('ewhy').textContent = TRACKS.find(t => t.id === id)?.name || 'Best laps'; $('etip').textContent = $('esum').textContent = ''; $('home').textContent = 'Close'; $('end').className = 'lap best'; board.show(S.wheel, true, Object.keys(specs)); $('end').hidden = false; $('ewhy').focus({ preventScroll: true }) }
function shut() { board.hide(); board = boards[R.TRACK]; $('end').hidden = true; canvas.focus() }
/** what the lap was worth */
function lapTip(won) { const d = S.best ? S.meT - S.best : 0; return (!S.best ? '' : d <= 0 ? `New best, ${(-d).toFixed(1)} s faster. ` : `${d.toFixed(1)} s off your best. `) + joke(won ? 'won' : 'lost', { him: HE.name }) }
const HIT = { tyres: 'Hit the tires', wall: 'Hit a wall', trunk: 'Hit a tree', reindeer: 'Hit a reindeer', lamp: 'Hit a lamp post', pole: 'Hit a pole', block: 'Hit something hard', house: 'Hit a house' }
// ---- the fall once more. S.replay: the second you look at, null while the scene is live
const tape = new Tape(); tape.listen(sound); const LOOK = { tab: 0, play: false, held: false, rest: 0, lit: !!saved('lit') }, UNIT = {}
/** the car that is nearest, for the tape */
const beside9 = () => [S.empty ? [] : traffic.cars, flora.deer?.list || []], nearest9 = p => { let b = null, d = 64; for (const c of traffic.cars) { const e = (c.x - p.x) ** 2 + (c.z - p.z) ** 2; if (c.o.visible && e < d) { d = e; b = c } } return b }
/** the picture of a moment of the fall: only what had a part in it, everything else is gone */
function scene9(all = false) {
  for (const q of traffic.cars) q.o.visible = false; const deer = []; for (const [o, x, y, z, h, a, b, f, clip] of tape.beside(S.replay, all)) if (o.o) { o.o.visible = true; o.x = x; o.y = y; o.z = z; o.h = h; o.o.position.set(x, y, z); o.o.rotation.set(a, -h, b, 'YXZ') } else deer.push({ ...o, x, y, z, a: h, slope: a, sink: b, f, clip, fade: 1 })
  if (flora.deer) flora.deer.only = deer
}
/** the places that hurt glow on the rider himself: only when switched on, and only beside the injuries */
const lit9 = () => { const on = LOOK.lit && LOOK.tab === 1 && me.doll && !$('end').hidden; if (on) me.mesh.hurt(f => marks(tape, S.replay ?? tape.to, f)); else if (LOOK.was) me.mesh.hurt(); LOOK.was = on }
function drawFall() { lit9(); UNIT.show = show; UNIT.units = units; Object.assign(UNIT, tape.info); $('roll').classList.toggle('on', LOOK.play); for (const [n, f] of [['trip', (g, w, h) => (LOOK.tab === 2 ? drawTrack : drawTime)(g, w, h, tape, S.replay ?? tape.to, UNIT)], ['pane', (g, w, h) => drawPane(g, w, h, LOOK.tab, tape, S.replay ?? tape.to, UNIT)]]) { const e = $(n); if (e.clientWidth && e.clientHeight) paint(n, e.clientWidth, e.clientHeight, f) } }
function lookAt9(t, play = false) { if (!me.doll || !tape.count || $('end').className.slice(0, 4) !== 'fall') return; if (S.replay === null) { post?.cut(); tape.keep(me.doll); const c = S.cam; LOOK.cam = { a: c.a, dd: c.dd, cy: c.cy, fov: c.fov, card: c.card, cardX: c.cardX, both: c.both, whip: 1, t: c.t.clone(), aim: c.aim?.clone() }; LOOK.cars = traffic.cars.map(q => [q.x, q.z, q.h, q.y, q.o.visible]) } LOOK.play = play; LOOK.rest = 0; S.replay = clamp(t, tape.from, tape.to); drawFall() }
/** does he lie in snow here? On a cleared road it is only wet */
const snowAt = (p, pr) => { if (!(R.PLACE.snow || (R.TOWN && SNOW.value > .4))) return 0; pr ||= R.project(p.x, p.z, me.ride.s); return Math.abs(pr.lat) > pr.f.half + .1 ? 1 : 0 }
/** nobody touched it for a while: back to the live picture, where he lies */
/** a finger on the picture tilts the view round him a little: it follows the finger, holds back more the further you pull, and sinks back slowly */
const TILT9 = { p: null, x: 0, y: 0, rx: 0, ry: 0, ax: 0, ay: 0, free: 1 }, tq = new THREE.Quaternion(), tv = new THREE.Vector3()
if (CRASH_TILT) { canvas.addEventListener('pointerdown', e => { const T = TILT9; if (T.p !== null || e.button || $('end').hidden || !$('end').classList.contains('fall')) return; T.p = e.pointerId; T.x = e.clientX - T.rx; T.y = e.clientY - T.ry }); addEventListener('pointermove', e => { const T = TILT9; if (T.p === e.pointerId) { T.rx = clamp(e.clientX - T.x, -320, 320); T.ry = clamp(e.clientY - T.y, -320, 320) } }); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (TILT9.p === e.pointerId) TILT9.p = null }) }
function tilt9(c, dt) {
  const T = TILT9, held = T.p !== null; if ($('end').hidden) { T.p = null; T.rx = T.ry = T.ax = T.ay = 0; return } if (!held) { T.rx = damp(T.rx, 0, .9, dt); T.ry = damp(T.ry, 0, .9, dt) } const l = Math.hypot(T.rx, T.ry), k = l > .01 ? CRASH_TILT / 57.3 * Math.tanh(l / 150) / l : 0; T.ax = damp(T.ax, T.rx * k, held ? 9 : 4, dt); T.ay = damp(T.ay, T.ry * k, held ? 9 : 4, dt)
  const a = Math.hypot(T.ax, T.ay); T.on = held || a > .004; if (!T.on) return; if (held || a > .03) LOOK.rest = 0
  const o = camera.position, turn = f => tv.copy(o).sub(c.t).applyQuaternion(tq.setFromAxisAngle(wv.set(-T.ay, -T.ax, 0).normalize().applyQuaternion(camera.quaternion), a * f)).add(c.t); if (S.replay !== null) T.free = 1; else { turn(1); T.free = damp(T.free, indoor(tv.x, tv.z) ? 0 : 1, 8, dt) }
  turn(T.free); o.copy(tv); camera.quaternion.premultiply(tq); if (S.replay === null) o.y = Math.max(o.y, R.height(o.x, o.z) + .3)
}
function live9() { me.mark.upto.value = 1e9; me.w.on.fouled.value = me.mesh.fouled.value = 1; tape.give(me.doll); traffic.cars.forEach((q, i) => { [q.x, q.z, q.h, q.y, q.o.visible] = LOOK.cars[i]; q.o.position.set(q.x, q.y, q.z) }); if (flora.deer) flora.deer.only = null; S.replay = null; LOOK.play = false; const { t, aim, ...c } = LOOK.cam; if (aim) { Object.assign(S.cam, c, { mode: 'doll' }); const far = S.cam.wheel || t.distanceTo(me.doll.b[1].p) > 1.5, p = me.doll.b[1].p; if (far) Object.assign(S.cam, { wheel: 0, both: 0, dd: 3.8, cy: p.y + 1 }); S.cam.t.copy(far ? p : t); (S.cam.aim ||= V()).copy(far ? p : aim) } post?.cut(); drawFall() }
{ const [a, b, c] = $('ways').children, tabs = [a, b, c], tab = (k, go = true) => { LOOK.tab = k; tabs.forEach((e, i) => e.setAttribute('aria-pressed', i === k)); $('end').classList.toggle('sore', k === 1); $('end').classList.toggle('line', k === 2); LOOK.rest = 0; if (go) drawFall() }, sw = $('lit'); sw.setAttribute('aria-checked', LOOK.lit); sw.onclick = () => { LOOK.lit = !LOOK.lit; LOOK.rest = 0; sw.setAttribute('aria-checked', LOOK.lit); keep({ lit: LOOK.lit }); drawFall() }; LOOK.pick = tab; tabs.forEach((e, k) => { e.onclick = () => tab(k) }); $('roll').onclick = () => lookAt9(LOOK.play ? S.replay : -1.8, !LOOK.play)
  if (NIGHTLY) { const e = document.createElement('button'), word = t => { e.textContent = t; clearTimeout(e.t); e.t = setTimeout(() => e.textContent = 'Copy', 1800) }; e.id = 'copy'; e.textContent = 'Copy'; e.setAttribute('aria-label', 'Copy this fall as text'); $('roll').before(e)      // a fall that looks wrong: as text for the chat, see fallnote.js
    e.onclick = () => { const o = S.fell, r = me.ride, head = `${[...new Set([$('ewhy').textContent, WHY[S.why]])].join(', ')}, ${Math.round(o.v * 3.6)} km/h, ${r.spec.name}, ${HERE.name} (track ${R.TRACK}) at ${Math.round(o.s)} m, lean ${Math.round(o.roll * 57.3)}°, ${$('nightly')?.textContent}`, t = fallText(head, S.replay ?? tape.to, { track: R.TRACK, wheel: r.spec.id || S.wheel, box: !!(bag && S.career && S.pack), step: +(me.doll.t / Math.max(1, me.doll.ticks)).toFixed(4), wild: wild(tape), hits: tape.hits.slice(0, 14).map(h => [+h.t.toFixed(2), h.part, +h.v.toFixed(1)]), ...o }); LOOK.rest = 0
      const old = () => { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); word(ok ? 'Copied' : 'No access') }; S.copied = t; navigator.clipboard?.writeText ? navigator.clipboard.writeText(t).then(() => word('Copied'), old) : old() } }
  const cv = $('trip'), go = e => { const q = cv.getBoundingClientRect(), x = e.clientX - q.left; lookAt9(LOOK.tab === 2 ? timeAt(q.width, q.height, tape, x, e.clientY - q.top, S.replay ?? tape.to) : tape.from + clamp((x - 10) / (q.width - 20)) * (tape.end - tape.from)) }
  cv.addEventListener('pointerdown', e => { if (!$('end').classList.contains('fall')) return; cv.setPointerCapture(e.pointerId); LOOK.held = true; go(e) }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(n, () => { LOOK.held = false; LOOK.rest = 0 }); cv.addEventListener('pointermove', e => { if (cv.hasPointerCapture(e.pointerId) && $('end').classList.contains('fall')) go(e) }); cv.addEventListener('keydown', e => { const d = { ArrowLeft: -.1, ArrowRight: .1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); lookAt9((S.replay ?? tape.to) + d) } }) }
// ---- the film studio: what it needs of the game. Everything is put back as it was when it closes
const AIR = { tick: null, tr: {}, dr: {}, puff: -9, n: 0 }, STAGE = { soft: 0, fresh: false, was: null, last: null, spin: new Map() }
{
  const RIDE = ['x', 'y', 'z', 'heading', 's', 'lat', 'v', 'roll', 'foot', 'airborne', 'vy'], F0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), copy = p => ({ p: p.p.map(v => v.clone()), q: p.q.map(v => v.clone()) }), put = (to, from) => { from.p.forEach((v, i) => to.p[i].copy(v)); from.q.forEach((v, i) => to.q[i].copy(v)) }, some = o => Object.fromEntries(RIDE.map(k => [k, o[k]]))
  const turn = t => { const [j] = tape.find(t), [a, i] = tape.row(j); F0.set(0, 0, -1).applyQuaternion(q0.fromArray(a, i + 95)); return Math.atan2(F0.x, -F0.z) }
  /** the banks of snow that the plough leaves beside the streets of the town: about as high as they can get */
  const bank = (x, z) => { if (!R.TOWN || SNOW.value < .25) return 0; const p = R.project(x, z), e = Math.abs(p.lat) - p.f.half; return p.f.level || e < -.4 || e > 3.4 ? 0 : .85 * SNOW.value * smooth(-.4, .5, e) * (1 - smooth(1.6, 3.4, e)) }
  /** a wall, a trunk or the ground between two points, or the first one inside something */
  const hidden = (a, b) => {
    const mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, L = new Set([...flora.near(a[0], a[2], a[1]), ...flora.near(mx, mz, b[1]), ...walls(mx, mz, 8), ...walls(a[0], a[2], 3)]), dx9 = b[0] - a[0], dz9 = b[2] - a[2], l9 = dx9 * dx9 + dz9 * dz9 || 1
    for (const q of L) if (!q.gone && !q.box) { const u = clamp(((q.x - a[0]) * dx9 + (q.z - a[2]) * dz9) / l9, 0, .94); if (Math.hypot(a[0] + dx9 * u - q.x, a[2] + dz9 * u - q.z) < (q.r || .2) + (u * u * l9 < .5 ? .45 : .08)) return true }
    if (!R.TOWN) { const p = R.project(a[0], a[2]), sd = Math.sign(p.lat) || 1; if (R.railAt(p.s, sd)) { const w = Math.abs(R.railLat(p.s, p.lat)), d = Math.abs(p.lat) - w, h = a[1] - R.height(p.f.x - p.f.tz * sd * w, p.f.z + p.f.tx * sd * w); if (d > -.45 && h < 1.05 + Math.max(0, d) * .35) return true /* into the rail, or through it */ } }
    for (let i = 0; i <= 14; i++) { const u = i / 14 * .94, x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u), z = lerp(a[2], b[2], u); if (y < R.height(x, z) + .1 + (u < .75 ? bank(x, z) : 0)) return true; for (const q of L) { if (q.gone || !q.box) continue; const dx = x - q.x, dz = z - q.z, k = q.box, s = k.s ?? 0, c = k.c ?? 1; if (Math.abs(dx * c - dz * s) < k.hw + .25 && Math.abs(dx * s + dz * c) < k.hd + .25) return true } } return false }
  /** something that moves stands before him then, or the camera in it: cars, the other rider, his own wheel */
  const blocked = (t, a, b) => {
    const near = (p, r, own) => { const d = [0, 1, 2].map(i => b[i] - a[i]), l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, u = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / l, 0, 1); return u < .84 && Math.hypot(a[0] + d[0] * u - p[0], (a[1] + d[1] * u - p[1]) * (own ? 1 : .6), a[2] + d[2] * u - p[2]) < r }
    for (const [o, x, y, z, h] of tape.beside(t, true)) { if (!o.o) { if (near([x, y + .8, z], .8)) return true; continue } const s = Math.sin(h), c = Math.cos(h), hw = (o.hw || 1) + .5, hl = (o.hl || 2.3) + 1, top = y + 2 * (o.hh || .8) + .3; for (let i = 0; i <= 12; i++) { const u = i / 12 * .95, dx = lerp(a[0], b[0], u) - x, dz = lerp(a[2], b[2], u) - z; if (lerp(a[1], b[1], u) < top && Math.abs(dx * c + dz * s) < hw && Math.abs(dx * s - dz * c) < hl) return true } }
    const m = !S.solo && tape.mate9(t); if (m && near(m, .75)) return true; return tape.down && t > .15 && near(at9(t, 92), .7, true)
  }
  const sway = { t: null }
  const STEP = 1 / 60, LONGEST = 150, at9 = (u, k) => [tape.num(u, k), tape.num(u, k + 1), tape.num(u, k + 2)]
  const puffs = u => {
    const p = at9(u, 92), b = at9(u, 1), p0 = at9(u - STEP, 92), b0 = at9(u - STEP, 1), wx = (p[0] - p0[0]) / STEP, wz = (p[2] - p0[2]) / STEP, bx = (b[0] - b0[0]) / STEP, bz = (b[2] - b0[2]) / STEP, v = Math.hypot(wx, wz), vb = Math.hypot(bx, bz)
    if (u < 0 || !tape.down) { if (v > 3) { const sx = wx / v, sz = wz / v, roll = tape.num(u, 104), road = R.surface(tape.num(u, 103), tape.num(u, 102)) === 'road', w = clamp(Math.abs(roll) * 1.5); fx.trail(AIR.tr, p[0] - sx * .12, p[1], p[2] - sz * .12, wx, wz, v * (road ? 1.5 + 2 * w : 6.5), STEP, road ? .5 + .5 * w : 1.05, road ? (R.WET ? .13 : .05) + .13 * w : .5, .8, road ? .62 : .5); if (R.WET) fx.drops(AIR.dr, p[0] - sx * .16, p[1], p[2] - sz * .16, wx, wz, v * 4 * (1 + w), STEP, p[1], roll) } return }
    for (const h of tape.hits) if (h.t > u - STEP && h.t <= u && h.v > 2.5 && u - AIR.puff > .12) { AIR.puff = u; const q = h.part === 'wheel' ? p : b; fx.cloud(q[0], Math.max(R.height(q[0], q[2]) + .05, q[1] - .25), q[2], Math.min(h.v, 2 + vb), .5, bx, bz) }
    AIR.n += vb > 2.5 ? STEP * vb * 2.4 : 0; if (AIR.n < 1) return; AIR.n -= 1; const g = R.height(b[0], b[2]), x = b[0] - bx / vb * .55, z = b[2] - bz / vb * .55 /* behind him, not on him */; const pr = R.project(b[0], b[2], tape.num(u, 102)), wet = (R.WET || R.PLACE.snow || R.WINTER) && R.surface(pr.lat, pr.s) === 'road'; if (wet) return; snowAt({ x: b[0], z: b[2] }, pr) ? fx.powder(x, g, z, 1, 1, bx, bz) : fx.dust(x, g, z, 1, .8, .9)
  }
  const air = t => { const T = Math.floor(t / STEP + 1e-6); if (AIR.tick === null || T < AIR.tick || T - AIR.tick > 60) { fx.hush(); Object.assign(AIR, { tick: Math.max(T - LONGEST, Math.ceil(tape.first / STEP) + 1), tr: {}, dr: {}, puff: -9, n: 0 }) } while (AIR.tick < T) { AIR.tick++; fx.seed(AIR.tick); fx.step(STEP, false); puffs(AIR.tick * STEP) } fx.seed(); fx.step(0, true, t - T * STEP) }
  const G = {
    canvas, tape, base: './', twin: c => sound.twin(c), mute: () => S.mute, turn, hidden, blocked, sun: () => R.PLACE.snow || S.night > .6 ? null : SUN.toArray(), get name() { return HERE.name.toLowerCase().replace(/ø/g, 'o').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'track' }, floor: (x, z) => R.height(x, z) + bank(x, z), /* does high grass grow there? */ meadow: (x, z) => { if (R.CITY || R.PLACE.snow || R.TOWN && SNOW.value > .2) return false; const p = R.project(x, z); return Math.abs(p.lat) > p.f.half + 1.6 }, pace: t => pace(tape, t),
    enter() {
      if (S.replay !== null) live9(); if (!tape.down) tape.stamp(); voice.hush(); speech.hush(); sound.c?.suspend(); clearInterval(lens9.t); const fxs = [bits, shards].filter(o => o?.o).map(o => [o.o, o.o.visible]); for (const [o] of fxs) o.visible = false
      STAGE.was = { me: some(me.ride), foe: some(foe.ride), pose: copy(me.poser.pose), mate: copy(foe.poser.pose), root: [me.w.root, foe.w.root].map(o => [o, o.position.clone(), o.quaternion.clone()]), seen: [foe.mesh.group, foe.w.root, held3?.root].filter(Boolean).map(o => [o, o.visible]), cars: traffic.cars.map(q => [q.x, q.z, q.h, q.y, q.o.visible, q.vx, q.vz, q.o.rotation.clone(), q.wheels?.map(w => w.rotation.x)]), fxs, slow: S.slow, cam: [camera.position.clone(), camera.quaternion.clone(), camera.fov, camera.near], foul: [me.w.on.fouled.value, me.mesh.fouled.value], focus: post.focus.value.clone(), end: $('end').hidden, paused: $('pause').hidden }
      if (me.doll) tape.keep(me.doll); $('pause').hidden = true; $('end').hidden = true; S.replay = tape.to; STAGE.last = null; STAGE.spin.clear(); S.rival = undefined; if (held3) held3.root.visible = false; if (stick) stick.visible = false; meter.rest(true)
    },
    leave() {
      const w = STAGE.was; Object.assign(me.ride, w.me); Object.assign(foe.ride, w.foe); put(me.poser.pose, w.pose); put(foe.poser.pose, w.mate); for (const [o, p, q] of w.root) { o.position.copy(p); o.quaternion.copy(q) } for (const [o, v] of [...w.seen, ...w.fxs]) o.visible = v
      traffic.cars.forEach((q, i) => { const c = w.cars[i]; if (!c) return; [q.x, q.z, q.h, q.y, q.o.visible, q.vx, q.vz] = c; q.o.position.set(q.x, q.y, q.z); q.o.rotation.copy(c[7]); c[8]?.forEach((v, k) => { q.wheels[k].rotation.x = v }) }); if (flora.deer) flora.deer.only = null
      if (me.doll) tape.give(me.doll); me.mesh.apply(me.poser.pose, 0); foe.mesh.apply(foe.poser.pose, 0); [me.w.on.fouled.value, me.mesh.fouled.value] = w.foul; post.focus.value.copy(w.focus); S.slow = w.slow; S.replay = null; me.mark.upto.value = 1e9; AIR.tick = null; fx.hush(); camera.position.copy(w.cam[0]); camera.quaternion.copy(w.cam[1]); camera.fov = w.cam[2]; camera.near = w.cam[3]; canvas.style.cssText = ''; STAGE.fresh = false; $('end').hidden = w.end; $('pause').hidden = w.paused; size(); post.cut(); last = 0
      if (S.mode === 'crash' && !S.paused) { sound.c?.resume(); S.card = performance.now(); drawFall() } else { const again = n => { STAGE.still = true; draw(1 / 60); STAGE.still = false; if (n) requestAnimationFrame(() => S.paused && !studio?.on && again(n - 1)) }; again(2); pauseBar(); $('pfilm').focus({ preventScroll: true }) }
    },
    /** the whole world at a second of the tape. dt: how much of its time has gone by since the last picture, 0 or a jump means it stands */
    scene(t, dt, rate, cut) {
      S.replay = t; S.slow = rate; const r = me.ride, f = foe.ride, A = STAGE, L = A.last, go = L && !cut && Math.abs(t - L.t) > 1e-5 && Math.abs(t - L.t) < .4 ? t - L.t : 0, v3 = (o, x, y, z, k) => { const q = L?.[k]; const g = Math.abs(go) /* backwards too, for the blur */; o.vx = go ? (x - q[0]) / g : 0; o.vy = go ? (y - q[1]) / g : 0; o.vz = go ? (z - q[2]) / g : 0; return [x, y, z] }; STAGE.fresh = cut
      const N = { t }; me.mark.upto.value = tape.num(t, 107) + .02; tape.pose(t, me.poser.pose, me.w.root); if (me.doll) { tape.show(t, me.doll); me.doll.out(me.poser.pose); me.doll.wheelTo(me.w.root) }
      const p = me.w.root.position, b = me.poser.pose.p[0]; Object.assign(r, { x: p.x, y: p.y, z: p.z, heading: turn(tape.down ? Math.min(t, -.04) : t), s: tape.num(t, 102), lat: tape.num(t, 103), roll: tape.num(t, 104), foot: 0, airborne: false }); const va = {}, vb = {}; N.a = v3(va, b.x, b.y, b.z, 'a'); N.b = v3(vb, p.x, p.y, p.z, 'b'); r.v = Math.hypot(va.vx, va.vz); r.vy = va.vy; r.way9 = Math.atan2(va.vx, -va.vz)
      if (me.doll) { me.doll.b[0].v.set(va.vx, va.vy, va.vz); me.doll.wheel.v.set(vb.vx, vb.vy, vb.vz) } me.w.set(tape.num(t, 106), 0, .1); me.w.on.fouled.value = me.mesh.fouled.value = tape.down ? smooth(.2, 2.2, t) : A.was.foul[0]; me.mesh.apply(me.poser.pose, 0)
      const there = !S.solo && tape.showMate(t, foe.poser.pose, foe.w.root); foe.mesh.group.visible = foe.w.root.visible = there; if (there) { const q = foe.w.root.position, o = {}; if (L && !L.c) L.c = [q.x, q.y, q.z]; N.c = v3(o, q.x, q.y, q.z, 'c'); F0.set(0, 0, -1).applyQuaternion(foe.w.root.quaternion); Object.assign(f, { x: q.x, y: q.y, z: q.z, v: Math.hypot(o.vx, o.vz), heading: Math.atan2(F0.x, -F0.z), vy: 0 }); A.fs = (A.fs || 0) + f.v * go; foe.w.set(A.fs, 0, .1); foe.mesh.apply(foe.poser.pose, 0) }
      scene9(true); for (const c of traffic.cars) { if (!c.o.visible) { A.spin.delete(c); c.vx = c.vz = 0; continue } const q = A.spin.get(c), dx = q && go ? c.x - q[0] : 0, dz = q && go ? c.z - q[1] : 0; c.vx = go ? dx / Math.abs(go) : 0; c.vz = go ? dz / Math.abs(go) : 0; if (c.wheels && go) { const d = dx * Math.sin(c.h) - dz * Math.cos(c.h); for (const w of c.wheels) w.rotation.x -= d / (c.K?.wr || .33) } A.spin.set(c, [c.x, c.z]) }
      air(t); A.last = N; if (cut) post.cut()
    },
    put({ pos, dir, mm, dist }, aspect) { camera.position.set(...pos); camera.up.set(0, 1, 0); camera.lookAt(pos[0] + dir[0], pos[1] + dir[1], pos[2] + dir[2]); camera.fov = 2 * Math.atan(half(mm, aspect)) * 57.29578; camera.near = .1; camera.aspect = aspect; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); for (const c of traffic.cars) if (c.o.visible) { const s = Math.sin(c.h), q = Math.cos(c.h), x = pos[0] - c.x, z = pos[2] - c.z; if (pos[1] < c.y + 2 * c.hh + .3 && Math.abs(x * q + z * s) < c.hw + .35 && Math.abs(x * s - z * q) < c.hl + .35) c.o.visible = false /* nobody films from inside an engine */ } const k = smooth(28, 85, mm) /* a long lens has a shallow sharp zone */; STAGE.soft = .12 + .5 * k; post.focus.value.set(dist + lerp(6, 2, k) + dist * .4, dist * lerp(9, 4, k) + 12) },
    draw(dt) { draw(dt); STAGE.fresh = false },
    fit(w, h, film) { renderer.setPixelRatio(film ? 1 : Math.min(devicePixelRatio || 1, TIER.px)); renderer.setSize(w, h, false); if (film) { post.base = TIER.inner ? .85 : 1; post.scale(1) } else { fit(); canvas.style.cssText = `inset:auto;left:50%;top:50%;width:${w}px;height:${h}px;transform:translate(-50%,-50%) translateY(var(--lift,0px))` } post.cut() },
    /** wind and clouds follow the film and not the clock while it is written */
    clock(s) { const n = renderer._nodes?.nodeFrame; if (!n) return; if (s === null) { sway.t = null; return } sway.t ??= n.time; n.time = sway.t + s }
  }
  const openStudio = () => { studio ||= new Studio(G); studio.open() }; for (const id of ['pfilm', 'efilm']) { $(id).querySelector('path').setAttribute('d', ICON.movie); $(id).onclick = () => { if (id === 'efilm' && !settled()) return; openStudio() } }; G.open = openStudio; STAGE.open = openStudio
}
function summary() {
  const done = S.mode === 'done', F = done && S.flat?.cost ? S.flat : null, r = me.ride, dl = F ? [['Taxi', usd(-F.paid), '#ffa726'], ...F.lost ? [['Order', 'lost', '#ef5350']] : [], ['To home', dist(F.m * FAR)], ['Battery', '0%', '#ef5350']] : done && S.solo ? [['Time', clock(S.meT)], ['Top', Math.round(show(S.topV)) + ' ' + units], ['Falls', S.crashes]] : done ? [['Time', clock(S.meT)], S.foeT && S.foeT < S.meT ? [HIM + ' ahead', (S.meT - S.foeT).toFixed(1) + ' s'] : [HIM + ' behind', S.foeT ? (S.foeT - S.meT).toFixed(1) + ' s' : Math.round(Math.max(0, me.ride.dist - foe.ride.dist) * (units === 'mph' ? 1.0936 : 1)) + (units === 'mph' ? ' yd' : ' m')], ['Falls', S.crashes]] : [['Speed', Math.round(show(r.crash.v)) + ' ' + units], ['PWM', Math.round(Math.min(1, r.crash.load) * 100) + '%', r.crash.load > .9 ? '#ef5350' : r.crash.load > .8 ? '#ffa726' : ''], ['Battery', Math.round(r.soc * 100) + '%', r.soc <= .15 ? '#ef5350' : r.soc <= .3 ? '#ffa726' : '']]
  const won = !S.foeT || S.foeT > S.meT; $('ewhy').textContent = F ? 'Battery empty' : done ? S.solo ? raced() ? HERE.name : 'Practice lap' : won ? 'You won' : HE.name + ' won' : S.why === 'tree' && S.what ? S.what === 'lamp' ? 'Hit a lamp post' : 'Hit a tree' : WHY[S.why]; if (!F && !done && HIT[S.what]) $('ewhy').textContent = HIT[S.what]; if (S.looked && !done) $('ewhy').textContent = 'Look at the road'; $('etip').textContent = F ? (F.food ? 'The food rode home with you. Cold. ' : '') + (F.paid < F.cost ? 'The driver took what you had.' : 'The driver asked if it is a toy.') : done ? S.solo ? 'Nobody saw how good that was.' : lapTip(won) : (S.looked ? (HIT[S.what] || WHY[S.why]) + '. ' : '') + joke(S.looked ? 'phone' : S.why === 'tree' && /house|wall|tyres|pole|block|lamp|reindeer/.test(S.what) ? S.what === 'wall' ? 'house' : S.what : S.why, { him: HE.name, n: S.crashes, v: Math.round(show(r.crash.v)) + ' ' + units })
  $('esum').innerHTML = dl.map(([a, b, c]) => `<div class="${a.toLowerCase()}"><dt>${a}</dt><dd${c ? ` style="color:${c}"` : ''}>${b}</dd></div>`).join(''); $('again').textContent = F ? 'Go to bed' : done ? 'Ride again' : 'Get up'; $('home').textContent = OUT(); $('home').hidden = !!F || S.career; $('end').className = done && raced() ? 'lap' : ''; done && raced() ? board.show(S.wheel) : board.hide(); $('end').hidden = false; S.card = performance.now(); mode('over'); const again9 = CRASH_REPLAY && !done && tape.down && tape.n > 9; $('ways').hidden = !again9; $('trip').tabIndex = again9 ? 0 : -1; if (again9) { $('end').className = 'fall'; LOOK.held = false; LOOK.pick(0, false); LOOK.play = false; $('ewhy').focus({ preventScroll: true }); return drawFall() } $('ewhy').focus({ preventScroll: true }); paint('trip', 372, 112, (g, w, h) => drawTrip(g, w, h, S.trip, Math.max(9, ...S.trip.map(a => a[0])) * 1.05, done ? '' : '#EF5350'))
}

// ------------------------------------------------------------------ one tick
/** the traffic, unless you ride alone. A town asks where you are, so there a fallen rider is where his body lies */
function cars(dt, r, f) {
  if (S.replay !== null && me.doll) return
  if (flora.deer) { const p = me.doll?.b[0].p || r; flora.deer.day = S.date; flora.deer.walk(dt, { x: p.x, z: p.z, v: r.v, down: !!me.doll }, flora.near, S.empty ? [] : traffic.cars); traffic.deer = flora.deer.list; traffic.herds = flora.deer.herds }
  if (S.empty) { traffic.near?.(r.x, r.z); for (const c of traffic.cars) { c.o.visible = false; c.light = 0 } } else { const p = R.TOWN && me.doll?.b[0].p; traffic.step(dt, p ? { x: p.x, z: p.z, heading: r.heading, v: 0 } : r, S.job || S.career ? [] : [f], S.mode === 'crash') } glare.step(traffic.cars)
}
const near = []
/** a marker post: near its middle it takes the rider off and comes along, at the edge it snaps and shakes the wheel. true: he fell */
function clip(r, q) {
  const s = Math.sin(r.heading), k = -Math.cos(r.heading), side = (q.x - r.x) * -k + (q.z - r.z) * s, ahead = (q.x - r.x) * s + (q.z - r.z) * k; if (ahead > .16) return false
  flora.snap(q); bits.burst('trim', 9, q.x, r.y + .35, q.z, tmp2.set(s * r.v * .5, 1.2, k * r.v * .5), 1.8, [.004, .02], [.05, .5, .05]); sound.hit(5, false); jolt(.6); S.cam.shake = Math.max(S.cam.shake, .7)
  if (Math.abs(side) < .19 && r.v > 4) { r.fall('post', { post: q }); return true } r.wobble = Math.min(.85, r.wobble + .32); r.rollV -= Math.sign(side || 1) * -1.1; r.v *= .93; return false
}
/** how far the middle of the wheel is from what it touches: the tyre in front, a pedal and the foot on it at the side */
const reach = (r, q) => { const dx = q.x - r.x, dz = q.z - r.z, on = Math.abs(dx * Math.sin(r.heading) - dz * Math.cos(r.heading)) / (Math.hypot(dx, dz) || 1e-6); return lerp(.20, r.spec.tire.radius * .9, on) }
/** a tree, a rock or a wall at walking pace: no fall, it holds him up and he slides past it on the side he is already on. false: too fast for that */
function nudge(r, q, h) {
  const dx = r.x - q.x, dz = r.z - q.z, d = Math.hypot(dx, dz) || 1e-6, nx = dx / d, nz = dz / d, sx = Math.sin(r.heading), sz = -Math.cos(r.heading), into = -(sx * nx + sz * nz) * r.v; if (into > NUDGE.into || (into > .5 && r.v > NUDGE.v)) return false
  const push = q.r + reach(r, q) - d; r.x += nx * push; r.z += nz * push; if (into <= 0) return true
  const side = Math.sign(sz * nx - sx * nz) || 1, to = wrapAngle(Math.atan2(-nz * side, -nx * side) - r.heading), turn = 3.2 * smooth(3, .8, into) * h; r.heading += clamp(to, -turn, turn); if (into < 1.5) { r.x += -nz * side * h * .5; r.z += nx * side * h * .5 }
  bumped(r, into, false); r.v = Math.max(0, r.v - into * (into > r.v * .8 ? 24 : 7) * h); return true      // head on he stops dead and only then turns away
}
/** the thump of a touch that is no fall */
function bumped(r, into, metal) { if (into > .8 && !(r.nudged > S.clock)) { sound.hit(into * .8, metal); jolt(into / 9); S.cam.shake = Math.max(S.cam.shake, into * .10); r.wobble = Math.min(.45, r.wobble + into * .03) } r.nudged = S.clock + .6 }
/** a car at walking pace: the bodywork holds him up, nobody falls. false: too fast for that */
function lean2(r, c, h) {
  const s = Math.sin(c.h), k = Math.cos(c.h), dx = r.x - c.x, dz = r.z - c.z, lx = dx * k + dz * s, lz = -dx * s + dz * k, sx = Math.sign(lx) || 1, sz = Math.sign(lz) || 1, a = c.hw + .27 - Math.abs(lx), b = (sz < 0 ? c.hl + (c.K.nose || 0) : c.hl) + .29 - Math.abs(lz), flank = a < b, nx = flank ? k * sx : -s * sz, nz = flank ? s * sx : k * sz
  const vx = Math.sin(r.heading) * r.v - c.vx, vz = -Math.cos(r.heading) * r.v - c.vz, into = -(vx * nx + vz * nz); if (into > NUDGE.into || (into > .5 && Math.hypot(vx, vz) > NUDGE.v)) return false
  const p = Math.max(0, flank ? a : b); r.x += nx * p; r.z += nz * p; if (into <= 0) return true; const own = -(Math.sin(r.heading) * nx - Math.cos(r.heading) * nz), t = Math.sign(Math.sin(r.heading) * -nz + -Math.cos(r.heading) * nx) || 1, turn = 3.2 * smooth(3, .8, into) * h
  bumped(r, into, true); if (own > 0) { r.heading += clamp(wrapAngle(Math.atan2(-nz * t, -nx * t) - r.heading), -turn, turn); r.v = Math.max(0, r.v - into * (own > .8 ? 24 : 7) * h) } return true
}
/** the post he holds: from between the knees up to the chin */
function hold2(d) { const P = d.b[0], C = d.b[1]; stick ||= (() => { const m = new THREE.Mesh(flora.post.geo, flora.post.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); tag(m); return m })(); stick.visible = true; stick.quaternion.copy(P.q).slerp(C.q, .5); stick.position.set(0, -.50, -.21).applyQuaternion(stick.quaternion).add(P.p) }
let stick = null
/** the start of a race, seconds: three beeps and the long one */
const BEEPS = [1.35, 2, 2.65, 3.3]
/** n: 0 dark, 1 to 3 red ones, 4 all green for a moment */
let count = null, jets = null
function lights(n) { LAMPS.value = n; if (!n) count?.hide(); else if (n < 4) count?.show(4 - n, me.ride) }
/** the rival gives way softly when you come close. Who rides into him all the same touches him: a bump at first, and a fall for both when they come together hard */
/** the other rider steers round the one who lies on the road: he rode over him as if nobody was there */
function round9(r, f) {
  const P = foe.pilot; P.own9 ??= P.lane; const p = !S.solo && r.crash && me.doll?.b[1].p; if (!p) { P.lane = P.own9; return } const q = R.project(p.x, p.z, r.s); let d = q.s - f.s; if (d > R.N / 2) d -= R.N; else if (d < -R.N / 2) d += R.N; const k = R.HALF / q.f.half; P.lane = dodge(P.own9, q.lat * k, d, f.v, R.HALF, k)
  if (f.v > 3 && me.doll.t > .5 && Math.hypot(p.x - f.x, p.z - f.z) < .75) f.fall('rider', { dv: V(Math.cos(f.heading) * .6, 0, Math.sin(f.heading) * .6) })      // and when even that is too late he goes down over him
  return d > 0 && d < 3 + f.v * f.v / 9 && f.v > 3 && Math.abs(q.lat - f.lat) < .95      // too close to get round at this speed: he brakes
}
function apart(r, f, dt) {
  let ds = r.s - f.s; if (ds > R.N / 2) ds -= R.N; if (ds < -R.N / 2) ds += R.N; if (Math.abs(ds) > 3.2) return
  const q = R.frame(f.s), dl = r.lat - f.lat, sg = S.apartSide = Math.abs(dl) > .15 || !S.apartSide ? Math.sign(dl) || 1 : S.apartSide, k = smooth(3.2, 1.1, Math.abs(ds)) * smooth(1.45, .75, Math.abs(dl)), e = Math.hypot(dl / .92, ds / 1.45), hard = e < 1 ? .92 * Math.sqrt(1 - Math.min(1, ds / 1.45) ** 2) - Math.abs(dl) : 0
  const hit = meet(r, f); if (hit) { const a = hit.deep, n = hit.n, both = hit.share; r.x += n.x * a * both; r.z += n.z * a * both; f.x -= n.x * a * (1 - both); f.z -= n.z * a * (1 - both)
    if (hit.into > FALL && Math.max(r.v, f.v) > 2.5) { r.fall('rider', { cv: V(Math.sin(f.heading) * f.v, 0, -Math.cos(f.heading) * f.v), dv: hit.r }); f.fall('rider', { cv: V(Math.sin(r.heading) * r.v, 0, -Math.cos(r.heading) * r.v), dv: hit.f }); return }
    if (hit.into > .15) { const first = !(r.nudged > S.clock); bumped(r, hit.into, false); if (first || hit.into > .8) { shove(r, hit.r, hit.into); shove(f, hit.f, hit.into); if (first) S.cam.shake = Math.max(S.cam.shake, .25 + hit.into * .2) } } }
  let move = k * 1.5 * dt; if (!S.easy) { f.x += q.tz * sg * move; f.z -= q.tx * sg * move; f.lat -= sg * move; return } move += Math.min(Math.max(0, hard), 3.5 * dt); const free = f.lat * -sg < q.half - .5, mine = free ? .22 : 1, go = (o, d) => { o.x -= q.tz * d; o.z += q.tx * d; o.lat += d }; go(r, sg * move * mine); go(f, -sg * move * (1 - mine))
}
const footSide = () => (saved('foot') || FOOT_DOWN) === 'left' ? -1 : 1
function tick(dt) {
  const r = me.ride, f = foe.ride; S.t += dt; if (r.foot === 1 || !r.foot) r.side = S.side2 ||= footSide()
  if (S.dark) { S.dark.t += dt / S.dark.T; const late = S.dark.t > .75 && !S.dark.gone && stock && S.dark.need >= 0 && !stock.has(S.dark.need); $('wait').hidden = !late || S.dark.t < 1.3; if (S.dark.t > .75 && !S.dark.gone && !late) { S.dark.gone = true; if (!S.dark.f()) { S.dark = null; app.busy = false } } }
  if (S.den) athome(dt)
  if (S.fresh && S.mode === 'menu' && (S.link !== null || S.den)) { S.fresh--; me.w.root.traverse(o => { if (o.isMesh) o.frustumCulled = !S.fresh }) }   // a new wheel is drawn once while the phone covers it
  if (S.mode === 'menu') { if (S.link !== null) { S.link += dt; if (S.want && S.link > .06) { setWheel(S.want); S.want = null } if (app.screen === 'scan' && S.link > .95) { app.go2('link'); sound.chime() } if (S.link > 1.75 && (!stock || stock.has())) launch() } if (app.update(dt)) held3.tex.needsUpdate = true; S.rise = Math.min(1, S.rise + (S.den?.at === 'ring' && S.den.t > .95 ? -dt / .5 : dt / .62)) }
  else { if (S.up && !canLook()) S.up = false; if (S.drop && (S.drop -= dt) <= 0) { S.drop = 0; if (app.screen === 'live') stow() } S.out = clamp(S.out + (S.up ? dt / LIFT : -dt / LIFT * 1.35)); if (S.out > 0 && app.update(dt)) held3.tex.needsUpdate = true; if (S.upc !== S.up) { S.upc = S.up; document.body.classList.toggle('up', S.up) }
    if (S.career && S.mode === 'ride' && !film?.on) { if (S.due && (S.due -= dt) <= 0) { S.due = 0; meal() } } } dispatch(dt)
  if (S.intro < 1) { S.intro = Math.min(1, S.intro + dt / (CALM ? .4 : S.count === null ? 2.7 : 2)); if (S.intro > (S.count === null ? .8 : .4) && document.body.classList.contains('intro')) mode('') }
  const hands = S.den && !/shop|ring/.test(S.den.at) ? 0 : S.mode === 'menu' ? 1 : S.intro < 1 ? 1 - smooth(.04, .55, S.intro) : 0, wait = S.intro < .72
  const riding = S.mode === 'ride' || S.mode === 'done', n = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / n
  input.slow = slowness(r.spec, S.legal); let inp = S.force || input.read(dt, r.v); S.full = inp.soft && inp.punch >= .97 ? (S.full || 0) + dt : 0; if (inp.soft) inp = { ...inp, punch: gentle(inp.punch, r, S.legal, S.full) }; if (S.auto || S.mode === 'done') { me.pilot ||= new Pilot({ skill: .78 }); inp = me.pilot.drive(r, dt, traffic.cars) }
  if (S.flat && S.mode === 'ride') inp = { ...inp, punch: 0, brake: Math.max(inp.brake, r.v > 3 ? .35 : .7) }; if ((S.job && S.mode === 'done') || film?.on) inp = { punch: 0, brake: 1, steer: 0 }
  if (S.script) { me.guide ||= new Pilot({ skill: .8, calm: false }); me.guide.lane = S.lane; inp = S.script(r, S.t, me.guide.drive(r, dt, [])) }
  if (S.up && S.mode === 'ride' && !S.auto && !S.force && !S.flat) { S.idle = input.finger || inp.punch > 0 || inp.brake > 0 || (input.mode !== 'tilt' && Math.abs(inp.steer) > .12) ? 0 : (S.idle || 0) + dt; if (S.idle <= .45) me.care?.free(); else if (!PHONE_RIDE) inp = { ...inp, brake: PHONE_BRAKE * smooth(.8, 2.4, S.idle) }; else { const c = (me.care ||= new Careful()).drive(r, dt, S.empty ? [] : traffic.cars, flora.near(r.x, r.z, r.y), S.solo ? null : f), k = smooth(.45, .9, S.idle); inp = { punch: c.punch * k, brake: c.brake * k, steer: lerp(inp.steer, c.steer, k) } } } else { S.idle = 0; me.care?.free() }   // eyes on the phone and hands off: he rides on by himself, slowly and with care
  r.help = S.easy && riding && !S.script && !S.auto ? 1 : undefined; if (S.legal && riding && !S.script && !S.auto) { inp = { ...inp, punch: inp.punch * Math.max(.02, 1 - smooth(22, 28, r.v / MPH)) }; if (S.mode === 'ride' && r.v > 24 * MPH && S.clock > (S.told || 0)) { S.told = S.clock + 25; note('LEGAL MODE ON', '#FFA726', 4) } } r.eyes = S.auto || S.script || S.mode === 'done' || S.up ? 0 : 1; if (S.up) r.help = S.idle > (PHONE_RIDE ? .45 : .8) ? PHONE_RIDE ? 0 : 1 : undefined   // the first rides: the wheel follows the road. Legal Mode holds 28 mph
  if (S.count !== null && S.mode === 'ride') { // the start of a race: a word from the rival, three beeps, and off, whether you are ready or not
    const was = S.count, p9 = HERE.tune && S.cued ? sound.played9('start') : null; S.count += dt; if (p9 !== null) S.count += clamp(p9 + S.wait - S.count, -.5 * dt, .5 * dt) /* the count keeps time with the music */; if (!S.cued) { S.cued = true; S.teased = talk('start', true); const said = S.teased ? voice.until - voice.t - .5 : 0; if (S.teased) S.wait = clamp(said + S.count + .1 - BEEPS[0], 0, 1.2); if (HERE.tune) sound.cue('start', S.wait - S.count, 0, said) /* a track's own tune is cut so that its big accent, 3.3 s in, falls on GO */ } BEEPS.forEach((b, i) => { const t = b + S.wait; if (was < t && S.count >= t) { const go = i === BEEPS.length - 1; if (!i) voice.still(); sound.light(go); lights(i + 1); jolt(go ? .5 : .2); if (go) { S.go = true; S.count = null; if (!HERE.tune) sound.cue('start', .1); ownSong(true) } } }) }
  if (!S.go && S.count === null && (inp.punch > 0 || S.auto || S.script)) S.go = true
  if (S.mode !== 'menu' && !wait && S.go && S.replay === null) {      // while you look back at a fall the world stands still
    if (S.career && /ride|crash/.test(S.mode) && !film?.on) S.hour += dt / HOUR; if (S.mode === 'crash') S.clock += dt; if (S.mode === 'ride') { if (!film?.on) S.clock += dt; S.topV = Math.max(S.topV, r.v) }
    const things = riding && !r.crash ? flora.near(r.x, r.z, r.y) : null; for (let i = 0; i < n; i++) {
      if (riding && !r.crash) {
        r.step(h, inp); if (!r.crash) { const c = S.empty ? null : traffic.hit(r); if (c && !lean2(r, c, h)) { c.hurt = true; r.fall('car', { cv: V(c.vx, 0, c.vz), c }) } }
        if (!r.crash) { const out = Math.abs(r.lat) > R.WIDE[Math.floor(r.s) % R.N] + (R.PATH[Math.floor(r.s) % R.N] > .3 ? .05 : .8); for (const q of things) if (q.what && !q.gone && !q.deer) { const dx = r.x - q.x, dz = r.z - q.z, l = Math.hypot(dx, dz) || 1e-6, side = (-dx * Math.cos(r.heading) - dz * Math.sin(r.heading)) * r.side / l, need = q.r + .37 + .17 * Math.max(0, side) * r.foot - l; if (need > 0) { const k = Math.min(need, h * 1.1); r.x += dx / l * k; r.z += dz / l * k } }      // room for a knee and a foot that is down
          for (const q of things) if ((out || q.what) && !q.gone && Math.hypot(q.x - r.x, q.z - r.z) < q.r + reach(r, q)) { if (q.kind === 'post') { if (r.v > 2.5 && clip(r, q)) break; continue } if (q.deer) flora.deer.touched(q.deer, r.v, r.x, r.z); if (nudge(r, q, h)) continue; r.fall(q.kind, { deer: q.deer, what: q.what || q.name || (q.house ? 'house' : '') }); break } }
      }
      if (!f.crash && !S.job && !R.TOWN) f.step(h, foeIn)
    }
    const lead = f.dist - r.dist; foe.pilot.mate = S.solo || r.crash ? null : r; if (!R.TOWN) { const late = round9(r, f); foeIn = foe.pilot.drive(f, dt, traffic.cars); if (late) { foeIn.punch = 0; foeIn.brake = .8 } } duel(foe.pilot, r.spec, r, lead, S.level, S.easy)
    if (f.crash) { if (!foe.down && !S.solo && f.crash.why !== 'rider' && Math.abs(lead) < 40) talk('ouch', true); foe.down = (foe.down || 0) + dt; if (!foe.doll && Math.hypot(f.x - r.x, f.z - r.z) < 70) { foe.doll = new Ragdoll(f.spec, null); if (!f.wheelQ) foe.poser.update(f, dt); foe.doll.start(foe.poser, f, f.crash) } if (foe.down > 2.6 && !me.doll && (!foe.doll || foe.down > 6 || lead < -6 || lead > 70)) { foe.doll = null; const d = f.dist, soc = f.soc; const at = clearing(f.s, R.LANE * .5); f.reset(at.s, at.lat, 5); f.dist = d - at.back; f.soc = soc; foe.down = 0 } }
    if (!f.crash && !r.crash && riding && !S.solo) apart(r, f, dt)
    if (S.mode === 'ride' && !S.solo && !r.crash) chat(lead, r, f)
    if (!S.foeT && f.dist >= LAP) S.foeT = S.clock; if (S.mode === 'ride' && !S.job && r.dist >= LAP) { S.meT = S.clock; S.mode = 'done'; S.t = 0; bank(); const won = !S.foeT || S.foeT >= S.meT; if (!S.auto && raced() && !TRY) board.lap({ wheel: S.wheel, t: S.meT, falls: S.crashes, splits: S.split, gio: S.foeT || S.meT * LAP / Math.max(1, f.dist) }); if (!S.auto && raced() && !TRY) { const w = road.get('wins') || {}, b = road.get('best') || {}; road.put({ last: S.meT, wins: { ...w, [S.wheel]: (w[S.wheel] || 0) + (won ? 1 : 0) }, best: { ...b, [S.wheel]: Math.min(S.meT, b[S.wheel] || 1e9) } }) }; summary(); S.close = false; if (!S.solo) sound.cue(won ? 'won' : S.best && S.meT < S.best ? 'best' : 'lost'); if (!S.solo) voice.say(won ? 'won' : 'lost', { end: true, mute: S.mute }) }
    if (D && S.career && S.mode === 'ride' && !r.crash && r.soc < .004) empty(r); else if (S.job && S.mode === 'ride' && !r.crash) errand(dt, r); guide(dt, r)
    if (S.mode === 'ride' && !S.job) { const i = Math.floor(r.dist / 100); if (i > S.split.length - 1 && i >= 0) S.split[i] = +S.clock.toFixed(2); if (!S.home && r.dist > LAP - 600) { S.home = true; if (Math.abs(lead) < 45) talk('home', true); note(units === 'mph' ? 'LAST 650 YD' : 'LAST 600 M', '#26C6DA', 4) } }
    if (S.mode === 'ride' && !S.solo && S.home) { const gap = Math.abs(lead) / Math.max(5, r.v); S.close = !S.foeT && gap < (S.close ? 3 : 1.5); S.close ? sound.cue('close') : sound.still('close') }   // neck and neck to the line
    if (riding && !r.crash && !S.empty) for (const c of traffic.cars) { // a car that goes past pushes air at you
      let d = c.s - r.s; if (d > R.N / 2) d -= R.N; if (d < -R.N / 2) d += R.N; const was = c.was; c.was = d; if (!(was > 0 && d <= 0 && was < 12)) continue
      const gap = Math.max(0, Math.abs(r.lat - c.lat) - c.hw - .26), fast = Math.abs(r.v - c.v * c.dir), k = clamp(1 - gap / 3.2) ** 1.4 * clamp(fast / 30, 0, 1.3) * c.hh / 1.4
      if (k > .02 && fast > 6) { const kick = 1.5 * k * Math.sign(r.lat - c.lat); r.rollV += kick; S.suck = { t: .15, v: -.7 * kick }; S.cam.shake = Math.max(S.cam.shake, .16 + .5 * k); sound.pass?.(Math.min(1, .25 + k)); jolt(.3 + .4 * k); if (gap < 1.3) { r.wobble = Math.min(.8, r.wobble + .5 * (1.3 - gap) / 1.3 * fast / 30); if (gap < S.closest) S.closest = gap } }   // first it pushes, then it pulls you in behind it
    }
    if (S.suck && (S.suck.t -= dt) <= 0) { if (!r.crash) r.rollV += S.suck.v; S.suck = null }
    cars(dt, r, f); for (const c of traffic.cars) if (c.lock > .5 && c.v > 3 && c.o.visible && Math.random() < dt * 45) { const k = Math.cos(c.h), q = Math.sin(c.h), sd = Math.random() < .5 ? -1 : 1, z = c.hl * (Math.random() < .6 ? -.6 : .6); fx.dust(c.x + k * sd * c.hw * .85 - q * z, c.y, c.z + q * sd * c.hw * .85 + k * z, 1, .8, 1.5) }
    if (S.mode === 'ride' && r.crash) crash(r.crash); else if (S.mode === 'done' && r.crash) { const at = clearing(r.s); r.reset(at.s, at.lat, 4) }
  } else if (S.mode !== 'menu') cars(dt, r, f)                // waiting at the start: the road is alive already
  // bodies
  if (me.doll && S.replay !== null) { if (LOOK.play) { S.replay = Math.min(tape.to, S.replay + dt / S.slow * (S.replay < -.4 || S.replay > 1.6 ? .8 : .4)); if (S.replay >= tape.to) LOOK.play = false; drawFall() } else if (!LOOK.held && (LOOK.rest += dt / S.slow) > 3) live9(); S.slow = 1 } if (me.doll && S.replay !== null) {
      me.w.on.fouled.value = me.mesh.fouled.value = smooth(.2, 2.2, S.replay) /* the dirt comes with the fall */; lit9(); me.mark.upto.value = tape.num(S.replay, 107) + .02; tape.show(S.replay, me.doll); scene9(); me.doll.out(me.poser.pose); me.doll.wheelTo(me.w.root)
  } else if (me.doll) {
    near.length = 0; if (!S.empty) for (const c of traffic.cars) if (Math.hypot(c.x - r.x, c.z - r.z) < 90) near.push(c); const p = me.doll.b[0].p
    me.doll.step(dt, near, hard9(p, me.doll.wheel.p)); me.doll.out(me.poser.pose); me.doll.wheelTo(me.w.root); me.w.fold(me.doll.feet[0].a, me.doll.feet[1].a); if (me.doll.clack > 4) sound.clack(me.doll.clack); if (me.doll.hug) hold2(me.doll); for (const o of me.doll.glass) smash(o); for (const o of me.doll.dents) { o.c.look?.['d' + (o.c.dents.length - 1)].set(o.x, o.y, o.z, clamp(o.v * .006, .02, .06)); sound.dent?.(o.v) } me.w.set(me.doll.roll, 0, .1); { const w = me.doll.wheel; if (me.doll.scrub > 4 && w.contact > .5 && Math.random() < dt * me.doll.scrub * 2.5) fx.dust(w.p.x, R.height(w.p.x, w.p.z), w.p.z, 1, .9, .7) }   // the tyre still turns and throws up dirt
    for (const k of me.doll.hits) { tape.hit(k.part, S.t, Math.min(k.v, r.crash.v * 1.1 + 2), k.b?.cn && k.b.cn.clone().negate().applyQuaternion(Yq.copy(k.b.q).invert())); jolt(k.v / 14); if (k.car) { const c9 = nearest9(k.p); if (c9) tape.part.add(c9) } if (k.v > 3) S.cam.shake = Math.max(S.cam.shake, Math.min(1, S.cam.shake + k.v * .035)); const pr = R.project(k.p.x, k.p.z, r.s); sound.hit(k.v, k.part === 'wheel', { part: k.part, tyre: k.tyre, car: k.car, surf: R.surface(pr.lat, pr.s) }); if (k.part === 'wheel' && !k.car && k.v > 2) fx.cloud(k.p.x, k.p.y, k.p.z, k.v, BOUNCE_DUST * (phone ? .6 : 1), me.doll.wheel.v.x, me.doll.wheel.v.z); if (k.car) { if (k.part === 'wheel') fx.sparks(me.hx ||= {}, k.p.x, k.p.y, k.p.z, me.doll.wheel.v.x, me.doll.wheel.v.z, 26 / Math.max(dt, 1e-3), dt, 0, R.height(k.p.x, k.p.z)); if (k.v > 5) bits.burst('trim', 7, k.p.x, k.p.y, k.p.z, me.doll.b[0].v, 2.2, [.004, .016]) } else if (snowAt(k.p, pr)) { if (k.b?.cn && k.part !== 'wheel') me.mesh.dirty(me.doll.b.indexOf(k.b), k.b.cn, k.v * .10, 1); fx.powder(k.p.x, k.p.y, k.p.z, Math.min(9, 1 + k.v * 1.1) * (phone ? .6 : 1), Math.min(1.6, .5 + k.v * .12), me.doll.b[0].v.x, me.doll.b[0].v.z); if (k.v > 2 && !R.TOWN) bits.burst('snow', phone ? 4 : 9, k.p.x, k.p.y + .06, k.p.z, tmp2.copy(me.doll.b[0].v).multiplyScalar(.4), 1.6, [.006, .034], [.4, .06, .4]) } else if (Math.abs(pr.lat) > pr.f.half) { fx.dust(k.p.x, k.p.y, k.p.z, 5, 1.5, 1.2); if (k.v > 2.5) { bits.burst('stone', 5, k.p.x, k.p.y + .05, k.p.z, tmp2.copy(me.doll.b[0].v).multiplyScalar(.45), 1.5, [.006, .028], [.4, .05, .4]); if (Math.abs(pr.lat) > pr.f.half + 3) bits.burst('straw', 6, k.p.x, k.p.y + .15, k.p.z, tmp2, 1.3, [.03, .09], [.5, .2, .5]) } } else if (k.part === 'wheel') fx.sparks(me.hx ||= {}, k.p.x, k.p.y, k.p.z, me.doll.wheel.v.x, me.doll.wheel.v.z, (S.wheelT ? 34 : 9) / Math.max(dt, 1e-3), dt, 0, R.height(k.p.x, k.p.z)); else fx.dust(k.p.x, k.p.y, k.p.z, 2, .6, .6) }
    { const w = me.doll.wheel; if (w.contact > .9 && w.cn) me.w.soil(w.cn, Math.hypot(w.v.x, w.v.z) * dt * tar9(w), snowAt(w.p)) } if (foe.doll) { const w = foe.doll.wheel; if (w.contact > .9 && w.cn) foe.w.soil(w.cn, Math.hypot(w.v.x, w.v.z) * dt * tar9(w), snowAt(w.p)) }
    for (let i = 0; i < 13; i++) { const b = me.doll.b[i]; if (b.contact > .9 && b.cn) { const v = b.v.length(), w9 = snowAt(b.p); me.mesh.dirty(i, b.cn, v * dt * tar9(b), w9); if (w9 && v > 1.2 && Math.random() < dt * v * (phone ? 1.6 : 3.2)) fx.powder(b.p.x, R.height(b.p.x, b.p.z), b.p.z, 1, Math.min(1.5, .4 + v * .08), b.v.x, b.v.z) } }   // the road stays on his clothes, and so does the snow
    { const w = me.doll.wheel, v = Math.hypot(w.v.x, w.v.z); if (w.contact > .5 && v > 3 && Math.abs(tmp2.set(1, 0, 0).applyQuaternion(w.q).y) > .5 && under(w) === 'road') fx.sparks(w.fx ||= {}, w.p.x, R.height(w.p.x, w.p.z), w.p.z, w.v.x, w.v.z, (S.cam.wheel ? 14 : 5) * v, dt, 0, undefined, w.r ? w.r + .06 : .32) }
    tape.put(dt, me.poser.pose, me.w.root, r, S.t, beside9(), me.doll.roll, me.mark.s); if (me.doll.slide > 3 && Math.random() < dt * 24) fx.dust(p.x, R.height(p.x, p.z), p.z, 1, .8, .9)
    // near standstill as the head meets the glass, a second in deep slow motion while he hangs in it, then real speed for the throw
    const raw = dt / S.slow; S.rt += raw; if (S.glassT !== undefined) S.glassT += raw; const g = S.glassT, u = S.rt - SLOWMO.start, want = S.rt - S.wheelT < WHEELFILM.hold ? WHEELFILM.speed : g !== undefined ? g < 1.15 ? .16 : lerp(.16, 1, smooth(1.15, 2, g)) : S.film ? u < 0 ? .6 : u < SLOWMO.hold ? SLOWMO.speed : 1 : S.why === 'car' && S.t < .16 ? .35 : S.t > 1 ? 1 : .5; S.slow = g < .07 ? .03 : damp(S.slow, want, S.film && (g === undefined || S.wheelT) ? want < .5 ? 13 : 4 : 9, raw)
    if (S.film === 1 && want < .4) { S.film = 2; sound.film(true) } else if (S.film === 2 && want > .6) { S.film = 3; sound.film(false) }
    if (S.mode === 'crash' && $('end').hidden) { if ((S.t > 3.2 && me.doll.still > 1.2) || S.t > 6.5 || S.rt > 8.5) summary(); }
  } else {
    hold(hands); me.poser.update(r, dt); carry(r, hands); me.w.root.position.set(r.x, r.y, r.z); me.w.root.quaternion.copy(r.wheelQ); if (S.mode === 'ride' && S.intro >= 1 && CRASH_REPLAY) tape.put(dt, me.poser.pose, me.w.root, r, 0, beside9(), r.spin, me.mark.s); me.w.fold(0, 0); me.w.set(r.spin, r.squash, r.lean < -.1 ? 1 : .1)
    if (r.scraping && riding) { const a = r.wheelQ, p = V(Math.sign(r.roll) * .235, r.spec.pedal.height * .9, 0).applyQuaternion(a); fx.sparks(me.fx ||= {}, r.x + p.x, r.y + .03, r.z + p.z, Math.sin(r.heading) * r.v, -Math.cos(r.heading) * r.v, 90, dt, Math.sign(r.roll)) }
    // under the tyre: a dark line, dust and grains of stone, all of them more when it leans, pushes or brakes
    const trail = (q, k, o) => {
      const road = q.surf === 'road', work = clamp(Math.abs(q.roll) * 1.5 + Math.abs(q.acc) * .13), sx = Math.sin(q.heading), sz = -Math.cos(q.heading)
      k.mark.under(q.x, q.z, q.heading, q.y - R.height(q.x, q.z)); if (q.airborne) { k.mark.a = null; return }
      k.mark.put(q.x, q.z, sx, sz, road ? .034 + .022 * work : .06, road ? .15 + .62 * work : .7, road ? 0 : 1)
      fx.trail(k.tr ||= {}, q.x - sx * .12, q.y, q.z - sz * .12, sx * q.v, sz * q.v, q.v * (road ? 1.5 + 2 * work : 6.5), dt, road ? .5 + .5 * work : 1.05, road ? (R.WET ? .13 + .17 * work : R.PLACE.paint === 'race' ? .03 + .10 * work : .05 + .13 * work) : o * (R.PLACE.wide ? .42 : .72), .8, road ? .62 : .5)
      if (R.TOWN && SNOW.value < .15) return; if (R.WET) { fx.drops(k.dr ||= {}, q.x - sx * .16, q.y, q.z - sz * .16, sx * q.v, sz * q.v, q.v * (phone ? 2.5 : 6) * (1 + work), dt, q.y, q.roll); return }                                   // a wet street: the tyre throws water, not stones
      k.gr = (k.gr || 0) + dt * q.v * (road ? .22 + 1.5 * work : 1.4); for (; k.gr >= 1; k.gr--) bits.burst('stone', 1, q.x - sx * .12, q.y + .03, q.z - sz * .12, tmp2.set(sx * q.v * .30 - sz * q.roll * 3, .7 + q.v * .06, sz * q.v * .30 + sx * q.roll * 3), .9, road ? [.002, .008] : [.002, .012], [.06, .01, .06])
    }
    if (riding && r.v > 3) trail(r, me, .46); if (!S.solo && !f.crash && f.v > 3 && Math.hypot(f.x - r.x, f.z - r.z) < 120) trail(f, foe, .46)
    if (!S.empty && !(R.TOWN && SNOW.value < .15)) for (const c of traffic.cars) if (c.v > 6 && c.o.visible && Math.hypot(c.x - r.x, c.z - r.z) < 140) { const l = Math.hypot(c.vx, c.vz) || 1; fx.trail(c.fx ||= {}, c.x - c.vx / l * c.hl * .9, c.y, c.z - c.vz / l * c.hl * .9, c.vx, c.vz, c.v * (phone ? .3 : .6) * (c.sand = R.sandy(c.s) ? 3 : 1), dt, 1.6, c.sand > 1 ? .24 : .045, 1.5) }
    if (r.event === 'foot') { r.event = null; sound.step(r.surf !== 'road'); if (r.surf !== 'road') { const a = r.heading + r.footA; fx.dust(r.x + Math.cos(a) * r.side * .36, r.y + r.footH + .03, r.z + Math.sin(a) * r.side * .36, 2, .4, .5) } }
    if (r.event === 'bank') { r.event = null; jolt(.4); fx.dust(r.x, r.y + .2, r.z, 3, .8, .7); S.cam.shake = Math.max(S.cam.shake, .35) }
    if (r.event === 'rub') { r.event = null; jolt(.4 + .25 * r.knock); const q = R.frame(r.s), on9 = Math.sign(r.lat), sd = on9 * -(r.beside ?? -1), l = on9 * (R.railLat(r.s, r.lat) + .09 * (r.beside ?? -1)); fx.sparks(me.rub ||= {}, q.x - q.tz * l, q.y + .5, q.z + q.tx * l, Math.sin(r.heading) * r.v, -Math.cos(r.heading) * r.v, 120, dt, -sd, r.y); S.cam.shake = Math.max(S.cam.shake, .5) }
    if (r.landed) { jolt(r.landed / 7); if (r.landed > 1.5) { fx.cloud(r.x, r.y, r.z, r.landed, BOUNCE_DUST * (phone ? .5 : .8), Math.sin(r.heading) * r.v, -Math.cos(r.heading) * r.v); sound.hit(r.landed, false) } r.landed = 0 }
  }
  if (stick && !me.doll) stick.visible = false; if (S.looked && !me.doll) { S.looked = false; me.mesh.phone(null) } if (S.mode === 'ride' && !r.airborne) S.dust = Math.min(1, (S.dust || .15) + dt * r.v * (r.surf === 'road' ? .00012 : r.dig > .1 ? .012 : .005)); me.mesh.dusty.value = me.w.root.userData.dusty.value = S.dust || .15; frosty(dt, r)
  if (film?.on) { if (film.step(dt)) film.pose(me.poser.pose); else { document.body.classList.remove('film'); me.mesh.bare(false); me.mesh.at.x = NaN; S.cam.hard = true; S.veil = .2 } }
  if (S.den) home.step(S.den.at, S.den.at === 'box' ? Math.max(0, S.den.t - LID) : S.den.t, me.w, me.poser.pose)
  if (foe.doll && !f.crash) { foe.doll = null; foe.poser = new Poser(); for (let i = 0; i < 30; i++) foe.poser.update(f, 1 / 60) }
  me.mesh.apply(me.poser.pose, dt); const back9 = S.replay !== null && me.doll; if (back9) foe.there = tape.part.has(foe) && Math.hypot(f.x - r.x, f.z - r.z) < 90 && tape.showMate(S.replay, foe.poser.pose, foe.w.root); else if (foe.doll) { const d = foe.doll; if (dt > 0) { d.step(dt, S.empty ? [] : traffic.cars.filter(c => Math.hypot(c.x - f.x, c.z - f.z) < 90), hard9(d.b[0].p, d.wheel.p)); for (const k of d.hits) { if (k.v > 2 && Math.hypot(k.p.x - r.x, k.p.z - r.z) < 40) sound.hit(k.v * .6, k.part === 'wheel', { part: k.part, tyre: k.tyre, surf: under({ p: k.p, s: f.s }) }); fx.dust(k.p.x, k.p.y, k.p.z, 2, .7, .7) } } d.out(foe.poser.pose); d.wheelTo(foe.w.root); foe.w.fold(d.feet[0].a, d.feet[1].a); foe.w.set(d.roll, 0, .1) } else { foe.poser.update(f, dt); foe.w.fold(0, 0); foe.w.root.position.set(f.x, f.y, f.z); foe.w.root.quaternion.copy(f.wheelQ); foe.w.set(f.spin, f.squash, f.lean < -.1 ? 1 : .1) } if (!back9 && !S.solo && CRASH_REPLAY && (!f.crash || foe.doll) && Math.hypot(f.x - r.x, f.z - r.z) < 120) tape.mate(foe.poser.pose, foe.w.root); foe.mesh.apply(foe.poser.pose, dt)
  const gone = S.mode === 'menu' || S.solo || (back9 ? !foe.there : !!f.crash && !foe.doll) || (S.mode === 'ride' && f.dist - r.dist < -14); foe.mesh.group.visible = foe.w.root.visible = !gone
  if (bag) { bag.visible = !!S.pack && S.career && !film?.on && !S.den; if (bag.visible) swingBag(bag, dt); if (S.job) ring.step(dt, S.job.hold || 0) }
  fx.step(dt); count?.step(dt, me.ride, S.go); bits.step(dt); shards.step(dt); hud(dt, r, f); hint(dt, r, inp)
}
// the phone in the rider's hand, in rider space (metres, forward is -z)
const PH = V(-.035, 1.385, -.415), TILT = .36, Yq = new THREE.Quaternion(), Tq = new THREE.Quaternion(), READ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-TILT, 0, 0)), DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.5, .5, .3)), wv = V(), UPV = V(0, 1, 0)
/** aim the rider's left wrist so the phone sits in front of the eyes */
function hold(k) { const p = me.poser; p.hold = k; if (!k) return; const u = S.mode === 'menu' ? 1 - rising(S.rise) : 0; p.wrist.copy(held3.wrist).applyQuaternion(leaning()).add(PH).add(wv.set(Math.sin(S.t * .9) * .0012 + u * .03, Math.sin(S.t * 1.4) * .0016 - u * .30, S.mode === 'menu' ? -.085 * away(S.rise) : 0)) }
/** soft at both ends */
const ease = t => { const k = clamp(t); return k * k * (3 - 2 * k) }
/** how a phone is taken out. rising: quick from below, soft at the end. lean: it comes lying back and stands up a moment later, a touch too far, so the light runs over the glass. away: it comes in at arm's length, then nearer. shine: light on the glass only while it comes, never while you read */
const rising = t => 1 - (1 - clamp(t / .72)) ** 3, lean = t => { const k = 1 - clamp((t - .26) / .74); return 2.1 * k ** 3 - 1.1 * k * k }, away = t => 1 - smooth(.34, 1, t), shine = t => 1 - smooth(.66, .95, t)
const leaning = () => { const k = S.mode === 'menu' ? lean(S.rise) : 0; return Tq.copy(READ).multiply(lens.q.setFromEuler(lens.e.set(-.72 * k, .14 * k, .12 * k))) }
/** hang the phone and the detailed hand on that wrist; the arm goes down as the ride begins */
function carry(r, k) {
  const on = k > .5; held3.shine.value = shine(S.rise); held3.root.visible = on; me.mesh.noLeft.value = on ? 1 : 0; if (!on) return
  const o = held3.root; Yq.setFromAxisAngle(UPV, -r.heading); leaning().slerp(DOWN, 1 - k); o.quaternion.copy(Yq).multiply(Tq)
  o.position.copy(me.poser.reached).applyQuaternion(Yq).sub(wv.copy(held3.wrist).applyQuaternion(o.quaternion)); o.position.x += r.x; o.position.y += r.y + (S.den ? LOFT : 0); o.position.z += r.z
}
/** the phone as you see it while you ride: in front of the lens, up from below. Twice the size and twice as far away, or the lens would cut into the thumb */
const RAISED = .17   // half screens: on a phone held upright, room under the phone in the picture, or its buttons lie where the real phone has its own
const lens = { q: new THREE.Quaternion(), e: new THREE.Euler(), at: V(), mat: new THREE.Matrix4() }
function unpin() { if (!lens.on) return; lens.on = false; held3.lit.value = 1.35; held3.root.scale.setScalar(1); held3.root.traverse(m => { if (m.isMesh) m.castShadow = !!m.userData.cast }) }
/** where the phone is for the lens when it is held up, twice as big and twice as far: into lens.at and lens.q. T: half the height of the picture at one metre */
function framed(T, A) {
  const tall = A < .8, k = tall ? Math.min(.655, .72 * A * SIZE.h / SIZE.w) : low() ? .74 : .75, d = SIZE.h / (T * k), t = S.t, x = tall ? 0 : -1 + k * SIZE.w / SIZE.h / A + .07, y = -1 + k + (tall ? RAISED : .045), r = me.ride, w = CALM ? 0 : 1 + 1.4 * smooth(4, 20, r.v)
  lens.q.setFromEuler(lens.e.set(Math.atan(y * T) * .4, -Math.atan(x * T * A) * .6, clamp(r.roll * .16, -.09, .09) + Math.sin(t * 1.9) * .003 * w)); lens.at.set(x * d * T * A + Math.sin(t * 1.3) * .0011 * w, y * d * T + Math.sin(t * 2.3) * .0013 * w, -d)
}
/** the phone comes with a film cut: at once you see what the rider sees, and the phone lifts the last bit. It goes the same way: down, and cut back behind him. So the big phone and the whole rider are never both in the picture */
const LIFT = .4, upFov = () => camera.aspect < .8 ? 72 : 60
function pocket() {
  const o = held3.root; if (S.mode === 'menu' || S.intro < 1 || S.out <= 0) { if (lens.on) { unpin(); o.visible = false } return } held3.shine.value = shine(S.out)
  if (!lens.on) { lens.on = true; o.traverse(m => { if (m.isMesh) { m.userData.cast = m.castShadow; m.castShadow = false } }) } o.visible = true; held3.lit.value = R.WINTER && /shop|bank/.test(app.screen) ? .75 : 1.35; o.scale.setScalar(2)
  const T = Math.tan(camera.fov * Math.PI / 360), k = (1 - S.out) ** 3; framed(T, camera.aspect); lens.at.y += k * .55 * lens.at.z * T; lens.q.multiply(Tq.setFromEuler(lens.e.set(-.75 * k, .12 * k, .10 * k)))
  o.quaternion.copy(camera.quaternion).multiply(lens.q); o.position.copy(lens.at).applyQuaternion(camera.quaternion).add(camera.position)
}
/** the camera while the phone is out: his eyes, on the road */
function lookDown(c, r) {
  const h = c.yaw + c.turn, fx = Math.sin(h), fz = -Math.cos(h), e = camera.position.set(r.x + fx * .12, c.y + 1.86, r.z + fz * .12)
  lens.mat.lookAt(e, wv.set(e.x + fx * 10, e.y + 10 * (camera.aspect < .8 ? -.48 : -.10) + c.g * 10, e.z + fz * 10), UPV); camera.quaternion.setFromRotationMatrix(lens.mat)
}
const canLook = () => S.mode === 'ride' && S.intro >= 1 && !S.paused && !film?.on && !S.flat && !me.ride.crash
/** take the phone out. screen: which app; without one: the order you have, or the work there is. A second time: away with it */
function phoneUp(screen) {
  if (!ready || !canLook() || S.dark) return; if (S.up && !screen) return stow(); const was = S.up; S.up = true; S.drop = 0; teach('phone'); $('ping').className = ''; if (S.career) { spend(); if (!S.job && D) app.offers = fetched() } app.go(screen === 'orders' && S.job ? 'live' : screen || (S.career ? S.job ? 'live' : 'orders' : 'trip')); if (!was) app.still(); app.update(0); held3.tex.needsUpdate = true
}
function stow() { if (!S.up) return; S.up = false; S.drop = 0; app.pull = null; if (pull !== null) pull = null; $('keys').replaceChildren(); app.sig = null }
let foeIn = { punch: 0, brake: 0, steer: 0 }

const paint = (id, w, h, f) => { const c = $(id), q = Math.min(2.5, (devicePixelRatio || 1) * Math.max(1, c.clientWidth / w)); if (c.width !== Math.round(w * q) || c.height !== Math.round(h * q)) { c.width = Math.round(w * q); c.height = Math.round(h * q) } const g = c.getContext('2d'); g.setTransform(q, 0, 0, q, 0, 0); f(g, w, h) }
/** the map of the offers: where the kitchens are, and for the chosen one the whole way. Painted a few milliseconds at a time */
let chart = null
function survey(l, o, ms) {
  chart ||= new RoadMap(phone); const at = whereAt(), P = s => { const i = Math.floor(s); return [R.X[i], R.Z[i]] }, me2 = P(at), v = survey, stops = l.map(q => P(q.from.s)); if (v.l !== l || Math.abs(at - v.at) > 400) { v.l = l; v.at = at; v.all = chart.still([me2, ...stops]); v.one = new Map() } let q = null
  if (o) { q = v.one.get(o); if (!q || Math.abs(q.at - at) > 40) { const lines = [D.guide(o.from.s).way(at), D.guide(o.to.s).way(o.from.s)].map(w => chart.line(w)), was = q; q = was || chart.still(lines.flat()); q.lines = lines; q.at = at; v.one.set(o, q) } } if (q?.job) chart.work(q, ms); else if (v.all.job) chart.work(v.all, ms)
  return { pics: [v.all, ...q && !q.job ? [q] : []], view: q || v.all, me: me2, stops, lines: q?.lines, job: !!(v.all.job || q?.job) }
}
/** the map that rides along on the phone */
const ground = (g, x, y, w, h, mode, top, foot) => { const r = me.ride, j = S.job, f = foe.ride; (chart ||= new RoadMap(phone)).live(g, x, y, w, h, mode, { x: r.x, z: r.z, h: r.heading, way: j?.way, color: j && !j.leg ? C.orange : C.teal, here: r.s, pins: j ? [j.leg ? [j.o.to.s, 'home', C.teal] : [j.o.from.s, 'restaurant', C.orange]] : null, foe: S.solo || R.TOWN ? null : f }, top, foot) }
const onDash = (x, y) => { const b = $('dash').getBoundingClientRect(), r = b.width / 2; return S.mode === 'ride' && !S.paused && S.intro > .7 && Math.hypot(x - b.left - r, y - b.top - r) < r }
const dash = (r, safe) => paint('dash', 236, 236, (g, w, h) => drawHud(g, w, h, { v: show(r.v), max: Math.round(show(r.spec.topMph * MPH)), units, load: r.load, soc: r.soc, safe, news: S.career && S.news })), bend = {}
function hud(dt, r, f) {
  if (S.mode !== 'ride' || S.intro < .7) return; S.histT += dt; if (S.histT > .1) { S.histT = 0; S.trip.push([r.v, clamp(r.load)]); if (S.trip.length > 200) S.trip.shift() }
  const now = performance.now(), b = R.TOWN ? null : bendAhead(r, bend), close = b && b.d < 20 + r.v * 3.4; if (now - S.hudT > (phone ? 45 : 15)) { // at most 60 a second, 20 on phones
    S.hudT = now; if (!S.up) dash(r, close && show(b.v)); if (S.career && S.hudN % 24 === 0) { const c = courier(); S.today = c.day; S.news = c.unseen } const yd = units === 'mph' ? 1.0936 : 1, du = units === 'mph' ? 'yd' : 'm', lit = r.tilt > .25 || r.wobble > .35 || r.scraping || r.grip > .9
    if (S.hudN++ % 6 === 0 || lit) paint('top', Math.round($('top').clientWidth / $('top').clientHeight * 52) || 394, 52, (g, w, h) => drawTop(g, w, h, { t: S.clock, now: now / 1000, note: S.note && S.note.until > S.clock ? S.note : null, split: S.bestSplit[S.split.length - 1] !== undefined && S.split.length > 1 ? S.split.at(-1) - S.bestSplit[S.split.length - 1] : null, gap: (f.dist - r.dist) * yd, du, alone: S.solo, word: raced() ? 'TO GO' : null, free: S.career ? 'Day ' + S.today : null, job: S.job && { left: S.job.o.secs - (S.clock - S.job.t0), name: (S.job.leg ? S.job.o.to : S.job.o.from).name, d: S.job.d * yd * FAR, home: !!S.job.o.home, me: 1 - clamp(S.job.d / (S.job.long || 1)) }, turn: S.job && S.job.turn ? { ...S.job.turn, d: S.job.turn.d * yd * FAR } : null, rival: HIM.toUpperCase(), left: R.TOWN ? R.NAMES[R.NAME[Math.floor(r.s)]] || dist(r.dist) : dist(Math.max(0, LAP - r.dist)), where: R.TOWN, me: r.dist / LAP, foe: f.dist / LAP, bend: close ? { v: Math.floor(show(b.v) / 5) * 5, kmh: b.v * 3.6, dir: b.dir, over: b.over } : null, lamps: { tilt: r.tilt > .25 ? 2 : 0, wobble: r.wobble > .7 ? 2 : r.wobble > .35 ? 1 : 0, slip: r.scraping || r.grip > .9 ? 2 : 0 } }))
  }
  const late = close && b.over > 1.05 && b.d < Math.max(8, (r.v * r.v - b.v * b.v) / (2 * 4.2) + r.v * .5)
  S.msg -= dt; feel(r, late)
  if (late) S.cam.shake = Math.max(S.cam.shake, clamp(.25 + (b.over - 1) * 1.1, 0, .75)); if (r.tilt > .1) S.cam.shake = Math.max(S.cam.shake, .35 + .4 * r.tilt)      // too fast for the bend, or the wheel pushes back: you feel it, nothing says it
  if (S.clock < 6 && r.v < 1 && !touch() && S.count === null) say('Hold ↑ to go', .3); else if (S.msg < 0) say('')
}

/** shows a new rider the one-finger moves, one after the other. Later rides show only the first one, if nobody touches */
const touch = () => document.documentElement.classList.contains('touch'), TIPS = [['up', 'Touch and slide up to go'], ['side', 'Slide sideways to carve'], ['down', 'Slide down to brake']]
/** the word about the phone on the first ride, one page after the other. The world stands still until it is read (pause) */
const TOLD = [() => `${touch() ? 'Tap here' : 'Press M'} to see your phone.`, () => 'It has the map and your other apps.'], tellAt = () => { const b = $('dash').getBoundingClientRect(), i = $('coach').firstElementChild.style; i.left = b.left + 'px'; i.top = b.top + 'px'; i.width = i.height = b.width + 'px' }
function tell() {
  const n = S.tell || 0, h = $('coach'), last = n === TOLD.length - 1; if (n >= TOLD.length) return pause(false); S.tell = n + 1; if (!n) { S.paused = S.known = true; S.pausedAt = performance.now(); input.k.clear(); input.finger = null; voice.hush(); sound.c?.suspend(); tellAt() }
  h.className = 'on'; h.querySelector('p').textContent = TOLD[n](); const b = $('tnext'); b.textContent = last ? 'OK' : 'Next'; b.focus({ preventScroll: true }); h.querySelectorAll('s').forEach((s, i) => { s.className = i === n ? 'now' : '' })
}
addEventListener('resize', () => { if (S.tell) tellAt() }); $('coach').firstElementChild.onclick = () => { pause(false); phoneUp() }; $('tnext').onclick = () => { if (S.tell === TOLD.length) ridden(); tell() }
function hint(dt, r, inp) {
  if (S.career && S.mode === 'ride' && S.clock > 5 && !S.auto && (S.tip > 2 || !touch()) && !S.up && !S.out && !S.flat && !film?.on && !r.crash && !(S.known ||= saved('taught')?.phone)) return tell()
  const h = $('hint'); if (S.tip === undefined) S.tip = saved('tips') ? 9 : 0; const live = S.tip < 3 && touch() && S.mode === 'ride' && S.intro > .8 && !S.auto && !r.crash; if (S.tip > 2 && touch() && S.mode === 'ride' && (S.solo ? !S.go && S.t > 3.4 : S.go && r.v < .5 && S.clock > .6 && S.clock < 9) && !input.finger) { if (!h.className) { h.className = 'on up'; h.lastElementChild.textContent = TIPS[0][1] } return } if (!live) { if (h.className) h.className = ''; return }
  const did = [r.v > 4, Math.abs(inp.steer) > .35, inp.brake > .2][S.tip]; S.tipT = (S.tipT || 0) + (did ? dt : 0); const tilt = S.tip === 1 && input.tilt !== null
  if (S.tipT > (S.tip === 1 ? .7 : .25) || (S.tip === 2 && r.v < 6)) { S.tip++; S.tipT = 0; S.tipOff = .5; if (S.tip === 3) keep({ tips: 1 }) }
  S.tipOff = Math.max(0, (S.tipOff || 0) - dt); const t = TIPS[S.tip]; if (!t) return; const c = S.tipOff > 0 || (input.finger && S.tip === 0) ? '' : 'on ' + t[0] + (input.finger ? ' held' : ''); if (h.className !== c) { h.className = c; if (c) h.lastElementChild.textContent = tilt && S.tip === 1 ? 'Tilt the phone to carve' : t[1] }
}

// ------------------------------------------------------------------ camera
const tmp = V(), tmp2 = V()
const low = () => innerHeight < 480 && innerWidth > innerHeight
/** keeps the lens out of cars and out of Gio: it slides aside before they arrive, and stays on the side it chose */
const gio = { hw: .28, hl: .40, dir: 1 }
function room(c, x, z, me, dt) {
  let ox = 0, oz = 0; const f = foe.ride; gio.x = f.x; gio.z = f.z; gio.h = f.heading; gio.v = f.v; if (f.crash || S.solo) gio.x = 1e6
  for (const q of S.empty ? [] : [...traffic.cars, gio]) {
    if (Math.abs(q.x - x) + Math.abs(q.z - z) > 40) { q.sg = 0; continue }
    const s = Math.sin(q.h), k = Math.cos(q.h), lx = (x - q.x) * k + (z - q.z) * s, lz = -(x - q.x) * s + (z - q.z) * k, rx = (me.x - q.x) * k + (me.z - q.z) * s, u = smooth(q.hl + 1 + Math.abs(me.v - q.v * q.dir) * .4, q.hl + .3, Math.abs(lz))
    if (u <= 0) { q.sg = 0; continue } q.sg ||= Math.sign(Math.abs(rx) > .4 ? rx : lx) || 1; const gap = q.hw + .38 - lx * q.sg; if (gap > 0) { ox += k * q.sg * gap * u; oz += s * q.sg * gap * u }
  }
  c.ox = damp(c.ox || 0, ox, 11, dt); c.oz = damp(c.oz || 0, oz, 11, dt)
  // a trunk or the corner of a house between the lens and the rider: the lens steps aside until it looks past it, and only comes closer where there is something on both sides
  x += c.ox; z += c.oz; const dx = x - me.x, dz = z - me.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l; let best = 0, pull = 1, least = 1e9; if (me.v < 7 && !S.den) { const Q = flora.near(x, z, me.y).filter(q => { if (q.gone) return false; const t = (q.x - me.x) * ux + (q.z - me.z) * uz; return t > .25 && t < l + q.r + 1.4 && Math.abs((q.x - me.x) * uz - (q.z - me.z) * ux) < q.r + 3.4 })
    if (Q.length) for (const p of [1, .78, .6]) for (const a of [0, -.4, .4, -.8, .8, -1.2, 1.2, -1.6, 1.6, -2, 2]) { const X = me.x + dx * p + uz * a, Z = me.z + dz * p - ux * a, D = Math.hypot(me.x - X, me.z - Z), vx = (me.x - X) / D, vz = (me.z - Z) / D, ax = me.x + Math.sin(me.heading) * 6 - X, az = me.z - Math.cos(me.heading) * 6 - Z, A = Math.hypot(ax, az), off = Math.abs(ax * vz - az * vx) / A /* how far he stands from the middle of the picture */; let cost = 5 * Math.max(0, off - .40) + Math.abs(a) * .10 + (1 - p) * 1.1 + .10 * Math.min(1, Math.abs(a - (c.way || 0)))
      for (const q of Q) { const u = (q.x - X) * vx + (q.z - Z) * vz, e = Math.abs((q.x - X) * vz - (q.z - Z) * vx); if (Math.hypot(u, e) < q.r + .30) { cost += 20; continue } if (u < .05) continue; const near = (e - q.r) / u; if (u < D) cost += 6 * smooth(.42 / D + .16, -.45 / D, near); cost += 3.2 * Math.max(0, Math.min(.85, (e + q.r) / u) - Math.max(0, near)) * smooth(3, .8, u) /* how much of the picture it takes */ }
      if (cost < least) { least = cost; best = a; pull = p } } }
  c.way = best; if (c.hard) { c.aside = best; c.pull = pull } /* a cut: nothing has to glide */ c.aside = damp(c.aside || 0, best, 5, dt); c.pull = damp(c.pull ?? 1, pull, 5, dt)
  return { x: me.x + dx * c.pull + dz / l * c.aside, z: me.z + dz * c.pull - dx / l * c.aside }
}
/** after a fall the lens stays on that side of a house where he (or his wheel) is, 40 cm off its wall: it neither goes in nor films through it */
function indoors(c, at, who, dt) {
  const near = walls(who.x, who.z, c.dd + 3); let N = null; const out = (px, pz, room, inside) => { let ox = 0, oz = 0
    for (const { x, z, box: { hw, hd, c: k, s: n } } of near) {
      const to = (px, pz) => [(px - x) * k - (pz - z) * n, (px - x) * n + (pz - z) * k], a = to(who.x, who.z), b = to(px + ox, pz + oz), h = [hw, hd]; let t0 = inside ? 1 : 0, t1 = 1
      for (const i of [0, 1]) { const d = b[i] - a[i] || 1e-6, u = (-h[i] - room - a[i]) / d, v = (h[i] + room - a[i]) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)) } if (t0 > t1) continue      // the view does not touch this house
      const i = Math.abs(a[0]) - hw > Math.abs(a[1]) - hd ? 0 : 1, sg = Math.sign(a[i]) || 1, need = h[i] + room + .1 - b[i] * sg; if (need <= 0) continue; const da = i ? 0 : need * sg, de = i ? need * sg : 0; ox += da * k + de * n; oz += -da * n + de * k; N = i ? [sg * n, sg * k] : [sg * k, -sg * n]
    } return [ox, oz] }
  if (!near.length && !c.ix && !c.iz) return at; const [x, z] = out(at.x, at.z, .3); c.ix = damp(c.ix || 0, x, 12, dt); c.iz = damp(c.iz || 0, z, 12, dt); const q = { x: at.x + c.ix, z: at.z + c.iz }, [u, v] = out(q.x, q.z, .1, true); c.ix += u; c.iz += v; q.x += u; q.z += v
  if (N) { const ex = q.x - who.x, ez = q.z - who.z, dn = ex * N[0] + ez * N[1], side = ex * ex + ez * ez - dn * dn, more = Math.sqrt(Math.max(0, 1.7 ** 2 - side)) - dn; if (more > 0) { q.x += N[0] * more; q.z += N[1] * more } c.a += wrapAngle(Math.atan2(N[0], N[1]) - c.a) * (1 - Math.exp(-dt * 5)) }      // never squeezed against him: it swings round to the free side
  return q
}
function look(dt) {
  see(dt); const g = S.glide; if (g) { g.t += dt; const e = ease(g.t / g.T); if (g.t >= g.T) S.glide = null; else { camera.position.lerpVectors(g.p, camera.position, e); camera.quaternion.slerpQuaternions(g.q, camera.quaternion, e); camera.fov = lerp(g.fov, camera.fov, e); camera.near = .03; camera.updateProjectionMatrix() } } camera.updateMatrixWorld(); pocket()
}
function see(dt) {
  const c = S.cam, r = me.ride; c.shake = Math.max(0, c.shake - dt * 1.8)
  if (S.den && !/shop|ring/.test(S.den.at)) return home.look(camera, S.den.at, S.den.t)
  let near = .12; if (film?.on) { if (film.look(camera)) post?.cut(); return }
  if (S.mode === 'menu' || S.intro < 1) { // a little in front of the rider's eyes, the phone fits the window
    const t = performance.now() * .001, flat = low(), d = flat ? .150 : Math.max(.268, .0830 / (.689 * innerWidth / innerHeight)), q = Yq.setFromAxisAngle(UPV, -r.heading), lx = c.lx = damp(c.lx || 0, look2.x, 3, dt), ly = c.ly = damp(c.ly || 0, look2.y, 3, dt)
    c.p.set(PH.x + lx * .050 + Math.sin(t * .5) * .003, PH.y + Math.sin(TILT) * d - ly * .03 + Math.sin(t * .7) * .002, PH.z + Math.cos(TILT) * d).applyQuaternion(q); c.q ||= V(); c.q.copy(PH); if (flat) { const s = c.slide = damp(c.slide ?? .034, app.screen === 'home' ? .034 : app.screen === 'help' ? 0 : -.026, 6, dt), k = S.mode === 'menu' ? 1 : 0; wv.set(0, -s * Math.cos(TILT) * k, s * Math.sin(TILT) * k); c.q.add(wv); c.p.add(wv.applyQuaternion(q)) } c.q.applyQuaternion(q); for (const v of [c.p, c.q]) { v.x += r.x; v.y += r.y + (S.den ? LOFT : 0); v.z += r.z }
    if (S.mode === 'menu') { camera.near = .03; camera.position.copy(c.p); camera.up.set(0, 1, 0); camera.lookAt(c.q); camera.fov = 38; camera.updateProjectionMatrix(); c.mode = 'menu'; return }
  }
  if (me.doll && S.replay !== null) { // looking at the fall again: from above with the way he went up the picture
    const B = me.doll.b[1].p, h = r.heading, sx = Math.sin(h), sz = -Math.cos(h), P = smooth(1.15, .65, camera.aspect), d = lerp(6.2, 8.4, P), q = $('end').hidden ? 0 : 1
    c.mode = 'again'; c.t.copy(B); c.fov = 46 /* he stays in the middle of what the card leaves free */; c.roll = c.shake = 0
    const H9 = Math.tan(c.fov * Math.PI / 360) * d * q, t9 = H9 * (low() ? .12 : .26), w9 = low() ? H9 * camera.aspect * -.18 : 0; tmp.copy(c.t)
    near = d - 3 /* the crowns of the trees stay out of the way */; tmp.x -= sx * t9 + sz * w9; tmp.z -= sz * t9 - sx * w9; camera.position.set(tmp.x - sx * .1, c.t.y + d, tmp.z - sz * .1)
  } else if (me.doll) {
    // a camera operator on foot: whips round to the body, runs along with it close to the ground, tilts up when it flies
    const B = me.doll.b[1], p = B.p, W = me.doll.wheel, P = smooth(1.15, .65, camera.aspect), step = dt * S.slow
    if (c.mode !== 'doll') { c.mode = 'doll'; c.t.copy(p); c.aim = V().copy(p); c.from = camera.quaternion.clone(); c.whip = c.ox = c.oz = c.ix = c.iz = 0; c.a = S.looked ? Math.atan2(-Math.sin(c.yaw), Math.cos(c.yaw)) + .5 : Math.atan2(camera.position.x - p.x, camera.position.z - p.z); c.dd = Math.max(1.5, Math.hypot(camera.position.x - p.x, camera.position.z - p.z)); c.cy = camera.position.y; c.card = c.cardX = 0; c.both = .4 }
    const e = smooth(.3, 1.5, S.t), gap = Math.hypot(W.p.x - p.x, W.p.z - p.z); if (!c.chose && S.rt > .8) { c.chose = true; const short = me.ride.crash.v < WHEELCAM.slow || S.why === 'car' || S.why === 'post', show = b => b.v.length() + b.w.length() * .22 + Math.max(0, b.p.y - R.height(b.p.x, b.p.z) - .4) * 2.5
      c.wheel = +(Q.has('wheelcam') || (WHEEL_CAMERA && short && S.glassT === undefined && !c.last && Math.random() < WHEELCAM.chance * Math.min(2, 1.7 * show(W) / (show(B) + .5)))); c.last = c.wheel }   // never twice in a row
    if (!c.big && S.rt > 1.3 && S.rt < 5 && me.ride.crash.v > WHEELFILM.from && W.v.length() > 4 && (B.v.length() < W.v.length() * .55 || B.v.distanceTo(W.v) > 7) && !(S.glassT < 1)) { c.big = true   // he lies here (or on the car), the wheel goes its own way
      if (Q.has('wheelcam') || (WHEEL_CAMERA && !c.lastBig && Math.random() < WHEELFILM.often)) { c.wheel = c.last = c.lastBig = 1; { const o = me.ride.crash.c || p, vl = Math.max(1, Math.hypot(W.v.x, W.v.z)), ol = Math.max(.5, Math.hypot(W.p.x - o.x, W.p.z - o.z)); c.a = Math.atan2(W.v.x / vl + (W.p.x - o.x) / ol * .8, W.v.z / vl + (W.p.z - o.z) / ol * .8); if (indoor(W.p.x + Math.sin(c.a) * 4, W.p.z + Math.cos(c.a) * 4)) c.a += 2.5 /* a house ahead: from behind */; c.t.copy(W.p); c.aim.copy(W.p); c.both = 1; c.dd = 2.9; c.gs = 0; c.whip = 1; for (const q of traffic.cars) q.sg = 0; c.cy = W.p.y + .3; c.ox = c.oz = c.ix = c.iz = 0; post?.cut() }   // a real cut: ahead of the wheel, with the car behind it
        if (CRASH_SLOWMO) { S.wheelT = S.rt; if (S.film !== 2) S.film = 1 } } else c.lastBig = 0 }
    if (c.wheel && (S.t > 3 || S.rt - S.wheelT > WHEELFILM.hold + .8) && W.v.length() < .5) c.wheel = 0
    c.both = damp(c.both, c.wheel || .4 * smooth(6, 3, gap), c.wheel ? 6 : 4, dt); tmp.copy(p).lerp(W.p, c.both); wv.copy(B.v).lerp(W.v, c.both)
    c.t.addScaledVector(wv, step * .94); c.aim.addScaledVector(wv, step * .97); for (const k of ['x', 'y', 'z']) { c.t[k] = damp(c.t[k], tmp[k], 7, dt); c.aim[k] = damp(c.aim[k], tmp[k], 12, dt) }   // most of its speed, so it stays in the picture; the rest is a hurried operator
    const G = S.glassT !== undefined && S.glassT < 2.4 && !S.wheelT ? S.glassCar : null, front = G && Math.atan2(Math.sin(G.h), -Math.cos(G.h)); if (G) { c.gs ||= Math.sign(wrapAngle(c.a - front)) || 1; c.a += wrapAngle(front + c.gs * .95 - c.a) * (1 - Math.exp(-dt * 3.2)); c.dd = damp(c.dd, lerp(2.7, 3.7, P) + (G.hh > 1.7 ? .5 : 0), 3.5, dt); c.both = damp(c.both, 0, 8, dt) }
    else { c.gs = 0; c.a += dt * lerp(.55, .14, e) * (S.side || 1); c.dd = damp(c.dd, c.wheel ? lerp(2.3, 3.1, P) : lerp(3.1, 4.4, P) + gap * c.both * (1 - c.both), 2.4, dt) } c.whip = Math.min(1, c.whip + dt / .26)
    const at = indoors(c, room(c, c.t.x + Math.sin(c.a) * c.dd, c.t.z + Math.cos(c.a) * c.dd, S.wheelT ? { x: W.p.x, z: W.p.z, v: W.v.length() } : r, dt), c.both > .7 ? W.p : p, dt), g = R.height(at.x, at.z); let y = Math.max(g + lerp(.55, 1.0, e), p.y - 1.9 * c.dd, G ? p.y + .45 : -1e9); for (const u of [.4, .7]) { const x = c.t.x + (at.x - c.t.x) * u, z = c.t.z + (at.z - c.t.z) * u; y = Math.max(y, c.t.y + (R.height(x, z) + .30 - c.t.y) / u) }
    c.cy = Math.max(damp(c.cy, y, 7, dt), g + .30); camera.position.set(at.x, c.cy, at.z); c.fov = damp(c.fov, G ? lerp(42, 56, P) : lerp(lerp(52, 64, P), lerp(40, 54, P), e), 2.5, dt); c.roll = damp(c.roll, .09 * (S.side || 1) * (1 - e), 4, dt)
    c.card = damp(c.card, $('end').hidden || low() ? 0 : 1, 3, dt); tmp.copy(c.aim); const fall9 = $('end').classList.contains('fall'); tmp.y -= c.card * (fall9 ? .26 : .44) * c.dd * Math.tan(c.fov * Math.PI / 360); c.cardX = damp(c.cardX || 0, !$('end').hidden && low() ? 1 : 0, 3, dt); { const w = c.cardX * (fall9 ? -.18 : .44) * c.dd * Math.tan(c.fov * Math.PI / 360) * camera.aspect; tmp.x += Math.cos(c.a) * w; tmp.z -= Math.sin(c.a) * w }
  } else { // the lens of a skate film: low, close, the rider on one side of the picture. It swings over with every carve and always starts and stops softly
    const hard = c.mode !== 'ride' || c.hard, P = smooth(1.15, .65, camera.aspect), k = smooth(0, 14, r.v), q = clamp(r.v / 32), lim = smooth(.8, 1, r.load), wob = r.wobble; c.mode = 'ride'; c.hard = false
    const f = R.frame(r.s), e = R.frame(r.s + 10 + r.v * 1.4), dir = Math.cos(r.heading - Math.atan2(f.tx, -f.tz)), rise = (R.frame(r.s + 6).y - f.y) * dir
    const to = dir < .5 ? 0 : clamp(wrapAngle(Math.atan2(e.x - e.tz * r.lat - r.x, r.z - e.z - e.tx * r.lat) - r.heading), -.5, .5) // where the road goes next
    if (hard) c.lean = r.lean; const ask = clamp(r.steer * .9 + to * 1.5, -1, 1); if (hard) c.sd = to < 0 ? -1 : 1; else if (Math.abs(r.lat) > R.HALF + .3 && dir > .5) c.sd = -Math.sign(r.lat); else if (Math.abs(ask) > .22) c.sd = Math.sign(ask)      // on the inside of the turn, so the road stays open; beside the road always on the road's side
    const kick = r.lean - c.lean, L = { yaw: r.heading + r.yawRate * .24, side: c.sd * lerp(.62, .36, P) + ask * lerp(.32, .08, P) + clamp((r.out || 0) / .2, -1, 1) * lerp(.08, .30, P), turn: to * .45 + r.steer * .10, roll: clamp(r.roll * -.34, -.22, .22), back: Math.max(1.45, lerp(2.10 - .34 * k - .12 * q, 1.96 - .24 * k - .10 * q, P) + .42 * Math.max(0, kick) + .22 * Math.min(0, kick) - .15 * lim) + (S.career && S.pack ? .50 : 0), lens: lerp(56 + 12 * k + 10 * q, 72 + 8 * k + 5 * q, P) + 5 * kick - 4 * wob }
    if (hard) { post?.cut(); for (const n in L) { c[n] = L[n]; c[n + 'V'] = 0 } c.yaw = r.heading; c.y = r.y; c.g = f.grade * dir }
    L.yaw = c.yaw + wrapAngle(L.yaw - c.yaw); glide(c, 'yaw', L.yaw, 9, dt); glide(c, 'side', L.side, 4.2, dt); glide(c, 'turn', L.turn, 4.5, dt); glide(c, 'roll', L.roll, 7, dt); glide(c, 'back', L.back, 4.5, dt); glide(c, 'lens', L.lens, 5, dt)
    c.y = damp(c.y, r.y, r.airborne ? 5 : 14, dt); c.g = damp(c.g, f.grade * dir, 4, dt); c.lean = damp(c.lean, r.lean, 1.6, dt)
    const up = S.count !== null && S.mode === 'ride' && !S.auto ? 1 : 0; if (hard) { c.hi = up; c.hiV = 0 } glide(c, 'hi', up, 3.4, dt); if (c.self && S.mode === 'ride' && !S.paused) { const pick = c.pick ||= new AutoLens(); if (hard) pick.reset(); c.at = pick.step(r, dt, S.empty ? [] : traffic.cars, flora.near(r.x, r.z, r.y), S.solo ? null : foe.ride, S.up || S.count !== null || S.intro < 1) } const h9 = c.self && S.mode === 'ride' && c.pick ? c.pick.high : c.at, i9 = Math.min(Math.floor(h9), HEIGHTS.length - 2), H9 = Object.fromEntries(['up', 'back', 'aim'].map(k => [k, lerp(HEIGHTS[i9][k], HEIGHTS[i9 + 1][k], h9 - i9)])), slow9 = c.self ? H9.up > c.up9 ? 2.6 : 1.5 : 3.2 /* by itself it comes down without being noticed */; if (hard) { c.up9 = H9.up; c.bk9 = H9.back; c.am9 = H9.aim; c.up9V = c.bk9V = c.am9V = 0 } glide(c, 'up9', H9.up, slow9, dt); glide(c, 'bk9', H9.back, slow9, dt); glide(c, 'am9', H9.aim, slow9, dt); const hi = clamp(c.hi), own = 1 - hi /* the count looks down on the road from its own height */, d = c.back + 1.0 * hi + c.bk9 * own, h = lerp(1.02 - .40 * k, 1.10 - .42 * k, P) + 2.15 * hi + c.up9 * own, sx = Math.sin(c.yaw), sz = -Math.cos(c.yaw), at = room(c, r.x - sx * d - sz * c.side, r.z - sz * d + sx * c.side, r, hard ? 9 : dt), px = at.x, pz = at.z, a = c.yaw + c.turn
    let gy = R.height(px, pz) + .34; for (const [u, w] of [[.5, 0], [-.5, 0], [0, .6]]) gy = Math.max(gy, R.height(px - sz * u + sx * w, pz + sx * u + sz * w) + .16)   // clear of a bank beside the lens too
    c.lift = hard ? 0 : damp(c.lift || 0, Math.max(0, gy - (c.y + h - c.g * d)), 14, dt); camera.position.set(px, Math.max(c.y + h - c.g * d + c.lift, R.height(px, pz) + .30), pz); tmp.set(r.x + Math.sin(a) * 6, c.y + rise + lerp(.84 - .16 * k, .90 - .20 * k, P) - .15 * Math.max(0, -r.lean) - .55 * hi + c.am9 * own, r.z - Math.cos(a) * 6); c.fov = c.lens
    c.shake = Math.max(c.shake, .55 * wob, .40 * lim, r.surf !== 'road' ? clamp(r.v / 14) * (r.surf === 'sand' ? .35 : .55) : 0, r.scraping ? .4 : 0); c.hum = r.airborne ? 0 : .25 * smooth(2, 9, r.v) + .75 * smooth(9, 30, r.v); c.wob = Math.sin(r.wobPhase) * wob * wob * .02
  }
  const out = me.doll || S.mode === 'menu' || S.intro < 1 ? 0 : S.out; me.mesh.group.visible = !out; c.fovUp = out ? upFov() : 0; if (out) near = .03; if (!!out !== !!c.eyes) { c.eyes = !!out; post?.cut() }
  let fov = c.fovUp || c.fov
  if (S.intro < 1 && !me.doll) { // swing out over the right shoulder
    const e = smooth(0, 1, S.intro), u = 1 - e, a = c.p, z = camera.position, sx = Math.sin(r.heading), cx = Math.cos(r.heading), m = wv.set(a.x + cx * 1.5 + sx * .1, a.y + .46, a.z + sx * 1.5 - cx * .1)
    for (const k of ['x', 'y', 'z']) z[k] = u * u * a[k] + 2 * u * e * m[k] + e * e * z[k]; tmp2.copy(tmp); tmp.lerpVectors(c.q, tmp2, smooth(.15, 1, S.intro)); fov = lerp(38, c.fov, e); near = lerp(.03, .12, e)
  }
  if (me.doll || S.intro < 1) c.hum = 0; if (CALM) c.shake = c.roll = c.hum = 0
  const t = performance.now() * .001, m = c.hum || 0, s = c.shake ** 1.5, j = (f, k) => noise(t * f, k * 7.3 + .5) * 2 - 1, sway = CALM ? 0 : .35 + .65 * m   // j: smooth noise, -1..1; a value of f swings about f / 2 times a second
  camera.position.y += j(23, 1) * (m * .020 + s * .022); wv.set(camera.position.x - tmp.x, 0, camera.position.z - tmp.z).normalize(); { const o = j(19, 2) * (m * .012 + s * .018) + (me.doll ? 0 : (c.wob || 0) * .8); camera.position.x -= wv.z * o; camera.position.z += wv.x * o }
  camera.up.set(0, 1, 0); camera.lookAt(tmp); camera.rotateZ(c.roll); if (me.doll && c.whip < 1) camera.quaternion.slerp(c.from, 1 - smooth(0, 1, c.whip))   // no jump at the hit: a quick whip pan
  if (out) lookDown(c, r)
  camera.rotateX(j(21, 3) * (m * .0022 + s * .016) + j(2.3, 4) * .0030 * sway); camera.rotateY(j(17, 5) * (m * .0015 + s * .012) + j(1.7, 6) * .0038 * sway); camera.rotateZ((me.doll ? 0 : c.wob || 0) + j(15, 7) * (m * .0030 + s * .018) + j(1.6, 8) * .0035 * sway)
  if (me.doll) tilt9(c, dt / S.slow)
  if (Math.abs(camera.fov - fov) > .01 || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix() }
}

const mv = []
/** share of sun on the road ahead, from hills and a city's houses, measured once every 6 m */
const expo = (() => { let t = null; const n = Math.floor(R.LENGTH / 6), hit = (x, y, z) => { for (let d = 2.5; d < 420; d *= 1.32) if (R.height(x + SUN.x * d, z + SUN.z * d) > y + SUN.y * d || (R.CITY && SUN.y * d < 17 && taken(x + SUN.x * d, z + SUN.z * d))) return 0; return 1 }
  return s => { if (R.TOWN) return 1; if (!t) { t = new Float32Array(n); for (let i = 0; i < n; i++) { const f = { ...R.frame(i * 6) }; for (const l of [-3, 3]) t[i] += hit(f.x - f.tz * l, f.y + .3, f.z + f.tx * l) / 2 } }
    let a = 0, w = 0; for (let k = 0; k < 9; k++) { const q = 1 - k / 12; a += t[(((Math.floor(s / 6) + k) % n) + n) % n] * q; w += q } return a / w } })()
/** the light of the hour. At home it is always the same afternoon */
const today = () => Q.has('day') ? +Q.get('day') : courier().date ?? -4, PALE = new THREE.Color(0xc3cdf0), WARM = new THREE.Color(0xff9a50), CLEAR = new THREE.Color(0xfff0dc); const tint1 = new THREE.Color(); let dressed
function daylight(dt) {
  if (S.date !== dressed) flora.dress(dressed = S.date); const at = S.den ? { el: null } : sunAt(S.date, S.hour ??= courier().hour ?? MORNING), el = at.el; setSun(el, at.az); if (el === null) sun.sun.color.copy(PALE); else sun.sun.color.copy(PALE).lerp(tint1.copy(WARM).lerp(CLEAR, smooth(3, 22, el)), smooth(-1.5, 2, el))
  const q = renderer.domElement, n = sky.light(el, camera, dt, q.width, q.height), k = 1 - .74 * n; S.night = n; if (S.den) { if (S.dusk === 1) return; S.dusk = 1; for (const a of lit) if (!heldMats.has(a)) a.envMapIntensity = 1; return }
  S.sunny = smooth(-2, 8, el); sun.sun.intensity = S.day * (1 - .82 * n) + 7.4 * smooth(-1, 12, el); if (Math.abs(k - (S.dusk ?? 1)) < .004) return; S.dusk = k; for (const a of lit) a.envMapIntensity = k
}
/** the dark under what moves in the town: cars and their tyres, the wheel, a foot, a body */
/** the long soft shadow that a street lamp throws from somebody standing near it. tall: how high they are */
const lampShade = (q, x, y, z, s, tall, half) => {
  if (!R.TOWN || LIT.value < .05 || s === undefined) return; const o = R.ROADS[R.ROAD[clamp(Math.round(s), 0, R.N - 1)]]; if (!o) return; const on9 = R.WIDE[clamp(Math.round(s), 0, R.N - 1)], flat9 = smooth(on9 + .9, on9 + .1, Math.abs(R.project(x, z, s).lat)) /* in the bank beside the street the flat shadow cut through the snow as a grey splinter */; if (flat9 < .05) return
  const k0 = Math.round((s - o.a - 17) / 34); for (let k = k0 - 1; k <= k0 + 1; k++) { const i = o.a + 17 + k * 34; if (i < o.a || i > o.b) continue; const l = R.lampAt(i, i - o.a); if (!l) continue; const e = l - Math.sign(l) * 1.6, dx = x - (R.X[i] - R.TZ[i] * e), dz = z - (R.Z[i] + R.TX[i] * e), d = Math.hypot(dx, dz) || 1, w = smooth(17, 5, d) * LIT.value * flat9; if (w < .03) continue; const L = Math.min(4.5, d * tall / (7.3 - tall)) / 2, a = Math.atan2(dx, -dz); if (L > .15) q.put(x + dx / d * L, y, z + dz / d * L, a, half * .5, L * .82, half * 1.1 + L * .12, .52 * w) } }
function grounded(r) {
  if (S.den) return; const d = me.doll, w = d ? d.wheel.p : r, q = flora.contacts; q.hint = undefined; q.k = R.TOWN ? 1 : .68; for (const c of traffic.cars) if (c.o.visible && Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < 90) { q.put(c.x, c.y, c.z, c.h, c.hw - .16, c.hl - .25, .42, .86); for (const a of [-1, 1]) for (const b of [-.58, .58]) q.put(c.x + Math.cos(c.h) * a * (c.hw - .14) + Math.sin(c.h) * b * c.hl, c.y, c.z + Math.sin(c.h) * a * (c.hw - .14) - Math.cos(c.h) * b * c.hl, c.h, .08, .12, .16, .7) }
  if (R.TOWN && LIT.value > .05 && HEADLIGHTS) { for (const c of traffic.cars) if (c.o.visible && Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < 165) { const s = Math.sin(c.h), k = Math.cos(c.h); q.beam(c.x + s * c.hl, c.y, c.z - k * c.hl, c.h, c.hw - .28, c.look.beam > .3 ? 34 : 22, 7 * LIT.value * HEADLIGHTS * (1 + c.look.beam), flora.lampAt, null, camera.position) }
    if (!d && !r.airborne) q.beam(r.x + Math.sin(r.heading) * .25, r.y, r.z - Math.cos(r.heading) * .25, r.heading, .02, 15, 4 * LIT.value * HEADLIGHTS, flora.lampAt, flora.banked, camera.position) }
    const up = r.airborne ? .3 : 1; q.put(w.x, d ? R.height(w.x, w.z) : r.y, w.z, r.heading, .045, .12, .17, d ? .6 : .95 * up); if (d) for (const b of d.b.slice(0, 2)) q.put(b.p.x, R.height(b.p.x, b.p.z), b.p.z, 0, .12, .12, .30, .62 * (1 - smooth(.25, 1.1, b.p.y - R.height(b.p.x, b.p.z)))); else { q.put(r.x, r.y, r.z, r.heading, .16, .22, .55, .66 * up); const a = r.heading + r.footA; if (r.foot > .02) q.put(r.x + Math.cos(a) * r.side * .36, r.y, r.z + Math.sin(a) * r.side * .36, a + r.side * .24, .05, .13, .17, r.foot * (1 - r.lift) * .85); if (!r.airborne) lampShade(q, r.x, r.y, r.z, r.s, 1.95, .26) }
  if (!R.TOWN && !S.solo && foe.w.root.visible) { const f = foe.ride, o = foe.doll, w9 = foe.w.root.position; q.hint = undefined; if (Math.hypot(w9.x - camera.position.x, w9.z - camera.position.z) < 40) { q.put(w9.x, o ? R.height(w9.x, w9.z) : f.y, w9.z, f.heading, .045, .12, .17, o ? .5 : f.airborne ? .3 : .95); if (!o) q.put(w9.x, f.y, w9.z, f.heading, .16, .22, .55, f.airborne ? .2 : .66) } }
}
/** snow on wheel and legs: it piles up off the road, a snowy street gives a little, and dry tarmac takes it off again */
function frosty(dt, r) { const lies = R.PLACE.snow ? 1 : R.TOWN ? SNOW.value : 0, deep = lies > .3 && snowAt(r), to = deep ? 1 : lies * .55, now = S.frost ??= lies * .4; if (S.mode === 'ride') S.frost += clamp(to - now, -.0022 * r.v * dt, (deep ? .035 : .002) * r.v * dt); me.w.on.frost.value = me.mesh.frost.value = S.frost; foe.w.on.frost.value = foe.mesh.frost.value = lies * .5 }
/** where the rival is to be seen: on his wheel, or where he lies */
const rival9 = f => { if (!foe.doll && S.replay === null) return f; const p = foe.w.root.position, q = foe.poser.pose.p[0]; return { x: q.x, y: p.y, z: q.z, v: 0, heading: f.heading, low: !!foe.doll } }
function draw(dt) {
  if (S.bakes && (!stock || !stock.open)) { S.bakes--; sun.rebake() }
  grounded(me.ride)
  if (R.TOWN) daylight(dt); const r = me.ride, f = rival9(foe.ride), p = me.doll ? me.doll.b[0].p : r; const A = me.doll ? 10 : R.TOWN ? Math.min(24, sun.HH * .62 / Math.max(.01, Math.abs(Math.sin(r.heading) * sun.up.x - Math.cos(r.heading) * sun.up.z))) /* a high sun ahead: the sharp map is short that way, and the rider himself stood outside it without a shadow */ : 24; sun.follow(tmp2.set(p.x + Math.sin(r.heading) * A, p.y + (S.den ? LOFT : 0), p.z - Math.cos(r.heading) * A)); if (flora.stale?.()) sun.F.shadow.needsUpdate = true; const bake = sun.F.shadow.needsUpdate; choose(camera, TIER.reach, bake); flora.cull(camera.position, bake ? 1e6 : TIER.reach, r.heading, r); flora.see(camera, sun, bake)   // the big shadow map is drawn once and needs every tree
  sky.dome.position.copy(camera.position)
  { const w = Math.tan(camera.fov * Math.PI / 360) / .7; const near9 = tier === 'low' ? [1.65, 20] /* on a phone two and a half millimetres are about a pixel from there on. The camera that picks its own height rides at 1.9 to 2.2: with a limit of 2.2 every picture drew him whole, 34,000 triangles more */ : [9, 32]; me.mesh.level(camera.position, w, ...near9); const g = foe.mesh; if (g.group.visible) { g.level(camera.position, w, ...near9); const e = camera.matrixWorld.elements, on = (camera.position.x - f.x) * e[8] + (camera.position.z - f.z) * e[10] > -3; if (on !== S.rival) { S.rival = on; for (const o of [g.group, foe.w.root]) o.traverse(m => m.isMesh && m.name !== 'outline' && m.layers[on ? 'enable' : 'disable'](0)) } } }      // no more triangles than can be seen; a rival behind the lens is only a shadow
  const vel = (q, h, r = .72) => ({ x: q.x, y: q.y, z: q.z, r, h, vx: Math.sin(q.heading) * q.v, vy: q.vy || 0, vz: -Math.cos(q.heading) * q.v }); mv.length = 0
  if (me.doll) { const b = me.doll.b[0]; mv.push({ x: b.p.x, y: Math.max(b.p.y - .9, R.height(b.p.x, b.p.z)), z: b.p.z, r: 1.15, h: 1.2, vx: b.v.x, vy: b.v.y, vz: b.v.z }); const w = me.doll.wheel; mv.push({ x: w.p.x, y: Math.max(w.p.y - .3, R.height(w.p.x, w.p.z)), z: w.p.z, r: .42, h: .3, vx: w.v.x, vy: w.v.y, vz: w.v.z }) } else mv.push(vel(r, 1.6, .98)); mv.push(vel(f, 1.7)); for (const c of [...traffic.cars].sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z)).slice(0, 3)) mv.push({ x: c.x, y: c.y, z: c.z, r: 2.5, h: .5, vx: c.vx, vy: 0, vz: c.vz }); if ((S.replay !== null && !studio?.on) || STAGE.still) for (const m of mv) m.vx = m.vy = m.vz = 0; fx.who.value.set(0, -1e4, 0); if (studio?.on && !(me.doll && S.replay > 0)) fx.who.value.set(r.x, r.y + .35, r.z) /* and his tyre is not hidden in its own dust */; else if (me.doll) fx.who.value.copy(me.doll.b[0].p); if (S.slow !== 1) for (const m of mv) { m.vx *= S.slow; m.vy *= S.slow; m.vz *= S.slow }
  { const d = S.den, at = d?.at; if (at === 'charge') S.veil = 0; else if (!d && S.veil < 1) S.veil += dt; const v = (S.dark ? 1 - smooth(0, .7, S.dark.t) : film?.on ? film.light : 1) * (at === 'look' ? smooth(.15, 1.5, d.t) : d?.dim ? smooth(.05, .8, d.t) : at === 'charge' ? smooth(.08, .65, d.t) : !d && S.veil < 1 ? smooth(.1, .95, S.veil) : 1) * (d?.out ? 1 - smooth(0, .5, d.t - d.out) : 1); post.fade.value = v; $('won').style.opacity = v < 1 ? v : '' }   // through black: before the night on the charger, and before the street
  if (S.den?.at === 'box' && post.bloom) post.bloom.strength.value = .05 + .11 * home.lens.glow
  if (S.den) post.tint.value.copy(home.lens.tint); else post.tint.value.set(1, 1, 1)
  post.dof.value = studio?.on ? STAGE.soft : S.den ? home.lens.dof : S.mode === 'menu' ? 1 : 1 - smooth(0, .35, S.intro)   // soft hills behind the phone; a ride is sharp, or the softness undoes the blur of speed
  { const d = me.doll, w = d ? d.wheel.p : r; traffic.cars.slice(0, 7).forEach((c, i) => { const on = c.o.visible ? 1 : 0; shades.set(i, c.x, c.z, c.h, c.hw - .04, c.hl - .12, c.hh * .9 * on, .92 * on) }); shades.set(7, w.x, w.z, r.heading, .04, .13, 0, d ? .35 : r.airborne ? .2 : .6); shades.set(8, f.x, f.z, f.heading, .2, .2, f.low ? .3 : 1.7, foe.mesh.group.visible ? .45 : 0); d ? shades.set(9, d.b[0].p.x, d.b[0].p.z, 0, .25, .25, 0, .5) : shades.set(9, r.x + Math.cos(r.heading + r.footA) * r.side * .36, r.z + Math.sin(r.heading + r.footA) * r.side * .36, r.heading + r.footA + r.side * .24, .04, .12, 0, r.foot * (1 - r.lift) * .6)
    const lit = expo(r.s), ev = .55 * (1 - lit) - .22 * post.sun.value.z * lit, to = R.WINTER ? 1.35 * (1 + .55 * (S.night || 0)) * (S.den ? 1 : 1 - .40 * (S.sunny || 0)) : .95 * 2 ** ev * (film?.on ? 1.3 : 1); post.expo.value = S.den ? home.lens.expo : S.mode === 'menu' || S.clock < .1 || STAGE.fresh ? to : damp(post.expo.value, to, to > post.expo.value ? 1.1 : 2.2, dt) }   // the lens opens slowly in the shade of a hill and closes quicker into the sun
  post.hurt.value = studio?.on ? 0 : damp(post.hurt.value, S.mode === 'crash' ? 1 : 0, 3, dt); { // speed: a longer shutter, and edges that stream away from where the road goes
    const v = S.mode === 'menu' || S.intro < 1 || me.doll || CALM || studio?.on ? 0 : r.v, d = 24 + v * 1.2, q = R.frame(r.s + d), m = tmp2.set(q.x - q.tz * r.lat, q.y + 1, q.z + q.tx * r.lat).project(camera); if (Math.abs(m.z) < 1) { post.eye.value.x = damp(post.eye.value.x, clamp(m.x * .5 + .5, .15, .85), 4, dt); post.eye.value.y = damp(post.eye.value.y, clamp(.5 - m.y * .5, .25, .7), 4, dt) }
    const e = camera.matrixWorld.elements, ahead = smooth(.84, .95, -(e[8] * Math.sin(r.heading) - e[10] * Math.cos(r.heading)) / (Math.hypot(e[8], e[10]) || 1));   // only while the camera looks where you go: seen from the side the world runs across, and lines from the middle would be wrong
    post.speed = studio?.on ? .7 : smooth(6, 28, v); post.rush.value = .055 * smooth(9, 30, v) * ahead; post.cap.value = lerp(.055, phone ? .070 : .095, post.speed); post.lines.value = .26 * smooth(10, 26, v) * ahead; post.split.value = .0042 * smooth(11, 30, v); rush.step(camera, r, v, dt)
  }
  post.render(dt, mv)
}
let tour = null
const tar9 = b => under(b) === 'road' ? .16 : 1
const under = b => { const q = R.project(b.p.x, b.p.z, b.s ?? me.ride.s); return R.surface(q.lat, q.s) }   // what a loose body lies on
function frame(raw) { tour?.step(raw); voice.step(raw); if (S.back < 1) S.back = Math.min(1, S.back + raw / 1.2); const dt = raw * S.slow * lerp(.15, 1, smooth(0, 1, S.back ?? 1)); tick(dt); if (jets) jets.mesh.visible = S.replay === null; if (jets && S.replay !== null) sound.roar(0); else if (jets && !S.paused) { const h = jets.step(dt, me.ride, me.ride.heading, S.mode === 'ride' && S.intro >= 1); sound.roar(...h && !S.mute ? h : [0]) } look(raw); draw(raw); sound.frame(me.ride, S.mode === 'ride' || S.mode === 'done', traffic.cars, me.doll ? me.doll.slide : 0, dt, { slow: S.slow, doll: me.doll, surf: under }); if (S.snap && !--S.snap.n) { const f = S.snap.f; S.snap = null; f() } }     // a copy of the picture must be made before the browser takes it away
let last = 0, held = false
addEventListener('pagehide', () => { if (ready) { spend(); bank() } })
addEventListener('visibilitychange', () => { held = document.hidden; if (held && ready) spend(); last = 0; if (held && S.mode === 'ride' && !S.auto && !S.script) pause(true); else if (!held && studio?.on) studio.stale = 2; else if (!held && S.paused) requestAnimationFrame(() => draw(1 / 60)); if (S.mode !== 'menu' && !S.paused) awake(true); if (sound.c) document.hidden || S.paused || studio?.on ? sound.c.suspend() : sound.c.resume() })
for (const n of ['touchend', 'keydown', 'pointerup']) addEventListener(n, () => { if (ready) tune(); if (ready && S.mode === 'ride' && !S.paused && S.intro >= 1) ridden(); if (sound.c && sound.c.state !== 'running' && !held && !S.paused && !studio?.on) sound.c.resume() })   // iOS stops it for a call or an alarm
function loop(t) {
  if (maker?.on) { last = t; return }
  if (studio?.on) { const raw = last ? (t - last) / 1000 : 1 / 60; if (held || t <= last) return; last = t; if (studio.busy) return; meter.rest(true); studio.frame(raw); return }
  if (held || S.paused || t <= last || (phone && last && t - last < (S.mode === 'menu' || S.mode === 'done' || (!$('end').hidden && !TILT9.on) ? 29 : 10.5))) return   // phones: 60 a second riding, 30 on the menu
  const raw = last ? Math.min((t - last) / 1000, .1) : 1 / 60; const real = last ? t - last : 0; last = t; meter.rest(S.mode === 'menu'); meter.begin(); try { frame(Math.min(raw, 1 / 20)); if (stock) supply() } finally { meter.end(S.mode === 'ride' ? real : 0) }
}

/** hooks for tools/ride-test.mjs and for screenshots */
window.game = { tape, film9: () => (STAGE.open(), studio), get studio() { return studio }, get maker() { return maker }, back: lookAt9, get jets() { return jets }, get sky() { return sky }, get stock() { return stock }, phoneUp, stow, clearing, S, input, sound, voice, under, me, foe, get traffic() { return traffic }, get flora() { return flora }, get tour() { return tour }, R, start, again, toMenu, pause, setWheel, camera, frame, tick, look, draw, renderer, get post() { return post }, get meter() { return meter }, get app() { return app }, get board() { return board }, get phone() { return held3 }, get film() { return film }, get ringAt() { return ring }, get home() { return home }, den, serve, onScreen, run(sec, inp, dt = 1 / 60) { S.force = inp || null; for (let t = 0; t < sec; t += dt) { tick(dt * S.slow); look(dt) } S.force = null }, async shot(n = 2) { for (let i = 0; i < n; i++) { await new Promise(requestAnimationFrame); frame(1 / 60) } await renderer.backend.device?.queue.onSubmittedWorkDone() } }
boot().catch(e => { if (!(e instanceof Event) && plainer(String(e?.message || e))) return; fail(e instanceof Event ? Error('A file did not arrive. Tap to try again') : e); $('load').onclick = () => location.reload() })
