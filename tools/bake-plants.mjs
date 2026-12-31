// Turns the heavy polyhaven plants and rocks into light game meshes in public/assets.
// Usage: node tools/bake-plants.mjs [id ...]
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import sharp from 'sharp'
const { chromium } = createRequire(import.meta.url)('playwright')

const OUT = 'art/plants', GEO = 'public/assets/plants'; for (const d of [OUT, GEO]) fs.mkdirSync(d, { recursive: true })   // pictures go to art/, run pack-art.mjs after this; shapes are ready for the game
const M = id => `/.cache/models/${id}/${id}.gltf`
const PLANTS = {
  fir_a: { url: M('fir_tree_01'), node: 'fir_tree_01_a_LOD0', trunk: 'fir_tree_01_trunk_a', cards: 128, grid: 16, tile: 128, bark: 'fir_tree_01/textures/fir_tree_01_trunk_a' },
  fir_b: { url: M('fir_tree_01'), node: 'fir_tree_01_b_LOD0', trunk: 'fir_tree_01_trunk_b', cards: 128, grid: 16, tile: 128, bark: 'fir_tree_01/textures/fir_tree_01_trunk_b' },
  oak_a: { url: M('island_tree_02'), node: 'island_tree_02_LOD0', trunk: 'island_tree_02', cards: 128, grid: 16, tile: 128, bark: 'island_tree_02/textures/island_tree_02' },
  oak_b: { url: M('tree_small_02'), node: 'tree_small_02_LOD0', trunk: 'tree_small_02_trunk', cards: 128, grid: 16, tile: 128, bark: 'tree_small_02/textures/tree_small_02' },
  bush_a: { url: M('searsia_lucida'), node: 'searsia_lucida_b_LOD0', cards: 32, grid: 8, tile: 128 },
  bush_b: { url: M('shrub_02'), node: 'shrub_02_b', cards: 32, grid: 8, tile: 128 },
  bush_c: { url: M('wild_rooibos_bush'), node: 'wild_rooibos_bush_a', cards: 32, grid: 8, tile: 128 }
}
const ROCKS = { rock_a: ['boulder_01', 900], rock_b: ['namaqualand_boulder_02', 900], rock_c: ['namaqualand_boulder_05', 900] }
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', gltf: 'application/json', jpg: 'image/jpeg' }

const srv = http.createServer((q, s) => {
  const f = '.' + decodeURIComponent(q.url.split('?')[0])
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end() }
  s.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(s)
}).listen(0)
const only = process.argv.slice(2), want = id => !only.length || only.includes(id)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage(); page.on('pageerror', e => console.log(e.message)); page.on('console', m => m.type() === 'error' && console.log(m.text()))
await page.goto(`http://localhost:${srv.address().port}/tools/bake.html`); await page.waitForFunction('window.ready')

// halve with alpha coverage, then bleed colours into the empty pixels so mips stay clean
function halve(px, W, alphaFrom) {
  const w = W / 2, o = new Uint8Array(w * w * 4), a = alphaFrom || px
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, n = 0
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = ((y * 2 + j) * W + x * 2 + i) * 4; if (a[k + 3]) { r += px[k]; g += px[k + 1]; b += px[k + 2]; n++ } }
    const k = (y * w + x) * 4; if (n) { o[k] = r / n; o[k + 1] = g / n; o[k + 2] = b / n; o[k + 3] = n * 63.75 }
  }
  return o
}
function bleed(o, w, tile) {
  let fill = new Uint8Array(w * w); for (let i = 0; i < w * w; i++) fill[i] = o[i * 4 + 3] > 0
  for (let pass = 0; pass < 24; pass++) {
    const nf = fill.slice()
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (fill[i]) continue
      let r = 0, g = 0, b = 0, n = 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= w || ((X / tile) | 0) !== ((x / tile) | 0) || ((Y / tile) | 0) !== ((y / tile) | 0)) continue; const j = Y * w + X; if (fill[j]) { r += o[j * 4]; g += o[j * 4 + 1]; b += o[j * 4 + 2]; n++ } }
      if (n) { o[i * 4] = r / n; o[i * 4 + 1] = g / n; o[i * 4 + 2] = b / n; nf[i] = 1 }
    }
    fill = nf
  }
  return o
}
const save = (id, r) => fs.writeFileSync(`${GEO}/${id}.glb`, Buffer.from(r.glb, 'base64'))

for (const id in ROCKS) if (want(id)) {
  const [m, tris] = ROCKS[id], r = await page.evaluate(([u, t]) => rock(u, t), [M(m), tris]); save(id, r)
  const t = `.cache/models/${m}/textures/${m}`
  await sharp(`${t}_diff_1k.jpg`).jpeg({ quality: 82 }).toFile(`${OUT}/${id}_d.jpg`); await sharp(`${t}_nor_gl_1k.jpg`).jpeg({ quality: 82 }).toFile(`${OUT}/${id}_n.jpg`)
  console.log(id, r.tris, 'tris', JSON.stringify(r.box))
}
for (const id in PLANTS) if (want(id)) {
  const spec = PLANTS[id], t0 = Date.now(), r = await page.evaluate(s => plant(s), spec); save(id, r)
  const A = Buffer.from(r.albedo, 'base64'), N = Buffer.from(r.normal, 'base64'), w = r.size / 2
  const raw = { raw: { width: w, height: w, channels: 4 } }
  await sharp(bleed(halve(A, r.size), w, spec.tile), raw).flip().webp({ quality: 84, alphaQuality: 90, exact: true }).toFile(`${OUT}/${id}_d.webp`)
  await sharp(bleed(halve(N, r.size, A), w, spec.tile), raw).flip().removeAlpha().resize(w / 2).jpeg({ quality: 84 }).toFile(`${OUT}/${id}_n.jpg`)
  if (spec.bark) for (const [k, s] of [['diff', 'bd'], ['nor_gl', 'bn']]) await sharp(`.cache/models/${spec.bark}_${k}_1k.jpg`).resize(512).jpeg({ quality: 80 }).toFile(`${OUT}/${id}_${s}.jpg`)
  console.log(id, r.quads, 'cards', r.trunk, 'trunk tris', ((Date.now() - t0) / 1000).toFixed(1) + 's')
}
await browser.close(); srv.close()
