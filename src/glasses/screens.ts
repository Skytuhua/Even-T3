import { tableRows } from './tables'
import { charWidth, fitWidth, goesOn, LINE_PX, SAFETY_PX, textWidth, wrapWidth } from './font'
import { imageMarks } from '../images/find'
import type { Heading, HeadPart } from './heading'
import { FIT_NOTE_START, type ListField } from '../settings'
import { requestSummary } from '../t3/activity'
import type { Glance } from '../t3/machine'
import { byGroup, byProject, coordinatorOf, isBusy, NO_PROJECT, type GroupOfThreads } from '../t3/pinned'
import type { PinnedThread, ThreadMessage, ThreadStatus } from '../t3/types'

/**
 * Screen geometry. Every row is one 27 px text line; the 288 px screen holds 10. Rows sit 4 px from
 * the top so the last one clears the bottom edge.
 */
export const TOP = 4
export const rowY = (row: number) => TOP + row * LINE_PX
export const rowsH = (rows: number) => rows * LINE_PX
export const ROWS = 10

export const BAR_W = 20
export const FULL_W = 576
/** Text read beside a scrollbar: a margin on the left, the bar on the right. */
export const TEXT_W = FULL_W - BAR_W - 14

/** Lines of a conversation on screen, between the heading and the bottom line. */
export const THREAD_BODY_ROWS = ROWS - 2

/** Keep only the tail of a conversation: the glasses never show more than a few turns. */
export const MAX_MESSAGES = 12

// --- symbols ---------------------------------------------------------------------------------

export type Mark = 'run' | 'ask' | 'new' | 'done' | 'idle' | 'fail' | 'stop'

export const MARK: Record<Mark, string> = { run: '▶', ask: '★', new: '●', done: '○', idle: '○', fail: '■', stop: '□' }

export function markFor(status: ThreadStatus, needsInput: boolean, unread: boolean): Mark {
  if (needsInput) return 'ask'
  if (isBusy(status)) return 'run'
  if (status === 'failed') return 'fail'
  if (status === 'interrupted' || status === 'cancelled' || status === 'rolled_back') return 'stop'
  if (unread) return 'new'
  return status === 'completed' ? 'done' : 'idle'
}

const SPINNER = ['▁', '▃', '▅', '▇', '▅', '▃']
export const spinner = (tick: number) => SPINNER[((tick % SPINNER.length) + SPINNER.length) % SPINNER.length]

const LEVELS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█']
/** Peak (0..32768) to a meter glyph, on a log-ish curve so normal speech moves the bars. */
export function levelGlyph(peak: number): string {
  const n = Math.max(0, Math.min(1, Math.log10(1 + peak / 120) / Math.log10(1 + 32768 / 120)))
  return LEVELS[Math.round(n * (LEVELS.length - 1))]
}

export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** How long something has been going, in words: it changes once a minute, not every second. */
export function spell(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return 'under 1 min'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return h < 24 ? `${h} h${min % 60 ? ` ${min % 60} min` : ''}` : `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ''}`
}

/** "Working 3 min", for a thread that is at work. */
export const working = (runStartedAt: string | null | undefined, now: number) =>
  `Working${runStartedAt ? ` ${spell(now - Date.parse(runStartedAt))}` : ''}`

