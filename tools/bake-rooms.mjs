// Makes public/assets/rooms.webp and a half-size one for phones: the rooms behind the windows of Tromsø (rooms.html works out the light) and public/assets/names.webp, the signs over the shops.
// NODE_PATH=... node tools/bake-rooms.mjs [rooms|names]      needs Playwright and Chrome; the signs use fonts that come with Windows, only the picture is shipped
import fs from 'node:fs'
import { createRequire } from 'node:module'
import sharp from 'sharp'
import { SIGNS } from '../src/names.js'
const { chromium } = createRequire(import.meta.url)('playwright'), what = process.argv[2] || 'all', OUT = 'public/assets/', kb = f => `${f} ${(fs.statSync(OUT + f).size / 1024).toFixed(0)} kB`
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 500)))
if (what !== 'names') { // 2048 wide: eight shops of 1024 x 512, eight homes of 512 x 512, then what stands in the eight shop windows, 1024 x 512, with nothing behind it
  await p.setContent(fs.readFileSync('tools/rooms.html', 'utf8')); await p.waitForFunction('window.ok'); console.log(await p.evaluate('gpu()')); const l = []
  const put = async (kind, k, mode, w, h, spp, left, top) => { const raw = Buffer.from(await p.evaluate(`render('${kind}', ${k}, ${mode}, ${w}, ${h}, ${spp}${mode === 1 ? ', 0' : ''})`), 'base64'); for (let i = 0; i < raw.length; i += 4) for (let c = 0; c < 3; c++) raw[i + c] = raw[i + c] * raw[i + 3] / 255; l.push({ input: raw, raw: { width: w, height: h, channels: 4 }, left, top }) }
  for (let k = 0; k < 8; k++) { await put('shop', k, 1, 1024, 512, 500, k % 2 * 1024, (k >> 1) * 512); await put('shop', k, 2, 1024, 512, 300, k % 2 * 1024, 3072 + (k >> 1) * 512); await put('home', k, 1, 512, 512, 400, k % 4 * 512, 2048 + (k >> 2) * 512) }
  const all = await sharp({ create: { width: 2048, height: 5120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(l.map(q => ({ ...q, blend: 'over', premultiplied: true }))).png().toBuffer()
  await sharp(all).webp({ quality: 82, alphaQuality: 90 }).toFile(OUT + 'rooms.webp'); await sharp(all).resize(1024).webp({ quality: 76, alphaQuality: 85 }).toFile(OUT + 'low/rooms.webp'); console.log(kb('rooms.webp'), kb('low/rooms.webp')) }
if (what !== 'rooms') { // 4 x 21 signs of 512 x 48
  await p.setViewportSize({ width: 2048, height: 1024 }); await p.setContent(`<body style="margin:0;background:#111"><style>i{position:absolute;width:512px;height:48px;display:flex;align-items:center;justify-content:center;font-style:normal;white-space:nowrap;overflow:hidden}</style>${SIGNS.map(([t, font, ink, back, size = 34, extra = ''], i) => `<i style="left:${i % 4 * 512}px;top:${Math.floor(i / 4) * 48}px;background:${back};color:${ink};font:${size}px ${font};${extra}"><span>${t}</span></i>`).join('')}`); await p.waitForTimeout(300)
  const w = await p.evaluate(`[...document.querySelectorAll('i')].map(e => [e.textContent, e.firstChild.getBoundingClientRect().width]).filter(q => q[1] > 490)`); if (w.length) console.log('too wide:', w); const s = await p.screenshot(); await sharp(s).webp({ quality: 88 }).toFile(OUT + 'names.webp'); await sharp(s).resize(1024).webp({ quality: 84 }).toFile(OUT + 'low/names.webp'); console.log(kb('names.webp'), kb('low/names.webp')) }
await b.close()
