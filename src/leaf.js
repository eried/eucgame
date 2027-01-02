// Light through leaves and grass.
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { varying, dot, saturate, normalView, positionViewDirection, pow, diffuseColor, vec3, interleavedGradientNoise, screenCoordinate } from 'three/tsl'

/** how leaves are cut out of their cards. one: every pixel is looked at once (phones), so a half covered one is there or not, by a fine grain, and post.js smooths the edges. Otherwise four points of every pixel do that. Set before the first leaf is made */
export const EDGE = { one: false }
/* fine: twigs that cover only a part of a pixel. With a grain they were black dots or gone, so they are laid over the picture, thin as they are */
export const cutOut = (m, least, fine = false) => { if (EDGE.one && fine) { m.transparent = true; m.alphaTest = .06 } else if (EDGE.one) m.alphaTestNode = interleavedGradientNoise(screenCoordinate).mul(.5).add(.25); else { m.alphaTest = least; m.alphaToCoverage = true } return m }
/** the sun through blades of grass: on a green meadow less yellow, or every shadow on it looked like a bed of other plants */
export const SUNNY = R.PLACE.green ? [1.0, 1.02, .62] : [1.25, 1.0, .55]
/** soft wrapped light in front, sun shining through from behind; share of the sun's light that reaches the eye */
const stand = (L, through, n = normalView) => { const nl = dot(n, L), back = saturate(nl.negate().mul(.6).add(.4)), toSun = pow(saturate(dot(positionViewDirection.negate(), L)), 5).mul(1.6).add(.35); return saturate(nl.mul(.75).add(.25)).add(back.mul(toSun).mul(through)) }
class Leaf extends THREE.PhongLightingModel {
  constructor(through, corner) { super(false); this.through = through; this.corner = corner }
  direct({ lightDirection, lightColor, reflectedLight }) { reflectedLight.directDiffuse.addAssign(lightColor.mul(diffuseColor.rgb).mul(1 / Math.PI).mul(this.corner ? varying(stand(lightDirection, this.through, this.corner)) : stand(lightDirection, this.through))) }
}
export class LeafMaterial extends THREE.MeshLambertNodeMaterial {
  constructor(p, through = vec3(1, .95, .5)) { super(p); this.through = through; this.isLeaf = true }
  /* corner: the way a leaf looks, in the camera's space. Phones work out the light at the corners of a card only */ setupLightingModel() { return new Leaf(this.through, EDGE.one && this.corner) }
}
/** ground under grass: where on = 1 the light is that of standing blades, not of flat soil */
class Sward extends THREE.PhysicalLightingModel {
  constructor(on, dull) { super(); this.on = on; this.dull = dull }
  /* dull = 1: a meadow does not mirror the sky at a flat angle, as a board painted green would. Behind the last blades lay a pale sheen */ indirectSpecular(b) { super.indirectSpecular(b); if (this.dull) b.context.reflectedLight.indirectSpecular.mulAssign(this.dull.mul(-.85).add(1)) }
  direct(o, b) { super.direct(o, b); const { lightDirection: L, lightColor, reflectedLight } = o; reflectedLight.directDiffuse.addAssign(lightColor.mul(diffuseColor.rgb).mul(1 / Math.PI).mul(stand(L, vec3(...SUNNY)).sub(saturate(dot(normalView, L)))).mul(this.on)) }
}
export class LandMaterial extends THREE.MeshStandardNodeMaterial { setupLightingModel() { return new Sward(this.sward, this.dull) } }