export function age(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86400)}d`
}

/**
 * Right-aligns `text` inside `widthPx` by padding with spaces (the font has no alignment). It stops
 * `SAFETY_PX` short of the edge: a line that spills over wraps and shoves every row below it.
 */
export function alignRight(text: string, widthPx: number): string {
  const pad = Math.max(0, Math.floor((widthPx - SAFETY_PX - textWidth(text)) / charWidth(' ')))
  return ' '.repeat(pad) + text
}

// --- list ------------------------------------------------------------------------------------

export interface ListRow {
  key: string
  /** Quiet threads have none: only what has news stands out. */
  mark: Mark | 'add' | null
  title: string
  /** Right column: how it stands, in words. */
  side: string
  /** Set in from the left: a thread under its open group. */
  indent?: boolean
  /** The thread that runs its group. */
  lead?: boolean
  /** A label between rows, not a choice. */
  heading?: boolean
}

/** How a thread that is not at work stands, said in words so the marks need no learning. */
const ENDED: Partial<Record<Mark, string>> = { new: 'new reply', done: 'done', fail: 'failed', stop: 'stopped' }
const ended = (mark: Mark, t: PinnedThread, now: number) => [ENDED[mark], age(t.updatedAt, now)].filter(Boolean).join(' ')
/** "failed 2h ago", for a thread that is not at work. */
export function standing(t: PinnedThread, now: number, unread = false): string {
  const since = age(t.updatedAt, now)
  return [ENDED[markFor(t.status, t.needsInput, unread)], since === 'now' ? 'just now' : `${since} ago`].filter(Boolean).join(' ')
}

/** A thread as one line under the card. */
export function threadRow(t: PinnedThread, unread: boolean, now: number): ListRow {
  const mark = markFor(t.status, t.needsInput, unread)
  const side = mark === 'ask' ? 'needs you' : mark === 'run' ? `working${t.runStartedAt ? ` ${age(t.runStartedAt, now)}` : ''}` : ended(mark, t, now)
  return { key: `${t.machineId}:${t.id}`, mark: mark === 'done' || mark === 'idle' ? null : mark, title: t.title, side }
}

const oneLine = (text: string) => plainText(text).replace(/\s+/g, ' ').trim()

/** Lines of detail a thread has on the card, under its title. */
export const DETAIL_ROWS = 2

/**
 * A thread on the card: how it stands and what it asks or does, then the start of its latest reply, so you
 * often need not open it. A question may take both lines.
 */
export function threadCard(t: PinnedThread, unread: boolean, glance: Glance | undefined, now: number, { fields, several, width, rows = DETAIL_ROWS }: { fields: readonly ListField[]; several: boolean; width: number; rows?: number }): { mark: ListRow['mark']; title: string; side: string; detail: string[] } {
  const { mark, title } = threadRow(t, unread, now)
  const kind = markFor(t.status, t.needsInput, unread)
  const project = fields.includes('project') ? t.project : ''
  const step = fields.includes('activity') ? glance?.step : ''
  const request = kind === 'ask' ? requestSummary(glance?.request).replace(/\s+/g, ' ') : ''
  const state = kind === 'ask' ? `Needs you: ${request || 'open it to see what'}`
    : kind === 'run' ? [working(t.runStartedAt, now), step].filter(Boolean).join(' · ')
    : standing(t, now, unread).replace(/^./, c => c.toUpperCase())
  const reply = fields.includes('reply') && glance?.reply ? oneLine(glance.reply) : ''
  const asked = kind === 'ask' ? wrapWidth(state, width) : [[state, project].filter(Boolean).join(' · ')]
  const lines = asked.length > rows ? [...asked.slice(0, rows - 1), asked.slice(rows - 1).join(' ')] : asked
  const rest = [kind === 'ask' ? project : '', reply].filter(Boolean).join(' · ')
  return { mark, title, side: several && fields.includes('machine') ? t.machineLabel : '', detail: lines.length < rows && rest ? [...lines, rest] : lines }
}

const headingRow = (title: string): ListRow => ({ key: `heading ${title}`, heading: true, mark: null, title: `── ${title}`, side: '' })
/** 0 waits on you, 1 is working, 2 has a new reply, 3 is the rest. */
function attention(t: PinnedThread, unread: (t: PinnedThread) => boolean): number {
  const mark = markFor(t.status, t.needsInput, unread(t))
  return mark === 'ask' ? 0 : mark === 'run' ? 1 : mark === 'new' ? 2 : 3
}

const sortBy = <T,>(list: T[], rank: (item: T) => number): T[] =>
  list.map((item, i) => ({ item, i, r: rank(item) })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.item)

/** Threads waiting on you first, then the working ones, then ones with a new reply, then the rest. Each group keeps its order. */
export const attentionFirst = (threads: PinnedThread[], unread: (t: PinnedThread) => boolean): PinnedThread[] => sortBy(threads, t => attention(t, unread))

/** A T3 group's row. Open, its threads follow it, each as a `member`. */
export interface GroupEntry { group: GroupOfThreads; open: boolean }
/** A thread under its open group. */
export interface MemberEntry { member: PinnedThread; coordinator?: boolean }
export type ListEntry = PinnedThread | GroupEntry | MemberEntry

/**
 * The list in order. `threads` has every thread, also those in a closed group; `entries` has what gets a
 * row. Each heading goes before the entry at that index, and from `projectsFrom` on they are projects.
 */
export interface ThreadOrder { threads: PinnedThread[]; entries: ListEntry[]; headings: Map<number, string>; projectsFrom: number }

/** How to group the threads that are not pinned: by project, and by T3 group with these ones open (null: not at all). */
export interface Grouping { projects: boolean; openGroups: ReadonlySet<string> | null }

/**
 * Everything that needs you, then everything that is working, pinned or not. After those the pinned threads,
 * then the rest, each with new replies on top; grouped by project, the rest is the groups (they can span
 * projects), then each project under its name. A T3 group moves as one and ranks as its most urgent thread;
 * its coordinator is always first in it.
 */
export function orderThreads(pinned: PinnedThread[], others: PinnedThread[], unread: (t: PinnedThread) => boolean, { projects, openGroups }: Grouping): ThreadOrder {
  const { groups, rest } = openGroups ? byGroup(others) : { groups: [], rest: others }
  type Unit = PinnedThread | GroupOfThreads
  const threadsOf = (u: Unit) => ('threads' in u ? u.threads : [u])
  const groupAt = new Map(groups.map(g => [g.threads[0], g]))
  const single = new Set(rest)
  // A group takes the place of its first thread.
  const units = others.flatMap((t): Unit[] => (single.has(t) ? [t] : groupAt.has(t) ? [groupAt.get(t)!] : []))

  const order: ThreadOrder = { threads: [], entries: [], headings: new Map(), projectsFrom: Infinity }
  const add = (list: Unit[]) => {
    for (const u of list) {
      if (!('threads' in u)) { order.threads.push(u); order.entries.push(u); continue }
      const lead = coordinatorOf(u.threads, [...pinned, ...others])
      const members = [...(lead ? [lead] : []), ...attentionFirst(u.threads.filter(t => t !== lead), unread)]
      const open = openGroups!.has(u.id)
      order.threads.push(...members)
      order.entries.push({ group: { ...u, threads: members }, open }, ...(open ? members.map(member => ({ member, coordinator: member === lead })) : []))
    }
  }
  const heading = (title: string) => order.headings.set(order.entries.length, title)
  const rank = (u: Unit) => Math.min(...threadsOf(u).map(t => attention(t, unread)))
  const urgentFirst = (list: Unit[]) => sortBy(list, rank)
  const active = (u: Unit) => rank(u) < 2

  add(urgentFirst([...pinned, ...units].filter(active)))
  const quietPinned = pinned.filter(t => !active(t))
  const quiet = units.filter(u => !active(u))
  add(urgentFirst(quietPinned))
  if (!projects) {
    add(urgentFirst(quiet))
    return order
  }
  const quietGroups = quiet.filter(u => 'threads' in u)
  if (quietGroups.length) heading('Groups')
  add(urgentFirst(quietGroups))
  order.projectsFrom = order.entries.length
  for (const { project, threads } of byProject(quiet.filter((u): u is PinnedThread => !('threads' in u)))) {
    heading(project || NO_PROJECT)
    add(urgentFirst(threads))
  }
  return order
}

export const groupKey = (id: string) => `group ${id}`
/** The most telling mark of a group's threads stands for all of them. */
const GROUP_MARKS: Mark[] = ['ask', 'run', 'fail', 'new', 'stop', 'done', 'idle']

/** How many of a group's threads need you or work, in words, and which. */
function groupNews(group: GroupOfThreads, unread: (t: PinnedThread) => boolean) {
  const marks = group.threads.map(t => markFor(t.status, t.needsInput, unread(t)))
  const of = (mark: Mark) => group.threads.filter((_, i) => marks[i] === mark)
  const ask = of('ask')
  const run = of('run')
  const counts = [ask.length ? needYou(ask.length) : '', run.length ? `${run.length} working` : ''].filter(Boolean)
  const mark = GROUP_MARKS.find(m => marks.includes(m))!
  return { counts, busy: [...ask, ...run], mark: mark === 'done' || mark === 'idle' ? null : mark }
}
const sizeOf = (group: GroupOfThreads) => `${group.threads.length} threads`

export function groupRow({ group, open }: GroupEntry, unread: (t: PinnedThread) => boolean): ListRow {
  const { counts, mark } = groupNews(group, unread)
  // Open, its threads say this themselves.
  return { key: groupKey(group.id), mark, title: group.name, side: open || !counts.length ? sizeOf(group) : counts[0] }
}

export function groupCard({ group, open }: GroupEntry, unread: (t: PinnedThread) => boolean) {
  const { counts, busy, mark } = groupNews(group, unread)
  return { mark, title: group.name, side: sizeOf(group), detail: [counts.join(' · ') || 'Nothing working', open ? '' : (busy.length ? busy : group.threads).map(t => t.title).join(', ')].filter(Boolean) }
}

export const NEW_KEY = 'new'
export const NEW_ROW: ListRow = { key: NEW_KEY, mark: 'add', title: 'New thread', side: '' }

/** `+ New thread`, then every thread and group. */
export function buildRows(
  entries: ListEntry[],
  unread: (t: PinnedThread) => boolean,
  now: number,
  /** Headings by the index of the entry they go before. */
  headings: Map<number, string> = new Map(),
): ListRow[] {
  return [NEW_ROW, ...entries.flatMap((entry, i) => {
    const heading = headings.get(i)
    const row = 'group' in entry && 'open' in entry ? groupRow(entry, unread)
      : 'member' in entry ? { ...threadRow(entry.member, unread(entry.member), now), indent: true, ...(entry.coordinator ? { lead: true } : {}) }
      : threadRow(entry, unread(entry), now)
    return heading === undefined ? [row] : [headingRow(heading), row]
  })]
}

export interface HeaderMachine { label: string; connected: boolean }

/** The heading over the threads: what needs you, what is working, and a machine that is out of reach. */
export function listHeading(threads: PinnedThread[], machines: HeaderMachine[], { title = '', extra = [], time = '', counts = !title }: { title?: string; extra?: string[]; time?: string; /** Say how many work: where the threads are the subject. */ counts?: boolean } = {}): Heading {
  const count = (mark: Mark) => threads.filter(t => markFor(t.status, t.needsInput, false) === mark).length
  const ask = count('ask')
  const run = count('run')
  const offline = machines.filter(m => !m.connected)
  const notes: HeadPart[] = [
    ...(run && counts ? [{ text: `${run} working`, look: 'note' as const, icon: 'run' as const }] : []),
    ...(!ask && !run && !title ? [{ text: threads.length ? 'All quiet' : 'No open threads', look: 'note' as const }] : []),
    ...(offline.length ? [{ text: offline.length === 1 ? `${offline[0].label} offline` : `${offline.length} offline`, look: 'note' as const, short: `${offline.length} offline` }] : []),
    ...extra.map(text => ({ text, look: 'note' as const })),
  ]
  return {
    left: [...(title ? [{ text: title, look: 'title' as const }] : []), ...(ask ? [{ text: needYou(ask), look: 'lamp' as const }] : []), ...notes],
    right: time ? [{ text: time, look: 'quiet' }] : [],
  }
}

export const needYou = (count: number) => `${count} ${count === 1 ? 'needs' : 'need'} you`

/**
 * A scrollbar as two layers drawn in the same place: a dim `│` track on every row, and the same thin
 * glyph bright where the thumb is. Brightness, not a block glyph, marks the position. Empty when
 * everything fits.
 */
export function scrollbar(total: number, start: number, visibleRows: number): { track: string; thumb: string } {
  if (total <= visibleRows) return { track: '', thumb: '' }
  const size = Math.max(1, Math.round((visibleRows / total) * visibleRows))
  const maxStart = total - visibleRows
  const top = Math.round((Math.min(start, maxStart) / maxStart) * (visibleRows - size))
  const rows = Array.from({ length: visibleRows }, (_, i) => i >= top && i < top + size)
  return {
    track: rows.map(on => (on ? '' : '│')).join('\n'),
    thumb: rows.map(on => (on ? '┃' : '')).join('\n'),
  }
}

// --- thread ----------------------------------------------------------------------------------

/** "3:05 PM", "15:05", or '' when hidden. */
export function formatClock(date: Date, format: 'off' | '12h' | '24h'): string {
  if (format === 'off') return ''
  const m = String(date.getMinutes()).padStart(2, '0')
  const h = date.getHours()
  if (format === '24h') return `${String(h).padStart(2, '0')}:${m}`
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`
}

