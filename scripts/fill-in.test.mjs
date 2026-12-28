import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { fields, fillIn } from './fill-in.mjs'

const listing = readFileSync('store/listing.md', 'utf8')

it('has every field of the listing, within the limits of Even Hub', () => {
  const all = Object.fromEntries(fields(listing).map(f => [f.name, f.value]))
  expect(all.Name).toBe(JSON.parse(readFileSync('app.json', 'utf8')).name)
  for (const [name, limit] of [['Name', 20], ['Tagline', 50], ['Description', 2000], ['Release notes', 500]]) expect([...all[name]].length, name).toBeLessThanOrEqual(limit)
  expect(all.Tags.split(',').length).toBeLessThanOrEqual(5)
  expect(all['Privacy policy']).toMatch(/^https:/)
  expect(all.Permissions).toContain('Glasses microphone: Records')
  expect(all['Notes for the reviewer']).toContain('Try the demo')
})

it('does not leave out a field quietly', () => {
  expect(() => fields(listing.replace('**Tagline:**', 'Tagline:'))).toThrow('no Tagline')
  expect(() => fields(listing.replace(/^\*\*Policy:\*\* .+$/m, '**Policy:** `[BLANK]`'))).toThrow('no Privacy policy')
})

it('shows the words as written and the screenshots in order', () => {
  const page = fillIn(listing.replace('## About (≤ 2000 characters)\n', '## About (≤ 2000 characters)\n\n<b>&'), ['1-a.png', '2-b.png'])
  expect(page).toContain('&lt;b&gt;&amp;')
  expect(page.indexOf('screenshots/1-a.png')).toBeLessThan(page.indexOf('screenshots/2-b.png'))
})
