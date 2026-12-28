import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { t3Server } from '../../test/t3Server'
import { AuthError, authorizedFetch, keepSignedIn, renew } from './auth'
import { exchangePairing, fetchShell } from './http'
import { proofFor } from './proof'
import { closeRpc, rpc } from './rpc'
import { sessionExpired, sessionKey, type Session } from './session'
import { openStream } from './stream'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const target = (server: ReturnType<typeof t3Server>, credential = 'code') => {
  server.codes.add(credential)
  return { origin: server.session.origin, credential }
}
const pair = (server: ReturnType<typeof t3Server>) => exchangePairing(server.net, target(server), 'test', undefined, true)

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }) })
afterEach(() => { vi.useRealTimers() })

describe('a pairing with a key', () => {
  it('signs every request, and the address of a live connection', async () => {
    const server = t3Server()
    const session = await pair(server)
    expect(session.proofKey).toBeDefined()
    expect((await fetchShell(server.net, session)).threads).toHaveLength(2)
    await expect(rpc(server.net, session, 'server.getConfig', {})).resolves.toHaveProperty('providers')
    closeRpc(session)
    const onOpen = vi.fn()
    const stream = openStream({ net: server.net, session, tag: 'orchestration.subscribeShell', payload: () => ({}), onItem: () => {}, onOpen })
    await vi.waitFor(() => expect(onOpen).toHaveBeenCalledOnce())
    stream.close()
  })

  it('never sends the secret half of its key', async () => {
    const server = t3Server()
    const session = await pair(server)
    await fetchShell(server.net, session)
    const sent = server.fetch.mock.calls.map(([url, init]) => url + JSON.stringify(init?.headers ?? {}) + String(init?.body ?? '')).join('\n')
    const proofs = [...sent.matchAll(/"dpop":"([^"]+)"/g)].map(m => Buffer.from(m[1].split('.')[0], 'base64url').toString())
    expect(proofs.length).toBeGreaterThan(1)
    expect(sent + proofs.join()).not.toContain(session.proofKey!.d)
  })

  it('lasts while it is used: after an hour or a week away, the next request renews it', async () => {
    const server = t3Server()
    const session = await pair(server)
    const first = session.accessToken
    for (const away of [HOUR, 7 * DAY, 29 * DAY]) {
      vi.setSystemTime(Date.now() + away)
      expect(sessionExpired(session)).toBe(false)
      expect((await fetchShell(server.net, session)).threads).toHaveLength(2)
    }
    expect(session.accessToken).not.toBe(first)
    expect(server.pairings).toHaveLength(1)
  })

  it('renews once for requests made together', async () => {
    const server = t3Server()
    const session = await pair(server)
    const { renewals } = server.pairings[0]
    vi.setSystemTime(Date.now() + HOUR)
    await Promise.all([fetchShell(server.net, session), fetchShell(server.net, session), renew(server.net, session)])
    expect(server.pairings[0].renewals).toBe(renewals + 1)
  })

  it('keeps the same connection across renewals, and for copies', async () => {
    const server = t3Server()
    const session = await pair(server)
    const key = sessionKey(session)
    await renew(server.net, session)
    expect(sessionKey({ ...session })).toBe(key)
  })

  it('renews a token T3 refuses early, as after the clock of the phone was set back', async () => {
    const server = t3Server()
    const session = await pair(server)
    session.expiresAt += DAY
    vi.setSystemTime(Date.now() + 2 * HOUR)
    expect((await fetchShell(server.net, session)).threads).toHaveLength(2)
  })

  it('is over once T3 has removed it', async () => {
    const server = t3Server()
    const session = await pair(server)
    server.pairings[0].revoked = true
    await expect(fetchShell(server.net, session)).rejects.toThrow(AuthError)
    vi.setSystemTime(Date.now() + 2 * HOUR)
    await expect(fetchShell(server.net, session)).rejects.toThrow(AuthError)
  })

  it('does not count a wrong clock as the end of it', async () => {
    const server = t3Server()
    const session = await pair(server)
    server.state.clock = () => Date.now() + 10 * 60_000
    const error = await fetchShell(server.net, session).catch(e => e)
    expect(error).not.toBeInstanceOf(AuthError)
    expect(error.message).toContain('clock is more than 5 minutes off')
    server.state.clock = () => Date.now()
    expect((await fetchShell(server.net, session)).threads).toHaveLength(2)
  })

  it('names other trouble with a signature, and tells another key apart', async () => {
    const server = t3Server()
    const session = await pair(server)
    const answer = (dpopFailureReason: string) => ({ ...server.net, fetch: async () => Response.json({ dpopFailureReason }, { status: 401 }) }) as typeof server.net
    await expect(fetchShell(answer('request_mismatch'), session)).rejects.toThrow('signature (request mismatch)')
    await expect(fetchShell(answer('key_mismatch'), session)).rejects.toThrow(AuthError)
  })

  it('stays paired when a renewal cannot reach T3, or T3 has trouble', async () => {
    const server = t3Server()
    const session = await pair(server)
    vi.setSystemTime(Date.now() + 2 * HOUR)
    server.state.offline = true
    await expect(fetchShell(server.net, session)).rejects.toThrow('Network unreachable')
    const busy = { ...server.net, fetch: async () => new Response('', { status: 503 }) } as typeof server.net
    await expect(fetchShell(busy, session)).rejects.toThrow('T3 server returned 503.')
    server.state.offline = false
    expect((await fetchShell(server.net, session)).threads).toHaveLength(2)
  })

  it('does not wait forever for a renewal that never answers', async () => {
    vi.useFakeTimers()
    const server = t3Server()
    const session = await pair(server)
    const stuck = { ...server.net, fetch: () => new Promise<Response>(() => {}) } as unknown as typeof server.net
    const waiting = expect(renew(stuck, session)).rejects.toThrow('did not answer in time')
    await vi.advanceTimersByTimeAsync(15_000)
    await waiting
    await renew(server.net, session)
  })
})

