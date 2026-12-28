/** Sample pictures for the demo, drawn as SVG so the app needs no image files. */

const svg = (w: number, h: number, body: string) =>
  new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="Helvetica, Arial, sans-serif">${body}</svg>`], { type: 'image/svg+xml' })
const box = (x: number, y: number, w: number, h: number, fill: string, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
const text = (x: number, y: number, size: number, fill: string, words: string, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" ${extra}>${words}</text>`

/** A running shoe, seen from the side. */
const shoe = (x: number, y: number, scale: number) => `<g transform="translate(${x} ${y}) scale(${scale})">
  <path d="M10 92 C8 60 14 30 34 18 C46 30 60 32 72 22 C96 58 134 70 176 78 C196 82 204 92 204 104 L204 112 L10 112 Z" fill="#2f5bea"/>
  <path d="M10 112 L204 112 C206 126 196 132 184 132 L24 132 C12 132 8 124 10 112 Z" fill="#111827"/>
  <path d="M84 44 L104 34 M98 56 L118 46 M114 66 L134 56" stroke="#fff" stroke-width="6" stroke-linecap="round"/></g>`

const desktop = () => svg(1280, 800, [
  box(0, 0, 1280, 800, '#ffffff'), box(0, 0, 1280, 72, '#f3f4f6'), text(48, 46, 26, '#111827', 'Storefront', 'font-weight="700"'),
  ...['Shoes', 'Clothing', 'Sale'].map((word, i) => text(760 + i * 120, 45, 20, '#374151', word)), text(1160, 45, 20, '#111827', 'Cart (2)', 'font-weight="700"'),
  box(48, 112, 620, 560, '#e5e7eb', 16), shoe(130, 240, 2.2),
  ...[0, 1, 2, 3].map(i => box(48 + i * 158, 692, 146, 84, i ? '#e5e7eb' : '#c7d2fe', 10)),
  text(720, 170, 44, '#111827', 'Trail Runner 2', 'font-weight="700"'), text(720, 226, 32, '#111827', '$128'), text(820, 226, 22, '#6b7280', 'Free returns for 60 days'),
  text(720, 292, 20, '#374151', 'Size'), ...['8', '9', '10', '11', '12'].map((size, i) => box(720 + i * 92, 312, 80, 56, i === 2 ? '#111827' : '#e5e7eb', 8) + text(760 + i * 92, 348, 22, i === 2 ? '#ffffff' : '#111827', size, 'text-anchor="middle"')),
  box(720, 412, 512, 72, '#2f5bea', 12), text(976, 457, 26, '#ffffff', 'Add to cart', 'text-anchor="middle" font-weight="700"'),
  ...['Grippy sole for wet rock and mud', 'Recycled mesh, 240 g', 'Fits true to size'].map((line, i) => text(720, 544 + i * 40, 22, '#374151', `•  ${line}`)),
].join(''))

const phone = () => svg(390, 844, [
  box(0, 0, 390, 844, '#ffffff'), box(0, 0, 390, 64, '#f3f4f6'), text(20, 41, 22, '#111827', 'Storefront', 'font-weight="700"'),
  // The bug to fix: the title runs over the picture and the button is cut off.
  box(20, 84, 350, 220, '#e5e7eb', 12), shoe(80, 130, 1.1), text(20, 300, 44, '#111827', 'Trail Runner 2', 'font-weight="700"'),
  text(20, 350, 26, '#111827', '$128'), ...['8', '9', '10', '11', '12'].map((size, i) => box(20 + i * 92, 380, 80, 56, '#e5e7eb', 8) + text(60 + i * 92, 416, 22, '#111827', size, 'text-anchor="middle"')),
  box(150, 470, 340, 64, '#2f5bea', 12), text(320, 510, 24, '#ffffff', 'Add to cart', 'text-anchor="middle" font-weight="700"'),
].join(''))

const chart = () => {
  const sales = [42, 48, 45, 61, 58, 72, 69, 84, 91, 88, 104, 118]
  const x = (i: number) => 90 + i * 72
  const y = (v: number) => 420 - v * 3
  return svg(960, 500, [
    box(0, 0, 960, 500, '#0f1217'), text(48, 48, 26, '#f3f4f6', 'Add to cart, per 1,000 visits', 'font-weight="700"'),
    ...[0, 40, 80, 120].map(v => `<path d="M80 ${y(v)} H900" stroke="#374151" stroke-width="2"/>${text(66, y(v) + 7, 20, '#9ca3af', String(v), 'text-anchor="end"')}`),
    `<path d="M${sales.map((v, i) => `${x(i)} ${y(v)}`).join(' L')}" fill="none" stroke="#7dd3fc" stroke-width="6" stroke-linejoin="round"/>`,
    ...sales.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="8" fill="#7dd3fc"/>${i % 2 ? '' : text(x(i), 460, 20, '#9ca3af', `W${i + 1}`, 'text-anchor="middle"')}`),
    text(x(11) - 14, y(118) - 22, 26, '#ffffff', '118', 'font-weight="700"'),
  ].join(''))
}

/** By file name or attachment id, as the demo's messages name them. */
export const DEMO_IMAGES: Record<string, () => Blob> = { 'phone.png': phone, 'shots/product-page.png': desktop, 'shots/add-to-cart.png': chart }
