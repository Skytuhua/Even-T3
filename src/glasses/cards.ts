import { requestSummary, type PendingRequest } from '../t3/activity'
import { isMissing } from '../t3/insights'
import { isAsking, isBusy } from '../t3/pinned'
import type { PinnedThread } from '../t3/types'
import { limitsText, money, nextRun, todaySpend, until, type PageMachine } from './pages'
import { SAFETY_PX, textWidth } from './font'
import { INNER_W, rightColumn } from './layout'
import { age, MARK } from './screens'

/** The dashboard is a stack of cards, one at a time: what needs you, every machine, then each machine. */
export const NEEDS = 'needs'
export const ALL = 'all'

/** Lines in a card: as many as fit between the heading and the bottom line. */
export const CARD_ROWS = 7

/** A line of a card: `right` sits against the right edge. */
export interface CardLine { left: string; right?: string; tone?: 'bright' | 'dim' }

export interface CardInput {
  threads: PinnedThread[]
  machines: PageMachine[]
  now: number
  step: (t: PinnedThread) => string | null
  request: (t: PinnedThread) => PendingRequest | null
}

export const asks = (threads: PinnedThread[]) => threads.filter(isAsking)
const running = (threads: PinnedThread[]) => threads.filter(t => isBusy(t.status) && !isAsking(t))

/** The cards there are now. With one machine, its own card already says everything `ALL` would. */
export function cardIds({ threads, machines }: Pick<CardInput, 'threads' | 'machines'>): string[] {
  return [...(asks(threads).length ? [NEEDS] : []), ...(machines.length === 1 ? [] : [ALL]), ...machines.map(m => m.id)]
}

/** What is waiting, two rows each. `cursor` is the highlighted one, or null before you start choosing. */
const requestLine = (request: PendingRequest | null) => requestSummary(request).replace(/\s+/g, ' ')
/** The card shows every word of the request, so it can be allowed from there. */
export const readableOnCard = (request: PendingRequest) => textWidth(ASK_INDENT + requestLine(request)) <= INNER_W - SAFETY_PX
const ASK_INDENT = '     '

function needsCard({ threads, machines, request }: CardInput, cursor: number | null): CardLine[] {
  const waiting = asks(threads)
  const room = Math.floor((CARD_ROWS - 1) / 2)
  const start = Math.max(0, Math.min((cursor ?? 0) - room + 1, waiting.length - room))
  return [
    { left: 'Needs you', right: waiting.length > room ? `${(cursor ?? 0) + 1} of ${waiting.length}` : '', tone: cursor === null ? 'bright' : undefined },
    ...waiting.slice(start, start + room).flatMap((t, i): CardLine[] => {
      const tone = cursor === null ? undefined : start + i === cursor ? 'bright' : 'dim'
      return [
        { left: `${MARK.ask} ${t.title}`, right: machines.length > 1 ? t.machineLabel : '', tone },
        { left: ASK_INDENT + (requestLine(request(t)) || 'Open it to answer'), tone },
      ]
    }),
  ]
}

const percent = (n: number | null) => (n === null ? '?' : `${Math.round(n * 100)}%`)

function allCard({ threads, machines, now }: CardInput): CardLine[] {
  if (!machines.length) return [{ left: 'All machines', tone: 'bright' }, { left: 'Every machine is turned off.' }]
  const limits = limitsText(machines)
  const next = nextRun(machines)
  const foot: CardLine[] = [
    ...(limits ? [{ left: limits, tone: 'dim' as const }] : []),
    ...(next ? [{ left: `Next run: ${next.title}`, right: `in ${until(next.nextRunAt, now)}`, tone: 'dim' as const }] : []),
  ]
  const room = CARD_ROWS - 1 - foot.length
  const shown = machines.length > room ? machines.slice(0, room - 1) : machines
  const rows = shown.map((m): CardLine => {
    const mine = threads.filter(t => t.machineId === m.id)
    const host = m.insights.host
    const counts = [
      asks(mine).length ? `${MARK.ask} ${asks(mine).length}` : '',
      running(mine).length ? `${MARK.run} ${running(mine).length}` : '',
    ].filter(Boolean).join(' ')
    // How busy it is where there is room: its own card always says.
    const all = [counts, host && !isMissing(host) ? `CPU ${percent(host.cpu)}` : ''].filter(Boolean).join(' ')
    const right = textWidth(all) <= rightColumn.w - SAFETY_PX ? all : counts
    return { left: `${m.online ? MARK.new : MARK.done} ${m.label}`, right: m.online ? right || 'quiet' : 'offline' }
  })
  if (shown.length < machines.length) rows.push({ left: `     ${machines.length - shown.length} more: swipe`, tone: 'dim' })
  return withFoot([{ left: 'All machines', tone: 'bright' }, ...rows], foot)
}

function machineCard({ threads, machines, now, step }: CardInput, machine: PageMachine, route: string): CardLine[] {
  if (!machine.online) return [{ left: machine.label, right: 'offline', tone: 'bright' }, { left: "Can't reach it right now." }, { left: 'It comes back by itself when it is up.', tone: 'dim' }]
  const mine = threads.filter(t => t.machineId === machine.id)
  const { host } = machine.insights
  const spent = todaySpend([machine])
  // This machine's own accounts: another machine may use the same provider with a different one.
  const limits = limitsText([machine])
  const next = nextRun([machine])
  const foot: CardLine[] = [
    ...(host && !isMissing(host) ? [{ left: `CPU ${percent(host.cpu)} · RAM ${percent(host.usedMemoryBytes / host.totalMemoryBytes)}`, tone: 'dim' as const }] : []),
    ...(limits ? [{ left: limits, tone: 'dim' as const }] : []),
    ...(next ? [{ left: `Next run: ${next.title}`, right: `in ${until(next.nextRunAt, now)}`, tone: 'dim' as const }] : []),
  ]
  const active: CardLine[] = [
    ...asks(mine).map((t): CardLine => ({ left: `${MARK.ask} ${t.title}`, right: 'needs you', tone: 'bright' })),
    ...running(mine).map((t): CardLine => ({ left: `${MARK.run} ${[t.title, step(t)].filter(Boolean).join(' · ')}`, right: `working${t.runStartedAt ? ` ${age(t.runStartedAt, now)}` : ''}` })),
  ]
  const room = CARD_ROWS - 1 - foot.length
  const shown = active.length > room ? [...active.slice(0, room - 1), { left: `     ${active.length - room + 1} more`, tone: 'dim' as const }] : active
  return withFoot([
    // With one machine the heading says what was spent.
    { left: [machine.label, route].filter(Boolean).join(' · '), right: spent === null || machines.length === 1 ? '' : `${money(spent)} today`, tone: 'bright' },
    ...(shown.length ? shown : [{ left: 'Nothing is working right now.' }]),
  ], foot)
}

/** Puts `foot` at the bottom of the card, whatever room is above it. */
const withFoot = (top: CardLine[], foot: CardLine[]): CardLine[] =>
  [...top, ...Array.from({ length: Math.max(0, CARD_ROWS - top.length - foot.length) }, () => ({ left: '' })), ...foot]

export function cardLines(id: string, input: CardInput, cursor: number | null, route: (machineId: string) => string): CardLine[] {
  if (id === NEEDS) return needsCard(input, cursor)
  const machine = input.machines.find(m => m.id === id)
  return machine ? machineCard(input, machine, route(id)) : allCard(input)
}
