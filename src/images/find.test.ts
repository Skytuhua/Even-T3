import { describe, expect, it } from 'vitest'
import type { ToolResult } from '../t3/activity'
import type { ThreadMessage } from '../t3/types'
import { imageMarks, imagePath, imagesIn, mentions, outputImageCount } from './find'

const at = (minute: number) => `2026-12-22T10:${String(minute).padStart(2, '0')}:00.000Z`
const reply = (id: string, text: string, minute = 0, extra: Partial<ThreadMessage> = {}): ThreadMessage => ({ id, role: 'assistant', text, streaming: false, createdAt: at(minute), ...extra })
const tool = (itemId: string, minute: number, extra: Partial<ToolResult> = {}): ToolResult => ({ itemId, name: 'mcp__playwright__browser_take_screenshot', at: at(minute), omitted: true, ...extra })
const paths = (text: string) => mentions(text).map(m => m.path ?? m.uri)
const png = { type: 'image', mimeType: 'image/png' }

describe('pictures written into a reply', () => {
  it('are found in every way agents write them', () => {
    expect(mentions('![Home page](shots/home.png)')).toEqual([{ name: 'Home page', path: 'shots/home.png' }])
    expect(paths('![a](<shots/home page.png>) and ![b](shots/home%20page.png "The title")')).toEqual(['shots/home page.png', 'shots/home page.png'])
    expect(paths('![](/tmp/a(1).png)\n![x](file:///tmp/b.png)\n![x](C:\\shots\\c.png)\n![x](file:///C:/shots/d.png)')).toEqual(['/tmp/a(1).png', '/tmp/b.png', 'C:\\shots\\c.png', 'C:/shots/d.png'])
    expect(mentions('<p><img width="40" src="out/chart.png" alt="The chart"></p>')).toEqual([{ name: 'The chart', path: 'out/chart.png' }])
    expect(mentions('![](out/chart.png?raw=1#top)')).toEqual([{ name: 'chart.png', path: 'out/chart.png' }])
  })

  it('include links to picture files, but not links to anything else', () => {
    expect(mentions('See [the mockup](design/mock.webp), [the code](src/app.ts) and [docs](https://example.com/a.png)')).toEqual([{ name: 'the mockup', path: 'design/mock.webp' }])
  })

  it('keep a picture the message carries itself', () => {
    expect(paths('![dot](data:image/png;base64,iVBORw0KGgo=)')).toEqual(['data:image/png;base64,iVBORw0KGgo='])
  })

  it('are not read out of code samples', () => {
    expect(paths('Write `![a](a.png)` like this:\n```md\n![b](b.png)\n```\n~~~\n![c](c.png)\n~~~\n![d](d.png)')).toEqual(['d.png'])
    expect(paths('```\n![open](fence.png)')).toEqual([])
  })

  it('leave out what a T3 server will not serve', () => {
    for (const address of ['https://example.com/a.png', '//cdn.example.com/a.png', 'data:text/html,x', 'data:image/svg+xml;base64,AAAA', 'javascript:alert(1)', '\\\\server\\share\\a.png', 'file://server/share/a.png', '#a', '']) {
      expect([address, paths(`![x](${address})`)]).toEqual([address, []])
    }
  })

  it('survive a stray percent sign in a name', () => {
    expect(imagePath('shots/100%.png')).toBe('shots/100%.png')
  })
})

describe('the words that stand in for a picture', () => {
  it('name it, and leave links and long data addresses out', () => {
    expect(imageMarks('See ![Home page](<shots/home page.png>), ![](out/chart.png?x=1) and [code](a.ts)')).toBe('See [image: Home page], [image: chart.png] and [code](a.ts)')
    expect(imageMarks('![](data:image/png;base64,iVBORw0KGgo=) <img src="x.png" alt="Chart">')).toBe('[image] [image: Chart]')
  })
})

describe('pictures a tool returned', () => {
  it('are counted the way T3 numbers them', () => {
    expect(outputImageCount([{ type: 'text', text: 'Done' }, png, { type: 'image', source: { type: 'base64', media_type: 'image/jpeg' } }])).toBe(2)
    expect(outputImageCount({ content: [png, { type: 'image', mimeType: 'image/svg+xml' }] })).toBe(1)
    expect(outputImageCount(png)).toBe(1)
    expect(outputImageCount({ type: 'image', source: { type: 'url', url: 'x' } })).toBe(0)
    expect(outputImageCount(Array(20).fill(png))).toBe(8)
    for (const none of [undefined, null, 'text', 3, {}, []]) expect(outputImageCount(none)).toBe(0)
  })
})

describe('all pictures in a thread', () => {
  it('come in the order they were made, from you, from tools and from replies', () => {
    const live = {
      messages: [
        reply('m1', 'Look at this', 1, { role: 'user', attachments: [{ type: 'image', id: 'att', name: 'bug.png', mimeType: 'image/png' }, { type: 'file', id: 'log', name: 'log.txt', mimeType: 'text/plain' }] }),
        reply('m2', 'Fixed: ![After](after.png)', 4),
      ],
      tools: [tool('t1', 2), tool('t2', 3, { name: 'Read', viewed: '/w/before 50%.png' })],
    }
    const images = imagesIn(live, 'thread', new Map([['t1', 2]]))
    expect(images.map(i => [i.name, i.from])).toEqual([['bug.png', 'you'], ['browser take screenshot 1', 'agent'], ['browser take screenshot 2', 'agent'], ['before 50%.png', 'agent'], ['After', 'agent']])
    expect(images.map(i => i.source)).toEqual([
      { _tag: 'attachment', attachmentId: 'att', fileName: 'bug.png', mimeType: 'image/png', disposition: 'inline' },
      { _tag: 'tool-output-image', threadId: 'thread', itemId: 't1', index: 0 },
      { _tag: 'tool-output-image', threadId: 'thread', itemId: 't1', index: 1 },
      { _tag: 'media-file', threadId: 'thread', path: '/w/before 50%.png' },
      { _tag: 'media-file', threadId: 'thread', path: 'after.png' },
    ])
    expect(new Set(images.map(i => i.key)).size).toBe(5)
  })

  it('list a file shown twice once, where it was shown last, as a new picture', () => {
    const first = imagesIn({ messages: [reply('m1', '![v1](a.png)', 1)] }, 't')
    const both = imagesIn({ messages: [reply('m1', '![v1](a.png)', 1), reply('m2', '![other](b.png)', 2), reply('m3', '![v2](a.png)', 3)] }, 't')
    expect(both.map(i => i.name)).toEqual(['other', 'v2'])
    expect(both[1].key).not.toBe(first[0].key)
  })

  it('show nothing for a tool until its pictures are counted', () => {
    expect(imagesIn({ messages: [], tools: [tool('t1', 1)] }, 't')).toEqual([])
    expect(imagesIn({ messages: [], tools: [tool('t1', 1, { omitted: false, output: [png] })] }, 't')).toHaveLength(1)
  })

  it('do not take what you type for a picture', () => {
    expect(imagesIn({ messages: [reply('m1', 'add ![logo](logo.png) to the page', 1, { role: 'user' })] }, 't')).toEqual([])
  })

  it('keep only the newest of very many', () => {
    const images = imagesIn({ messages: Array.from({ length: 70 }, (_, i) => reply(`m${i}`, `![n${i}](${i}.png)`, i % 60)) }, 't')
    expect(images).toHaveLength(50)
  })
})
