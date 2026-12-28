import type { PendingRequest } from '../t3/activity'
import { decide } from './decisions'
import { isMissing, type Insights, type ScheduledTask } from '../t3/insights'
import { accountOrder, dedupeAccounts, families, freeAt, isFree, orderedWindows, shortNames, spanText, type LimitAccount } from '../t3/limits'
import { charWidth, fitWidth, SAFETY_PX, textWidth } from './font'
import { age, type Mark } from './screens'

/** One line of a page a thread wrote. */
export interface PageLine {
  text: string
  /** Being read aloud: lit, and kept on screen. */
  lit?: boolean
  dim?: boolean
}

/** One thing on the Usage or Scheduled tasks page: on the card it shows `detail`, as a row under it `row`. */
export interface Item {
  /** What a tap acts on. */
  key: string
  mark?: Mark | null
  title: string
  side?: string
  detail: string[]
  row: string
}

export function money(usd: number): string {
  if (usd >= 1000) return `$${(usd / 1000).toFixed(1)}k`
  if (usd >= 100) return `$${Math.round(usd)}`
  return `$${usd.toFixed(2)}`
}

export function tokens(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`
  if (n >= 1e6) return `${n >= 1e8 ? Math.round(n / 1e6) : (n / 1e6).toFixed(1)}M`
  if (n >= 1e3) return `${Math.round(n / 1e3)}k`
  return String(n)
}

/** Time until `iso`: "14m", "2h 14m", "4d 3h". */
export function until(iso: string, now: number): string {
  const mins = Math.max(0, Math.round((Date.parse(iso) - now) / 60_000))
  if (mins < 60) return `${mins}m`
  if (mins < 24 * 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`
  const hours = Math.floor(mins / 60)
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** A meter of `cells` dashes: thick for `percent` of them, thin for the rest. */
export function meter(percent: number, cells = 8): string {
  const thick = Math.max(0, Math.min(cells, Math.round((percent / 100) * cells)))
  return '━'.repeat(thick) + '─'.repeat(cells - thick)
}

/** Pads with spaces to roughly `px` wide, so columns line up in the proportional font. */
export function padTo(text: string, px: number): string {
  const fitted = textWidth(text) <= px - charWidth(' ') ? text : fitWidth(text, px - charWidth(' ') + SAFETY_PX)
  return fitted + ' '.repeat(Math.max(1, Math.round((px - textWidth(fitted)) / charWidth(' '))))
}

const shortModel = (model: string) => model.replace(/^claude-/, '').replace(/^models\//, '')
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export interface PageMachine {
  id: string
  label: string
  online: boolean
  insights: Insights
}

// --- usage ----------------------------------------------------------------------------------

/** Every account across machines, each once. */
export function usageAccounts(machines: PageMachine[]): LimitAccount[] {
  return dedupeAccounts(machines.map(m => (m.insights.limits && !isMissing(m.insights.limits) ? m.insights.limits : [])), machines.length > 1 ? machines.map(m => m.label) : [])
}

/** Opens a provider's accounts. */
export const familyKey = (driver: string) => `fam:${driver}`
/** Asks to use a reset credit on an account. */
export const accountKey = (key: string) => `acct:${key}`
/** Asks for new numbers. */
export const spendKey = (machineId: string) => `spend:${machineId}`

const leftOf = (w: { usedPercent: number }) => Math.round(100 - w.usedPercent)

/** "Weekly  ━━━━──  35% left   resets in 3h 12m", in columns. The thick part is what is left. */
function limitLine(label: string, w: { usedPercent: number }, resetsIn: string): string {
  return `${padTo(label, 140)}${meter(leftOf(w), 5)}  ${padTo(`${leftOf(w)}% left`, 92)}${resetsIn ? `resets in ${resetsIn}` : ''}`.trimEnd()
}

function providerItems(accounts: LimitAccount[], now: number): Item[] {
  const names = shortNames(accounts)
  const all = families(accounts)
  const items = all.filter(f => f.counted > 0).map((f): Item => {
    const only = f.accounts.find(a => a.windows.length)!
    const several = f.counted > 1
    const tight = [...f.windows].sort((a, b) => b.usedPercent - a.usedPercent)[0]
    return {
      key: familyKey(f.driver), title: f.provider,
      side: several ? `${f.free} of ${f.counted} free` : only.machines ? names.get(only.key) : only.plan ?? only.name,
      detail: [
        ...f.windows.map(w => limitLine(w.label, w, w.firstReset ? spanText(w.firstReset.at - now) : '')),
        ...(several && f.free === 0 && f.nextFree ? [`Next one free in ${spanText(f.nextFree.at - now)}: ${f.nextFree.name}`] : []),
        ...(f.credits ? [plural(f.credits, 'reset credit')] : []),
      ],
      row: `${leftOf(tight)}% left`,
    }
  })
  const reporting = new Set(accounts.filter(a => a.windows.length).map(a => a.driver))
  const quiet = all.filter(f => !reporting.has(f.driver)).map((f): Item => ({ key: familyKey(f.driver), title: f.provider, side: '', detail: ['It does not report how much you have used.'], row: 'no limits' }))
  return [...items, ...quiet]
}

/** One item per account of a provider: what is left in each window, and when it comes back. */
function accountItems(accounts: LimitAccount[], driver: string, now: number): Item[] {
  const family = families(accounts).find(f => f.driver === driver)
  if (!family) return []
  const names = shortNames(family.accounts)
  return accountOrder(family.accounts.filter(a => a.windows.length)).map((a): Item => {
    const windows = orderedWindows(a)
    const free = isFree(a)
    const back = freeAt(a)
    return {
      key: accountKey(a.key), mark: free ? null : 'fail', title: names.get(a.key) ?? a.name,
      side: free ? 'free' : 'used up',
      detail: [
        ...windows.slice(0, 3).map(w => limitLine(w.label, w, w.resetsAt && w.usedPercent > 0 ? spanText(Date.parse(w.resetsAt) - now) : '')),
        ...(a.credits ? [plural(a.credits, 'reset credit')] : []),
      ],
      row: free ? `${Math.min(...windows.map(leftOf))}% left` : back === null ? 'used up' : `free in ${spanText(back - now)}`,
    }
  })
}

/** What each machine spent. */
function spendItems(machines: PageMachine[]): Item[] {
  return machines.map((m): Item => {
    const { usage } = m.insights
    const base = { key: spendKey(m.id), title: machines.length > 1 ? `Spent on ${m.label}` : 'Spent' }
    if (!usage) return { ...base, side: 'loading…', detail: [], row: 'loading…' }
    if (isMissing(usage)) return { ...base, side: '', detail: [usage.missing], row: 'not available' }
    const { today, week } = usage
    const span = (label: string, x: typeof today) => `${padTo(label, 90)}${padTo(money(x.costUsd), 90)}${padTo(`${tokens(x.tokens)} tokens`, 140)}${Math.round(x.cachedShare * 100)}% cached`
    return {
      ...base, side: `${money(today.costUsd)} today`, row: `${money(today.costUsd)} today`,
      detail: [span('Today', today), span('7 days', week), ...(usage.models.length ? [`${padTo('Most', 90)}${usage.models.slice(0, 3).map(x => `${shortModel(x.model)} ${money(x.costUsd)}`).join(' · ')}`] : [])],
    }
  })
}

/**
 * The Usage page. With no provider chosen: each provider with its accounts pooled (how many are free, how
 * much is left, which resets first), then spend. With one chosen, that provider's accounts.
 */
export function usageItems(machines: PageMachine[], now: number, driver: string | null = null): Item[] {
  const accounts = usageAccounts(machines)
  if (driver) return accountItems(accounts, driver, now)
  const states = machines.map(m => m.insights.limits)
  const reason = states.find(isMissing)
  const none = (row: string, detail: string[] = []): Item[] => [{ key: 'limits', title: 'Limits', side: detail.length ? '' : row, detail, row }]
  const limits = accounts.length ? providerItems(accounts, now)
    : states.every(l => !l) ? none('loading…')
    : none('not available', [reason && isMissing(reason) ? reason.missing : 'No provider reports a limit.'])
  return [...limits, ...spendItems(machines)]
}

// --- dashboard ------------------------------------------------------------------------------

export const askKey = (t: { machineId: string; id: string }) => `ask:${t.machineId}:${t.id}`

/**
 * The decision id behind the dashboard's Allow and Deny.
 * Null when that exact word is not one of the options, so the glasses open the thread instead of guessing.
 */
export function approvalDecisions(request: Extract<PendingRequest, { kind: 'approval' }>): { allow: string | null; deny: string | null } {
  return decide(request.options.map(o => o.decision))
}

/** "Claude 2/6 free · 35% left · Codex 65% left", or nothing when no account reports a limit. */
export function limitsText(machines: PageMachine[]): string {
  return families(usageAccounts(machines)).filter(f => f.counted > 0).map(f => {
    const w = f.windows.find(x => x.kind === 'weekly' && !x.label.includes('·')) ?? f.windows[0]
    const left = w ? `${Math.round(100 - w.usedPercent)}% left` : ''
    return f.counted > 1 ? `${f.provider} ${f.free}/${f.counted} free · ${left}` : `${f.provider} ${left}`
  }).join(' · ')
}

/** The scheduled task that runs next. */
export function nextRun(machines: PageMachine[]): (ScheduledTask & { nextRunAt: string }) | undefined {
  return machines.flatMap(m => (m.insights.scheduled && !isMissing(m.insights.scheduled) ? m.insights.scheduled : []))
    .filter((t): t is ScheduledTask & { nextRunAt: string } => t.enabled && t.nextRunAt !== null)
    .sort((a, b) => Date.parse(a.nextRunAt) - Date.parse(b.nextRunAt))[0]
}

/** Today's spend across every machine that reports it, or null when none does. */
export function todaySpend(machines: Array<{ insights: Insights }>): number | null {
  let total: number | null = null
  for (const m of machines) {
    const usage = m.insights.usage
    if (usage && !isMissing(usage)) total = (total ?? 0) + usage.today.costUsd
  }
  return total
}

// --- scheduled tasks ----------------------------------------------------------------------------

/** Runs a task: its machine, then the task. */
export const taskKey = (machineId: string, taskId: string) => `task:${machineId}:${taskId}`

export function taskItems(machines: PageMachine[], now: number): Item[] {
  const several = machines.length > 1
  return machines.flatMap((m): Item[] => {
    const tasks = m.insights.scheduled
    // With several machines, one without tasks is not worth a row: the page is about the tasks.
    const none = (detail: string, row: string): Item[] => [{ key: `none:${m.id}`, title: several ? m.label : 'Scheduled tasks', detail: [detail], row }]
    if (!tasks) return none('Loading…', 'loading…')
    if (isMissing(tasks)) return none(tasks.missing, 'not available')
    if (!tasks.length) return several ? [] : none('None yet. Ask a thread to schedule one.', '')
    return tasks.map((t): Item => {
      const failed = /fail|error/i.test(t.lastRunStatus ?? '')
      const when = !t.enabled ? 'paused' : t.nextRunAt ? `in ${until(t.nextRunAt, now)}` : 'finished'
      const last = t.lastRunAt ? `Last run ${age(t.lastRunAt, now) === 'now' ? 'just now' : `${age(t.lastRunAt, now)} ago`}${t.lastRunStatus ? `: ${t.lastRunStatus}` : ''}` : 'Has not run yet'
      return {
        key: taskKey(m.id, t.id), mark: !t.enabled ? 'stop' : failed ? 'fail' : null, title: t.title, side: several ? m.label : '',
        detail: [!t.enabled ? 'Paused' : t.nextRunAt ? `Runs ${when}` : 'Finished', last], row: when,
      }
    })
  })
}

/** The first line to show so that line `lit` (if any) is on screen, moving as little as possible. */
export function pageWindow(lines: PageLine[], top: number, rows: number, lit: number): number {
  let start = Math.max(0, Math.min(top, Math.max(0, lines.length - rows)))
  if (lit >= 0) {
    if (lit < start) start = lit
    else if (lit >= start + rows) start = lit - rows + 1
  }
  return start
}
