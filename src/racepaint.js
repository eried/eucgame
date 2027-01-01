// What is painted on the race circuit and where: distances, a podium, arrows before the bends, the places on the grid. One sheet of pictures, laid on the tarmac by the road's own shader (terrain.js), so it wears like the rest of the paint.
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { BENDS } from './roadside.js'
import { DIGITS, LEAN } from './podium.js'

export const LINE = 60, COLS = 4, ROWS = R.CITY ? 1 : 4, WIDE = 9, LONG = 9       // the start line (road metre); the sheet's cells; a picture is so many metres wide and long
/** road metre of a distance into the lap */
export const lap = m => (LINE + m + R.N) % R.N
const NAMES = ['1 KM', '2 KM', '3 KM', '4 KM', '500 M', '200 M', '100 M', 'podium', 'left', 'right', 'grid', 'START', 'FINISH', 'chalk0', 'chalk1', 'chalk2']
/** [{ k: picture, s: its middle }] in no order; never two on top of each other */
const CITY = R.CITY && ['zebra', 'left', 'right', 'bus']
export const PAINT = CITY ? (() => { // a crossing on every street that is long enough, arrows before the corners
  const l = [], put = (n, s) => l.push({ k: CITY.indexOf(n), s: (Math.round(s) + R.N) % R.N })
  BENDS.forEach((b, i) => { const w = BENDS[(i || BENDS.length) - 1], room = (b.a - w.e + R.N) % R.N; if (room > 50) put('zebra', b.a - 15); if (room > 85) put(b.c > 0 ? 'right' : 'left', b.a - 34); if (room > 400) for (const d of [.3, .55, .8]) put('zebra', b.a - room * d) }); return l
})() : R.PLACE.paint !== 'race' ? [] : (() => {
  const l = [], put = (name, s) => { s = (Math.round(s) + R.N) % R.N; if (l.every(q => { const d = Math.abs(q.s - s); return Math.min(d, R.N - d) > LONG + 5 })) l.push({ k: NAMES.indexOf(name), s }) }
  put('grid', LINE - 8); put('FINISH', LINE - 24); put('START', LINE + 16); for (const k of [1, 2, 3, 4]) put(k + ' KM', lap(k * 1000)); for (const m of [500, 200, 100]) put(m + ' M', lap(-m))
  for (const s of [LINE + 60, ...[.17, .3, .47, .66, .9].map(t => t * R.N)]) if (s < R.N - 60) put('podium', s)
  BENDS.forEach((b, i) => { const w = BENDS[(i || BENDS.length) - 1]; if ((b.a - w.e + R.N) % R.N > 62) for (const d of [30, 48]) put(b.c > 0 ? 'right' : 'left', b.a - d) })
  for (let s = 640, k = 0; s < R.N - 100; s += 131, k++) put('chalk' + k % 3, s); return l      // what the fans have painted on the road
})()
/** for the road's points: metres past the middle of the nearest picture, which one, and 1 if there is one: between two points of the road only a full 1 counts */
export const paintAt = s => { for (const q of PAINT) { let d = s - q.s; if (d > R.N / 2) d -= R.N; if (d < -R.N / 2) d += R.N; if (Math.abs(d) <= LONG / 2 + 2) return [d, q.k, 1] } return [0, 0, 0] }

