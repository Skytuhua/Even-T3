import * as sdk from '@evenrealities/even_hub_sdk'
import type { EvenHubEvent } from '@evenrealities/even_hub_sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubCanvas, stubImage } from '../../test/fakeCanvas'
import { speech } from '../../test/t3Server'
import { Fleet } from '../fleet'
import { onShow } from '../images/onShow'
import type { Net } from '../net'
import { ImageError } from '../t3/assets'
import { GlassesController } from './controller'

/** Looking at a thread's pictures on the glasses, with the demo machine. */

const T = sdk.OsEventTypeList
interface Page {
  textObject?: Array<{ containerName?: string; content?: string }>
  imageObject?: Array<{ containerName?: string; width?: number; height?: number }>
  menuObject?: { menuItems?: Array<{ itemID?: number; itemName?: string }> }
}

async function glasses() {
  const data = new Map<string, string>()
  const store = { get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => void data.set(k, v), remove: async (k: string) => void data.delete(k) }
  const fleet = new Fleet({ fetch: async () => { throw new Error('offline') }, WebSocket, inEven: false } as unknown as Net, store, 'test')
  await fleet.init()
  await fleet.startDemo()
  const boxes = new Map<string, string>()
  let page: Page = {}
  let handler: (event: EvenHubEvent) => void = () => {}
  const show = (next: Page) => { page = next; boxes.clear(); for (const b of next.textObject ?? []) boxes.set(b.containerName!, b.content ?? '') }
  const sendImage = vi.fn(async (_: { containerName?: string; imageData?: Uint8Array }): Promise<unknown> => 'success')
  const bridge = {
    onEvenHubEvent: (fn: typeof handler) => { handler = fn; return () => {} },
    createStartUpPageContainer: async (p: Page) => { show(p); return 0 },
    rebuildPageContainer: async (p: Page) => { show(p); return true },
    textContainerUpgrade: async (b: { containerName?: string; content?: string }) => { boxes.set(b.containerName!, b.content ?? ''); return true },
    updateImageRawData: sendImage, shutDownPageContainer: async () => true, audioControl: async () => true,
  }
  await new GlassesController(sdk, bridge as never, fleet, store).start()
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  const send = async (event: unknown, ms = 400) => { handler(event as EvenHubEvent); await wait(ms) }
  const g = {
    fleet, wait, sendImage, demo: fleet.machine('demo')!,
    text: (name: string) => (boxes.get(name) ?? '').trim(),
    screen: () => [...boxes.values()].join('\n'),
    pictures: () => page.imageObject ?? [],
    tap: (ms?: number) => send({ textEvent: {} }, ms),
    down: () => send({ textEvent: { eventType: T.SCROLL_BOTTOM_EVENT } }),
    up: () => send({ textEvent: { eventType: T.SCROLL_TOP_EVENT } }),
    doubleTap: () => send({ sysEvent: { eventType: T.DOUBLE_CLICK_EVENT } }),
    press: () => send({ sysEvent: { eventType: T.LONG_PRESS_EVENT } }),
    speak: () => send({ audioEvent: { audioPcm: speech() } }),
    menu: () => (page.menuObject?.menuItems ?? []).map(i => i.itemName),
    pick: (name: string) => send({ menuItemClickEvent: { itemID: page.menuObject!.menuItems!.find(i => i.itemName === name)!.itemID } }),
    async open(title: string) {
      for (let i = 0; i < 25 && !g.text('selected').includes(title); i++) await g.down()
      await g.tap()
    },
  }
  return g
}

beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') }); stubCanvas(); stubImage() })
afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); onShow.set(null) })

