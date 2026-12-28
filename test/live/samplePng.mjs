import { createRequire } from 'node:module'

const { PNG } = createRequire(import.meta.url)('pngjs')

/** A light page with a dark block in the middle, so its size and content are easy to recognise. */
export function samplePng(width, height) {
  const png = new PNG({ width, height })
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = x > width / 4 && x < width * 3 / 4 && y > height / 4 && y < height * 3 / 4
      png.data.set(dark ? [30, 60, 160, 255] : [250, 250, 250, 255], (y * width + x) * 4)
    }
  }
  return PNG.sync.write(png)
}