describe('pairing', () => {
  it('uses no key where T3 cannot renew', async () => {
    const server = t3Server()
    const session = await exchangePairing(server.net, target(server), 'test')
    expect(session.proofKey).toBeUndefined()
    await authorizedFetch(server.net, session, `${session.origin}/api/auth/session`)
    expect(server.fetch.mock.lastCall![1]!.headers).toMatchObject({ authorization: `Bearer ${session.accessToken}` })
  })

  it('still works, for 30 days, on a phone whose clock is wrong', async () => {
    const server = t3Server()
    server.state.clock = () => Date.now() - 10 * 60_000
    const session = await pair(server)
    expect(session.proofKey).toBeUndefined()
    expect((await fetchShell(server.net, session)).threads).toHaveLength(2)
  })

  it('explains a link that is good for one hour only', async () => {
    const server = t3Server()
    server.browserCodes.add('from-startup')
    await expect(exchangePairing(server.net, { origin: server.session.origin, credential: 'from-startup' }, 'test', undefined, true)).rejects.toThrow('Sharing & access')
  })

  it('is not undone by a connection lost right after it', async () => {
    const server = t3Server()
    const answer = server.fetch.getMockImplementation()!
    server.fetch.mockImplementationOnce(answer).mockRejectedValueOnce(new Error('Network unreachable'))
    const session = await pair(server)
    expect((await fetchShell(server.net, session)).threads).toHaveLength(2)
  })
})

describe('keepSignedIn', () => {
  it('renews a pairing not renewed for a day, and leaves others alone', async () => {
    const server = t3Server()
    const session = await pair(server)
    const plain: Session = { ...server.session, expiresAt: 0 }
    expect(await keepSignedIn(server.net, session)).toBe(false)
    expect(await keepSignedIn(server.net, plain)).toBe(false)
    vi.setSystemTime(Date.now() + 26 * HOUR)
    expect(await keepSignedIn(server.net, session)).toBe(true)
    expect(await keepSignedIn(server.net, session)).toBe(false)
  })
})

it('makes a proof that names the address without its query', () => {
  const [, claims] = proofFor({ kty: 'EC', crv: 'P-256', x: 'x', y: 'y', d: Buffer.alloc(32, 7).toString('base64url') }, 'GET', 'https://box.test/a/b?c=d#e').split('.')
  expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toMatchObject({ htm: 'GET', htu: 'https://box.test/a/b' })
})
