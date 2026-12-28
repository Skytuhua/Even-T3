#!/usr/bin/env node
// Packs dist/ into an .ehpk. The committed app.json only whitelists generic origins (any Tailscale
// HTTPS host). With --personal, the origins in .env.personal.local's VITE_T3_CANDIDATES are added too, so your
// own machines' addresses never need to be committed. VITE_WIDGET_ENDPOINT's origin is added the same way.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'

const personal = process.argv.includes('--personal')
const manifest = JSON.parse(readFileSync('app.json', 'utf8'))
const network = manifest.permissions.find(p => p.name === 'network')

if (personal && existsSync('.env.personal.local')) {
  const env = readFileSync('.env.personal.local', 'utf8').split('\n')
  const value = name => env.find(l => l.startsWith(`${name}=`))?.slice(name.length + 1).trim() ?? ''
  const origins = value('VITE_T3_CANDIDATES').split(',').map(o => o.trim().replace(/\/+$/, '')).filter(Boolean)
  // Requests use http(s); live updates use the matching ws(s) origin.
  const all = origins.flatMap(o => [o, o.replace(/^http/, 'ws')])
  // The Dashboard widget's bridge (widget/manifest.json names it).
  const widget = value('VITE_WIDGET_ENDPOINT')
  if (widget) all.push(new URL(widget).origin)
  network.whitelist = [...new Set([...network.whitelist, ...all])]
}

// The app's own licence and credits, then the licence of every package the build took code from (vite.config.ts lists them).
const packages = JSON.parse(readFileSync('build/packages.json', 'utf8')).map(name => {
  const dir = `node_modules/${name}`
  const file = readdirSync(dir).find(f => /^licen[cs]e(\.|$)/i.test(f))
  if (!file) throw new Error(`${name} is in the bundle but has no licence file`)
  return `${name}\n\n${readFileSync(`${dir}/${file}`, 'utf8')}`
})
const notices = readdirSync('docs/notices').sort().map(name => readFileSync(`docs/notices/${name}`, 'utf8'))
writeFileSync('dist/LICENSE.txt', [readFileSync('LICENSE', 'utf8'), readFileSync('NOTICE', 'utf8'), ...notices, ...packages].join('\n----\n\n').replaceAll(/https?:\/\//g, ''))
mkdirSync('build', { recursive: true })
writeFileSync('build/app.json', JSON.stringify(manifest, null, 2) + '\n')
console.log(`whitelist (${personal ? 'personal' : 'public'}):`, network.whitelist.join(' '))
// What the store review checks: nothing in the bundle may name a URL outside the whitelist.
execFileSync('node', ['scripts/check-urls.mjs', 'build/app.json', 'dist'], { stdio: 'inherit' })
const sdk = JSON.parse(readFileSync('node_modules/@evenrealities/even_hub_sdk/package.json', 'utf8'))
execFileSync('npx', ['evenhub', 'pack', '--sdk-ver', sdk.version, 'build/app.json', 'dist', '-o', 't3-code-glasses.ehpk'], { stdio: 'inherit' })
