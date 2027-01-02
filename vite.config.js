import { defineConfig } from 'vite'
import ssl from '@vitejs/plugin-basic-ssl'
import fs from 'node:fs'
// the songs that are there, and how many seconds each one lasts: every frame of an mp3 is 1152 (or 576) samples
const seconds = b => { let i = b.toString('latin1', 0, 3) === 'ID3' ? 10 + (b[6] << 21 | b[7] << 14 | b[8] << 7 | b[9]) : 0, t = 0; const K = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]]; while (i + 4 < b.length) { const v = b[i + 1] >> 3 & 3, k = K[v === 3 ? 0 : 1][b[i + 2] >> 4], r = [44100, 48000, 32000][b[i + 2] >> 2 & 3] / (v === 3 ? 1 : v === 2 ? 2 : 4); if (b[i] !== 255 || (b[i + 1] & 224) !== 224 || !k || !r) { i++; continue } const n = v === 3 ? 1152 : 576; t += n / r; i += Math.floor(n / 8 * k * 1000 / r) + (b[i + 2] >> 1 & 1) } return Math.round(t) }
const DIR = 'public/assets/songs/', SONGS = Object.fromEntries((fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter(f => f.endsWith('.mp3')).map(f => [f.slice(0, -4), seconds(fs.readFileSync(DIR + f))]))
// "npm run phone" serves over HTTPS on the local network: iOS gives no motion data without it.
export default defineConfig(({ mode }) => ({
  base: './', plugins: [mode === 'phone' && ssl(), { name: 'build', transformIndexHtml: h => { const at = new Date().toISOString().slice(0, 16).replace('T', ' '); h = h.replace('%BUILD%', at).replace('%STORE%', mode === 'nightly' ? 'euc-nightly' : 'euc'); return mode === 'nightly' ? h.replace(/<link rel="icon" type="image.png"[^>]*>/, '').replace(/(<link rel="icon"[^>]*assets.)planet/, '$1nightly').replace('<title>EUC Game', '<meta name="robots" content="noindex"><title>EUC Game nightly').replace('<div id="hud">', `<div id="nightly">NIGHTLY ${at}</div>\n<div id="hud">`) : h } }],
  define: { __SONGS__: JSON.stringify(SONGS) }, worker: { format: 'es' }, build: { target: 'esnext', chunkSizeWarningLimit: 4000 }, server: { port: 5173 }
}))
