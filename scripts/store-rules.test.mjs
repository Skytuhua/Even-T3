import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { checkManifest, storeTexts } from './store-rules.mjs'

const read = path => readFileSync(path, 'utf8')
const app = () => ({
  manifest: JSON.parse(read('app.json')), sdk: '0.0.16', dependency: '0.0.16',
  source: 'fetch(url); bridge.audioControl(true, x)', policy: read('PRIVACY.md'),
})

it('passes the app as it is', () => {
  expect(() => checkManifest(app())).not.toThrow()
  expect(storeTexts(read('store/listing.md')).tagline).toMatch(/^Unofficial/)
})

it.each([
  ['a package ID with a hyphen', a => { a.manifest.package_id = 'io.github.t3-code' }, /package ID/],
  ['an old edition', a => { a.manifest.edition = '202512' }, /edition/],
  ['a name with Even in it', a => { a.manifest.name = 'eVeN Remote' }, /Even/],
  ['a name that is too long', a => { a.manifest.name = 'x'.repeat(21) }, /1–20/],
  ['a version with a suffix', a => { a.manifest.version = '1.1.0-beta' }, /three numbers/],
  ['a loose SDK version', a => { a.dependency = '^0.0.16' }, /Pin/],
  ['another SDK than it names', a => { a.sdk = a.dependency = '0.0.17' }, /min_sdk_version/],
  ['a permission more', a => { a.manifest.permissions.push({ name: 'location', desc: 'x' }) }, /permissions/],
  ['a permission without a reason', a => { a.manifest.permissions[1].desc = '' }, /reason for g2-microphone/],
  ['a permission that is not used', a => { a.source = 'fetch(url)' }, /Nothing uses/],
  ['an address the policy leaves out', a => { a.manifest.permissions[0].whitelist.push('https://new.example') }, /new\.example/],
  ['a permission the policy leaves out', a => { a.policy = a.policy.replaceAll('**Glasses microphone**', '') }, /Glasses microphone/],
])('stops at %s', (_what, change, message) => {
  const a = app()
  change(a)
  expect(() => checkManifest(a)).toThrow(message)
})

it('stops at store texts that are too long or do not say the app is unofficial', () => {
  const listing = read('store/listing.md')
  expect(() => storeTexts(listing.replace('**Tagline:** Unofficial', '**Tagline:** The'))).toThrow(/Unofficial/)
  expect(() => storeTexts(listing.replace(/^\*\*Tagline:\*\* .+$/m, `**Tagline:** Unofficial ${'x'.repeat(50)}`))).toThrow(/1–50/)
  expect(() => storeTexts(listing.replace(/^## Release notes.*$/m, '$&\n\na\nb\nc\nd'))).toThrow(/three lines/)
  expect(() => storeTexts(listing.replace(/^\*\*Policy:\*\*.*$/m, ''))).toThrow(/privacy policy/)
})
