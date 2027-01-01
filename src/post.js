// Picture: motion blur from depth, sun rays, bloom, film curve.
import * as THREE from 'three/webgpu'
import { Fn, If, Break, mx_noise_float, normalize, reflect, sin, cos, atan, abs, pass, rtt, uniform, uniformArray, uv, vec2, vec3, vec4, float, mix, smoothstep, saturate, length, dot, clamp, max, min, step, screenCoordinate, interleavedGradientNoise, getViewPosition, Loop, int, output, floor, log2, screenSize, renderOutput, luminance, time, fract, rand, select, texture, convertToTexture } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js'
import { SUN, DAY } from './sky.js'
import { SPEED_DUST } from './settings.js'
import { WINTER, TOWN } from './road.js'
import { hazeColor, look } from './sky.js'

const MOVERS = 5
/** marks something that moves by itself in the unused fourth channel of the picture, so the blur knows its exact outline. Call it before its first picture */
export const tag = o => o.traverse(n => { for (const m of [n.material].flat()) if (m && !m.transparent && !m.outputNode) m.outputNode = vec4(output.rgb, 64) })
/** what hangs in front of the lens and moves with it: never blurred */
export const pin = o => o.traverse(n => { for (const m of [n.material].flat()) if (m) m.outputNode = vec4(output.rgb, 160) })
const FLAT = { depthBuffer: false }, NEAREST = { ...FLAT, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }, GX = 12, GY = 20
export class Post {
  constructor(renderer, scene, camera, { samples = 4, taps = 9, rays = true, gloom = true, film: real = true, crisp = 0, wet = false } = {}) {
    this.camera = camera; this.pipe = new THREE.RenderPipeline(renderer); this.pipe.outputColorTransform = false
    const P = this.pass = pass(scene, camera, { samples, storeMultisampledColorBuffer: false }), col = P.getTextureNode('output'), dep = P.getTextureNode('depth')
    const pInv = uniform(camera.projectionMatrixInverse), cw = uniform(camera.matrixWorld), prev = this.prev = uniform(new THREE.Matrix4()), shutter = this.shutter = uniform(1), aspect = this.aspect = uniform(1.7)
    // things that move with their own speed: capsule foot (xyz, radius), top offset by height, and velocity * frame time
    this.mp = Array.from({ length: MOVERS }, () => new THREE.Vector4(0, -999, 0, 1)); this.mv = Array.from({ length: MOVERS }, () => new THREE.Vector4()); const mp = uniformArray(this.mp, 'vec4'), mv = uniformArray(this.mv, 'vec4'), track = this.track = uniform(new THREE.Vector2()), front = this.front = uniform(3); this.a3 = new THREE.Vector3(); this.b3 = new THREE.Vector3()
    this.sun = uniform(new THREE.Vector3()); this.fade = uniform(1); this.hurt = uniform(0); this.expo = uniform(.95); this.dof = uniform(0); this.dofN = uniform(28, 'int'); this.eye = uniform(new THREE.Vector2(.5, .42)); this.rush = uniform(0); this.split = uniform(0); this.cap = uniform(.055); this.glare = uniform(1); this.tint = uniform(new THREE.Vector3(1, 1, 1)); this.lines = uniform(0); this.speed = 0; this.focus = uniform(new THREE.Vector2(.55, 2.6)) // sharp up to x metres, fully soft from y

    // for every pixel: how far it moves while the shutter is open, whether it moves by itself, metres from the camera. The camera follows its rider, so he stays sharp in a bend
    const vel = Fn(() => {
      const q = uv(), d = dep.sample(q).r, vp = getViewPosition(q, d, pInv).toVar(), w = cw.mul(vec4(vp, 1)).xyz.toVar(), was = w.toVar(), away = vp.z.negate().toVar(), mark = col.sample(q).a.toVar(), own = step(8, mark).toVar(), me = float(0).toVar(), best = float(2).toVar()
      // it belongs to the nearest thing that moves; too far from all of them: a car far away, it counts as still
      If(own.greaterThan(.5), () => { Loop(MOVERS, ({ i }) => { const m = mp.element(i), v = mv.element(i), h = clamp(w.y.sub(m.y), 0, v.w), k = length(vec3(w.x.sub(m.x), w.y.sub(m.y).sub(h), w.z.sub(m.z))).sub(m.w); If(k.lessThan(best), () => { best.assign(k); was.assign(w.sub(v.xyz)); me.assign(step(float(i), .5)) }) }) })
      const c = prev.mul(vec4(was, 1)), pu = c.xy.div(c.w).mul(vec2(.5, -.5)).add(.5), sky = step(7500, away), off = length(q.sub(this.eye).mul(vec2(aspect, 1))), out = smoothstep(.12, .75, off)
      const v = q.sub(pu).sub(track.mul(me)).mul(shutter).add(q.sub(this.eye).mul(this.rush).mul(out).mul(float(1).sub(max(own, sky)))).mul(step(mark, float(130))).toVar(), l = length(v.mul(vec2(aspect, 1)))   // faster: the edges stream, the next bend stays sharp
      return vec4(v.mul(min(float(1), this.cap.mul(mix(mix(float(1), float(.3), smoothstep(.055, .065, this.cap)), float(1), out)).div(max(l, 1e-5)))), own, mix(away, min(away, front), me))
    })()
    const V = this.V = rtt(vel, null, null, NEAREST), tick = this.tick = uniform(0)
    // the fastest speed in every tile of the picture and its neighbours: whatever comes past here while the shutter is open
    const as = vec2(aspect, 1), len2 = a => { const b = a.mul(as); return dot(b, b) }, big = (a, b) => select(len2(b).greaterThan(len2(a)), b, a)
    const tile = real && rtt(Fn(() => { const c = uv().mul(vec2(GX, GY)).floor(), m = vec2(0).toVar(); Loop(24, 16, ({ i, j }) => { m.assign(big(m, V.sample(c.add(vec2(float(i).add(.5).div(24), float(j).add(.5).div(16))).div(vec2(GX, GY))).xy)) }); return vec4(m, 0, 1) })(), GX, GY, NEAREST)
    const past = real && rtt(Fn(() => { const m = vec2(0).toVar(); Loop(3, 3, ({ i, j }) => { m.assign(big(m, tile.sample(uv().add(vec2(float(i).sub(1).div(GX), float(j).sub(1).div(GY)))).xy)) }); return vec4(m, 0, 1) })(), GX, GY, NEAREST)
    let lit = col
    if (gloom) { const g = this.ao = ao(dep, null, camera); g.resolutionScale = .5; g.radius.value = .55; g.thickness.value = 1; g.scale.value = 1.15; g.samples.value = 8; const a = g.getTextureNode(); this.aoTex = a; lit = rtt(Fn(() => { const q = uv(), t = vec2(1).div(vec2(a.size(0))), s = [[0, 0], [1.2, .4], [-.4, 1.2], [-1.2, -.4], [.4, -1.2]].reduce((n, [x, y]) => n.add(a.sample(q.add(t.mul(vec2(x, y)))).r), float(0)).mul(.2); return vec4(col.sample(q).rgb.mul(mix(float(1), s, .85)), 1) })(), null, null, FLAT); this.lit = lit }
    // a thin film of water: the road writes how wet it is into the fourth channel (1 dry, 2 a puddle). From there a ray runs through the picture until it meets a wall, a lamp or the rider
    if (wet && gloom) { const from = lit, P4 = uniform(camera.projectionMatrix), base = d => hazeColor(d).mul(WINTER ? .92 : .45)
      // two steps: the rays at half the size, a quarter of the work, then laid on the road through a small filter, which takes the grain of the rays away
      const ray = this.ray = rtt(Fn(() => { const q = uv(), w = col.sample(q).a.sub(1).toVar(), c = vec4(0, 0, 0, -1).toVar()
        If(w.greaterThan(.06).and(w.lessThan(1.2)), () => {
          const vp = getViewPosition(q, dep.sample(q).r, pInv).toVar(), wp = cw.mul(vec4(vp, 1)).xyz.toVar(), axis = k => vec3(cw.element(0).element(k), cw.element(1).element(k), cw.element(2).element(k)), pool = smoothstep(.5, .95, w).toVar(), rough = mix(float(1), float(.12), pool).toVar()
          c.assign(vec4(0)); const near = smoothstep(26, 4, length(vp)), rip = vec2(mx_noise_float(vec3(wp.xz.mul(7), time.mul(.5))), mx_noise_float(vec3(wp.zx.mul(7).add(31), time.mul(.5)))).mul(rough.mul(.009).add(.004)).mul(near)
          const n = normalize(axis(1).add(axis(0).mul(rip.x)).add(axis(2).mul(rip.y))), eye = normalize(vp), r = reflect(eye, n).toVar(), j = interleavedGradientNoise(screenCoordinate.add(tick.mul(5.588238))), t = float(.10).toVar(), last = float(0).toVar(), hit = float(0).toVar(), at = vec2(0).toVar(), len = float(0).toVar(), hidden = float(0).toVar(), behind = vec2(0).toVar()
          const see = d => { const p = vp.add(r.mul(d)), h = P4.mul(vec4(p, 1)); return vec3(h.xy.div(h.w).mul(vec2(.5, -.5)).add(.5), p.z.negate()) }
          Loop(24, ({ i }) => { const s = see(t.add(t.sub(last).mul(j.sub(.5)).mul(.25))).toVar(); If(s.x.lessThan(0).or(s.x.greaterThan(1)).or(s.y.lessThan(0)).or(s.y.greaterThan(1)).or(s.z.lessThan(.1)), () => { Break() })
            const d = V.sample(s.xy).w, gap = s.z.sub(d).toVar(); const wetToo = col.sample(s.xy).a.sub(1).toVar(); const beyond = d.greaterThan(vp.z.negate().mul(.97)).toVar() /* what stands nearer to the eye than this bit of road is not what it mirrors: the rider lay as a dark column on the road far ahead of his own wheel */; hidden.assign(hidden.add(1).mul(step(.02, gap)).mul(float(beyond))); If(gap.greaterThan(.02).and(beyond), () => { behind.assign(s.xy) }); If(beyond.and(gap.greaterThan(.02)).and(gap.lessThan(mix(float(.55), t.sub(last).mul(1.5).add(.25), smoothstep(6, 9, d)).min(t.sub(last).mul(1.5).add(.25))) /* the rider is no thicker than this: behind him the ray goes on, or his arms lay as dark blots on the road ahead */).and(wetToo.lessThan(.06).or(wetToo.greaterThan(1.2))), () => { hit.assign(1); at.assign(s.xy); len.assign(t); Break() }); last.assign(t); t.assign(t.mul(1.36).add(.04)) })
          If(hit.greaterThan(.5), () => { const lo = last.toVar(), hi = len.toVar(); Loop(5, () => { const m = lo.add(hi).mul(.5), s = see(m).toVar(); If(s.z.greaterThan(V.sample(s.xy).w.add(.02)), () => { hi.assign(m); at.assign(s.xy) }).Else(() => { lo.assign(m) }) })
            /* it only counts when the ray really ends on something: it also passed metres behind a street lamp, and the head of that lamp lay on the road like a piece of paper */ const s9 = see(hi).toVar(), true9 = step(s9.z.sub(V.sample(s9.xy).w), hi.sub(lo).mul(4).add(s9.z.mul(.012)).add(.10))
            const far = len.div(length(vp).add(len)), sp = rough.mul(far).mul(WINTER ? .11 : .055), sum = vec3(0).toVar(); for (const [k, x] of [[-1.6, .15], [-.8, -.2], [0, 0], [.8, .2], [1.6, -.15]]) sum.addAssign(from.sample(at.add(vec2(x, k).mul(sp)).add(vec2(0, j.sub(.5).mul(sp).mul(.5)))).rgb.min(vec3(1.6)))
            const edge = smoothstep(0, .20, at.x).mul(smoothstep(1, .80, at.x)).mul(smoothstep(0, .10, at.y)).mul(true9)
            c.assign(mix(vec4(0, 0, 0, -1), vec4(sum.div(5).mul(edge), edge), true9)) /* a ray that only passed behind an edge knows nothing, and its neighbours speak for it: sky stood there as a white outline round the rider and round every leaf */ })
          /* it left the picture behind a crown of leaves or a corner: what stands there can not be seen, but it is surely not the bright sky */ .Else(() => { If(hidden.greaterThan(2.5) /* behind something broad: of a street lamp only the head lay there, as a white scrap by the kerb */, () => { const e = smoothstep(0, .20, behind.x).mul(smoothstep(1, .80, behind.x)).mul(.92); c.assign(vec4(from.sample(behind).rgb.min(vec3(1.2)).mul(.8).mul(e), e)) }).ElseIf(hidden.greaterThan(.5), () => { c.assign(vec4(0, 0, 0, -1)) }) })
          /* the rider or a car stands before the thing that is mirrored here: the same wall goes on beside them, so it is looked up there. Their own outline lay torn on the wet road, metres from their feet */
          const own9 = p => step(7, col.sample(p).a), h8 = P4.mul(vec4(r, 0)).toVar(), q8 = h8.xy.div(h8.w.max(1e-4)).mul(vec2(.5, -.5)).add(.5).toVar(), q9 = mix(behind, at, step(.5, hit)).toVar(), open8 = float(1).sub(step(.5, hit)).mul(own9(behind)).mul(step(.5, hidden)).toVar(); If(open8.greaterThan(.5), () => { c.assign(vec4(0)); q9.assign(vec2(q8.x.clamp(.01, .99), q8.y)) }) /* a ray that met nothing ends where it points to: over the edge of the picture that is the sky */; If(hit.lessThan(.5).or(c.a.lessThan(-.5)).and(q9.y.greaterThan(.01)).and(hidden.greaterThan(.5).or(hit.greaterThan(.5))).and(own9(q9).greaterThan(.5)), () => { const found = float(0).toVar(); for (const x of [.03, -.03, .07, -.07, .12, -.12, .19, -.19]) If(found.lessThan(.5), () => { const p = q9.add(vec2(x, 0)).toVar(); If(own9(p).lessThan(.5).and(p.x.greaterThan(.01)).and(p.x.lessThan(.99)), () => { found.assign(1); const e = smoothstep(0, .20, p.x).mul(smoothstep(1, .80, p.x)).mul(.92); c.assign(vec4(from.sample(p).rgb.min(vec3(1.2)).mul(e), e)) }) }) }) })
        return c })(), null, null, { ...NEAREST, resolutionScale: .5 })
      this.wet = lit = rtt(Fn(() => { const q = uv(), c = from.sample(q).rgb.toVar(), w = col.sample(q).a.sub(1).toVar()
        If(w.greaterThan(.06).and(w.lessThan(1.2)), () => { const d = vec2(1).div(vec2(ray.size(0))), sum = vec4(0).toVar(), n9 = float(0).toVar(), wide9 = mix(float(1), float(3.2), smoothstep(14, 70, V.sample(q).w)).max(mix(float(3.4), float(1), smoothstep(.35, .85, w))).toVar() /* and so is tarmac that is only damp */ /* far off a wet road is rough to the eye: houses and gaps lay on it as blocks with hard edges */, tall9 = mix(float(2.4), float(1), smoothstep(.5, .95, w)).toVar() /* tarmac that is only damp draws all it mirrors out downwards, as every street lamp on a wet road shows: pipes and roofs lay on it as rows of torn blots */, in2 = fract(q.div(d)).sub(.5).toVar(), reach9 = wide9.mul(1.25).add(.25).min(4.4).toVar(), down9 = mix(float(2.5), float(1.5), smoothstep(.5, .95, w)).toVar(), step9 = tall9.min(1.5).toVar()
          /* every point weighs by how near its middle is to this very pixel, or edges in the mirror go up in steps of two pixels */
          for (let y = -2; y <= 2; y++) for (let x = -4; x <= 4; x++) { /* every neighbour counts, only its weight changes: wider steps skipped points, and the grain of the rays lay on the road as a fine net */ const s = ray.sample(q.add(d.mul(vec2(x, y)).mul(vec2(1, step9)))).toVar(), g = reach9.sub(abs(in2.x.sub(x))).max(0).mul(down9.sub(abs(in2.y.div(step9).sub(y))).max(0)), k = step(-.5, s.a).mul(g).mul(mix(float(.45), float(1), s.a.clamp(0, 1))).div(luminance(s.rgb.max(0)).mul(1.6).add(1)) /* a single bright crumb between dark ones gives way: gaps in a crown lay by the kerb as torn white paper */; sum.addAssign(vec4(s.rgb, s.a).mul(k)); n9.addAssign(k) }
          /* nobody near by knows what is mirrored here: those further off are asked. The bare sky was left standing in such holes, as white crumbs by the kerb and as a pale line round the rider */
          If(n9.lessThan(.02), () => { sum.assign(vec4(0)); n9.assign(0); for (const [x, y] of [[6, 0], [-6, 0], [0, 5], [0, -5], [10, 5], [-10, 5], [10, -5], [-10, -5], [17, 0], [-17, 0], [0, 12], [0, -12], [26, 6], [-26, 6], [26, -6], [-26, -6]]) { const s = ray.sample(q.add(d.mul(vec2(x, y)))).toVar(), k = step(-.5, s.a).mul(mix(float(.3), float(1), s.a.clamp(0, 1))).div(Math.hypot(x, y)); sum.addAssign(vec4(s.rgb, s.a).mul(k)); n9.addAssign(k) } sum.divAssign(n9.max(1e-4)); n9.assign(step(1e-4, n9)) })
          const got = sum.div(n9.max(1e-3)).toVar(); If(n9.greaterThan(.019), () => { const vp = getViewPosition(q, dep.sample(q).r, pInv).toVar(), axis = k => vec3(cw.element(0).element(k), cw.element(1).element(k), cw.element(2).element(k)), n = axis(1), eye = normalize(vp), r = reflect(eye, n), pool = smoothstep(.5, .95, w), edge = got.a
            const F = float(1).sub(dot(eye.negate(), n)).max(0).pow(5).mul(.95).add(.05).mul(mix(mix(float(.62), float(1), smoothstep(10, 50, length(vp))), float(1), pool)).mul(smoothstep(.06, .3, w)), k = F.mul(edge).toVar(), up9 = cw.mul(vec4(r, 0)).y, flat9 = smoothstep(.22, .65, F).mul(smoothstep(.30, .10, up9)).toVar()
            /* where the ray left the picture there are houses too, not only sky: the low sky is dimmed there. Where it met a wall nothing of the sky may stay */
            c.mulAssign(flat9.mul(edge.oneMinus()).mul(-.42).add(1)); const r0 = c.sub(base(cw.mul(vec4(r, 0)).xyz).mul(k)).max(c.mul(.22)), wet8 = smoothstep(.28, .60, w) /* the thin rim of a puddle mirrors like its middle: it kept the sky and stood round the dark water as a line of chalk */, rest = mix(r0, min(r0, c.mul(mix(float(WINTER ? .52 : .36), float(.16), wet8)) /* only damp: the tarmac itself still shows, no black block where a house stands */.add(.045).mul(mix(float(1), float(.6), wet8))), max(flat9, smoothstep(.10, .45, w)).mul(edge)) /* standing water is nothing but a mirror */.toVar(), grey = min(rest.r, min(rest.g, rest.b))   // the sky that lay on the water is gone where a wall stands: without its blue only dark tarmac is left
            /* what is left keeps the hue of the tarmac: the sky taken away was never quite the one that lay there, and the rest was red or violet */ rest.assign(c.mul(luminance(rest).div(luminance(c).max(1e-4)))); const c0 = c.toVar(); c.assign(mix(rest, (WINTER ? vec3(1, 1, 1.02) : vec3(1.06, 1, .93)).mul(grey), edge.mul(smoothstep(.06, .5, w)).mul(.9)).add(got.rgb.mul(WINTER ? F.mul(mix(float(1.5), float(.85), smoothstep(.10, .34, luminance(got.rgb).div(edge.max(.05))))).min(.62) : F)) /* without sun the houses are dark and their mirror was a black block; but a pale house in the haze may not shine brighter than the sky beside it */)
            /* a ray that met nothing goes on to the sky. That very piece of sky, or what stands before it, is mostly in the picture: a puddle can not be brighter than what it mirrors */
            const h9 = P4.mul(vec4(r, 0)).toVar(), a9 = h9.xy.div(h9.w.max(1e-4)).mul(vec2(.5, -.5)).add(.5).toVar(), a8 = a9.toVar(), on8 = step(7, col.sample(a8).a).toVar() /* the rider stands before that piece of sky: the sky beside them is taken, or their jacket hung in the water as a ghost */; If(on8.greaterThan(.5), () => { for (const x of [.03, -.03, .07, -.07, .12, -.12, .19, -.19]) If(on8.greaterThan(.5), () => { const p = a8.add(vec2(x, 0)); on8.assign(step(7, col.sample(p).a)); a9.assign(p) }) }); const in9 = step(.02, h9.w).mul(smoothstep(0, .06, a9.x)).mul(smoothstep(1, .94, a9.x)).mul(smoothstep(0, .08, a9.y)).mul(step(a9.y, .9)).mul(max(smoothstep(16, 40, V.sample(a9).w), smoothstep(.55, .9, [[0, 0], [.014, .02], [-.014, .02], [.014, -.02], [-.014, -.02], [.026, 0], [-.026, 0]].reduce((n, [x, y]) => n.add(smoothstep(40, 16, V.sample(a9.add(vec2(x, y))).w)), float(0)).div(7)))) /* near things stand elsewhere in the mirror: lamps lay in pieces beside the kerb. But where something broad stands, a crown of leaves, the sky can not be seen: it lay in the water in the shape of the tree */, there = from.sample(a9).rgb.min(vec3(1.6)); c.assign(mix(c, min(c, c0.mul(.10).add(.03)).add(there.mul(F)), in9.mul(edge.oneMinus()).mul(smoothstep(.15, .6, w))))
            if (WINTER) c.assign(mix(c, min(c, c0.mul(.10).add(.03)).add((s => mix(s, vec3(luminance(s)).mul(vec3(.92, .99, 1.12)), pool.mul(.34)))(look(null, normalize(cw.mul(vec4(r, 0)).xyz))).mul(F).mul(flat9.mul(-.42).add(1))), in9.oneMinus().mul(edge.oneMinus()).mul(smoothstep(.15, .6, w)))), c.mulAssign(mix(vec3(1), vec3(.80, .90, 1.02), wet8.mul(edge.oneMinus()))) /* the pale strip over the roofs is grey, and beside blue tarmac grey water looked like olive paint */      /* above the edge of the picture the sky itself is asked: the grey light of the whole day lay in the holes like sand */ }) })
        return vec4(c, 1) })(), null, null, FLAT) }
    const blur = Fn(() => {
      const q = uv(), v = V.sample(q).toVar(), j = interleavedGradientNoise(screenCoordinate.add(tick.mul(5.588238))).sub(.5), here = lit.sample(q).rgb.toVar(), s = here.toVar(), n = float(1).toVar()
      if (real) { // at every moment of the exposure: did something nearer and fast cover this point? Then its colour, else what lies here
        const vN = past.sample(q).xy.toVar(), n2 = len2(vN).toVar()
        If(n2.greaterThan(3e-7), () => { const edge = len2(vN.sub(v.xy)).greaterThan(n2.mul(.09)), z = v.w.mul(.93).toVar(); s.assign(vec3(0)); n.assign(0)
          Loop(taps, ({ i }) => { const t = float(i).add(.5).add(j).div(taps).sub(.5), p = q.add(v.xy.mul(t)), near = V.sample(p), own = max(step(z, near.w), step(len2(near.xy.sub(v.xy)), n2.mul(.16))).toVar()   // leaves and the hill behind them move alike and blur together
            If(edge, () => { const a = q.add(vN.mul(t)), o = V.sample(a), hit = step(o.w, z).mul(smoothstep(.5, .8, dot(o.xy.mul(as), vN.mul(as)).div(n2))).toVar(); s.addAssign(lit.sample(a).rgb.min(vec3(6)).mul(hit)); n.addAssign(hit); own.mulAssign(float(1).sub(hit)) })
            s.addAssign(lit.sample(p).rgb.min(vec3(6)).mul(own)) /* a spark smeared at its full light became a hard, dotted square */; n.addAssign(own) })
          If(n.lessThan(.01), () => { s.assign(here); n.assign(1) }) })
      } else Loop(taps, ({ i }) => { const t = float(i).add(.5).add(j).div(taps).sub(.5), p = q.add(v.xy.mul(t)), o = V.sample(p), k = float(1).sub(max(o.z, 0).mul(float(1).sub(v.z))); s.addAssign(lit.sample(p).rgb.min(vec3(24)).mul(k)); n.addAssign(k) })
      If(this.dof.greaterThan(.001), () => { // soft background behind the phone: only far points spread
        const far = p => smoothstep(this.focus.x, this.focus.y, V.sample(p).w), here = far(q).toVar(), c = s.div(n).toVar(), m = float(1).toVar(), a0 = j.mul(6.283)
        If(here.greaterThan(.01), () => { Loop({ start: int(0), end: this.dofN, type: 'int', condition: '<' }, ({ i }) => { const f = float(i).add(.5).div(float(this.dofN)), a = float(i).mul(2.39996).add(a0), p = q.add(vec2(cos(a), sin(a).mul(aspect)).mul(f.sqrt().mul(here).mul(this.dof).mul(.011))), w = far(p); c.addAssign(lit.sample(p).rgb.min(vec3(16)).mul(w)); m.addAssign(w) }) })
        s.assign(c.div(m)); n.assign(1)
      })
      return vec4(s.div(n), 1)
    })()
    const B = this.B = rtt(blur, null, null, FLAT), glow = this.bloom = bloom(B, .17, .72, 1.25); if (crisp) glow.setResolutionScale(.34)
    glow.highPassFn = Fn(({ input }) => { const s = input.toVar(); return vec4(s.rgb.min(vec3(6)).mul(mix(float(.10), float(1), smoothstep(1.0, 1.6, luminance(s.rgb)))), 1) })   // a lens spreads a little of all light, not only of what is bright
    // at speed the lens pulls red and blue apart, only near the edges
    const fringe = Fn(() => { const q = uv(), e = q.sub(this.eye), k = this.split.mul(smoothstep(.10, .60, dot(e, e))), raw = B.sample(q).rgb.toVar(), c = raw.toVar()
      if (crisp) { // the finished picture has more pixels than the one drawn: give edges back what the stretching took. T squeezes bright light, so the sun gets no dark ring
        const t = vec2(1).div(vec2(B.size(0))), T = v => v.div(max(max(v.r, v.g), v.b).add(1)).max(0).sqrt(), at = (x, y) => T(B.sample(q.add(t.mul(vec2(x, y)))).rgb).toVar(), m = T(raw).toVar(), a = at(0, -1), b = at(0, 1), l = at(-1, 0), r = at(1, 0), lo = min(min(a, b), min(l, r)).toVar(), hi = max(max(a, b), max(l, r)).toVar()
        const w = max(min(lo, m).div(hi.mul(4).add(1e-4)).negate(), float(1).sub(max(hi, m)).div(lo.mul(4).sub(4.001))), lobe = max(max(w.r, w.g), w.b).clamp(-.1875, 0).mul(crisp).toVar(), o = a.add(b).add(l).add(r).mul(lobe).add(m).div(lobe.mul(4).add(1)).clamp(0, .999).toVar()
        o.mulAssign(o); c.assign(o.div(float(1).sub(max(max(o.r, o.g), o.b)).max(.002))) }
      If(this.split.greaterThan(1e-4), () => { c.r.addAssign(B.sample(q.sub(e.mul(k))).r.sub(raw.r)); c.b.addAssign(B.sample(q.add(e.mul(k))).b.sub(raw.b)) }); return c.max(0) })()
    let out = fringe.mul(.95).add(glow.rgb).add(max(glow.rgb.sub(fringe.mul(.10)), vec3(0)).mul(vec3(.34, .09, .02))) // the red fringe film gets around bright light
    if (rays) {
      const R = rtt(Fn(() => { // light streaming past hills and trees
        const q = uv(), to = this.sun.xy.sub(q), j = interleavedGradientNoise(screenCoordinate), s = float(0).toVar()
        Loop(22, ({ i }) => { const p = q.add(to.mul(float(i).add(j).div(22).mul(.92))), far = length(p.sub(this.sun.xy).mul(vec2(aspect, 1))); s.addAssign(step(7500, V.sample(p).w).mul(smoothstep(.55, 0, far)).mul(float(1).sub(float(i).div(30)))) })
        return vec4(s.div(22).mul(this.sun.z), 0, 0, 1)
      })(), null, null, { resolutionScale: .25, ...FLAT })
      const t = vec2(1).div(vec2(R.size(0))), r = [[.6, .3], [-.3, .6], [-.6, -.3], [.3, -.6], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].reduce((a, [x, y]) => a.add(R.sample(uv().add(t.mul(vec2(x, y)))).r), float(0)).div(8)
      // lit air adds up with distance: thin in front of the rider, full on the hills
      const px = vec2(1).div(vec2(dep.size(0))), air = [[.8, .3], [-.3, .8], [-.8, -.3], [.3, -.8]].reduce((a, [x, y]) => { const p = uv().add(px.mul(vec2(x, y))); return a.add(float(1).sub(getViewPosition(p, dep.sample(p).r, pInv).z.mul(1 / 22).exp())) }, float(0)).mul(.25)
      out = out.add(vec3(1, .70, .40).mul(r).mul(air).mul(.20))
    }
    // the sun in the lens: a warm veil, a small star, a thin streak and two large soft ghosts (small ones look like things on the road). Hills, trees and the rider's head cover it
    const spot = rad => rtt(Fn(() => { const s = float(0).toVar(), c = this.sun.xy; Loop(20, ({ i }) => { const f = float(i).add(.5).div(20).sqrt().mul(rad), a = float(i).mul(2.39996), p = c.add(vec2(cos(a).div(aspect), sin(a)).mul(f)); s.addAssign(step(7500, V.sample(p.clamp(.002, .998)).w)) }); const o = max(abs(c.x.sub(.5)), abs(c.y.sub(.5))).sub(.5); return vec4(s.div(20).mul(smoothstep(.22, 0, o)).mul(this.sun.z), 0, 0, 1) })(), 1, 1)
    const wide = spot(.07), tight = spot(.014), flare = Fn(() => {
      const q = uv(), c = this.sun.xy, p = q.sub(c).mul(vec2(aspect, 1)), r = length(p), w = wide.sample(vec2(.5)).r, t = tight.sample(vec2(.5)).r, a = atan(p.y, p.x)
      const veil = vec3(1, .66, .36).mul(r.mul(-2.1).exp().mul(.15)).add(vec3(1, .80, .56).mul(r.mul(-8).exp().mul(.42))).mul(w)
      const star = abs(cos(a.mul(4).add(.35))).pow(90).add(abs(cos(a.mul(3).add(1.1))).pow(240).mul(.7)).mul(r.mul(-11).exp()).mul(smoothstep(0, .03, r)).mul(.42), streak = abs(p.y).mul(-210).exp().mul(abs(p.x).mul(-2.4).exp()).mul(.22)
      const o = veil.add(vec3(1, .82, .60).mul(star.add(streak)).mul(t)).toVar(), ax = vec2(.5).sub(c)
      for (const [k, rad, col, e] of [[1.86, .12, [1, .62, .34], .030], [2.25, .18, [.55, .60, 1], .020]]) { const d = length(q.sub(c.add(ax.mul(k))).mul(vec2(aspect, 1))).div(rad); o.addAssign(vec3(...col).mul(smoothstep(1, .45, d).mul(e).mul(t))) }
      return o.mul(this.glare)
    })
    // lines of speed: short strokes that fly outward from where the road goes, in the outer part of the picture and behind the rider
    const strokes = SPEED_DUST && Fn(() => {
      const q = uv(), e = q.sub(this.eye).mul(vec2(aspect, 1)), r = length(e), a = atan(e.y, e.x).div(6.28318).add(.5), sum = float(0).toVar(), h = x => fract(sin(x.mul(12.9898)).mul(43758.5453))
      If(this.lines.greaterThan(.004), () => { for (const [n, seed, share] of [[58, 3.1, .52], [96, 8.7, .42]]) {
        const x = a.mul(n), id = x.floor(), h1 = h(id.add(seed)), slot = time.mul(h1.mul(1.6).add(2.3)).add(h1.mul(31)), ph = fract(slot), h2 = h(id.mul(1.37).add(slot.floor().mul(3.7)).add(seed)), h3 = h(h2.add(id)), head = ph.mul(ph).mul(1.15).add(.20), tail = head.sub(h1.mul(.26).add(.16).mul(ph.add(.35))), side = abs(fract(x).sub(h3.mul(.6).add(.2))).div(n).mul(6.28318).mul(r), th = r.mul(.0040).add(.0010)
        sum.addAssign(step(h2, share).mul(smoothstep(tail, head, r)).mul(smoothstep(head.add(.015), head, r)).mul(smoothstep(th, th.mul(.25), side)).mul(h3.mul(.6).add(.4))) }
        sum.mulAssign(smoothstep(.20, .62, r).mul(float(1).sub(V.sample(q).z)).mul(this.lines)) })
      return sum
    })
    out = out.add(flare()); if (strokes) out = mix(out, vec3(1.35, 1.30, 1.22), strokes())
    const film = Fn(() => {
      const q = uv().sub(.5), vg = dot(q.mul(vec2(1.05, 1.2)), q.mul(vec2(1.05, 1.2))), lens = float(1).sub(vg.mul(.42)), g = out.toVar(); g.mulAssign(mix(vec3(.93, .995, 1.09), vec3(1.04, 1, .94), smoothstep(-4.5, .5, log2(max(luminance(g), 1e-5)))))                                             // cool shade, warm light, mixed in the light itself
      const c = renderOutput(vec4(g.mul(this.expo).mul(this.tint).mul(lens.mul(lens)), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb.toVar(), l = luminance(c)   // the lens darkens the corners before the film sees them, so the sun stays white
      c.assign(max(mix(vec3(l), c, mix(float(1.30), float(.88), this.hurt)), 0).pow(vec3(1.10)))                              // a crash drains the colour and tints nothing
      c.assign(mix(c, c.mul(c).mul(float(3).sub(c.mul(2))), .5))                                                             // a little more contrast
      { const p = screenCoordinate.div(max(screenSize.y.div(900), 1.15)), i = floor(p), f = fract(p), w = f.mul(f).mul(vec2(3).sub(f.mul(2))), seed = fract(floor(time.mul(24)).mul(.618)), h = (x, y) => rand(i.add(vec2(x, y)).div(977).add(seed)), n = mix(mix(h(0, 0), h(1, 0), w.x), mix(h(0, 1), h(1, 1), w.x), w.y).sub(.5)
        c.addAssign(n.mul(smoothstep(0, .22, l).mul(float(1).sub(smoothstep(.45, .95, l))).mul(.030).add(.004))) }   // soft grain in the middle tones, 24 times a second
      return vec4(c.mul(this.fade), 1)
    })()
    this.pipe.outputNode = film; this.first = true; this.now = new THREE.Matrix4(); this.v3 = new THREE.Vector3()
  }
  /** movers: [{x,y,z,r,h,vx,vy,vz}], first one is the player */
  render(dt, movers) {
    const c = this.camera; c.updateMatrixWorld(); this.now.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const fresh = this.first; if (fresh) { this.prev.value.copy(this.now); this.first = false }
    this.shutter.value = fresh ? 0 : Math.min(4, THREE.MathUtils.lerp(1 / 72, 1 / 45, this.speed) / Math.max(dt, 1e-3)) ; this.aspect.value = c.aspect
    for (let i = 0; i < MOVERS; i++) { const m = movers[i]; if (m) { this.mp[i].set(m.x, m.y, m.z, m.r); this.mv[i].set(m.vx * dt, m.vy * dt, m.vz * dt, m.h); } else this.mp[i].y = -999 }
    const v = this.v3.copy(SUN).multiplyScalar(5000).add(c.position).project(c), ahead = c.getWorldDirection(new THREE.Vector3()).dot(SUN); this.sun.value.set(v.x * .5 + .5, .5 - v.y * .5, (WINTER && !TOWN) || this.indoors ? 0 : THREE.MathUtils.smoothstep(ahead, .35, .8) * (TOWN ? DAY.value : 1))
    { const m = movers[0], A = this.a3, b = this.b3, t = this.track.value.set(0, 0); if (m) { A.set(m.x, m.y + (m.h > 1.3 ? 1.1 : .9), m.z); b.set(A.x - m.vx * dt, A.y - m.vy * dt, A.z - m.vz * dt); const z = -v.copy(A).applyMatrix4(c.matrixWorldInverse).z; this.front.value = Math.max(.6, z + .9); if (z > .5) { A.applyMatrix4(this.now); b.applyMatrix4(this.prev.value); t.set((A.x - b.x) * .5, (b.y - A.y) * .5).multiplyScalar(.85) } } }
    this.dofN.value = this.dof.value > .5 ? 28 : 10
    this.tick.value = (this.tick.value + 1) % 64; this.pipe.render(); this.prev.value.copy(this.now)
  }
  cut() { this.first = true }
  /** fewer pixels for a slow device: everything up to the finished blur, the film itself stays at full size */
  scale(s = this.now1 ?? 1) { this.now1 = s; s *= this.base ?? 1; for (const n of [this.pass, this.V, this.B, this.lit, this.wet]) n?.setResolutionScale(s); this.ray?.setResolutionScale(.5 * s); if (this.ao) this.ao.resolutionScale = .5 * s }
}
