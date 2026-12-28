import type { ProofKey } from './proof'

export interface Session {
  origin: string
  accessToken: string
  sessionId?: string
  /** When `accessToken` ends. With a `proofKey` that is an hour, and it is then renewed. */
  expiresAt: number
  scope: string
  /** The key this pairing is tied to, on T3 servers that can renew one. */
  proofKey?: ProofKey
}

/** Storage seam: Even's bridge storage on device, localStorage elsewhere. */
export interface Store {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

/** Over for good. One with a key can be renewed after its token ends, and only T3 knows until when. */
export function sessionExpired(session: Session, now = Date.now()): boolean {
  return !session.proofKey && now >= session.expiresAt - 60_000
}

/** The same for every copy of a session, and across renewals. */
export const sessionKey = (session: Session) => `${session.origin}|${session.proofKey?.x ?? session.accessToken}`
