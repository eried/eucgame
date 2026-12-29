// What is painted on the race circuit and where: distances, a podium, arrows before the bends, the places on the grid. One sheet of pictures, laid on the tarmac by the road's own shader (terrain.js), so it wears like the rest of the paint.
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { BENDS } from './roadside.js'

export const LINE = 60, COLS = 4, ROWS = 3, WIDE = 9, LONG = 9       // the start line (road metre); the sheet's cells; a picture is so many metres wide and long
/** road metre of a distance into the lap */
export const lap = m => (LINE + m + R.N) % R.N
const NAMES = ['1 KM', '2 KM', '3 KM', '500 M', '200 M', '100 M', 'podium', 'left', 'right', 'grid', 'START', 'FINISH']
/** [{ k: picture, s: its middle }] in no order; never two on top of each other */
export const PAINT = R.PLACE.paint !== 'race' ? [] : (() => {
  const l = [], put = (name, s) => { s = (Math.round(s) + R.N) % R.N; if (l.every(q => { const d = Math.abs(q.s - s); return Math.min(d, R.N - d) > LONG + 5 })) l.push({ k: NAMES.indexOf(name), s }) }
  put('grid', LINE - 8); put('FINISH', LINE - 24); put('START', LINE + 16); for (const k of [1, 2, 3]) put(k + ' KM', lap(k * 1000)); for (const m of [500, 200, 100]) put(m + ' M', lap(-m))
  for (const s of [LINE + 60, 640, 1390, 2290, 2560, 3270]) put('podium', s)
  BENDS.forEach((b, i) => { const w = BENDS[(i || BENDS.length) - 1]; if ((b.a - w.e + R.N) % R.N > 62) for (const d of [30, 48]) put(b.c > 0 ? 'right' : 'left', b.a - d) }); return l
})()
/** for the road's points: metres past the middle of the nearest picture, which one, and 1 if there is one: between two points of the road only a full 1 counts */
export const paintAt = s => { for (const q of PAINT) { let d = s - q.s; if (d > R.N / 2) d -= R.N; if (d < -R.N / 2) d += R.N; if (Math.abs(d) <= LONG / 2 + 2) return [d, q.k, 1] } return [0, 0, 0] }

export function paintSheet() {
  const S = 512, c = document.createElement('canvas'); c.width = COLS * S; c.height = ROWS * S; const g = c.getContext('2d'), W = '#eceae2', words = (t, x, y, w, h, color = W) => { g.save(); g.fillStyle = color; g.font = '900 100px Roboto, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(t), a = m.actualBoundingBoxAscent; g.translate(x, y + h / 2); g.scale(w / m.width, h / a); g.fillText(t, 0, 0); g.restore() }
  const checks = (x, y, w, n) => { for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { g.fillStyle = (i + j) % 2 ? '#111' : W; g.fillRect(x + i * w / n, y + j * w / n, w / n + .5, w / n + .5) } }
  NAMES.forEach((n, i) => { g.save(); g.beginPath(); g.rect(i % COLS * S, (i / COLS | 0) * S, S, S); g.clip(); g.translate(i % COLS * S, (i / COLS | 0) * S)
    if (/ K?M$/.test(n)) { words(n, 256, 262, 370, 250); checks(40, 440, 432, 24) }                                              // long letters: they are read from far away and low
    else if (n === 'START' || n === 'FINISH') words(n, 256, 256, 440, 300)
    else if (n === 'podium') [[256, 60, '#e0a81c', '1'], [116, 150, '#b9bec4', '2'], [396, 205, '#a8622c', '3']].forEach(([x, y, col, t]) => { g.fillStyle = col; g.fillRect(x - 66, y, 132, 470 - y); g.strokeStyle = W; g.lineWidth = 7; g.strokeRect(x - 66, y, 132, 470 - y); words(t, x, y + 50 + (420 - y) / 2, 52, (420 - y) * .72, '#14130f') })
    else if (n === 'grid') [[136, 150, '1'], [376, 240, '2'], [136, 370, '3']].forEach(([x, y, t]) => { g.strokeStyle = W; g.lineWidth = 9; g.beginPath(); g.moveTo(x - 74, y + 46); g.lineTo(x - 74, y - 56); g.lineTo(x + 74, y - 56); g.lineTo(x + 74, y + 46); g.stroke(); words(t, x, y + 6, 34, 72) })
    else { if (n === 'left') { g.translate(S, 0); g.scale(-1, 1) } g.translate(68, 0); g.strokeStyle = g.fillStyle = W; g.lineWidth = 46; g.beginPath(); g.moveTo(120, 470); g.lineTo(120, 270); g.quadraticCurveTo(120, 160, 215, 160); g.stroke(); g.beginPath(); g.moveTo(210, 56); g.lineTo(330, 160); g.lineTo(210, 264); g.fill() }
    g.restore() })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t
}
