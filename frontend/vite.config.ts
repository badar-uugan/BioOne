import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The FastAPI backend (backend/, port 8000) is reached through the same origin so cookies work.
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
})
