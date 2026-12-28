import { describe, expect, it } from 'vitest'
import { keyTerms, namesIn } from './terms'

describe('names to listen for', () => {
  it('takes the names out of a title and leaves its ordinary words', () => {
    expect(namesIn('Fix useAuth in api-server, then bump v2.1 (see README).')).toEqual(['useAuth', 'api-server', 'v2.1', 'README'])
    expect(namesIn('Tidy the product page')).toEqual([])
  })
  it('puts projects first, once each, without the marks Deepgram trips over', () => {
    expect(keyTerms(['shop: web, mobile', 'Shop web mobile', 'ab'], ['Move to OAuth2']).slice(0, 2)).toEqual(['shop web mobile', 'OAuth2'])
  })
  it('stays under what Deepgram accepts, in any script', () => {
    const many = Array.from({ length: 200 }, (_, i) => `project number ${i}`)
    expect(keyTerms(many, []).length).toBeLessThanOrEqual(40)
    const wide = keyTerms(Array.from({ length: 40 }, (_, i) => `${i}${'漢'.repeat(40)}`), [])
    expect(wide.join('').length).toBeLessThan(200)
  })
})
