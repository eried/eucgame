import { defineConfig } from 'vite'
import ssl from '@vitejs/plugin-basic-ssl'
// "npm run phone" serves over HTTPS on the local network: iOS gives no motion data without it.
export default defineConfig(({ mode }) => ({
  base: './', plugins: [mode === 'phone' && ssl(), { name: 'build', transformIndexHtml: h => { const at = new Date().toISOString().slice(0, 16).replace('T', ' '); h = h.replace('%BUILD%', at); return mode === 'nightly' ? h.replace(/<link rel="icon" type="image.png"[^>]*>/, '').replace(/(<link rel="icon"[^>]*assets.)planet/, '$1nightly').replace('<title>EUC Game', '<meta name="robots" content="noindex"><title>EUC Game nightly').replace('<div id="hud">', `<div id="nightly">NIGHTLY ${at}</div>\n<div id="hud">`) : h } }],
  worker: { format: 'es' }, build: { target: 'esnext', chunkSizeWarningLimit: 4000 }, server: { port: 5173 }
}))
