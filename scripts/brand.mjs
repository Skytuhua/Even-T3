// Draws the logo and the store cover: `npm run brand`. The logo is a pair of glasses with a T in one lens
// and a 3 in the other. It is this project's own drawing, not T3's logo.
// Uses the Chrome installed on this computer, or the one CHROME_PATH names, for the words on the cover.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'

// Even Hub wants 24×24 pixels in blocks of 2×2, so one sign here is one block.
const LOGO = [
  '            ',
  '            ',
  '#####  #####',
  '#   ####   #',
  '## ##  ### #',
  '## ##  #   #',
  '## ##  ### #',
  '## ##  #   #',
  '#####  #####',
  '            ',
  '            ',
  '            ',
]
const blocks = LOGO.flatMap((row, y) => [...row].flatMap((sign, x) => sign === '#' ? [[x, y]] : []))
const path = blocks.map(([x, y]) => `M${x * 2} ${y * 2}h2v2h-2z`).join('')
const svg = (fill, size = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="crispEdges">
  <title>T3 Code for glasses</title>
  <path fill="${fill}" d="${path}"/>
</svg>
`
function png([r, g, b]) {
  const image = new PNG({ width: 24, height: 24 })
  for (const [x, y] of blocks) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) image.data.set([r, g, b, 255], ((y * 2 + dy) * 24 + x * 2 + dx) * 4)
  return PNG.sync.write(image)
}
writeFileSync('assets/icon.svg', svg('#232323'))
writeFileSync('assets/icon-light.svg', svg('#f4f4f4'))
writeFileSync('assets/icon.png', png([0x23, 0x23, 0x23]))
writeFileSync('store/icon.png', png([0xf4, 0xf4, 0xf4]))

const { name } = JSON.parse(readFileSync('app.json', 'utf8'))
const font = weight => `@font-face{font-family:Sans;font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-${weight}-normal.woff2`, 'base64')})}`
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 576, height: 288 } })
  await page.setContent(`<style>${font(400)}${font(500)}
    html{background:#0c0c0c}
    body{margin:0;height:288px;color:#f4f4f4;font-family:Sans;display:flex;align-items:center;gap:36px;padding-left:44px}
    h1{margin:0 0 10px;font-size:52px;font-weight:500;letter-spacing:-1.5px;line-height:1}
    p{margin:0;font-size:20px;line-height:27px;color:#a8a8a8}</style>
    ${svg('#f4f4f4', 144)}<div><h1>${name}</h1><p>Your threads, pictures and voice,<br>on your glasses. Unofficial.</p></div>`)
  await page.evaluate('document.fonts.ready')
  const cover = PNG.sync.read(await page.screenshot())
  for (let i = 0; i < cover.data.length; i += 4) cover.data.fill(Math.round((cover.data[i] + cover.data[i + 1] + cover.data[i + 2]) / 3), i, i + 3)
  writeFileSync('store/cover.png', PNG.sync.write(cover))
} finally {
  await browser.close()
}
console.log('drew the logo and the cover')
