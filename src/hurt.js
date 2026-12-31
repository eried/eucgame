// Where it hurt: the rider from the front and from behind, and every place that took a hit glows. The picture is worked out from his own mesh; 27 kB, fetched at the first fall.
import { clamp, smooth } from './util.js'
const W = 320, H = 460
/** where each part lies in the picture from the front and in the one from behind: x, y, how far its glow reaches */
const AT = { pelvis: [160, 218, 160, 238, 44], chest: [160, 128, 160, 136, 54], head: [160, 36, 160, 36, 38], uarmR: [92, 118, 225, 118, 36], farmR: [44, 186, 272, 182, 32], uarmL: [225, 116, 95, 118, 36], farmL: [274, 184, 47, 182, 32], thighR: [138, 278, 182, 292, 38], shinR: [133, 338, 188, 356, 34], footR: [133, 436, 196, 436, 26], thighL: [183, 278, 138, 292, 38], shinL: [187, 338, 132, 356, 34], footL: [186, 436, 124, 436, 26] }
const sheet = () => Object.assign(document.createElement('canvas'), { width: W * 2, height: H })
let base = null, mask = null, glow = null, asked = false
/** fetches the picture and paints the body in the colours of the card */
export function loadBody(done) {
  if (asked) return; asked = true; const im = new Image(); im.onload = () => { mask = sheet(); const m = mask.getContext('2d', { willReadFrequently: true }); m.drawImage(im, 0, 0); const d = m.getImageData(0, 0, W * 2, H), a = d.data
    for (let i = 0; i < a.length; i += 4) { const l = a[i] / 255, e = a[i + 1] / 255; a[i] = 24 + 74 * l + 40 * e; a[i + 1] = 30 + 88 * l + 100 * e; a[i + 2] = 44 + 112 * l + 118 * e } base = sheet(); base.getContext('2d').putImageData(d, 0, 0); glow = sheet(); done?.() }
  im.onerror = () => { asked = false }; im.src = 'assets/body.webp'
}
/** list: hits [{ part, v, back, age }]. back: 0 with the front, 1 with the back */
export function drawBody(g, x, y, h, list) {
  if (!base) return; const k = h / H, c = glow.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W * 2, H); c.globalCompositeOperation = 'lighter'
  for (const q of list) { const a = AT[q.part], s = clamp(q.v / 8.5), fresh = Math.exp(-q.age / .35); if (!a) continue; for (const e of [0, 1]) { const w = (e ? smooth(.15, .6, q.back) : smooth(.85, .4, q.back)) * (.42 + .58 * s), r = a[4] * (.72 + .5 * s + .35 * fresh), X = a[e * 2] + e * W, Y = a[e * 2 + 1]; if (w < .03) continue
    const G = c.createRadialGradient(X, Y, 0, X, Y, r); G.addColorStop(0, `rgba(255,${Math.round(70 + 150 * s)},${Math.round(20 + 90 * s * s)},${w})`); G.addColorStop(.35, `rgba(255,${Math.round(40 + 85 * s)},12,${w * .82})`); G.addColorStop(.7, `rgba(205,18,16,${w * .34})`); G.addColorStop(1, 'rgba(150,0,10,0)'); c.fillStyle = G; c.save(); c.beginPath(); c.rect(e * W, 0, W, H); c.clip(); c.fillRect(X - r, Y - r, r * 2, r * 2); c.restore() } }
  g.drawImage(base, x, y, W * 2 * k, h); g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .30; g.drawImage(glow, x, y, W * 2 * k, h); c.globalCompositeOperation = 'destination-in'; c.drawImage(mask, 0, 0); g.globalAlpha = 1; g.drawImage(glow, x, y, W * 2 * k, h); g.restore()
}
