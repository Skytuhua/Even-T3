import type { ThreadLive, ToolResult } from '../t3/activity'
import type { AssetResource } from '../t3/assets'
import type { ThreadMessage } from '../t3/types'

/** A picture in a thread: where it is, and what to call it. */
export interface ThreadImage {
  /** Stays the same while the thread updates. A file shown again later is a new picture: it may have changed. */
  key: string
  name: string
  /** When it was sent, made or shown. */
  at: string
  from: 'you' | 'agent'
  /** What to ask the T3 server for, or a picture written into the message itself. */
  source: AssetResource | { _tag: 'data'; uri: string }
}

/** More than this many is a scroll, not a look: the newest are kept. */
const MAX_IMAGES = 50
/** T3 keeps at most this many pictures from one tool. */
const MAX_TOOL_IMAGES = 8
const FILE = /\.(?:apng|avif|bmp|gif|heic|heif|ico|jfif|jpe?g|png|svg|tiff?|webp)$/i
const RASTER = /^image\/(?:gif|jpeg|png|webp)$/i
const DATA_URI = /^data:image\/(?:gif|jpeg|png|webp);base64,/i

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path

/** How many pictures a tool returned. T3 numbers them in this order, so the count is all we need to ask for each. */
export function outputImageCount(output: unknown): number {
  const blocks = Array.isArray(output) ? output : isObject(output) && Array.isArray(output.content) ? output.content : [output]
  const isImage = (block: unknown) => {
    if (!isObject(block) || block.type !== 'image') return false
    if (isObject(block.source)) return block.source.type === 'base64' && RASTER.test(String(block.source.media_type))
    return RASTER.test(String(block.mimeType))
  }
  return Math.min(MAX_TOOL_IMAGES, blocks.filter(isImage).length)
}

