// Dust, sparks and rubber: one instanced sprite cloud.
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { attribute, cameraPosition, cross, normalize, uniform, fract, positionGeometry, mx_noise_float, instanceIndex, Fn, vec2, vec3, vec4, float, uv, instancedBufferAttribute, instancedDynamicBufferAttribute, length, smoothstep, saturate, mix } from 'three/tsl'
const N = 260
export class Fx {
  constructor(scene) {
    this.a = new Float32Array(N * 4); this.b = new Float32Array(N * 4); this.p = Array.from({ length: N }, () => ({ t: 1, life: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, s0: 0, s1: 0, k: 0 })); this.i = 0
    const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false }), A = this.A = new THREE.InstancedBufferAttribute(this.a, 4), B = this.B = new THREE.InstancedBufferAttribute(this.b, 4), a = instancedDynamicBufferAttribute(A), b = instancedDynamicBufferAttribute(B)
    m.positionNode = a.xyz; m.scaleNode = a.w
    const id = float(instanceIndex).mul(7.31), rag = mx_noise_float(vec3(uv().mul(2.6), id)).mul(.55).add(mx_noise_float(vec3(uv().mul(6.5), id.add(3))).mul(.30)), spark = b.y, d = length(uv().sub(.5)).mul(2).add(rag.mul(spark.oneMinus())).max(0), soft = saturate(float(1).sub(d)); m.colorNode = mix(vec3(.50, .41, .31), vec3(14, 6.5, 1.6), spark); m.opacityNode = mix(soft.mul(soft).mul(float(3).sub(soft.mul(2))).mul(.30), smoothstep(1, .2, d), spark).mul(b.x); m.fog = false
    const s = this.s = new THREE.Sprite(m); s.count = N; s.frustumCulled = false; s.renderOrder = 20; scene.add(s)
  }
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, o = 1) { Object.assign(this.p[this.i = (this.i + 1) % N], { t: 0, life, x, y, z, vx, vy, vz, s0, s1, k: kind === 'spark' ? 1 : 0, o }) }
  dust(x, y, z, n, v = 1, s = 1) { const o = Math.abs(R.project(x, z).lat) < R.HALF ? .32 : 1; for (let i = 0; i < n; i++) { const r = () => Math.random() - .5; this.add('dust', x + r() * .3, y + .05, z + r() * .3, r() * 2 * v, .4 + Math.random() * v, r() * 2 * v, .5 + Math.random() * .9, .12 * s, (.7 + Math.random()) * s, o) } }
  sparks(x, y, z, n, vx, vz) { for (let i = 0; i < n; i++) { const r = () => Math.random() - .5; this.add('spark', x, y + .02, z, vx * .7 + r() * 5, 1 + Math.random() * 3.2, vz * .7 + r() * 5, .15 + Math.random() * .35, .022, .006) } }
  step(dt) {
    this.p.forEach((p, i) => { p.t += dt; const u = p.t / p.life, o = i * 4; if (u >= 1) { this.a[o + 1] = -99; this.a[o + 3] = 0; this.b[o] = 0; return } p.vy -= (p.k ? 9.8 : -.15) * dt; const d = p.k ? .995 : Math.exp(-dt * 2.4); p.vx *= d; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      this.a[o] = p.x; this.a[o + 1] = p.y; this.a[o + 2] = p.z; this.a[o + 3] = p.s0 + (p.s1 - p.s0) * Math.sqrt(u); this.b[o] = (1 - u) * (p.k ? 1 : Math.min(1, u * 8) * p.o); this.b[o + 1] = p.k }); this.A.needsUpdate = this.B.needsUpdate = true
  }
}

/** Dust and seeds hanging in the air. They stand still in the world; what the camera's speed does to them is the effect: points at a walk, long streaks at 40 mph */
export class Rush {
  constructor(scene, n = 130) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n
    const sd = new Float32Array(n * 4); for (let i = 0; i < sd.length; i++) sd[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(sd, 4))
    const S = attribute('seed', 'vec4'), vel = this.vel = uniform(new THREE.Vector3()), mid = this.mid = uniform(new THREE.Vector3()), amt = this.amt = uniform(0), box = vec3(9, 3.6, 9)
    const at = mid.add(fract(S.xyz.sub(mid.div(box))).sub(.5).mul(box)), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }), look = at.sub(cameraPosition), far = length(look), len = length(vel).max(1e-4), thick = mix(float(.0016), float(.0042), S.w).add(far.mul(.0007))
    m.positionNode = Fn(() => { const d = vel.div(len), w = normalize(cross(d, look).add(vec3(1e-5, 0, 0))); return at.add(d.mul(positionGeometry.x.mul(len.add(thick)))).add(w.mul(positionGeometry.y.mul(thick))) })()
    const p = positionGeometry.xy.mul(2), soft = smoothstep(1, .2, p.y.abs()).mul(smoothstep(1, .35, p.x.abs()))
    m.colorNode = mix(vec3(1.25, .98, .68), vec3(.75, .70, .62), smoothstep(.45, .55, S.w)); m.opacityNode = soft.mul(amt).mul(smoothstep(.35, 1.1, far)).mul(smoothstep(4.4, 2.6, far)).mul(mix(float(.35), float(1), S.w)); m.fog = false
    const o = this.o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 21; o.visible = false; scene.add(o)
  }
  /** v: speed, 0 = off */
  step(cam, r, v) { this.o.visible = v > 6 || !!this.warm; if (v <= 6) return; const q = Math.min(1, (v - 6) / 20); this.amt.value = q * .34; this.vel.value.set(Math.sin(r.heading), 0, -Math.cos(r.heading)).multiplyScalar(v / 48); this.mid.value.copy(cam.position).addScaledVector(this.vel.value.clone().normalize(), 3.4); this.mid.value.y += .5 }
}
