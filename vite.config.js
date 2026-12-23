import { defineConfig } from 'vite'
import ssl from '@vitejs/plugin-basic-ssl'
// "npm run phone" serves over HTTPS on the local network: iOS gives no motion data without it.
export default defineConfig(({ mode }) => ({
  base: './', plugins: mode === 'phone' ? [ssl()] : [],
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 }, server: { port: 5173 }
}))
