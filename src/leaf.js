// Light through leaves and grass.
import * as THREE from 'three/webgpu'
import { dot, saturate, normalView, positionViewDirection, pow, diffuseColor, vec3 } from 'three/tsl'

/** soft wrapped light in front, sun shining through from behind; share of the sun's light that reaches the eye */
const stand = (L, through) => { const nl = dot(normalView, L), back = saturate(nl.negate().mul(.6).add(.4)), toSun = pow(saturate(dot(positionViewDirection.negate(), L)), 5).mul(1.6).add(.35); return saturate(nl.mul(.75).add(.25)).add(back.mul(toSun).mul(through)) }
class Leaf extends THREE.PhongLightingModel {
  constructor(through) { super(false); this.through = through }
  direct({ lightDirection, lightColor, reflectedLight }) { reflectedLight.directDiffuse.addAssign(lightColor.mul(diffuseColor.rgb).mul(1 / Math.PI).mul(stand(lightDirection, this.through))) }
}
export class LeafMaterial extends THREE.MeshLambertNodeMaterial {
  constructor(p, through = vec3(1, .95, .5)) { super(p); this.through = through }
  setupLightingModel() { return new Leaf(this.through) }
}
/** ground under grass: where on = 1 the light is that of standing blades, not of flat soil */
class Sward extends THREE.PhysicalLightingModel {
  constructor(on) { super(); this.on = on }
  direct(o, b) { super.direct(o, b); const { lightDirection: L, lightColor, reflectedLight } = o; reflectedLight.directDiffuse.addAssign(lightColor.mul(diffuseColor.rgb).mul(1 / Math.PI).mul(stand(L, vec3(1.25, 1.0, .55)).sub(saturate(dot(normalView, L)))).mul(this.on)) }
}
export class LandMaterial extends THREE.MeshStandardNodeMaterial { setupLightingModel() { return new Sward(this.sward) } }
