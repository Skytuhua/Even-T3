// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { connect, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks() })

it.each(['//', '*', 'http://[', '/secret-0123456789abcdef/nothing'])('answers a request for %s and keeps running', async path => {
  const folder = mkdtempSync(join(tmpdir(), 'bridge-'))
  vi.stubGlobal('window', { fetch: () => {}, WebSocket: class {} })
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 500 }))
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'log').mockImplementation(() => {})
  for (const [name, value] of Object.entries({ WIDGET_KEY: 'x'.repeat(24), T3_ORIGIN: 'http://127.0.0.1:1', T3_TOKEN: 't', PORT: '0', BRIDGE_PATH: '/secret-0123456789abcdef', NOTIFY_STATE: join(folder, 'state.json') })) vi.stubEnv(name, value)
  const { main } = await import('./server')
  const server = main()!
  try {
    await new Promise(resolve => { server.once('listening', resolve) })
    const { port } = server.address() as AddressInfo
    const ask = () => new Promise<string>((resolve, reject) => {
      const socket = connect(port, '127.0.0.1', () => socket.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`))
      let answer = ''
      socket.on('data', data => { answer += data })
      socket.on('end', () => resolve(answer)).on('error', reject)
    })
    expect(await ask()).toMatch(/^HTTP\/1\.1 40[14]/)
    expect(await ask()).toMatch(/^HTTP\/1\.1 40[14]/)
  } finally {
    server.close()
    server.closeAllConnections()
    rmSync(folder, { recursive: true, force: true })
  }
})
