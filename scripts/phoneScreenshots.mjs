// Retakes the phone screenshots in the README and the reference, from sample threads in a desktop browser.
// Uses the Chrome installed on this computer, or the one CHROME_PATH names.
/* global document, window -- what page.evaluate runs in the browser */
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const HEIGHT = 865
const PAGES = ['pages', 'display', 'alerts', 'voice', 'machines', 'help']

const server = await createServer({ server: { watch: null, hmr: false, host: '127.0.0.1' }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 393, height: HEIGHT }, deviceScaleFactor: 2 })
  const save = async name => {
    // A field that gets focus is scrolled into view a moment later, so go back to the top after that.
    await page.evaluate(() => document.activeElement?.blur())
    await page.waitForTimeout(900)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(300)
    await page.screenshot({ path: `assets/screenshots/phone-${name}.png` })
    console.log('took', name)
  }
  await page.goto(url)
  await page.getByLabel('Pairing links').fill(['desk', 'laptop'].map(name => `${name}.example.ts.net/pair#token=SAMPLE`).join('\n'))
  await save('pair')
  await page.goto(url + '#showcase')
  await page.reload()
  await page.getByText('Needs you').first().waitFor()
  await save('threads')
  for (const id of PAGES) {
    await page.getByRole('navigation').getByRole('button', { name: id[0].toUpperCase() + id.slice(1) }).click()
    await save(id)
    await page.getByRole('button', { name: 'Back' }).click()
  }
} finally {
  await browser.close()
  await server.close()
}
