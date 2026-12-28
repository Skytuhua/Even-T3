import { tableRows } from './tables'
import { isDenyDecision } from './decisions'
import { charWidth, fitWidth, LINE_PX, SAFETY_PX, textWidth, wrapWidth } from './font'
import { imageMarks } from '../images/find'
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
export const TEXT_W = FULL_W - BAR_W - 4

/** Thread screen: title row, status row, chat. List screen: header row, threads. */
export const THREAD_BODY_ROWS = ROWS - 2
export const LIST_ROWS = ROWS - 1

/** Keep only the tail of a conversation: the glasses never show more than a few turns. */
export const MAX_MESSAGES = 12

// --- symbols ---------------------------------------------------------------------------------

export type Mark = 'run' | 'ask' | 'new' | 'done' | 'idle' | 'fail' | 'stop'

export const MARK: Record<Mark, string> = { run: '▶', ask: '★', new: '●', done: '○', idle: '○', fail: '■', stop: '□' }

const BUSY = new Set(['preparing', 'queued', 'starting', 'running'])

export function markFor(status: ThreadStatus, needsInput: boolean, unread: boolean): Mark {
  if (needsInput || status === 'waiting') return 'ask'
  if (BUSY.has(status)) return 'run'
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
  mark: Mark | 'add' | 'sep'
  title: string
  /** Right column: how it ended and how long ago, or which machine it is on. */
  side: string
  /** Shown after the title, dimmer in meaning if not in colour; dropped first when space is short. */
  detail: string
  /** Its own line under the title: what a thread at work is doing, or what one asks of you. */
  note?: string
  /** Set in from the left: a thread under its open group. */
  indent?: boolean
}

/** What a thread's row says besides its title. `note` is its second line; without one the row takes one line. */
export type RowText = Pick<ListRow, 'detail' | 'note'> & { side?: string }

/** How a thread that is not at work stands, said in words so the marks need no learning. */
const ENDED: Partial<Record<Mark, string>> = { new: 'new reply', done: 'done', fail: 'failed', stop: 'stopped' }

export function threadRow(t: PinnedThread, unread: boolean, now: number, { detail, note, side }: RowText = { detail: '' }): ListRow {
  const mark = markFor(t.status, t.needsInput, unread)
  const said = mark === 'ask' ? 'needs you' : mark === 'run' ? working(t.runStartedAt, now).toLowerCase() : [ENDED[mark], age(t.updatedAt, now)].filter(Boolean).join(' ')
  return { key: `${t.machineId}:${t.id}`, mark, title: t.title, side: note ? side ?? '' : said, detail, note }
}

/** What the user chose to see beside a thread's title, in a fixed order, as one line. */
export function listDetail(fields: readonly ListField[], t: PinnedThread, glance: Glance | undefined, showMachine: boolean): string {
  const oneLine = (text: string) => plainText(text).replace(/\s+/g, ' ').trim()
  const parts: string[] = []
  if (fields.includes('activity') && isBusy(t.status) && glance?.step) parts.push(glance.step)
  if (fields.includes('reply') && glance?.reply) parts.push(oneLine(glance.reply))
  if (fields.includes('project') && t.project) parts.push(t.project)
  if (fields.includes('machine') && showMachine) parts.push(t.machineLabel)
  return parts.filter(Boolean).join(' · ')
}

/**
 * What a row says about its thread. One that is working or needs you gets a second line that says so in
 * full; the rest stay on one line. With `oneLine` (the Compact density) every thread does.
 */
export function rowText(fields: readonly ListField[], t: PinnedThread, glance: Glance | undefined, now: number, { several, oneLine }: { several: boolean; oneLine: boolean }): RowText {
  const mark = markFor(t.status, t.needsInput, false)
  if (oneLine || (mark !== 'ask' && mark !== 'run')) return { detail: listDetail(fields, t, glance, several) }
  const rest = listDetail(fields.filter(f => f !== 'machine' && !(mark === 'ask' && f === 'activity')), t, glance, several)
  const request = mark === 'ask' ? requestSummary(glance?.request).replace(/\s+/g, ' ') : ''
  const state = mark === 'ask' ? `Needs you: ${request || 'tap to see what'}` : working(t.runStartedAt, now)
  return { detail: '', note: [state, rest].filter(Boolean).join(' · '), side: several && fields.includes('machine') ? t.machineLabel : '' }
}

