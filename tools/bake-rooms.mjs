// Makes public/assets/rooms.avif and a half-size one for phones: the rooms behind the windows of Tromsø (rooms.html works out the light).
// and public/assets/shops.avif: the sixteen shops of Warsaw. "warsaw" makes only these.
// NODE_PATH=... node tools/bake-rooms.mjs [warsaw]      needs Playwright and Chrome. The signs over the shops: tools/bake-shops.mjs
import fs from 'node:fs'
import { createRequire } from 'node:module'
import sharp from 'sharp'
const { chromium } = createRequire(import.meta.url)('playwright'), OUT = 'public/assets/', kb = f => `${f} ${(fs.statSync(OUT + f).size / 1024).toFixed(0)} kB`
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 500)))
const some = process.argv[2] === 'warsaw'
{ // 2048 wide: eight shops of 1024 x 512, eight homes of 512 x 512, then what stands in the eight shop windows, 1024 x 512, with nothing behind it
  await p.setContent(fs.readFileSync('tools/rooms.html', 'utf8')); await p.waitForFunction('window.ok'); console.log(await p.evaluate('gpu()')); const l = []
  const put = async (kind, k, mode, w, h, spp, left, top) => { const raw = Buffer.from(await p.evaluate(`render('${kind}', ${k}, ${mode}, ${w}, ${h}, ${spp}${mode === 1 ? ', 0' : ''})`), 'base64'); for (let i = 0; i < raw.length; i += 4) for (let c = 0; c < 3; c++) raw[i + c] = raw[i + c] * raw[i + 3] / 255; l.push({ input: raw, raw: { width: w, height: h, channels: 4 }, left, top }) }
  const shops = async () => { l.length = 0; for (let k = 0; k < 16; k++) await put('shop', k, 1, 1024, 512, 500, k % 2 * 1024, (k >> 1) * 512); const all = await sharp({ create: { width: 2048, height: 4096, channels: 3, background: '#000' } }).composite(l).png().toBuffer(); await sharp(all).avif({ quality: 50, effort: 6 }).toFile(OUT + 'shops.avif'); await sharp(all).resize(1024).webp({ quality: 74 }).toFile(OUT + 'low/shops.webp'); console.log(kb('shops.avif'), kb('low/shops.webp')) }
  if (some) { await shops(); await b.close(); process.exit() }
  for (let k = 0; k < 8; k++) { await put('shop', k, 1, 1024, 512, 500, k % 2 * 1024, (k >> 1) * 512); await put('shop', k, 2, 1024, 512, 300, k % 2 * 1024, 3072 + (k >> 1) * 512); await put('home', k, 1, 512, 512, 400, k % 4 * 512, 2048 + (k >> 2) * 512) }
  const all = await sharp({ create: { width: 2048, height: 5120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(l.map(q => ({ ...q, blend: 'over', premultiplied: true }))).png().toBuffer()
  await sharp(all).avif({ quality: 52, effort: 6 }).toFile(OUT + 'rooms.avif'); await sharp(all).resize(1024).webp({ quality: 76, alphaQuality: 85 }).toFile(OUT + 'low/rooms.webp'); console.log(kb('rooms.avif'), kb('low/rooms.webp'))
  await shops() }
await b.close()
