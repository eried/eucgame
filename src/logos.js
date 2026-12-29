// Our own two brands: Wolfy brings the food, EUC Shop sells the wheels. Drawn, not loaded: the phone, the courier's bag and the box of a new wheel all use these.
/** a wolf's head from the front, 100 units wide and high round 0,0. The eyes, the nose and the cuts in the fur stay open */
const half = [[0, -15], [9, -20], [17, -26], [35, -49], [41, -14], [40, 0], [48, 15], [36, 15], [38, 27], [26, 25], [15, 42], [7, 49], [0, 50]]
const holes = [[[9, 4], [27, -5], [25, 5], [15, 10]], [[24, -24], [32, -35], [34, -15], [28, -12]], [[28, 12], [17, 18], [10, 34], [20, 26]]]
export function wolf(g, x, y, size, color) {
  const k = size / 100; g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = color; g.beginPath(); [...half, ...half.slice(1, -1).reverse().map(([a, b]) => [-a, b])].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath()
  for (const h of holes) for (const s of [1, -1]) { h.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a * s, b)); g.closePath() }
  g.moveTo(-8, 33); g.lineTo(8, 33); g.lineTo(5, 39); g.lineTo(0, 42); g.lineTo(-5, 39); g.closePath(); g.fill('evenodd'); g.restore()
}
/** a wheel with a bolt through it, 100 units round 0,0. ink: the wheel, spark: the bolt. The gap between them is really open */
let spare; const BOLT = [[14, -58], [-30, 8], [-5, 8], [-14, 58], [30, -10], [5, -10]]
export function wheelBolt(g, x, y, size, ink, spark = ink) {
  const c = spare ||= document.createElement('canvas'), n = c.width = c.height = 512, q = c.getContext('2d'); q.setTransform(n / 124, 0, 0, n / 124, n / 2, n / 2); q.lineJoin = 'round'
  q.strokeStyle = ink; q.lineWidth = 13; q.beginPath(); q.arc(0, 0, 41, 0, 7); q.stroke();
  const bolt = () => { q.beginPath(); BOLT.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](...p)); q.closePath() }; q.globalCompositeOperation = 'destination-out'; q.lineWidth = 13; bolt(); q.stroke(); q.fill(); q.globalCompositeOperation = 'source-over'; q.fillStyle = q.strokeStyle = spark; q.lineWidth = 2; bolt(); q.fill(); q.stroke()
  const w = size * 1.24; g.drawImage(c, x - w / 2, y - w / 2, w, w)
}