/** A heading in the list, such as the one before the threads that are not pinned. Not selectable. */
export const SEP_KEY = 'sep'
const headingRow = (title: string): ListRow => ({ key: SEP_KEY, mark: 'sep', title: `── ${fitWidth(title, 320)} ──`, side: '', detail: '' })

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
    if (quietPinned.length && quiet.length) heading('Other threads')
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

export function groupRow({ group, open }: GroupEntry, unread: (t: PinnedThread) => boolean, oneLine = false): ListRow {
  const marks = group.threads.map(t => markFor(t.status, t.needsInput, unread(t)))
  const of = (mark: Mark) => group.threads.filter((_, i) => marks[i] === mark)
  const ask = of('ask')
  const run = of('run')
  const counts = [ask.length ? `${ask.length} ${ask.length === 1 ? 'needs' : 'need'} you` : '', run.length ? `${run.length} working` : ''].filter(Boolean).join(' · ')
  return {
    key: groupKey(group.id),
    mark: GROUP_MARKS.find(m => marks.includes(m))!,
    title: group.name,
    side: `${group.threads.length} threads`,
    // Open, its threads say this themselves.
    detail: open || !oneLine ? '' : counts,
    ...(!open && !oneLine && counts ? { note: `${counts}: ${[...ask, ...run].map(t => t.title).join(', ')}` } : {}),
  }
}

export const NEW_ROW: ListRow = { key: 'new', mark: 'add', title: 'New thread', side: '', detail: '' }

/** The glasses list loads this many threads at a time, and the next batch as you reach the end. */
export const PAGE_SIZE = 10

/** `+ New thread` plus the first `loaded` entries. */
export function buildRows(
  entries: ListEntry[],
  unread: (t: PinnedThread) => boolean,
  now: number,
  text: (t: PinnedThread) => RowText = () => ({ detail: '' }),
  loaded: number = PAGE_SIZE,
  /** Headings by the index of the entry they go before. One shows once that entry is loaded. */
  headings: Map<number, string> = new Map(),
  oneLine = false,
): ListRow[] {
  const member = ({ member: t, coordinator }: MemberEntry): ListRow => {
    const said = text(t)
    return { ...threadRow(t, unread(t), now, { ...said, detail: [coordinator ? 'coordinator' : '', said.detail].filter(Boolean).join(' · ') }), indent: true }
  }
  return [NEW_ROW, ...entries.slice(0, loaded).flatMap((entry, i) => {
    const heading = headings.get(i)
    const row = 'group' in entry && 'open' in entry ? groupRow(entry, unread, oneLine)
      : 'member' in entry ? member(entry)
      : threadRow(entry, unread(entry), now, text(entry))
    return heading === undefined ? [row] : [headingRow(heading), row]
  })]
}

/** How many threads to have loaded once the cursor is on row `cursor` (row 0 is `+ New thread`). */
export function loadedFor(loaded: number, cursor: number, total: number, page = PAGE_SIZE): number {
  // Cursor on the last loaded thread: bring in the next batch.
  return cursor >= loaded && loaded < total ? Math.min(total, loaded + page) : loaded
}

/** A solid bar beside the selected row reads at a glance; `>` is too thin on the display. */
const DETAIL_SEP = ' · '
/** Less than this and a detail says too little to be worth the room it takes from the title. */
const MIN_DETAIL_PX = 70

/** The title, then the detail in whatever room is left. The title keeps at least 55% of the room. */
export function titleWithDetail(title: string, detail: string, room: number): string {
  if (!detail) return fitWidth(title, room)
  const titleRoom = Math.max(Math.floor(room * 0.55), Math.min(textWidth(title), room - MIN_DETAIL_PX - textWidth(DETAIL_SEP)))
  const detailRoom = room - titleRoom - textWidth(DETAIL_SEP)
  if (detailRoom < MIN_DETAIL_PX) return fitWidth(title, room)
  const shownTitle = fitWidth(title, titleRoom)
  const spare = room - textWidth(shownTitle) - textWidth(DETAIL_SEP)
  return shownTitle + DETAIL_SEP + fitWidth(detail, spare)
}

/** Lines a row takes on the screen. */
export const rowHeight = (row: ListRow) => (row.note ? 2 : 1)
const linesIn = (rows: ListRow[]) => rows.reduce((sum, row) => sum + rowHeight(row), 0)

/**
 * The list as three overlaid layers with identical line positions, from faint to bright: the quiet threads,
 * the ones that are working or need you, and the selected row. Moving the selection is an in-place text
 * update, never a page rebuild. A row is its mark, title and right-aligned side value, and under them its note.
 */
