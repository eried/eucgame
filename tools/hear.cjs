// Records what the game would play, without a sound card: node tools/hear.cjs out.wav ride|crash [case]   (dev server must run, playwright on NODE_PATH)
const { chromium } = require('playwright'), fs = require('fs')
;(async () => {
  const [out, what, name = 'cutout'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'] }), p = await b.newPage({ viewport: { width: 320, height: 200 } })
  p.on('pageerror', e => console.log('ERR', e.message)); await p.goto((process.env.URL || 'http://localhost:5173') + '/?manual&q=low'); await p.waitForFunction('window.ready', null, { timeout: 60000 })
  const wav = await p.evaluate(async ([what, name]) => {
    const { CASES } = await import('/src/tour.js'), SR = 44100, sec = 12, off = new OfflineAudioContext(2, SR * sec, SR); off.resume2 = off.resume.bind(off)
    window.AudioContext = function () { return off }; off.resume = () => Promise.resolve(); const G = game, F = 1 / 60, step = Math.round(SR * F / 128) * 128 / SR
    G.S.solo = what !== 'ride'; G.S.auto = what === 'ride'; if (what === 'ride') G.start(); else { const c = CASES[name]; G.setWheel(c.wheel); G.start(c.s, c.lat ?? 1.85, c.v); G.S.script = c.f; G.S.lane = c.lat ?? 1.85 }
    const cb = () => { G.tick(F * G.S.slow); G.look(F); G.sound.frame(G.me.ride, G.S.mode === 'ride' || G.S.mode === 'done', G.traffic.cars, G.me.doll ? G.me.doll.slide : 0, F * G.S.slow, { slow: G.S.slow, doll: G.me.doll, surf: G.under }) }
    for (let i = 1; i * step < sec; i++) off.suspend(i * step).then(() => { cb(); off.resume2() })
    const r = await off.startRendering(), n = r.length, a = r.getChannelData(0), c = r.getChannelData(1), d = new DataView(new ArrayBuffer(44 + n * 4)), s = (o, x) => [...x].forEach((q, i) => d.setUint8(o + i, q.charCodeAt(0)))
    s(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, SR, true); d.setUint32(28, SR * 4, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, n * 4, true)
    for (let i = 0; i < n; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, a[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, c[i])) * 32767, true) } let q = ''; const u = new Uint8Array(d.buffer); for (let i = 0; i < u.length; i += 32768) q += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(q)
  }, [what, name]); fs.writeFileSync(out, Buffer.from(wav, 'base64')); console.log(out, 'ok'); await b.close()
})()
