// The winners' podium of the race circuit: varnished boards, numbers cut from thick metal, a wall behind for the photo.
import * as THREE from 'three/webgpu'
import { abs, cos, float, floor, fract, hash, mix, mx_noise_float, normalGeometry, positionGeometry, smoothstep, step, texture, uv, vec2, vec3 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** the numbers 1 2 3, corners in a box 10 wide and 14 high, leaning as they are drawn. The road wears the same ones as paint (racepaint.js) */
export const DIGITS = {
  1: [[2.2, 0], [9.2, 0], [9.2, 2.6], [7.4, 2.6], [7.4, 14], [4.6, 14], [1.2, 11.4], [1.2, 9.2], [4, 9.2], [4, 2.6], [2.2, 2.6]],
  2: [[0, 0], [10, 0], [10, 2.9], [3.3, 2.9], [3.3, 5.5], [8.2, 5.5], [10, 7.3], [10, 12.2], [8.2, 14], [0, 14], [0, 11.1], [6.7, 11.1], [6.7, 8.4], [1.8, 8.4], [0, 6.6]],
  3: [[0, 0], [8.2, 0], [10, 1.8], [10, 5.7], [8.7, 7], [10, 8.3], [10, 12.2], [8.2, 14], [0, 14], [0, 11.1], [6.7, 11.1], [6.7, 8.4], [2.2, 8.4], [2.2, 5.6], [6.7, 5.6], [6.7, 2.9], [0, 2.9]]
}
export const LEAN = .16
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed(), join = l => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g))
const std = (color, roughness, metalness = 0) => new THREE.MeshStandardNodeMaterial({ color, roughness, metalness })

/** boards 14 cm wide, each with its own tone and grain, under a satin varnish */
function boards() {
  const m = std(0xffffff, .5), p = positionGeometry, n = abs(normalGeometry), top = step(.5, n.y), side = step(.5, n.x), u = mix(p.x, p.z, side), v = mix(p.y, p.z, top).add(20), b = v.div(.14), id = floor(b).add(top.mul(31)).add(side.mul(57)), f = fract(b), own = hash(id)
  const wave = mx_noise_float(vec2(u.mul(1.1).add(own.mul(40)), v.mul(5))), ring = cos(v.mul(62).add(wave.mul(9)).add(own.mul(9))).mul(.5).add(.5), fine = mx_noise_float(vec2(u.mul(9).add(own.mul(17)), v.mul(420))).mul(.5).add(.5)
  const wood = mix(vec3(.24, .105, .040), vec3(.50, .270, .115), ring.mul(.26).add(fine.mul(.30)).add(own.mul(.40)).add(.04)).mul(own.mul(.35).add(.8)), gap = smoothstep(0, .035, f).mul(smoothstep(1, .965, f))
  m.colorNode = wood.mul(gap.mul(.85).add(.15)); m.roughnessNode = float(.62).sub(ring.mul(.16)).add(gap.oneMinus().mul(.3)); return m
}
/** the wall: drawn again when the title letters are there */
function wall() {
  const W = 2048, H = 940, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), logo = Object.assign(new Image(), { src: 'assets/planet.svg' })
  const draw = () => {
    const a = g.createLinearGradient(0, 0, W, H); a.addColorStop(0, '#06121c'); a.addColorStop(.5, '#0b1f30'); a.addColorStop(1, '#0a0b1c'); g.fillStyle = a; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillStyle = '#ffffff10'; g.font = '700 30px Title, Roboto, sans-serif'; for (let j = 0; j < 9; j++) for (let i = -1; i < 7; i++) g.fillText('EUC PLANET', i * 350 + (j % 2) * 175 + 60, 60 + j * 104)
    for (const [x, w, col] of [[-40, 150, '#17b8d4'], [135, 60, '#7a6cf0'], [220, 24, '#e6b43a']]) for (const s of [0, 1]) { g.save(); if (s) { g.translate(W, H); g.rotate(Math.PI) } g.fillStyle = col; g.beginPath(); g.moveTo(x + 210, 0); g.lineTo(x + 210 + w, 0); g.lineTo(x + w - 90, H); g.lineTo(x - 90, H); g.fill(); g.restore() }
    if (logo.naturalWidth) g.drawImage(logo, 372, 82, 270, 270); g.font = '900 150px Title, Roboto, sans-serif'; const w = Math.min(1040, g.measureText('EUC PLANET').width), x0 = 665, t = g.createLinearGradient(x0, 0, x0 + w, 0); t.addColorStop(0, '#4fc3f7'); t.addColorStop(.34, '#80deea'); t.addColorStop(.36, '#ffffff'); t.addColorStop(1, '#dfe6ea'); g.fillStyle = t; g.textAlign = 'left'; g.fillText('EUC PLANET', x0, 220, 1040); g.textAlign = 'center'
    g.fillStyle = '#e6b43a'; g.fillRect(W / 2 - 520, 335, 1040, 7); g.font = '700 62px Title, Roboto, sans-serif'; g.fillText('RACE CIRCUIT', W / 2, 398, 900)
  }
  draw(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; document.fonts?.load('900 40px Title').then(() => { draw(); t.needsUpdate = true }).catch(() => {}); logo.onload = () => { draw(); t.needsUpdate = true }; const m = std(0xffffff, .42); m.colorNode = texture(t, uv()).rgb.mul(.95); m.emissiveNode = m.colorNode.mul(.5); return m          // lit from inside, the sun is behind it half the day
}
const digit = (n, high) => { const k = high / 14, s = new THREE.Shape(DIGITS[n].map(([x, y]) => new THREE.Vector2((x - 5 + (y - 7) * LEAN) * k, (y - 7) * k))); return new THREE.ExtrudeGeometry(s, { depth: .05, bevelThickness: .014, bevelSize: .012, bevelSegments: 2 }) }

/** parts for one podium, its front to +z */
export function podium() {
  const wood = [], out = [], black = [box(7.9, .14, 3.1, 0, 0, .1), box(7.6, 3.62, .1, 0, .1, -1.22)], F = .86, STEPS = [[1, 0, 1.30, 0xf0b93a, 1.0], [2, -1.92, .96, 0xd3d8dc, .74], [3, 1.92, .70, 0xc9793f, .53]]
  for (const [n, x, h, col, high] of STEPS) {
    const metal = std(col, .24, 1); wood.push(box(1.88, h, 1.7, x, .14, 0)); black.push(box(1.91, .05, 1.74, x, .14, 0)); const y = .14 + h
    out.push({ geo: join([digit(n, high).translate(x, .19 + h / 2, F), box(1.90, .045, .03, x, y - .045, F), box(1.90, .008, .07, x, y, F - .03)]), mat: metal })
  }
  wood.push(box(7.9, .14, .16, 0, 3.72, -1.2), box(.16, 3.72, .16, -3.87, .1, -1.2), box(.16, 3.72, .16, 3.87, .1, -1.2))
  return [{ geo: join(wood), mat: boards() }, { geo: join(black), mat: std(0x17191b, .6, .2) }, { geo: new THREE.PlaneGeometry(7.58, 3.48).translate(0, 1.98, -1.165), mat: wall() }, ...out]
}
