// Turns the heavy polyhaven rocks into light game meshes in public/assets, and takes the bark of two trees.
// Usage: node tools/bake-plants.mjs [id ...]
import fs from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import sharp from 'sharp'
const { chromium } = createRequire(import.meta.url)('playwright')

const OUT = 'art/plants', GEO = 'public/assets/plants'; for (const d of [OUT, GEO]) fs.mkdirSync(d, { recursive: true })   // pictures go to art/, run pack-art.mjs after this; shapes are ready for the game
const M = id => `/.cache/models/${id}/${id}.gltf`
const BARK = { fir_a: 'fir_tree_01/textures/fir_tree_01_trunk_a', oak_a: 'island_tree_02/textures/island_tree_02' }       // the trees themselves are grown in src/trees.js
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

const save = (id, r) => fs.writeFileSync(`${GEO}/${id}.glb`, Buffer.from(r.glb, 'base64'))

for (const id in ROCKS) if (want(id)) {
  const [m, tris] = ROCKS[id], r = await page.evaluate(([u, t]) => rock(u, t), [M(m), tris]); save(id, r)
  const t = `.cache/models/${m}/textures/${m}`
  await sharp(`${t}_diff_1k.jpg`).jpeg({ quality: 82 }).toFile(`${OUT}/${id}_d.jpg`); await sharp(`${t}_nor_gl_1k.jpg`).jpeg({ quality: 82 }).toFile(`${OUT}/${id}_n.jpg`)
  console.log(id, r.tris, 'tris', JSON.stringify(r.box))
}
for (const id in BARK) if (want(id)) for (const [k, s] of [['diff', 'bd'], ['nor_gl', 'bn']]) await sharp(`.cache/models/${BARK[id]}_${k}_1k.jpg`).resize(512).jpeg({ quality: 80 }).toFile(`${OUT}/${id}_${s}.jpg`)
await browser.close(); srv.close()
