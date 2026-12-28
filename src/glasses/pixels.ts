const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

/** An 8-bit greyscale PNG, stored without compression: these are a few kilobytes and must not wait on a canvas. */
export function grayPng(pixels: Uint8Array, w: number, h: number): Uint8Array {
  const raw = new Uint8Array((w + 1) * h)
  for (let y = 0; y < h; y++) raw.set(pixels.subarray(y * w, (y + 1) * w), y * (w + 1) + 1)
  if (raw.length > 0xffff) throw new Error('Picture too large')
  let a = 1, b = 0
  for (const byte of raw) { a = (a + byte) % 65521; b = (b + a) % 65521 }
  const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
  const chunk = (type: string, data: number[]) => {
    const body = [...type].map(c => c.charCodeAt(0)).concat(data)
    let crc = 0xffffffff
    for (const byte of body) crc = CRC[(crc ^ byte) & 255] ^ (crc >>> 8)
    return [...u32(data.length), ...body, ...u32((crc ^ 0xffffffff) >>> 0)]
  }
  const len = raw.length
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('IHDR', [...u32(w), ...u32(h), 8, 0, 0, 0, 0]),
    ...chunk('IDAT', [0x78, 0x01, 1, len & 255, len >>> 8, ~len & 255, (~len >>> 8) & 255, ...raw, ...u32(((b << 16) | a) >>> 0)]),
    ...chunk('IEND', []),
  ])
}
