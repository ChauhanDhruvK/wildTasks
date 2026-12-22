import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: 'localhost', port: 5173, strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:5000' },
  },
  preview: { host: 'localhost', port: 5173, strictPort: true, proxy: { '/api': 'http://127.0.0.1:5000' } },
  test: { environment: 'jsdom', setupFiles: ['./tests/setup.js'] },
})
