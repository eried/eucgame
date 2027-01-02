// The wallpapers of the phone. Three are pictures (Erwin's cat and Erwin's robot among them), the rest is drawn here once and kept
const W = 405, H = 900, S = 2
const down = (g, ...c) => { const f = g.createLinearGradient(0, 0, W * .35, H); c.forEach((k, i) => f.addColorStop(i / (c.length - 1), k)); g.fillStyle = f; g.fillRect(0, 0, W, H) }
const glow = (g, x, y, r, c) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, c); f.addColorStop(1, c.slice(0, 7) + '00'); g.fillStyle = f; g.fillRect(0, 0, W, H) }
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
/** ride keeps the rider clear of the thumb. veil: how much it is darkened so that white words can be read */
export const WALLS = [
  { id: 'ride', name: 'On the road', pic: 'assets/tracks/rider-10.jpg', shift: -34, base: '#6b5a48', veil: 1 },
  { id: 'cat', name: 'The boss', pic: 'assets/walls/cat.webp', base: '#4a4434', veil: .45 },
  { id: 'robot', name: 'Robot', pic: 'assets/walls/robot.webp', base: '#2a0a14', veil: .45 },
  { id: 'hills', name: 'Hills', veil: .3, draw(g) {
    down(g, '#ffb56b', '#f2647a', '#7b3fa0'); disc(g, 286, 292, 62, '#ffe9b8')
    ;[['#d6527f', 390, 44, .013, 0], ['#a33d84', 474, 52, .011, 2.1], ['#6d2f7c', 566, 46, .014, 4], ['#43235f', 664, 50, .010, .8], ['#251842', 768, 34, .013, 3]].forEach(([c, y, a, f, p]) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 5) g.lineTo(x, y + Math.sin(x * f + p) * a + Math.sin(x * f * 2.7 + p * 2) * a * .28); g.lineTo(W, H); g.fill() })
  } },
  { id: 'arcs', name: 'Arcs', veil: .25, draw(g) {
    g.fillStyle = '#12343b'; g.fillRect(0, 0, W, H); const ring = (x, y, C) => C.forEach((c, i) => disc(g, x, y, 250 - i * 46, c)); ring(W + 10, 330, ['#e07a3f', '#f2b84b', '#f4e3c1', '#2a7f7a', '#12343b']); ring(-20, 760, ['#1f5e63', '#2a7f7a', '#f2b84b', '#d9532c', '#7d2a2a'])
  } },
  { id: 'dawn', name: 'Dawn', veil: .25, draw(g) { down(g, '#2b2f77', '#8a4b9c', '#f0776c', '#ffc27a') } },
  { id: 'fjord', name: 'Fjord', veil: .25, draw(g) { down(g, '#0b2c4a', '#0f6a86', '#2bb3a3', '#0d3b4f') } },
  { id: 'aurora', name: 'Northern lights', veil: .2, draw(g) { down(g, '#050b1e', '#0a1a35', '#060a18'); g.globalCompositeOperation = 'lighter'; glow(g, 90, 260, 300, '#19c98a90'); glow(g, 330, 400, 280, '#2a7bd880'); glow(g, 190, 610, 300, '#8a35c870'); g.globalCompositeOperation = 'source-over' } },
  { id: 'night', name: 'Midnight', veil: .1, draw(g) { down(g, '#1c2233', '#0c0f18', '#05060a'); glow(g, 320, 120, 380, '#3d57a050') } },
  { id: 'wheels', name: 'Wheels', veil: .2, draw(g) {
    g.fillStyle = '#17324d'; g.fillRect(0, 0, W, H); for (let j = -1; j < 10; j++) for (let i = -1; i < 5; i++) { const c = ['#2b5575', '#1f6a70', '#3a4f7c'][(i + j * 2 + 9) % 3]; g.save(); g.translate(i * 104 + (j % 2 ? 78 : 26), j * 104 + 40); g.rotate(((i * 7 + j * 5) % 5 - 2) * .10); g.lineWidth = 9; g.strokeStyle = c; g.beginPath(); g.arc(0, 8, 23, 0, 7); g.stroke(); g.fillStyle = c; g.beginPath(); g.roundRect(-15, -32, 30, 46, [10, 10, 15, 15]); g.fill(); g.lineWidth = 4; g.beginPath(); g.roundRect(-8, -42, 16, 14, 5); g.stroke(); g.fillStyle = '#17324d'; g.fillRect(-9, 11, 18, 4); g.beginPath(); g.roundRect(-8, -24, 16, 5, 2.5); g.fill(); g.restore() }
  } },
  { id: 'tread', name: 'Tyre tread', veil: .1, draw(g) {
    g.fillStyle = '#1b1d21'; g.fillRect(0, 0, W, H); g.lineJoin = 'miter'; for (let j = -2; j < 24; j++) for (let i = 0; i < 5; i++) { const x = i * 81, y = j * 42 + (i % 2) * 21; g.fillStyle = (i + j) % 4 ? '#292c32' : '#31353c'; g.beginPath(); g.moveTo(x + 4, y + 26); g.lineTo(x + 40, y); g.lineTo(x + 77, y + 26); g.lineTo(x + 77, y + 50); g.lineTo(x + 40, y + 24); g.lineTo(x + 4, y + 50); g.fill() } g.fillStyle = '#ff7a1a'; g.fillRect(318, 0, 7, H)
  } },
  { id: 'knobby', name: 'Knobby tyre', veil: .1, draw(g) {
    g.fillStyle = '#0c0d0f'; g.fillRect(0, 0, W, H); let n = 7; const r = () => (n = n * 16807 % 2147483647) / 2147483647, way = (P, d) => { g.beginPath(); P.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x + d, y + d * 1.5)); g.closePath() }
    const knob = (x, y, w, h, lean, cuts) => { const P = [[x - w / 2 + 7, y - h / 2 + lean], [x + w / 2 - 7, y - h / 2 - lean], [x + w / 2, y - h / 2 - lean + 8], [x + w / 2 - 3, y + h / 2 - lean - 5], [x + w / 2 - 12, y + h / 2 - lean], [x - w / 2 + 9, y + h / 2 + lean], [x - w / 2, y + h / 2 + lean - 9]], f = g.createLinearGradient(x - w * .4, y - h * .6, x + w * .3, y + h * .6), k = r() * 6 | 0; way(P, 7); g.fillStyle = '#040405'; g.fill(); way(P, 3); g.fillStyle = '#15161a'; g.fill()
      f.addColorStop(0, `rgb(${64 + k},${67 + k},${73 + k})`); f.addColorStop(.5, `rgb(${44 + k},${46 + k},${51 + k})`); f.addColorStop(1, '#25272b'); way(P, 0); g.fillStyle = f; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#7c818a70'; g.beginPath(); g.moveTo(...P[6]); g.lineTo(...P[0]); g.lineTo(...P[1]); g.stroke()
      g.save(); way(P, 0); g.clip(); for (let i = 0; i < cuts; i++) { const t = (i + 1) / (cuts + 1), a = x - w / 2 + w * t; g.lineWidth = 3; g.strokeStyle = '#101114'; g.beginPath(); g.moveTo(a - 5, y - h * .30); g.lineTo(a + 5, y + h * .30); g.stroke(); g.lineWidth = 1; g.strokeStyle = '#70757e60'; g.beginPath(); g.moveTo(a - 2.6, y - h * .30); g.lineTo(a + 7.4, y + h * .30); g.stroke() } for (let i = 0; i < w * h / 26; i++) { g.fillStyle = r() < .5 ? '#00000026' : '#ffffff10'; g.fillRect(x + (r() - .5) * w, y + (r() - .5) * h * 1.3, 1.5, 1.5) } g.restore() }
    for (let y = -60; y < H + 90; y += 128) { knob(150, y, 104, 70, 9, 2); knob(255, y + 64, 104, 70, -9, 2); knob(262, y - 1, 74, 34, -6, 0); knob(143, y + 65, 74, 34, 6, 0); knob(44, y + 32, 78, 84, 5, 1); knob(361, y + 96, 78, 84, -5, 1); knob(40, y + 97, 62, 26, 3, 0); knob(365, y + 33, 62, 26, -3, 0) }
    const f = g.createLinearGradient(0, 0, W, 0); f.addColorStop(0, '#000000b8'); f.addColorStop(.25, '#00000020'); f.addColorStop(.6, '#00000000'); f.addColorStop(1, '#000000a0'); g.fillStyle = f; g.fillRect(0, 0, W, H); glow(g, 190, 250, 420, '#ffdcae1c')
  } },
  { id: 'confetti', name: 'Confetti', veil: .3, draw(g) {
    g.fillStyle = '#3a2a6b'; g.fillRect(0, 0, W, H); let n = 11; const r = () => (n = n * 16807 % 2147483647) / 2147483647, C = ['#ff5d73', '#ffc845', '#33d1b2', '#5aa9ff', '#f7f1ff']; for (let j = 0; j < 16; j++) for (let i = 0; i < 7; i++) { g.save(); g.translate((i + .2 + r() * .6) * W / 7, (j + .2 + r() * .6) * H / 16); g.rotate(r() * 6.3); g.globalAlpha = .42; const k = r() * 4 | 0, c = g.fillStyle = g.strokeStyle = C[r() * 5 | 0]; g.lineWidth = 5; g.lineCap = 'round'; if (k === 0) disc(g, 0, 0, 7, c); else if (k === 1) g.fillRect(-12, -4, 24, 8); else if (k === 2) { g.beginPath(); g.moveTo(0, -10); g.lineTo(10, 8); g.lineTo(-10, 8); g.fill() } else { g.beginPath(); g.arc(0, 0, 10, 0, 3.6); g.stroke() } g.restore() }
  } }
]
const made = {}
/** paint one into a box, cut to fill it. pic: loads a picture, null until it is there */
export function wall(g, id, pic, x = 0, y = 0, w = W, h = H) {
  const a = WALLS.find(q => q.id === id) || WALLS[0]; let p
  if (a.pic) { p = pic(a.pic); if (!p) { g.fillStyle = a.base; g.fillRect(x, y, w, h); return a } }
  else if (!(p = made[a.id])) { p = made[a.id] = Object.assign(document.createElement('canvas'), { width: W * S, height: H * S }); const c = p.getContext('2d'); c.scale(S, S); a.draw(c) }
  const pw = p.naturalWidth || p.width, ph = p.naturalHeight || p.height, k = Math.max(w / pw, h / ph), sw = w / k, sh = h / k, off = (a.shift || 0) * (h / H) / k; g.drawImage(p, Math.min(pw - sw, Math.max(0, (pw - sw) / 2 - off)), (ph - sh) / 2, sw, sh, x, y, w, h); return a
}
