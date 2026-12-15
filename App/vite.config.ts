import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { referencePack } from './scripts/reference-pack.ts'
import { demoBase, demoOutDir } from './scripts/demo-config.ts'

// https://vite.dev/config/
// HV_BASE sets the public path, e.g. /human-vault-project/ for the GitHub Pages demo.
export default defineConfig(({ mode, command }) => {
  const demo = mode === 'demo' && command === 'build'
  const pack = referencePack(demo)
  return {
    base: demo ? demoBase : process.env.HV_BASE || '/',
    build: { outDir: demo ? demoOutDir : 'dist' },
    define: {
      'import.meta.env.HV_DEMO': demo,
      'import.meta.env.HV_REFERENCE_INDEX': JSON.stringify(pack.index),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'human-vault-demo',
        async writeBundle({ dir }) {
          if (!pack.demoJson) return
          // Replace Vite's public copy before generating the offline cache.
          if (!dir) throw new Error('A demo output directory is required')
          await writeFile(resolve(dir, 'data/knowledge-base.json'), pack.demoJson)
        },
      },
    ],
  }
})
