import * as sdk from '@evenrealities/even_hub_sdk'
import type { EvenHubEvent } from '@evenrealities/even_hub_sdk'
import { vi } from 'vitest'
import { Fleet } from '../src/fleet'
import { GlassesController } from '../src/glasses/controller'
import { SAFETY_PX, textWidth } from '../src/glasses/font'
import type { Net } from '../src/net'
import type { NewThreadSettings } from '../src/settings'
import { speech } from './t3Server'

const T = sdk.OsEventTypeList
export interface TextBox { containerName?: string; content?: string; textColor?: number; xPosition?: number; yPosition?: number; width?: number; height?: number; borderWidth?: number; paddingLength?: number; isEventCapture?: number }
interface PageDraw { textObject?: TextBox[]; imageObject?: unknown[]; menuObject?: { menuItems?: Array<{ itemID?: number; itemName?: string }> } }

/**
 * The glasses with the demo machine, driven the way a wearer does. It says what the display shows and picks
 * menu items by name, so tests hold however the controller is organised inside. Needs fake timers.
 */
export async function glasses({ demo = true, settings = {} as Partial<NewThreadSettings> } = {}) {
  const data = new Map<string, string>()
  const store = { get: async (k: string) => data.get(k) ?? null, set: async (k: string, v: string) => void data.set(k, v), remove: async (k: string) => void data.delete(k) }
  const fetch = vi.fn(async () => { throw new Error('The demo must not use the network') })
  const fleet = new Fleet({ fetch, WebSocket, inEven: false } as unknown as Net, store, 'test')
  await fleet.init()
  if (demo) await fleet.startDemo()
  await fleet.updateSettings(settings)

  const boxes = new Map<string, string>()
  const colors = new Map<string, number>()
  let page: PageDraw = {}
  let menu: Array<{ itemID?: number; itemName?: string }> = []
  let handler: (event: EvenHubEvent) => void = () => {}
  const show = (next: PageDraw) => {
    page = next
    boxes.clear()
    colors.clear()
    for (const box of page.textObject ?? []) { boxes.set(box.containerName!, box.content ?? ''); colors.set(box.containerName!, box.textColor ?? 0) }
    menu = page.menuObject?.menuItems ?? []
  }
  const bridge = {
    onEvenHubEvent: (fn: typeof handler) => { handler = fn; return () => {} },
    createStartUpPageContainer: async (page: PageDraw) => { show(page); return 0 },
    rebuildPageContainer: async (page: PageDraw) => { show(page); return true },
    textContainerUpgrade: async (box: TextBox) => { boxes.set(box.containerName!, box.content ?? ''); if (box.textColor !== undefined) colors.set(box.containerName!, box.textColor); return true },
    updateImageRawData: async () => 0,
    shutDownPageContainer: vi.fn(async () => true),
    audioControl: vi.fn(async () => true),
  }
  await new GlassesController(sdk, bridge as never, fleet, store).start()

  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  const send = async (event: unknown) => { handler(event as EvenHubEvent); await wait(400) }
  const g = {
    fleet, bridge, fetch, wait,
    demo: () => fleet.machine('demo')!,
    text: (box: string) => (boxes.get(box) ?? '').trim(),
    screen: () => [...boxes.values()].join('\n'),
    /** The rows of a thread, with the blank ones. */
    chat: () => ['quiet', 'body'].map(name => boxes.get(name)).join('|'),
    /** What a tap acts on: the brightest text below the heading. */
    lit: () => [...boxes].filter(([name, text]) => !['head', 'status', 'thumb'].includes(name) && colors.get(name) === 4 && text.trim()).map(([, text]) => text.trim()).join('\n'),
    menu: () => menu.map(i => i.itemName),
    /** What is wrong with the screen as the glasses would draw it: their limits, and texts that would spill. */
    flaws(): string[] {
      const texts = page.textObject ?? []
      const items = menu.map(i => i.itemName ?? '')
      return [
        texts.length > 8 ? `${texts.length} text containers` : '',
        (page.imageObject?.length ?? 0) > 4 ? `${page.imageObject!.length} image containers` : '',
        texts.filter(t => t.isEventCapture).length === 1 ? '' : 'not one container for input',
        items.length > 10 ? `${items.length} menu items` : '',
        ...items.filter(name => !name || new TextEncoder().encode(name).length > 31).map(name => `menu item "${name}"`),
        ...texts.flatMap(box => {
          const [name, inset] = [box.containerName!, 2 * ((box.borderWidth ?? 0) + (box.paddingLength ?? 0))]
          const lines = (boxes.get(name) ?? '').trimEnd().split('\n')
          return [
            box.xPosition! + box.width! > 576 || box.yPosition! + box.height! > 288 ? `${name} leaves the screen` : '',
            lines.length * 27 > box.height! - inset && box.height! > 27 ? `${name} has ${lines.length} lines in ${box.height} px` : '',
            // A bar is one symbol wide, and nothing follows it.
            ...lines.filter(line => box.width! > 40 && textWidth(line) > box.width! - inset - SAFETY_PX + 6).map(line => `${name} spills: ${line}`),
          ]
        }),
      ].filter(Boolean)
    },
    async pick(name: string) {
      const item = menu.find(i => i.itemName === name)
      if (!item) throw new Error(`No "${name}" in the menu: ${g.menu().join(', ')}`)
      await send({ menuItemClickEvent: { itemID: item.itemID } })
    },
    /** The menu item as it is now, to pick later: the menu stays open while things change underneath. */
    menuItem(name: string) {
      const itemID = menu.find(i => i.itemName === name)!.itemID
      return () => send({ menuItemClickEvent: { itemID } })
    },
    tap: () => send({ textEvent: {} }),
    doubleTap: () => send({ sysEvent: { eventType: T.DOUBLE_CLICK_EVENT } }),
    event: send,
    /** An event without the pause after it. */
    now: (event: EvenHubEvent) => handler(event),
    down: () => send({ textEvent: { eventType: T.SCROLL_BOTTOM_EVENT } }),
    up: () => send({ textEvent: { eventType: T.SCROLL_TOP_EVENT } }),
    /** One swipe reported several times, 60 ms apart. */
    async burst(times: number, way: 'up' | 'down' = 'down') {
      for (let i = 0; i < times; i++) { handler({ textEvent: { eventType: way === 'up' ? T.SCROLL_TOP_EVENT : T.SCROLL_BOTTOM_EVENT } } as EvenHubEvent); await wait(60) }
      await wait(400)
    },
    /** Something else takes the glasses screen, or gives it back. */
    system: (eventType: number) => send({ sysEvent: { eventType } }),
    /** Holds. Right after a tap a hold opens the menu, so this waits until it is a hold of its own. */
    async press() { await wait(400); await send({ sysEvent: { eventType: T.LONG_PRESS_EVENT } }) },
    release: () => send({ sysEvent: { eventType: T.LONG_PRESS_RELEASE_EVENT } }),
    speak: () => send({ audioEvent: { audioPcm: speech() } }),
    /** Swipes down until `text` is on the card, or lit on it. */
    async choose(text: string) {
      for (let i = 0; i < 25; i++) {
        if (g.lit().includes(text)) return
        await g.down()
      }
      throw new Error(`"${text}" cannot be highlighted:\n${g.screen()}`)
    },
    async open(title: string) { await g.choose(title); await g.tap() },
  }
  return g
}
