import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { createServer as listen } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { PNG } from 'pngjs'
import { createServer } from 'vite'

async function freePort() {
  const socket = listen().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  socket.close()
  return port
}

/** Stands in for Deepgram: the app under test hears `words`, one after another, whatever is said. */
const hearing = words => ({
  name: 'sample-words',
  async load(id) {
    if (!id.endsWith('/src/voice/dictation.ts')) return null
    return await readFile(id, 'utf8') + `
Object.defineProperty(Dictation.prototype, 'ready', { get: () => true })
Dictation.prototype.listen = (_terms, onText) => {
  const words = ${JSON.stringify(words.split(' '))}
  let said = 0
  const timer = setInterval(() => { if (said < words.length) { said++; onText() } }, 200)
  const none = () => {}
  return { get text() { return words.slice(0, said).join(' ') }, begin: none, push: none, end: none, words: async () => null, cancel: () => clearInterval(timer) }
}`
  },
})

/**
 * The app with sample threads in the Even Hub simulator, opened on `page`. Needs x64 Linux and a display.
 * With `words`, a recording shows them as if they were being said; the microphone is silent.
 */
export async function openSimulator(page, { words } = {}) {
  const api = `http://127.0.0.1:${await freePort()}/api/`
  const binary = createRequire(import.meta.url).resolve('@evenrealities/sim-linux-x64/bin/evenhub-simulator')
  const server = await createServer({ server: { watch: null, hmr: false, host: '127.0.0.1', port: await freePort(), strictPort: true }, plugins: words ? [hearing(words)] : [] })
  await server.listen()
  const home = await mkdtemp(join(tmpdir(), 't3-code-glasses-'))
  // No sound card is needed: recordings get silence.
  const alsa = join(home, 'alsa.conf')
  await writeFile(alsa, '</usr/share/alsa/alsa.conf>\npcm.!default { type null }\nctl.!default { type null }\n')
  const sim = spawn(binary, [`http://127.0.0.1:${server.config.server.port}/#showcase&page=` + encodeURIComponent(page), '--automation-port', new URL(api).port, '--no-glow', '--no-aid'], {
    stdio: 'inherit',
    env: { ...process.env, ALSA_CONFIG_PATH: alsa, GDK_BACKEND: 'x11', LIBGL_ALWAYS_SOFTWARE: '1', WEBKIT_DISABLE_DMABUF_RENDERER: '1',
      XDG_CONFIG_HOME: home, XDG_DATA_HOME: home, XDG_CACHE_HOME: home },
  })

  return {
    async gesture(action) {
      const res = await fetch(api + 'input', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }), signal: AbortSignal.timeout(3000) })
      if (!res.ok) throw new Error(action + ' failed: ' + res.status)
      await delay(500)
    },

    /** What the glasses show, the green display composited onto black, or null while there is nothing yet. */
    async frame() {
      if (sim.exitCode !== null || sim.signalCode) throw new Error('Simulator exited')
      const res = await fetch(api + 'screenshot/glasses', { signal: AbortSignal.timeout(3000) }).catch(() => null)
      if (!res?.ok) return null
      const frame = PNG.sync.read(Buffer.from(await res.arrayBuffer()))
      for (let i = 0; i < frame.data.length; i += 4) {
        frame.data[i + 1] = Math.round(frame.data[i + 1] * frame.data[i + 3] / 255)
        frame.data[i + 3] = 255
      }
      return frame
    },

    /** Waits for the app's first screen. Until then the simulator shows nothing and drops gestures. */
    async ready() {
      for (const end = Date.now() + 60_000; Date.now() < end; await delay(250)) {
        const frame = await this.frame()
        if (frame?.data.some((value, i) => i % 4 === 1 && value > 100)) return
      }
      throw new Error('The app showed nothing in the simulator')
    },

    async close() {
      if (sim.exitCode === null && sim.signalCode === null) {
        const exited = once(sim, 'exit')
        sim.kill()
        await exited
      }
      await server.close()
      await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    },
  }
}
