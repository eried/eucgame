// Where it hurt: the rider as a glass body, and every place that took a hit glows inside it. The picture is worked out from his own mesh; it is fetched at the first fall.
import { clamp } from './util.js'
const W = 320, H = 460
/** where each part lies in the picture: x, y, how far its glow reaches along and across, and how the part is turned */
const AT = { pelvis: [160, 222, 62, 50, 0], chest: [160, 132, 64, 62, 0], head: [160, 37, 46, 46, 0], uarmR: [90, 121, 58, 40, 2.2], farmR: [45, 187, 58, 36, 2.1], uarmL: [227, 119, 58, 40, .94], farmL: [273, 185, 58, 36, 1.04], thighR: [138, 282, 66, 40, 1.57], shinR: [133, 352, 66, 38, 1.57], footR: [133, 432, 36, 34, 1.57], thighL: [183, 282, 66, 40, 1.57], shinL: [187, 352, 66, 38, 1.57], footL: [186, 432, 36, 34, 1.57] }
const sheet = () => Object.assign(document.createElement('canvas'), { width: W, height: H })
let base = null, mask = null, glow = null, asked = false
/** fetches the picture and makes glass of it: clear in the middle, bright where it turns away */
export function loadBody(done) {
  if (asked) return; asked = true; const im = new Image(); im.onload = () => { mask = sheet(); const m = mask.getContext('2d', { willReadFrequently: true }); m.drawImage(im, 0, 0); const d = m.getImageData(0, 0, W, H), a = d.data
    for (let i = 0; i < a.length; i += 4) { const l = a[i] / 255, e = a[i + 1] / 255; a[i] = 30 + 90 * e; a[i + 1] = 110 + 140 * e; a[i + 2] = 150 + 105 * e; a[i + 3] *= Math.min(1, .12 + .10 * l + .9 * e) } base = sheet(); base.getContext('2d').putImageData(d, 0, 0); glow = sheet(); done?.() }
  im.onerror = () => { asked = false }; im.src = 'assets/body.webp'
}
/** list: hits [{ part, v, age }] */
export function drawBody(g, x, y, h, list) {
  if (!base) return; const w = h * W / H, c = glow.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter'
  for (const q of list) { const a = AT[q.part], s = clamp(q.v / 8.5), k = (.82 + .32 * s) * (1 + .3 * Math.exp(-q.age / .35)), p = .22 + .70 * s; if (!a) continue
    const G = c.createRadialGradient(0, 0, 0, 0, 0, 1); G.addColorStop(0, `rgba(255,${70 + 150 * s | 0},${20 + 90 * s * s | 0},${p})`); G.addColorStop(.3, `rgba(255,${45 + 95 * s | 0},14,${p * .9})`); G.addColorStop(.65, `rgba(225,26,16,${p * .55})`); G.addColorStop(1, 'rgba(150,0,10,0)')
    c.save(); c.translate(a[0], a[1]); c.rotate(a[4]); c.scale(a[2] * k, a[3] * k); c.fillStyle = G; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore() }
  g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .28; g.drawImage(glow, x, y, w, h); c.globalCompositeOperation = 'destination-in'; c.drawImage(mask, 0, 0); g.globalAlpha = 1; g.drawImage(glow, x, y, w, h); g.drawImage(base, x, y, w, h); g.restore()
}
