import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Cartella del progetto (necessaria perché il file usa i moduli ES)
const cartellaCorrente = path.dirname(fileURLToPath(import.meta.url))

// Configurazione di Vite: plugin React e alias «@» che punta alla cartella src
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(cartellaCorrente, './src'),
    },
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3001',
      '/feed.xml': 'http://127.0.0.1:3001',
      '/feed': 'http://127.0.0.1:3001',
      '^/u/[^/]+/feed\\.xml$': 'http://127.0.0.1:3001',
      '/sitemap.xml': 'http://127.0.0.1:3001',
    },
  },
})