export function paintSheet() {
  const S = 512, c = document.createElement('canvas'); c.width = COLS * S; c.height = ROWS * S; const g = c.getContext('2d'), W = '#eceae2', words = (t, x, y, w, h, color = W) => { g.save(); g.fillStyle = color; g.font = '100px Russo, Roboto, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const m = g.measureText(t), a = m.actualBoundingBoxAscent; g.translate(x, y + h / 2); g.scale(w / m.width, h / a); g.fillText(t, 0, 0); g.restore() }
  const checks = (x, y, w, n) => { for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { g.fillStyle = (i + j) % 2 ? '#111' : W; g.fillRect(x + i * w / n, y + j * w / n, w / n + .5, w / n + .5) } }
  ;(CITY || NAMES).forEach((n, i) => { g.save(); g.beginPath(); g.rect(i % COLS * S, (i / COLS | 0) * S, S, S); g.clip(); g.translate(i % COLS * S, (i / COLS | 0) * S)
    if (n === 'zebra') { g.fillStyle = W; for (let x = -4; x < 4; x++) g.fillRect(256 + (x + .25) * 512 / WIDE, 150, 512 / WIDE * .5, 212) }
    else if (/ K?M$/.test(n)) { words(n, 256, 262, 370, 250); checks(40, 440, 432, 24) }                                              // long letters: they are read from far away and low
    else if (n === 'START' || n === 'FINISH') words(n, 256, 256, 440, 300)
    else if (n === 'podium') [[256, 92, '#f0b52a', 1], [98, 210, '#d5dade', 2], [414, 290, '#d47a38', 3]].forEach(([x, y, col, t]) => {     // the steps as outlines, the numbers of the real one standing on them
      const h = 200, k = h / 14, w = k * 1.02, path = (dx, dy) => { g.beginPath(); DIGITS[t].forEach(([a, b], q) => g[q ? 'lineTo' : 'moveTo'](x + dx + (a - 5 + (b - 7) * LEAN) * w * .82, y + h - 24 + dy - b * k)); g.closePath() }
      g.fillStyle = col; path(0, 0); g.fill(); g.strokeStyle = W; g.lineWidth = 4; path(0, 0); g.stroke(); g.fillStyle = col; g.fillRect(x - 74, y + h - 8, 148, 16); for (let q = y + h + 18; q < 500; q += 22) { g.globalAlpha = 1 - (q - y - h) / 330; g.fillRect(x - 74, q, 148, 10) } g.globalAlpha = 1 })
    else if (/^chalk/.test(n)) [[['GO LANDY', 250, 120, 380, 84, '#eceae2', -.05], ['NO', 110, 300, 120, 110, '#e9d23a', .1], ['TILTBACK', 338, 420, 290, 70, '#eceae2', .04]], [['OVERLEAN', 260, 130, 400, 80, '#5cc8e8', .04], ['CLUB', 200, 240, 190, 80, '#5cc8e8', -.03], ['<3', 410, 380, 90, 90, '#e86a5a', .2]], [['SEND', 170, 150, 240, 120, '#eceae2', -.08], ['IT', 380, 250, 110, 130, '#eceae2', .06], ['14S', 180, 390, 150, 70, '#e9a23a', .05]]][+n[5]].forEach(([t, x, y, w, h, c, a]) => { g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = .8; words(t, 0, 0, w, h, c); g.restore() })
    else if (n === 'grid') [[136, 150, '1'], [376, 240, '2'], [136, 370, '3']].forEach(([x, y, t]) => { g.strokeStyle = W; g.lineWidth = 9; g.beginPath(); g.moveTo(x - 74, y + 46); g.lineTo(x - 74, y - 56); g.lineTo(x + 74, y - 56); g.lineTo(x + 74, y + 46); g.stroke(); words(t, x, y + 6, 34, 72) })
    else { if (CITY) { g.translate(256 + R.LANE / WIDE * 512, 256); g.scale(.40, .62); g.translate(-256, -256) }      // in a street the arrow lies in the rider's own lane
      if (n === 'left') { g.translate(S, 0); g.scale(-1, 1) } g.translate(68, 0); g.strokeStyle = g.fillStyle = W; g.lineWidth = 46; g.beginPath(); g.moveTo(120, 470); g.lineTo(120, 270); g.quadraticCurveTo(120, 160, 215, 160); g.stroke(); g.beginPath(); g.moveTo(210, 56); g.lineTo(330, 160); g.lineTo(210, 264); g.fill() }
    g.restore() })
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t
}
