import { defineConfig } from 'vite'
import ssl from '@vitejs/plugin-basic-ssl'
// "npm run phone" serves over HTTPS on the local network: iOS gives no motion data without it.
export default defineConfig(({ mode }) => ({
  base: './', plugins: [mode === 'phone' && ssl(), { name: 'build', transformIndexHtml: h => h.replace('%BUILD%', new Date().toISOString().slice(0, 16).replace('T', ' ')) }],
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 }, server: { port: 5173 }
}))