export function listLayers(rows: ListRow[], cursor: number, start: number, widthPx: number, visibleRows = LIST_ROWS) {
  const layers = { quiet: [] as string[], active: [] as string[], bright: [] as string[] }
  for (const [i, row] of rows.slice(start).entries()) {
    if (layers.quiet.length >= visibleRows) break
    const indent = row.indent ? '    ' : ''
    const prefix = row.mark === 'sep' ? '' : `${indent}${row.mark === 'add' ? '+' : MARK[row.mark]} `
    const side = row.side ? `  ${row.side}` : ''
    const room = widthPx - textWidth(prefix) - textWidth(side) - 6
    const left = prefix + titleWithDetail(row.title, row.detail, room)
    const lines = [side ? left + alignRight(side, widthPx - textWidth(left) - 4) : left]
    // Under the title, past the mark.
    if (row.note) lines.push(`${indent}     ${fitWidth(row.note, widthPx - textWidth(`${indent}     `))}`)
    const mine = start + i === cursor ? 'bright' : row.note || row.mark === 'ask' || row.mark === 'run' ? 'active' : 'quiet'
    for (const line of lines) for (const layer of ['quiet', 'active', 'bright'] as const) layers[layer].push(layer === mine ? line : '')
  }
  const text = (lines: string[]) => lines.slice(0, visibleRows).join('\n')
  return { quiet: text(layers.quiet), active: text(layers.active), bright: text(layers.bright) }
}

/** The first row to show: moves as little as possible, with all of the cursor's row on screen and no gap at the end. */
export function listStart(rows: ListRow[], cursor: number, previous: number, visibleRows = LIST_ROWS): number {
  let start = Math.min(Math.max(0, previous), cursor)
  while (start < cursor && linesIn(rows.slice(start, cursor + 1)) > visibleRows) start++
  while (start > 0 && linesIn(rows.slice(start - 1)) <= visibleRows) start--
  return start
}

/** Where the window is, in lines, for the scrollbar. `unloaded` threads count as one line each. */
export const listSpan = (rows: ListRow[], start: number, unloaded: number) => ({ total: linesIn(rows) + unloaded, start: linesIn(rows.slice(0, start)) })

export interface HeaderMachine { label: string; connected: boolean }

/**
 * The list's header row: what needs you on the left, which machine you are talking to on the right.
 * Nothing in it is decoration; the old "PINNED 7" was just a count.
 */
export function listHeader(threads: PinnedThread[], machines: HeaderMachine[]): { left: string; right: string } {
  const ask = threads.filter(t => markFor(t.status, t.needsInput, false) === 'ask').length
  const run = threads.filter(t => markFor(t.status, t.needsInput, false) === 'run').length
  const parts: string[] = []
  if (ask) parts.push(`${MARK.ask} ${ask} ${ask === 1 ? 'needs' : 'need'} you`)
  if (run) parts.push(`${MARK.run} ${run} working`)
  const left = parts.length ? parts.join('   ') : threads.length ? 'All quiet' : 'No open threads'

  const online = machines.filter(m => m.connected).length
  const dot = online === machines.length && machines.length ? MARK.new : MARK.done
  const right = !machines.length ? '' : machines.length === 1
    ? `${dot} ${machines[0].label}`
    : `${dot} ${online === machines.length ? `${machines.length} machines` : `${online} of ${machines.length} online`}`
  return { left, right }
}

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

export const TITLE_SIDE_W = 150

/** Room for the time of day at the right end of the header row. */
export const CLOCK_W = 100

