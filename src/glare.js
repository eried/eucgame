// What a headlight does to an eye or a lens: light spread by 1 / angle squared around the lamp. One draw call for all cars.
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cross, dot, float, length, min, mix, normalize, positionGeometry, smoothstep, sqrt, varying, vec3 } from 'three/tsl'
export class Glare {
  constructor(scene, n) {
    const g = new THREE.InstancedBufferGeometry(), put = (k, d, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(d), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n * 2; this.B = put('beam', n * 8, 4)
    this.A = put('lamp', n * 6, 3)
    const a = attribute('lamp', 'vec3'), b = attribute('beam', 'vec4'), eye = cameraPosition.sub(a), d = length(eye).max(1), e = eye.div(d), c = dot(normalize(e.xz), b.xy).max(0)
    const cd = c.pow(60).mul(b.z).mul(50000).add(smoothstep(.5, .97, c).mul(b.w).mul(1000)), lux = varying(cd.div(d.mul(d))), rad = varying(sqrt(lux).mul(.0125).clamp(.003, .12))   // high beam 50 kcd and 17 degrees wide, low beam 1 kcd toward an eye; rad: half the picture as an angle
    const x = normalize(cross(vec3(0, 1, 0), e)), y = cross(e, x), q = positionGeometry.xy, r = length(q), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); m.fog = false
    m.positionNode = a.add(e.mul(min(float(1.5), d.mul(.2)))).add(x.mul(q.x).add(y.mul(q.y)).mul(rad.mul(d)))                                   // in front of its own bumper
    m.colorNode = mix(vec3(1, .52, .22), vec3(1, .86, .64), varying(b.z)).mul(lux.mul(1.5e-6).div(r.mul(rad).pow(2).add(1.1e-6)).min(20)).mul(smoothstep(1, .55, r))
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 19; scene.add(o); this.o = o
  }
  step(cars) {
    let i = 0; for (const c of cars) for (const sd of [-1, 1]) {
      const [lx, ly, lz] = c.K.lamp, k = Math.cos(c.h), s = Math.sin(c.h), on = c.o.visible ? 1 : 0; this.A.setXYZ(i, c.x + k * lx * sd - s * lz, c.y + ly - lz * (c.up - c.dive), c.z + s * lx * sd + k * lz); this.B.setXYZW(i++, s, -k, on * c.light * c.light, on * c.look.lamp)
    } this.A.needsUpdate = this.B.needsUpdate = true
  }
}
