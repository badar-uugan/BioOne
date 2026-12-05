import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // The FastAPI backend (backend/) is reached through the same origin so cookies work.
  // Default port 8000; set API_PORT=8001 when 8000 is taken.
  // API_TARGET=https://bioone-production.up.railway.app uses the deployed backend instead,
  // for networks that block the database port (5432/6543) but allow HTTPS.
  server: {
    proxy: {
      '/api': process.env.API_TARGET
        ? { target: process.env.API_TARGET, changeOrigin: true, secure: true }
        : `http://127.0.0.1:${process.env.API_PORT ?? 8000}`,
    },
  },
})
