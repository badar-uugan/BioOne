import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The FastAPI backend (backend/) is reached through the same origin so cookies work.
  // Default port 8000; set API_PORT=8001 when 8000 is taken.
  server: { proxy: { '/api': `http://127.0.0.1:${process.env.API_PORT ?? 8000}` } },
})