/** The file on the thread's computer a markdown address names, or null when it is not a picture file there. */
export function imagePath(address: string): string | null {
  let path = address.trim()
  // Web pictures are left out: this app only talks to your own T3 servers.
  if (/^file:/i.test(path)) path = path.replace(/^file:(?:\/\/(?:localhost)?(?=\/))?/i, '')
  else if (/^(?:https?:|data:|blob:|\/\/|#|\?)/i.test(path)) return null
  path = path.replace(/[?#].*$/, '')
  try { path = decodeURIComponent(path) } catch { /* a plain % in a name */ }
  path = path.replace(/^\/(?=[A-Za-z]:[\\/])/, '')
  // T3 answers only for its own computer's files, never a network share.
  if (!path || path.startsWith('//') || path.startsWith('\\\\') || /[\r\n]/.test(path) || path.length > 4096) return null
  if (/^[a-z][a-z\d+.-]+:/i.test(path)) return null
  return path
}

const MARKDOWN_LINK = /(!?)\[((?:\\.|[^[\]\\])*)\]\(\s*(?:<((?:\\.|[^<>\\\n])*)>|((?:[^\s()]|\([^\s()]*\))+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g
const IMG_TAG = /<img\s[^<>]*>/gi
const altOf = (tag: string) => /\salt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag)?.slice(1).find(Boolean)?.trim() ?? ''

/** Puts a line of plain words where a message has a picture: the glasses show text and pictures apart. */
export function imageMarks(markdown: string): string {
  const mark = (name: string) => `[image${name ? `: ${name}` : ''}]`
  return markdown
    .replace(MARKDOWN_LINK, (all: string, bang: string, alt: string, quoted?: string, bare?: string) => {
      if (!bang) return all
      const address = quoted ?? bare ?? ''
      return mark(alt.trim() || (address.startsWith('data:') ? '' : baseName(address.replace(/[?#].*$/, ''))))
    })
    .replace(IMG_TAG, tag => mark(altOf(tag)))
}

interface Mention { name: string; path?: string; uri?: string }

/** Pictures written into a reply: `![…](…)`, `<img src>`, and links to picture files. Code samples do not count. */
export function mentions(markdown: string): Mention[] {
  const text = markdown.replace(/(^|\n) {0,3}(```+|~~~+)[\s\S]*?(?:\n {0,3}\2[^\n]*(?=\n|$)|$)/g, '$1').replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g, '')
  const list: Array<Mention & { index: number }> = []
  const add = (index: number, label: string, address: string, link: boolean) => {
    const alt = label.replace(/\\([[\]\\])/g, '$1').trim()
    if (!link && DATA_URI.test(address)) return void list.push({ index, name: alt || 'image', uri: address })
    const path = imagePath(address)
    if (!path || (link && !FILE.test(path))) return
    list.push({ index, name: alt || baseName(path), path })
  }
  for (const m of text.matchAll(MARKDOWN_LINK)) {
    add(m.index, m[2], m[3] !== undefined ? m[3].replace(/\\([<>\\])/g, '$1') : m[4], !m[1])
  }
  for (const m of text.matchAll(IMG_TAG)) {
    const src = /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(m[0])
    if (src) add(m.index, altOf(m[0]), src[1] ?? src[2] ?? src[3], false)
  }
  return list.sort((a, b) => a.index - b.index).map(({ index: _, ...mention }) => mention)
}

/** A message is replaced when it changes, so its pictures are looked for once. */
const found = new WeakMap<ThreadMessage, ThreadImage[]>()

function fromMessage(message: ThreadMessage, threadId: string): ThreadImage[] {
  const known = found.get(message)
  if (known) return known
  const at = message.createdAt
  const from = message.role === 'user' ? 'you' : 'agent'
  const attached = (message.attachments ?? []).filter(a => /^image\//i.test(a.mimeType)).map((a): ThreadImage => ({
    key: `attachment:${a.id}`, name: a.name, at, from,
    source: { _tag: 'attachment', attachmentId: a.id, fileName: a.name, mimeType: a.mimeType, disposition: 'inline' },
  }))
  const written = message.role === 'assistant' ? mentions(message.text) : []
  const images = [...attached, ...written.map(({ name, path, uri }, i): ThreadImage => (uri
    ? { key: `data:${message.id}:${i}`, name, at, from, source: { _tag: 'data', uri } }
    : file(threadId, path!, name, at)))]
  found.set(message, images)
  return images
}

const file = (threadId: string, path: string, name: string, at: string): ThreadImage => ({
  key: `file:${path}@${at}`, name, at, from: 'agent', source: { _tag: 'media-file', threadId, path },
})

/** `browser_take_screenshot`, from `mcp__playwright__browser_take_screenshot`. */
const toolName = (name: string) => name.split('__').at(-1)?.replaceAll('_', ' ').trim() || 'tool'

function fromTool(tool: ToolResult, threadId: string, counted: number | undefined): ThreadImage[] {
  const viewed = tool.viewed && FILE.test(tool.viewed) ? imagePath(tool.viewed.replace(/[%#?]/g, encodeURIComponent)) : null
  // T3 keeps the file itself in place of what the tool returned.
  if (viewed) return [file(threadId, viewed, baseName(viewed), tool.at)]
  const count = tool.omitted ? counted ?? 0 : outputImageCount(tool.output)
  return Array.from({ length: count }, (_, index): ThreadImage => ({
    key: `tool:${tool.itemId}:${index}`, name: `${toolName(tool.name)}${count > 1 ? ` ${index + 1}` : ''}`, at: tool.at, from: 'agent',
    source: { _tag: 'tool-output-image', threadId, itemId: tool.itemId, index },
  }))
}

/**
 * Every picture in a thread, oldest first. `counts` has how many pictures each tool returned, for tools
 * whose result the server leaves out. A file shown more than once is listed where it was shown last.
 */
export function imagesIn(live: Pick<ThreadLive, 'messages' | 'tools'>, threadId: string, counts: ReadonlyMap<string, number> = new Map()): ThreadImage[] {
  const all = [
    ...(live.tools ?? []).flatMap(tool => fromTool(tool, threadId, counts.get(tool.itemId))),
    ...live.messages.flatMap(message => fromMessage(message, threadId)),
  ].map((image, order) => ({ image, order, time: Date.parse(image.at) || 0 }))
  all.sort((a, b) => a.time - b.time || a.order - b.order)
  const last = new Map<string, ThreadImage>()
  for (const { image } of all) {
    const same = image.source._tag === 'media-file' ? `file:${image.source.path}` : image.key
    last.delete(same)
    last.set(same, image)
  }
  return [...last.values()].slice(-MAX_IMAGES)
}