describe('pictures on the glasses', () => {
  it('says there are pictures, opens the newest with a tap and goes back with a double tap', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    expect(g.text('body')).toContain('[image: Add to cart, by week]')
    expect(g.text('status')).toContain('tap: see 3 pictures')
    await g.tap(100)
    expect(g.text('status')).toContain('Opening the picture')
    await g.wait(900)
    expect(g.text('status')).toBe('3/3 Add to cart, by week')
    expect(g.text('side')).toBe('swipe: more · tap: zoom')
    expect(g.pictures()).toHaveLength(4)
    for (const p of g.pictures()) expect(p.width! <= 288 && p.height! <= 144).toBe(true)
    expect(onShow.current?.name).toBe('Add to cart, by week')
    await g.doubleTap()
    expect(g.pictures()).toHaveLength(0)
    expect(g.text('head')).toContain('Tidy the product page')
    expect(onShow.current).toBeNull()
  })

  it('swipes to the others and zooms in and out', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    await g.tap(1000)
    await g.up()
    expect(g.text('status')).toBe('2/3 Product page')
    await g.up()
    expect(g.text('status')).toBe('1/3 phone.png')
    await g.up()
    expect(g.text('status')).toBe('1/3 phone.png')
    g.sendImage.mockClear()
    await g.tap()
    expect(g.text('status')).toBe('2× part 1/6')
    expect(g.sendImage).toHaveBeenCalled()
    await g.down()
    expect(g.text('status')).toBe('2× part 2/6')
    await g.tap(); await g.tap()
    expect(g.text('status')).toBe('1/3 phone.png')
  })

  it('sends one piece at a time, and only pieces that changed', async () => {
    const g = await glasses()
    let busy = 0
    g.sendImage.mockImplementation(async () => { expect(++busy).toBe(1); await new Promise(r => setTimeout(r, 50)); busy--; return 'success' })
    await g.open('Tidy the product page')
    await g.tap(1500)
    const sent = g.sendImage.mock.calls.length
    expect(sent).toBeGreaterThan(0)
    await g.wait(5000)
    expect(g.sendImage).toHaveBeenCalledTimes(sent)
  })

  it('sends a piece again when the glasses lose it, but not for ever', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    g.sendImage.mockClear()
    g.sendImage.mockResolvedValueOnce('sendFailed')
    await g.tap(3000)
    const names = g.sendImage.mock.calls.map(c => c[0].containerName)
    expect(names.filter(n => n === names[0])).toHaveLength(2)
    g.sendImage.mockClear()
    g.sendImage.mockResolvedValue('imageException')
    await g.up()
    await g.wait(10_000)
    expect(g.sendImage.mock.calls.length).toBeLessThanOrEqual(12)
    expect(g.text('status')).toBe('2/3 Product page')
  })

  it('leaves tap-and-hold to the menu, which can also open the pictures', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    await g.tap(200)
    await g.press()
    await g.wait(2000)
    expect(g.pictures()).toHaveLength(0)
    await g.doubleTap()
    await g.open('Tidy the product page')
    expect(g.menu()).toContain('View pictures')
    await g.pick('View pictures')
    expect(g.pictures()).toHaveLength(4)
    expect(g.menu()).toContain('Swap light and dark')
    g.sendImage.mockClear()
    await g.pick('Swap light and dark')
    expect(g.sendImage).toHaveBeenCalled()
  })

  it('says why a picture does not open, and tries again on a tap', async () => {
    const g = await glasses()
    const image = vi.spyOn(g.demo, 'image').mockRejectedValueOnce(new ImageError('permission', 'Demo was paired without “Show image files”. Pair it again with that on to see this picture.'))
    await g.open('Tidy the product page')
    await g.tap(1000)
    expect(g.screen()).toContain('paired without “Show image files”')
    expect(g.pictures()).toHaveLength(0)
    await g.tap(1000)
    expect(image).toHaveBeenCalled()
    expect(g.pictures()).toHaveLength(4)
  })

  it('never shows a picture over the thread after you have gone back', async () => {
    const g = await glasses()
    let arrive = (_: Blob) => {}
    vi.spyOn(g.demo, 'image').mockImplementation(() => new Promise(resolve => { arrive = resolve }))
    await g.open('Tidy the product page')
    await g.tap(1000)
    expect(g.text('status')).toContain('loading Add to cart')
    g.sendImage.mockClear()
    await g.doubleTap()
    arrive(new Blob(['x']))
    await g.wait(2000)
    expect(g.pictures()).toHaveLength(0)
    expect(g.sendImage).not.toHaveBeenCalled()
    expect(onShow.current).toBeNull()
  })

  it('takes a voice message about the picture into its thread', async () => {
    const g = await glasses()
    await g.open('Tidy the product page')
    await g.tap(1000)
    await g.press()
    await g.speak()
    expect(g.text('head')).toContain('Tidy the product page')
    expect(g.screen()).toContain('REC')
  })

  it('answers a question first: a tap there does not open pictures', async () => {
    const g = await glasses()
    await g.open('Migrate billing to v2 API')
    expect(g.screen()).toContain('Allow')
    await g.doubleTap() // to its thread
    await g.tap(1000)
    expect(g.pictures()).toHaveLength(0)
    expect(g.screen()).toContain('Allow')
  })
})
