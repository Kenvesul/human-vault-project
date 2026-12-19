import { defineConfig, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { referencePack } from './scripts/reference-pack.ts'
import { contentSecurityPolicy } from './scripts/content-security-policy.ts'
import { demoBase, demoOutDir } from './scripts/demo-config.ts'
import { readServedFile, servedFiles } from './scripts/served-files.ts'

// https://vite.dev/config/
// HV_BASE sets the public path, e.g. /human-vault-project/ for the GitHub Pages demo.
export default defineConfig(({ mode, command }) => {
  const demo = mode === 'demo' && command === 'build'
  const pack = referencePack(demo)
  const base = demo ? demoBase : process.env.HV_BASE || '/'
  // The demo serves the filtered collection in place of the full one.
  const contents = (path: string) => (path === 'data/knowledge-base.json' && pack.demoJson) || readServedFile(path)
  const serve: Connect.NextHandleFunction = (req, res, next) => {
    const path = decodeURI((req.url ?? '').split('?')[0])
    const file = path.startsWith(base) ? path.slice(base.length) : ''
    if (!(file in servedFiles)) return next()
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(contents(file))
  }
  return {
    base,
    build: { outDir: demo ? demoOutDir : 'dist' },
    define: {
      'import.meta.env.HV_DEMO': demo,
      'import.meta.env.HV_REFERENCE_INDEX': JSON.stringify(pack.index),
      'import.meta.env.HV_REFERENCE_ARCHIVED': JSON.stringify(pack.archived),
      'import.meta.env.HV_REFERENCE_ALIASES': JSON.stringify(pack.aliases),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'human-vault-served-files',
        configureServer(server) {
          server.middlewares.use(serve)
        },
        generateBundle() {
          for (const fileName of Object.keys(servedFiles)) this.emitFile({ type: 'asset', fileName, source: contents(fileName) })
        },
      },
      {
        name: 'human-vault-content-security-policy',
        // The dev server needs inline scripts for hot reload.
        apply: 'build',
        transformIndexHtml: () => [
          { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy }, injectTo: 'head-prepend' },
        ],
      },
    ],
  }
})
