import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'

const run = promisify(execFile)
const here = import.meta.dirname
const cli = join(here, 'node_modules/t3/bin/t3.mjs')

const freePort = () => new Promise((resolve, reject) => {
  const probe = createServer()
  probe.once('error', reject)
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => resolve(port)) })
})

/**
 * A real T3 server in a throwaway folder on this computer, with one project ("Storefront") and the
 * stand-in agent as its only model. It never touches your own T3 data, and reports nothing.
 */
export async function startT3() {
  if (!existsSync(cli)) throw new Error('Run `npm run live:install` first: the T3 server is not installed.')
  const home = await mkdtemp(join(tmpdir(), 't3-code-glasses-live-'))
  const base = join(home, 'base')
  const project = join(home, 'Storefront')
  const env = {
    ...process.env, HOME: home, DO_NOT_TRACK: '1', T3CODE_TELEMETRY_ENABLED: 'false',
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com',
  }
  await mkdir(join(base, 'userdata'), { recursive: true })
  await mkdir(project)
  await writeFile(join(project, 'README.md'), '# Storefront\n')
  await run('git', ['init', '-q', '-b', 'main'], { cwd: project, env })
  await run('git', ['add', '.'], { cwd: project, env })
  await run('git', ['commit', '-qm', 'start'], { cwd: project, env })
  await writeFile(join(base, 'userdata/settings.json'), JSON.stringify({
    defaultModelSelection: { instanceId: 'standin', model: 'default' },
    // Never a real agent, even where one is installed: it would use someone's account.
    providers: Object.fromEntries(['claudeAgent', 'codex'].map(name => [name, { enabled: false }])),
    providerInstances: {
      standin: {
        displayName: 'Stand-in', driver: 'acpRegistry',
        config: { source: 'local', commandPath: process.execPath, commandArgs: [join(here, 'agent.mjs')] },
      },
    },
  }))

  const t3 = async (...args) => {
    const { stdout } = await run(process.execPath, [cli, ...args, '--base-dir', base, '--json'], { cwd: project, env })
    return JSON.parse(stdout.slice(stdout.search(/[[{]/)))
  }
  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`
  let log = ''
  const server = spawn(process.execPath, [cli, 'serve', '--port', String(port), '--host', '127.0.0.1', '--base-dir', base], { cwd: project, env, detached: true })
  server.stdout.on('data', chunk => { log += chunk })
  server.stderr.on('data', chunk => { log += chunk })

  const stop = async () => {
    // The CLI starts the server as a child, so end the whole group it leads.
    try { process.kill(-server.pid, 'SIGTERM') } catch { /* already gone */ }
    for (let i = 0; i < 50 && server.exitCode === null && !server.signalCode; i++) await delay(100)
    try { process.kill(-server.pid, 'SIGKILL') } catch { /* already gone */ }
    await rm(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
  }

  try {
    const end = Date.now() + 90_000
    for (;;) {
      const response = await fetch(`${origin}/.well-known/t3/environment`).catch(() => null)
      if (response?.ok) break
      if (server.exitCode !== null || Date.now() > end) throw new Error(`T3 did not start.\n${log.slice(-4000)}`)
      await delay(200)
    }
    await run(process.execPath, [cli, 'project', 'add', project, '--base-dir', base], { cwd: project, env })
  } catch (error) {
    await stop()
    throw error
  }

  return {
    origin, project, stop,
    /** What it printed, without its QR code and pairing codes. */
    log: () => log.split('\n').filter(line => !/[█▀▄]|token|Token:/.test(line)).join('\n'),
    /** A one-time pairing code with the scopes given, as `t3 auth pairing create` prints it. */
    code: async scopes => (await t3('auth', 'pairing', 'create', ...scopes.flatMap(s => ['--scope', s]), '--ttl', '5m')).credential,
  }
}
