// What the game downloads, made small: art/ (the originals) -> public/assets (computers) and public/assets/low (phones).
//   pictures: AVIF for computers, half-size WebP for phones (linen keeps its size, its threads are too fine). A computer that cannot read AVIF takes the ones for phones
//   the sky that shiny things mirror: one small picture with everything in it that sky.js used to work out while loading
//   riders: points and triangles packed by meshoptimizer (src/mesh.js reads them), without the finest of the four versions: it differs by half a millimetre
// node tools/pack-art.mjs [tex|plants|sky|rider ...]
import fs from 'node:fs'
import sharp from 'sharp'
import { MeshoptEncoder as E } from 'meshoptimizer'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { DataUtils, FloatType } from 'three'
const OUT = 'public/assets/', LOW = OUT + 'low/', want = process.argv.slice(2), on = k => !want.length || want.includes(k); let was = 0, now = 0, low = 0
const size = f => fs.statSync(f).size, dir = d => fs.mkdirSync(d, { recursive: true })
const each = async (l, f) => { for (let i = 0; i < l.length; i += 6) await Promise.all(l.slice(i, i + 6).map(f)) }

const picture = async f => { // the paint loses less when it is squeezed than the relief does
  const m = await sharp('art/' + f).metadata(), relief = /_b?n\./.test(f), base = f.replace(/\.\w+$/, '')
  await sharp('art/' + f).avif({ quality: /crack/.test(f) ? 47 : /road/.test(f) ? 53 : relief ? 56 : m.hasAlpha ? 60 : 54, effort: 5, chromaSubsampling: '4:4:4' }).toFile(OUT + base + '.avif')
  { await sharp('art/' + f).resize(Math.round(m.width / (/linen/.test(f) ? 1 : 2))).webp({ quality: relief ? 84 : 78, alphaQuality: 90 }).toFile(LOW + base + '.webp'); low += size(LOW + base + '.webp') }
  was += size('art/' + f); now += size(OUT + base + '.avif') }
for (const d of ['tex', 'plants']) if (on(d)) { dir(OUT + d); dir(LOW + d); await each(fs.readdirSync('art/' + d).filter(f => /\.(jpg|webp)$/.test(f)).map(f => d + '/' + f), picture) }

if (on('sky')) {
  const s = sharp('art/sky.jpg'); await s.clone().resize(6144, 1632).avif({ quality: 62, effort: 5 }).toFile(OUT + 'sky.avif'); await s.clone().resize(4096, 1088).webp({ quality: 78 }).toFile(LOW + 'sky.webp')
  // the mirrored sky: as bright as the visible one and no point brighter than 3, golden hills below the horizon instead of pale haze, grey road further down. Stored as the square root, 255 = 3
  const l = new HDRLoader(); l.setDataType(FloatType); const b = fs.readFileSync('art/sky_1k.hdr'), { data: d, width: W, height: H } = l.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), px = Buffer.alloc(W * H * 3), ease = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  const GAIN = .56, CAP = 3, land = [.27, .205, .115], road = [.085, .075, .066]
  for (let y = 0; y < H; y++) { const el = 90 - (y + .5) / H * 180, g = ease(-el, -7, -1), r = ease(-el, 6, 28); for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, m = Math.max(d[i], d[i + 1], d[i + 2]) * GAIN, k = GAIN * (m > CAP ? CAP / m : 1); for (let c = 0; c < 3; c++) px[(y * W + x) * 3 + c] = Math.round(255 * Math.sqrt(Math.min(1, (d[i + c] * k * (1 - g) + (land[c] * (1 - r) + road[c] * r) * g) / CAP))) } }
  await sharp(px, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 92, smartSubsample: true, effort: 6 }).toFile(OUT + 'mirror.webp')
  was += size('art/sky.jpg') + size('art/sky_1k.hdr'); now += size(OUT + 'sky.avif') + size(OUT + 'mirror.webp'); low += size(LOW + 'sky.webp') + size(OUT + 'mirror.webp') }

/** puts the triangles of each version in a good order without mixing the versions, then numbers the points in the order they are used */
const sorted = (I, l) => { let at = 0; for (const n of l) { const c = I.slice(at, at + n), [m] = E.reorderMesh(c, true, true), back = new Uint32Array(m.length); m.forEach((to, i) => { if (to !== 0xffffffff) back[to] = i }); for (let i = 0; i < n; i++) I[at + i] = back[c[i]]; at += n } if (at !== I.length) throw new Error('versions do not add up'); return E.reorderMesh(I, false, true) }
if (on('rider')) { await E.ready; dir(OUT + 'rider')
  for (const name of ['rider', 'gio']) { const from = 1
    const b = fs.readFileSync(`art/rider/${name}.bin`), n = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + n).toString()), body = b.subarray(4 + n), head = {}, out = []; let off = 0; const add = a => { const o = off; out.push(Buffer.from(a)); off += a.length; return [o, a.length] }
    for (const k in H) { const h = H[k], cut = from ? h.l[0] : 0, I = new Uint32Array(h.t - cut); for (let i = 0; i < I.length; i++) I[i] = h.big ? body.readUInt32LE(h.i + (i + cut) * 4) : body.readUInt16LE(h.i + (i + cut) * 2)
      const parts = [[h.p, 8], [h.m, 4], ...(h.I === undefined ? [] : [[h.I, 4], [h.W, 4]]), ...(h.pat ? [[h.pat.p, 8]] : [])], st = parts.reduce((a, s) => a + s[1], 0), [map, used] = sorted(I, h.l.slice(from)), V = new Uint8Array(used * st)
      for (let i = 0; i < map.length; i++) if (map[i] !== 0xffffffff) { let o = map[i] * st; for (const [at, w] of parts) { V.set(body.subarray(at + i * w, at + i * w + w), o); o += w } }
      head[k] = { n: used, t: I.length, l: h.l.slice(from), mn: h.mn, sc: h.sc, st, bones: h.I !== undefined, pat: h.pat && { mn: h.pat.mn, sc: h.pat.sc }, v: add(E.encodeVertexBuffer(V, used, st)), i: add(E.encodeIndexBuffer(new Uint8Array(I.buffer), I.length, 4)) } }
    const hj = Buffer.from(JSON.stringify(head)), size4 = Buffer.alloc(4), to = `${OUT}rider/${name}.bin`; size4.writeUInt32LE(hj.length); fs.writeFileSync(to, Buffer.concat([size4, hj, ...out])); low += size(to); now += size(to); was += b.length } }
console.log(`originals ${(was / 1e6).toFixed(1)} MB, computers ${(now / 1e6).toFixed(1)} MB, phones ${(low / 1e6).toFixed(1)} MB`)
