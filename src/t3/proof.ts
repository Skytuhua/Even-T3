import { p256 } from '@noble/curves/nist.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { uuid } from '../uuid'

/**
 * A key made for one pairing and kept with it. T3 ties the pairing to the key, so the pairing can be
 * renewed for as long as it is used, and a copied token is worth nothing without the key.
 *
 * Signed in plain JavaScript (the library T3 itself uses): the browser's own `crypto.subtle` is missing
 * on pages that are not HTTPS, and which kind the Even app shows is not ours to choose.
 */
export interface ProofKey {
  kty: 'EC'
  crv: 'P-256'
  x: string
  y: string
  /** The secret half. It never leaves the phone. */
  d: string
}

export function base64Url(bytes: Uint8Array): string {
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
const utf8 = (text: string) => new TextEncoder().encode(text)
const part = (value: unknown) => base64Url(utf8(JSON.stringify(value)))

export function newProofKey(): ProofKey {
  const secret = p256.utils.randomSecretKey()
  const point = p256.getPublicKey(secret, false) // 0x04, then x and y of 32 bytes each
  return { kty: 'EC', crv: 'P-256', x: base64Url(point.slice(1, 33)), y: base64Url(point.slice(33)), d: base64Url(secret) }
}

/** A one-time DPoP proof (RFC 9449) for one request, and for the token or ticket sent with it. */
export function proofFor(key: ProofKey, method: string, url: string, token?: string): string {
  const { origin, pathname } = new URL(url)
  const signed = [
    part({ typ: 'dpop+jwt', alg: 'ES256', jwk: { kty: key.kty, crv: key.crv, x: key.x, y: key.y } }),
    part({
      htm: method, htu: origin + pathname, jti: uuid(), iat: Math.floor(Date.now() / 1000),
      ...(token ? { ath: base64Url(sha256(utf8(token))) } : {}),
    }),
  ].join('.')
  return `${signed}.${base64Url(p256.sign(utf8(signed), fromBase64Url(key.d)))}`
}
