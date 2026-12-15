import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
// HV_BASE sets the public path, e.g. /human-vault-project/ for the GitHub Pages demo.
export default defineConfig({
  base: process.env.HV_BASE || '/',
  plugins: [
    react(),
    tailwindcss(),
  ],
})
