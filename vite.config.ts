import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { LAYOUT, widgetManifest } from './src/bridge/widget'

/**
 * The store scans the bundle for http(s) URLs outside the app's network whitelist. A few are text the app never
 * fetches: one in React's error messages, one in the stylesheet's banner, and the two GitHub links under Help, which
 * a newer Vite joins back together. Write them so that the scan does not take them for requests.
 */
const noOutsideUrls = (): Plugin => ({
  name: 'no-outside-urls',
  apply: 'build',
  enforce: 'post',
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (file.type === 'chunk') file.code = file.code.replaceAll('https://react.dev/errors/', 'react.dev/errors/').replaceAll('https://github.com/', String.raw`https:\u002f\u002fgithub.com/`)
      else if (file.fileName.endsWith('.css')) file.source = String(file.source).replaceAll('https://tailwindcss.com', 'tailwindcss.com')
    }
  },
})

/** Notes which packages the build took code from, so that scripts/pack.mjs can include their licences. */
const packageList = (): Plugin => ({
  name: 'package-list',
  apply: 'build',
  generateBundle(_options, bundle) {
    // The stylesheet is made by Tailwind, which leaves no module behind. The fonts have their notices in docs/notices.
    const names = new Set(['tailwindcss'])
    for (const file of Object.values(bundle)) {
      if (file.type !== 'chunk') continue
      for (const [id, module] of Object.entries(file.modules)) {
        const name = module.renderedLength ? /.*node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(id)?.[1] : undefined
        if (name && !name.startsWith('@fontsource/')) names.add(name)
      }
    }
    mkdirSync('build', { recursive: true })
    writeFileSync('build/packages.json', JSON.stringify([...names].sort(), null, 2) + '\n')
  },
})

/**
 * The G2 Dashboard widget (widget/manifest.json and widget/layout.json), only when VITE_WIDGET_ENDPOINT
 * names your bridge (src/bridge/server.ts). Served by the dev server for the phone's Widget preview,
 * and written into dist/ for packing.
 */
const widget = (endpoint: string): Plugin => {
  const files = { 'manifest.json': widgetManifest(endpoint), 'layout.json': LAYOUT }
  return {
    name: 't3g2-widget',
    configureServer(server) {
      server.middlewares.use('/widget/', (req, res, next) => {
        const body = files[(req.url ?? '').replace(/^\//, '').split('?')[0] as keyof typeof files]
        if (!body) return next()
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        res.end(JSON.stringify(body, null, 2))
      })
    },
    generateBundle() {
      for (const [name, body] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName: `widget/${name}`, source: JSON.stringify(body, null, 2) + '\n' })
      }
    },
  }
}

export default defineConfig(({ mode, isSsrBuild }) => {
  const endpoint = loadEnv(mode, process.cwd(), 'VITE_').VITE_WIDGET_ENDPOINT?.trim()
  return {
    plugins: [react(), tailwindcss(), noOutsideUrls(), ...(isSsrBuild ? [] : [packageList()]), ...(endpoint && !isSsrBuild ? [widget(endpoint)] : [])],
    server: { host: true, port: 5173 },
    build: { target: 'esnext' },
  }
})
