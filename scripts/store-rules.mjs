// What the Even Hub review checks and a script can too (docs/EVEN-HUB-RULES.md). `npm run check` stops on the first miss.
import assert from 'node:assert/strict'

/** Which code uses each permission. The review rejects one that is asked for and not used. */
const USED_BY = { network: /\bfetch\(/, 'g2-microphone': /\.audioControl\(true/ }

export function field(label, value, limit) {
  assert(value && [...value].length <= limit, `${label} must contain 1–${limit} characters`)
  return value
}

/** @param {{ manifest: any, sdk: string, dependency: string, source: string, policy: string }} app */
export function checkManifest({ manifest, sdk, dependency, source, policy }) {
  assert.match(manifest.package_id, /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/, 'The package ID takes lowercase letters and digits, in two parts or more')
  assert.equal(manifest.edition, '202601', 'Use the current edition')
  field('Name', manifest.name, 20)
  assert.doesNotMatch(manifest.name, /even/i, 'The name must not contain “Even”')
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/, 'The version is three numbers')
  assert.equal(dependency, sdk, 'Pin the Even Hub SDK to the exact version that is built in')
  assert.equal(manifest.min_sdk_version, sdk, 'min_sdk_version must be the SDK the build uses')
  assert.deepEqual(manifest.permissions.map(p => p.name).sort(), Object.keys(USED_BY).sort(), 'Ask for the permissions that are used, and explain a new one here')
  for (const { name, desc } of manifest.permissions) {
    field(`The reason for ${name}`, desc, 300)
    assert.match(source, USED_BY[name], `Nothing uses the permission ${name}`)
  }
  for (const word of ['**Network**', '**Glasses microphone**']) assert(policy.includes(word), `The privacy policy must explain ${word}`)
  for (const address of manifest.permissions.find(p => p.name === 'network').whitelist) assert(policy.includes(address), `The privacy policy must name ${address}`)
}

/** The texts for the store page. Each must say at once that the app is not T3's (T3's trademark policy). */
export function storeTexts(listing) {
  const tagline = field('Tagline', listing.match(/^\*\*Tagline:\*\* (.+)$/m)?.[1]?.trim(), 50)
  const about = field('Description', listing.match(/^## About[^\n]*\n([\s\S]*?)\n## Privacy/m)?.[1]?.trim(), 2000)
  const notes = field('Release notes', listing.match(/^## Release notes[^\n]*\n([\s\S]*?)\n## Reviewer notes/m)?.[1]?.trim(), 500)
  for (const text of [tagline, about]) assert.match(text, /^Unofficial\b/, 'Start the tagline and the description with “Unofficial”')
  assert(notes.split('\n').length <= 3, 'Release notes take one to three lines')
  assert.match(listing, /^\*\*Policy:\*\* https:\/\/\S+$/m, 'The store page needs the address of the privacy policy')
  return { tagline, about, notes }
}
