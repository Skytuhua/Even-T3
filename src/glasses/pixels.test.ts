// @ts-expect-error pngjs ships no types
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { grayPng } from './pixels'

describe('greyscale pictures', () => {
  it('writes a PNG that reads back as it was', () => {
    const pixels = Uint8Array.from({ length: 40 * 30 }, (_, i) => (i * 7) & 255)
    const image = PNG.sync.read(Buffer.from(grayPng(pixels, 40, 30)))
    expect([image.width, image.height]).toEqual([40, 30])
    expect(Uint8Array.from({ length: pixels.length }, (_, i) => image.data[i * 4])).toEqual(pixels)
  })
  it('refuses one too large for a single block', () => {
    expect(() => grayPng(new Uint8Array(300 * 300), 300, 300)).toThrow('too large')
  })
})