/** A block of code up to its closing fence, or to the end while it is still being written. */
const FENCED = /^[ \t]*(`{3,}|~{3,})[^\n]*(?:\n|$)([\s\S]*?)(?:^[ \t]*\1[`~]*[ \t]*$\n?|$(?![\s\S]))/gm
const CODE = /(?<!`)(`+)(?!`)([^\n]*?[^`\n])\1(?!`)/g
const LINK = /\[([^[\]\n]+)\]\((?:<[^<>\n]*>|(?:[^()\s]|\([^()\s]*\))*)(?:\s+["'][^"'\n]*["'])?\)/g
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

/**
 * Strips markdown markers the glasses can't render. Code keeps every character: `__init__` is not bold there.
 * Each pattern stops at the next place it could start, so a long message full of loose marks takes no time.
 */
export function plainText(markdown: string): string {
  const code: string[] = []
  // Code is set aside behind a sign no text has, and put back at the end.
  const keep = (text: string) => `\ue000${code.push(text) - 1}\ue001`
  const text = tableRows(markdown.replace(/[\ue000\ue001]/g, ''))
    .replace(FENCED, (_all, _fence, body: string) => (body ? `${keep(body.replace(/\n$/, ''))}\n` : ''))
    .replace(CODE, (_all, _ticks, body: string) => keep(body.length > 2 && /^ .* $/.test(body) ? body.slice(1, -1) : body))
  return imageMarks(text)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:details|summary|kbd|sub|sup)\b[^<>\n]*>/gi, '')
    .replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$/gm, '')
    .replace(/^#{1,6}[ \t]+/gm, '')
    .replace(/^[ \t]*[-*+][ \t]+(?=\S|$)/gm, '· ')
    .replace(/^· \[ \]\s/gm, '□ ')
    .replace(/^· \[[xX]\]\s/gm, '√ ')
    .replace(LINK, '$1')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(?<![\w_])__(?=\S)((?:(?!__).)+)(?<=\S)__(?![\w_])/g, '$1')
    .replace(/(?<![\w*])\*(?=[^\s*])([^*\n]+?)(?<=[^\s*])\*(?![\w*])/g, '$1')
    .replace(/(?<![\w_])_(?=[^\s_])([^_\n]+?)(?<=[^\s_])_(?![\w_])/g, '$1')
    .replace(/~~(?=\S)((?:(?!~~).)+)(?<=\S)~~/g, '$1')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_all, name: string) => ENTITIES[name])
    .replace(/\ue000(\d+)\ue001/g, (_all, at: string) => code[Number(at)])
}

const VOICE_PREFIX = 'Voice message from my Even G2 glasses'

/**
 * What a message shows on the glasses. For your own messages, the note added after what you said is
 * hidden: `note` is the one in use now, and notes that start like the default are hidden too.
 */
export function displayText(message: Pick<ThreadMessage, 'role' | 'text' | 'attachments'>, note = ''): string {
  if (message.role !== 'user') return plainText(message.text).trim()
  if (message.text.startsWith(VOICE_PREFIX)) return '(voice message)'
  let text = message.text
  const at = note ? text.lastIndexOf(`\n\n${note}`) : -1
  if (at >= 0) text = text.slice(0, at)
  const old = text.indexOf(`\n\n${FIT_NOTE_START}`)
  if (old >= 0) text = text.slice(0, old)
  const images = (message.attachments ?? []).filter(a => a.mimeType.startsWith('image/')).map(a => `[image: ${a.name}]`)
  return [plainText(text).trim(), ...images].filter(Boolean).join(' ')
}

/**
 * Chat lines. Your messages are one line starting with `>`, cut with `…` if longer; messages from
 * another agent are one line starting with `From` and the sending thread's name; turns are separated by a blank line; a reply
 * still being written ends with `…`. Only the last few messages are used.
 */
/** A message one agent sent another: shown as one line, `From sender: message`. */
export const isFromAgent = (m: Pick<ThreadMessage, 'role' | 'createdBy' | 'senderThreadId'>) =>
  m.role === 'user' && (m.createdBy === 'agent' || Boolean(m.senderThreadId))

export function chatLines(
  messages: ThreadMessage[],
  widthPx = TEXT_W,
  limit = MAX_MESSAGES,
  senderName: (threadId: string) => string | undefined = () => undefined,
  gap = true,
  note = '',
  /** Filled with where each reply's lines are: [first line, line count]. */
  spans?: Map<ThreadMessage['id'], [number, number]>,
  /** Filled with the lines that are not this agent's: yours, and other agents'. */
  others?: Set<number>,
): string[] {
  const lines: string[] = []
  const recent = messages.filter(m => m.role === 'user' || m.role === 'assistant').slice(-limit)
  const youPrefix = 'You: '
  for (const message of recent) {
    const text = displayText(message, note)
    if (!text) continue
    if (gap && lines.length) lines.push('')
    if (message.role === 'user') others?.add(lines.length)
    if (isFromAgent(message)) {
      const from = (message.senderThreadId && senderName(message.senderThreadId)) || 'another agent'
      lines.push(fitWidth(`From ${from}: ${text.replace(/\s+/g, ' ')}`, widthPx))
    } else if (message.role === 'user') {
      // Your own messages take one line: you know what you said, the reply is what matters.
      lines.push(youPrefix + fitWidth(text, widthPx - textWidth(youPrefix)))
    } else {
      const body = wrapWidth(text, widthPx - charWidth('…'))
      if (message.streaming) body[body.length - 1] = `${body.at(-1) ?? ''}…`
      spans?.set(message.id, [lines.length, body.length])
      lines.push(...body)
    }
  }
  return lines
}

/** Thread scrollbar, measured from the bottom because the chat follows the newest line. */
export function chatBar(total: number, rows: number, fromBottom: number) {
  return scrollbar(total, Math.max(0, total - rows - fromBottom), rows)
}

// --- answering questions and approvals --------------------------------------------------------

export interface ChoiceRow {
  key: string
  label: string
  /** What it means, shown while it is on the card. */
  detail?: string
  /** Ticked, or chosen before. */
  mark: '●' | '■' | '□' | null
}

export interface AnswerView {
  /** Which question of how many, or that an answer was spoken. */
  side: string
  /** The question, or what needs approval and its details, wrapped. */
  prompt: string[]
  rows: ChoiceRow[]
  /** Every word of it, the answers included, for when it does not all fit beside them. */
  full: string[]
}

export const DONE_KEY = '__done'
/** Shows all of a prompt that is too long to stand above its choices. */
export const MORE_KEY = '__more'
/** Stands in for the answers of a question that offers none. */
export const SAY_KEY = '__say'

/** One question of a request: its options, checkboxes for multi-select, and a Done row. */
export function questionView(
  q: { header: string; question: string; options: Array<{ label: string; description?: string; value?: string }>; multiSelect?: boolean },
  index: number,
  total: number,
  chosen: string[],
  voiced: boolean,
): AnswerView {
  const valueOf = (o: { label: string; value?: string }) => o.value ?? o.label
  const rows: ChoiceRow[] = q.options.map(o => ({
    key: valueOf(o),
    label: o.label,
    detail: o.description,
    mark: q.multiSelect ? (chosen.includes(valueOf(o)) ? '■' : '□') : chosen.includes(valueOf(o)) ? '●' : null,
  }))
  if (!rows.length) rows.push({ key: SAY_KEY, label: 'Hold and say your answer', mark: null })
  else if (q.multiSelect) rows.push({ key: DONE_KEY, label: chosen.length ? `Done, ${chosen.length} picked` : 'Done', mark: null })
  return {
    side: [voiced ? 'answered by voice' : '', total > 1 ? `question ${index + 1} of ${total}` : ''].filter(Boolean).join(', '),
    prompt: wrapWidth(q.question, PROMPT_W),
    rows,
    full: [...wrapWidth(q.question, PROMPT_W), ...q.options.flatMap(o => ['', ...wrapWidth(`• ${o.label}`, PROMPT_W), ...(o.description ? wrapWidth(o.description, PROMPT_W) : [])])],
  }
}

export function approvalView(what: string, detail: string, options: Array<{ decision: string; label: string; warning?: string }>): AnswerView {
  const prompt = [...wrapWidth(what, PROMPT_W), ...(detail ? wrapWidth(detail, PROMPT_W) : [])]
  const warned = options.filter(o => o.warning).flatMap(o => ['', ...wrapWidth(`• ${o.label}: ${o.warning}`, PROMPT_W)])
  return { side: '', prompt, rows: options.map(o => ({ key: o.decision, label: o.label, detail: o.warning, mark: null })), full: [...prompt, ...warned] }
}

const PROMPT_W = FULL_W - 20
const DETAIL_W = PROMPT_W - 40
/** Lines of prompt, card and rows that fit together on the screen. */
const ANSWER_LINES = 7
const MAX_DETAIL = 3

/**
 * How an answer shares the screen: the prompt gets what it needs while two other choices stay in sight, and
 * the card is as tall as the longest answer with its description. What does not fit ends in `…`; then `cut` is
 * true, and there is a choice more that shows all of it.
 */
export function answerShape(view: AnswerView): { prompt: string[]; cut: boolean; cardRows: number; title: (row: ChoiceRow) => string; detail: (row: ChoiceRow) => string[] } {
  // A long answer goes on in the lines under its first one, before what describes it.
  const label = (row: ChoiceRow) => wrapWidth(row.label, DETAIL_W)
  const under = (row: ChoiceRow) => [...label(row).slice(1), ...(row.detail ? wrapWidth(row.detail, DETAIL_W) : [])]
  const longest = Math.max(0, ...view.rows.map(r => under(r).length))
  const wants = Math.min(MAX_DETAIL, longest)
  const share = (others: number) => {
    const promptRoom = Math.max(1, ANSWER_LINES - others - 1 - Math.min(1, wants))
    const prompt = clip(view.prompt, promptRoom, PROMPT_W)
    const detailRows = Math.min(wants, ANSWER_LINES - others - 1 - prompt.length)
    return { prompt, detailRows, cut: view.prompt.length > promptRoom || longest > detailRows }
  }
  const others = Math.min(2, view.rows.length - 1)
  const all = share(others)
  // The choice that shows all of it needs a line too.
  const { prompt, detailRows, cut } = all.cut && others < 2 ? { ...share(others + 1), cut: true } : all
  return { prompt, cut, cardRows: 1 + detailRows, title: row => label(row)[0] ?? '', detail: row => clip(under(row), detailRows, DETAIL_W) }
}

/** The first `max` lines; the last one ends in `…` if there were more. */
function clip(lines: string[], max: number, px: number): string[] {
  if (lines.length <= max) return lines
  return max > 0 ? [...lines.slice(0, max - 1), goesOn(lines[max - 1], px)] : []
}
