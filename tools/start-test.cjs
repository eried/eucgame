// Does the published game start, ride and fall? Builds, serves the build, opens it like a player would (no test flags). Needs Playwright.
// node tools/start-test.cjs [phone|desk]
const { chromium } = require('playwright'), { execSync } = require('node:child_process'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const phone = process.argv[2] !== 'desk', out = fs.mkdtempSync(path.join(os.tmpdir(), 'euc-')), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg' }
execSync(`npx vite build --outDir ${out} --emptyOutDir`, { stdio: 'ignore' })
const srv = http.createServer((q, r) => { const p = path.join(out, decodeURIComponent(new URL(q.url, 'http://x').pathname)); fs.readFile(p.endsWith(path.sep) ? p + 'index.html' : p, (e, d) => e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': T[path.extname(p)] || (p.endsWith(path.sep) ? 'text/html' : 'application/octet-stream') }).end(d)) }).listen(0, async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'] }), bad = []
  const p = await (await b.newContext(phone ? { viewport: { width: 240, height: 480 }, hasTouch: true, isMobile: true } : { viewport: { width: 320, height: 180 } })).newPage(); p.on('pageerror', e => bad.push(e.message)); p.on('console', m => m.type() === 'error' && bad.push(m.text().slice(0, 400))); p.on('response', r => r.status() >= 400 && bad.push(r.status() + ' ' + r.url()))
  await p.goto(`http://localhost:${srv.address().port}/${phone ? '' : '?q=high'}`, { waitUntil: 'commit' }); const ok = await p.waitForFunction('window.ready', null, { timeout: 80000 }).then(() => true, () => false)
  if (!ok) bad.push('did not start: ' + await p.evaluate("(e => e.dataset.step + ' ' + e.textContent)(document.getElementById('load'))")); else { // stop the clock, then ride a few seconds and fall, frame by frame
    const r = await p.evaluate(`(() => { game.renderer.setAnimationLoop(null); game.start(); game.S.intro = 1; game.run(3, { punch: 1, brake: 0, steer: 0 }); const v = game.me.ride.v; game.me.ride.fall('cutout'); game.run(8); /* the card waits until the rider lies still, 6.5 s at most */ const f = [game.S.mode, document.getElementById('end').hidden]; game.again(); game.run(1); game.toMenu(); return { v, f, mode: game.S.mode } })()`)
    console.log(JSON.stringify(r)); if (!(r.v > 5) || r.f[0] !== 'crash' || r.f[1] || r.mode !== 'menu') bad.push('ride went wrong')
  }
  await b.close(); srv.close(); fs.rmSync(out, { recursive: true }); console.log(bad.length ? 'FAILED\n' + bad.join('\n') : `ok, the build starts and rides (${phone ? 'phone' : 'desk'})`); process.exit(bad.length ? 1 : 0)
})
