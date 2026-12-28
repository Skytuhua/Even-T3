import type { Net } from '../net'
import { proofFor } from './proof'
import type { Session } from './session'

const PROTOCOL = { 'x-t3-orchestration-protocol': '2' }
/** Renew a token this long before it ends, so none ends on its way to the server. */
const RENEW_EARLY_MS = 2 * 60_000
const RENEW_TIMEOUT_MS = 15_000
const DAY_MS = 86_400_000

export class AuthError extends Error {
  constructor(message = 'Session expired. Pair again.') {
    super(message)
    this.name = 'AuthError'
  }
}

/** Why T3 turned down a proof, or undefined when it was not about the proof. */
export async function proofProblem(response: Response): Promise<string | undefined> {
  const body = await response.json().catch(() => null) as { dpopFailureReason?: unknown } | null
  return typeof body?.dpopFailureReason === 'string' ? body.dpopFailureReason : undefined
}

/**
 * A 401 in words. One about the proof does not mean the pairing is over, so it is never an `AuthError`,
 * which makes the app forget the machine. The exception is a pairing that belongs to another key.
 */
function refused(reason: string | undefined): Error {
  if (!reason || reason === 'key_mismatch') return new AuthError()
  if (reason === 'time_window') return new Error("This phone's clock is more than 5 minutes off. Set it to automatic, then try again.")
  return new Error(`T3 did not accept this phone's signature (${reason.replaceAll('_', ' ')}). Try again.`)
}

const renewing = new WeakMap<Session, Promise<void>>()

/**
 * Trades the token for a new one, which also gives the pairing another 30 days. The old token may have
 * ended already. It stays good for renewing, so nothing is lost if the new one is never saved.
 */
export function renew(net: Net, session: Session): Promise<void> {
  const running = renewing.get(session)
  if (running) return running
  const run = (async () => {
    const url = `${session.origin}/oauth/token`
    // No scope: a renewal keeps what the pairing had, and T3 refuses one that asks.
    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
      subject_token: session.accessToken,
      subject_token_type: 'urn:ietf:params:oauth:token-type:access_token',
      requested_token_type: 'urn:ietf:params:oauth:token-type:access_token',
    })
    // Every request waits for this one, and Even's native fetch bridge may ignore AbortSignal: bound it here too.
    let timer: ReturnType<typeof setTimeout> | undefined
    const response = await Promise.race([
      net.fetch(url, { method: 'POST', body, headers: { dpop: proofFor(session.proofKey!, 'POST', url) }, signal: AbortSignal.timeout(RENEW_TIMEOUT_MS) }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${new URL(url).host} did not answer in time.`)), RENEW_TIMEOUT_MS) }),
    ]).finally(() => clearTimeout(timer))
    if (response.status === 401) throw refused(await proofProblem(response))
    if (!response.ok) throw new Error(`T3 server returned ${response.status}.`)
    const { access_token, expires_in } = await response.json() as { access_token: string; expires_in: number }
    session.accessToken = access_token
    session.expiresAt = Date.now() + expires_in * 1000
  })().finally(() => renewing.delete(session))
  renewing.set(session, run)
  return run
}

/** Sends a request as this session, renewing its token first when that is due. */
export async function authorizedFetch(net: Net, session: Session, url: string, init: RequestInit = {}): Promise<Response> {
  const send = () => {
    const extra = init.headers as Record<string, string> | undefined
    const headers = session.proofKey
      ? { authorization: `DPoP ${session.accessToken}`, dpop: proofFor(session.proofKey, init.method ?? 'GET', url, session.accessToken), ...PROTOCOL, ...extra }
      : { authorization: `Bearer ${session.accessToken}`, ...PROTOCOL, ...extra }
    return net.fetch(url, { ...init, headers })
  }
  if (!session.proofKey) return send()
  if (Date.now() > session.expiresAt - RENEW_EARLY_MS) await renew(net, session)
  for (let again = false; ; again = true) {
    const token = session.accessToken
    const response = await send()
    if (response.status !== 401) return response
    const reason = await proofProblem(response)
    if (reason || again) throw refused(reason)
    // Refused before its time, as after a change of this phone's clock: a renewal settles whether it is over.
    if (session.accessToken === token) await renew(net, session)
  }
}

/**
 * Renews a pairing last renewed more than a day ago. A second address that is never needed, or a machine
 * turned off here, would otherwise end after 30 days without use. True when it was renewed.
 */
export async function keepSignedIn(net: Net, session: Session): Promise<boolean> {
  // Its token lasted an hour from the last renewal.
  if (!session.proofKey || Date.now() < session.expiresAt + DAY_MS) return false
  await renew(net, session)
  return true
}

const TICKET_TIMEOUT_MS = 20_000

/** Where to open a live connection. Bounded, as Even's native fetch may never answer. */
export function socketUrl(net: Net, session: Session): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${new URL(session.origin).host} did not answer in time.`)), TICKET_TIMEOUT_MS)
  })
  return Promise.race([ticketUrl(net, session), late]).finally(() => clearTimeout(timer))
}

/** A one-time ticket in the address, and with a key, a proof for it. */
async function ticketUrl(net: Net, session: Session): Promise<string> {
  const response = await authorizedFetch(net, session, `${session.origin}/api/auth/websocket-ticket`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  })
  if (response.status === 401) throw new AuthError()
  if (!response.ok) throw new Error(`T3 server returned ${response.status}.`)
  const { ticket } = await response.json() as { ticket: string }
  const query = new URLSearchParams({
    clientSurface: 'mobile', clientDeviceType: 'mobile', connectionMethod: 'direct',
    orchestrationProtocol: '2', wsTicket: ticket,
  })
  // A web page cannot set headers on a socket, so T3 reads the proof from the address too.
  if (session.proofKey) query.set('dpop', proofFor(session.proofKey, 'GET', `${session.origin}/ws`, ticket))
  return `${session.origin.replace(/^http/, 'ws')}/ws?${query}`
}
