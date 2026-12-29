// Our own two brands: Matfart brings the food (a fork with wings), Hjultema sells the wheels (a wheel in a shopping bag). Drawn, not loaded: the phone, the courier's bag and the box of a new wheel all use these.
let spare
/** draws f(q) in one colour on a spare canvas, 100 units round 0,0, and puts it on g. In f, cut(true) makes holes that are really open */
function stamp(g, x, y, size, color, f) {
  const c = spare ||= document.createElement('canvas'), n = c.width = c.height = 512, q = c.getContext('2d'); q.setTransform(n / 110, 0, 0, n / 110, n / 2, n / 2); q.lineCap = q.lineJoin = 'round'; q.fillStyle = q.strokeStyle = color
  f(q, on => { q.globalCompositeOperation = on ? 'destination-out' : 'source-over' }); const w = size * 1.1; g.drawImage(c, x - w / 2, y - w / 2, w, w)
}
/** a fork with two wings, 100 units high */
export function wingFork(g, x, y, size, color) {
  stamp(g, x, y, size, color, (q, cut) => {
    for (const s of [1, -1]) { q.save(); q.translate(s * 2.5, -22.5); q.scale(s * 1.05, 1.05); q.beginPath(); q.moveTo(0, 6); q.bezierCurveTo(2, -14, 18, -24, 42, -24); q.bezierCurveTo(40, -16, 35, -13, 31, -12); q.bezierCurveTo(35, -9, 31, -3, 24, -3); q.bezierCurveTo(26, 1, 19, 7, 0, 6); q.fill(); q.restore() }
    q.scale(1.35, 1.35); q.beginPath(); q.moveTo(-9, -34); q.lineTo(-9, -17); q.arc(0, -17, 9, Math.PI, 0, true); q.lineTo(9, -34); q.moveTo(0, -34); q.lineTo(0, 34); cut(true); q.lineWidth = 12; q.stroke(); cut(false); q.lineWidth = 5.5; q.stroke()
  })
}
/** a shopping bag with a wheel cut out of it, 100 units high */
export function wheelBag(g, x, y, size, color) {
  stamp(g, x, y, size, color, (q, cut) => {
    const disc = r => { q.beginPath(); q.arc(0, 18, r, 0, 7); q.fill() }; q.beginPath(); q.moveTo(-41, -17); q.lineTo(41, -17); q.lineTo(46, 50); q.lineTo(-46, 50); q.closePath(); q.fill()
    q.lineCap = 'butt'; q.lineWidth = 7.7; q.beginPath(); q.moveTo(-19, -8); q.lineTo(-19, -27); q.arc(0, -27, 19, Math.PI, 0); q.lineTo(19, -8); q.stroke()
    cut(true); disc(21.8); q.lineWidth = 3.6; q.setLineDash([4.565, 4.565]); q.beginPath(); q.arc(0, 18, 21.8, 0, 7); q.stroke(); q.setLineDash([]); cut(false); disc(13.9); cut(true); disc(4.4); cut(false)
  })
}
