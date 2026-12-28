import { describe, expect, it } from 'vitest'
import { pairingLinks, parsePairing } from './pairing'

describe('parsePairing', () => {
  it('reads a full pairing link with the token in the hash', () => {
    expect(parsePairing('https://mac.tail1.ts.net/pair#token=ABC123')).toEqual({ origin: 'https://mac.tail1.ts.net', credential: 'ABC123' })
  })
  it('reads a token query parameter', () => {
    expect(parsePairing('http://example.test:3773/?token=XYZ').credential).toBe('XYZ')
  })
  it('combines a bare host with a separate code and defaults to https', () => {
    expect(parsePairing('mac.tail1.ts.net', ' CODE ')).toEqual({ origin: 'https://mac.tail1.ts.net', credential: 'CODE' })
  })
  it('keeps an explicit port and drops the path', () => {
    expect(parsePairing('http://100.1.2.3:3773/some/path', 'c').origin).toBe('http://100.1.2.3:3773')
  })
  it('reads a link through T3’s own site, which names the server in host', () => {
    const link = 'https://app.t3.codes/pair?host=' + encodeURIComponent('https://mac.tail1.ts.net') + '&label=Mac#token=ABC'
    expect(parsePairing(link)).toEqual({ origin: 'https://mac.tail1.ts.net', credential: 'ABC' })
    expect(parsePairing('https://app.t3.codes/pair?host=prod-1.t3coderelay.com#token=ABC').origin).toBe('https://prod-1.t3coderelay.com')
  })
  it('reads the link the T3 app opens, on any of its channels', () => {
    const inner = 'https://mac.tail1.ts.net/pair#token=ABC'
    for (const scheme of ['t3code', 't3code-nightly']) {
      expect(parsePairing(`${scheme}://pair?pairingUrl=${encodeURIComponent(inner)}`)).toEqual({ origin: 'https://mac.tail1.ts.net', credential: 'ABC' })
    }
    expect(() => parsePairing('t3code://pair')).toThrow(/not a pairing link/)
  })
  it('rejects empty input and missing codes', () => {
    expect(() => parsePairing('')).toThrow(/server address/)
    expect(() => parsePairing('mac.ts.net')).toThrow(/pairing code/)
    expect(() => parsePairing('ftp://x', 'c')).toThrow(/http/)
  })
})

describe('pairingLinks', () => {
  it('finds every link in pasted text, once each', () => {
    const a = 'https://a.ts.net/pair#token=1', b = 't3code://pair?pairingUrl=x', c = 'c.ts.net/pair#token=3'
    expect(pairingLinks(`${a}\n${b}  ${a}, <${c}>; my "desk"`)).toEqual([a, b, c])
    expect(pairingLinks('  nothing here ABC123 ')).toEqual([])
  })
})