/** "3:05 PM", "15:05", or '' when hidden. */
export function formatClock(date: Date, format: 'off' | '12h' | '24h'): string {
  if (format === 'off') return ''
  const m = String(date.getMinutes()).padStart(2, '0')
  const h = date.getHours()
  if (format === '24h') return `${String(h).padStart(2, '0')}:${m}`
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`
}

/** Strips markdown markers the glasses can't render. */
export function plainText(markdown: string): string {
  return imageMarks(tableRows(markdown))
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '· ')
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
 * another agent are one line starting with `▷` and the sending thread's name; turns are separated by a blank line; a reply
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
): string[] {
  const lines: string[] = []
  const recent = messages.filter(m => m.role === 'user' || m.role === 'assistant').slice(-limit)
  const youPrefix = 'You: '
  for (const message of recent) {
    const text = displayText(message, note)
    if (!text) continue
    if (gap && lines.length) lines.push('')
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

/** How a thread stands, for its title row. At work it is just the mark: the line under the chat says it in words. */
export function titleBadge(mark: Mark): string {
  if (mark === 'run') return MARK.run
  const words: Partial<Record<Mark, string>> = { ask: 'needs you', fail: 'failed', stop: 'stopped', done: 'done' }
  return `${MARK[mark]} ${words[mark] ?? 'ready'}`
}

// --- answering questions and approvals --------------------------------------------------------

export interface ChoiceRow {
  key: string
  label: string
  /** Secondary text, dimmer, after the label. */
  detail?: string
  mark: string
}

export interface AnswerView {
  head: string
  side: string
  /** The question or approval detail, wrapped. */
  prompt: string[]
  rows: ChoiceRow[]
}

const SELECTED = '●'
const UNSELECTED = '○'
const CHECKED = '■'
const UNCHECKED = '□'
export const DONE_KEY = '__done'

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
    mark: q.multiSelect ? (chosen.includes(valueOf(o)) ? CHECKED : UNCHECKED) : chosen.includes(valueOf(o)) ? SELECTED : UNSELECTED,
  }))
  if (q.multiSelect) rows.push({ key: DONE_KEY, label: chosen.length ? `Done (${chosen.length})` : 'Done', mark: MARK.run })
  return {
    head: `${MARK.ask} ${total > 1 ? `Question ${index + 1} of ${total}` : 'Question'}`,
    side: voiced ? '● answered by voice' : q.header,
    prompt: wrapWidth(q.question, FULL_W - 8).slice(0, 3),
    rows,
  }
}

export function approvalView(what: string, detail: string, options: Array<{ decision: string; label: string }>): AnswerView {
  return {
    head: `${MARK.ask} ${what}`,
    side: '',
    prompt: detail ? wrapWidth(detail, FULL_W - 8).slice(0, 3) : [],
    rows: options.map(o => ({ key: o.decision, label: o.label, mark: isDenyDecision(o.decision) ? '□' : MARK.run })),
  }
}

/** Description lines shown under an option; the highlighted one may use more. */
const DESC_LINES = 2
const DESC_LINES_SELECTED = 4

/** One option as lines: its label, then its description wrapped and indented under the label. */
function choiceBlock(row: ChoiceRow, selected: boolean, widthPx: number): string[] {
  const head = fitWidth(`${row.mark} ${row.label}`, widthPx - 4)
  if (!row.detail) return [head]
  const indent = ' '.repeat(Math.round(textWidth(`${row.mark} `) / charWidth(' ')))
  const limit = selected ? DESC_LINES_SELECTED : DESC_LINES
  const wrapped = wrapWidth(row.detail, widthPx - textWidth(indent) - SAFETY_PX - 6)
  const shown = wrapped.slice(0, limit)
  if (wrapped.length > limit) shown[limit - 1] = fitWidth(`${shown[limit - 1]} ${wrapped[limit]}`, widthPx - textWidth(indent) - 4)
  return [head, ...shown.map(line => indent + line)]
}

/**
 * The first row to show so the cursor row is fully visible in `visibleLines` lines, moving the window as
 * little as possible. Rows are several lines tall when they have a description.
 */
export function choiceStart(rows: ChoiceRow[], cursor: number, previous: number, visibleLines: number, widthPx = FULL_W): number {
  let start = Math.max(0, Math.min(previous, rows.length - 1))
  if (cursor < start) return cursor
  const height = (from: number) => {
    let lines = 0
    for (let i = from; i <= cursor; i++) lines += choiceBlock(rows[i], i === cursor, widthPx).length
    return lines
  }
  while (start < cursor && height(start) > visibleLines) start++
  return start
}

/**
 * Choice rows as dim/bright layers (selection by brightness). Each option is its label with its
 * description under it; rows that do not fit are left for scrolling.
 */
export function choiceLayers(rows: ChoiceRow[], cursor: number, start: number, visibleLines: number, widthPx = FULL_W) {
  const dim: string[] = []
  const bright: string[] = []
  for (let i = start; i < rows.length; i++) {
    const block = choiceBlock(rows[i], i === cursor, widthPx)
    if (dim.length + block.length > visibleLines && i > start) break
    for (const line of block.slice(0, visibleLines - dim.length)) {
      dim.push(i === cursor ? '' : line)
      bright.push(i === cursor ? line : '')
    }
  }
  return { dim: dim.join('\n'), bright: bright.join('\n') }
}
