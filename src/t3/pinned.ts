import type { PinnedThread, ShellSnapshot, ThreadShell, ThreadStatus } from './types'

const BUSY = new Set(['preparing', 'queued', 'starting', 'running', 'waiting'])

export const isBusy = (status: string) => BUSY.has(status)

/**
 * What the thread is doing now. `status` reflects the latest finished run, so after a steer it reads
 * `cancelled` while the replacement run is going; `activityRunStatus` is the live run when there is one.
 */
export function effectiveStatus(t: Pick<ThreadShell, 'status' | 'activityRunStatus'>): ThreadStatus {
  const live = t.activityRunStatus
  return live && BUSY.has(live) ? (live as ThreadStatus) : t.status
}

export const isSnoozed = (t: Pick<ThreadShell, 'snoozedUntil'>, now = Date.now()) =>
  Boolean(t.snoozedUntil) && Date.parse(t.snoozedUntil!) > now

const isSubagent = (t: ThreadShell) => t.lineage.relationshipToParent === 'subagent'
/** Lives inside another thread: a subagent, a side chat, or a step of a workflow. T3 leaves these out of its lists too. */
const isInside = (t: ThreadShell) => isSubagent(t) || t.lineage.sideChat === true || t.lineage.workflowStep === true

/**
 * Not settled, snoozed, archived or deleted (T3's rules: settled is `settledOverride === 'settled'`, snoozed is
 * `snoozedUntil` in the future), and not inside another thread: one you would actually pick up.
 */
const isOpenThread = (t: ThreadShell, now: number) =>
  t.settledOverride !== 'settled' && !isSnoozed(t, now) && !t.archivedAt && !t.deletedAt && !isInside(t)

/** What only you can end: a question, an approval, or something to do elsewhere, such as signing in. */
function asksFor(t: ThreadShell): 'approval' | 'answer' | null {
  const kind = t.pendingRuntimeRequest && (t.pendingRuntimeRequest.kind ?? 'approval')
  if (kind && kind !== 'auth_refresh') return kind === 'user_input' ? 'answer' : 'approval'
  return t.pendingBackgroundTasks?.some(task => task.needsUserAction) ? 'answer' : null
}

const isLive = (t: ThreadShell) => (t.activityRunStatus !== undefined ? t.activityRunStatus !== null : BUSY.has(t.status) && t.status !== 'queued')

/**
 * The threads to show, pinned and not. One inside another thread is there only while it asks you something, for
 * otherwise nothing would tell you why its thread stands still. T3's rules decide whether it does: a provider's
 * own helpers ask in the thread they help, and a thread at work answers its subagents' questions itself.
 */
export function shownThreads(threads: Iterable<ThreadShell>, now = Date.now()): { pinned: ThreadShell[]; others: ThreadShell[] } {
  const all = [...threads]
  let byId: Map<string, ThreadShell> | null = null
  const parentOf = (t: ThreadShell) => (byId ??= new Map(all.map(x => [x.id, x]))).get(t.lineage.parentThreadId ?? '')
  /** The listed thread it belongs to, or undefined when it has nothing to ask you. */
  const listedAs = (t: ThreadShell): ThreadShell | undefined => {
    if (!isInside(t)) return t
    const asks = asksFor(t)
    if (!asks || t.archivedAt || t.deletedAt || (isSubagent(t) && t.creationSource === 'provider')) return undefined
    let top = parentOf(t)
    if (asks === 'answer' && isSubagent(t) && !t.pendingRuntimeRequest?.userOnly && top && isLive(top)) return undefined
    for (let depth = 0; top && isInside(top) && depth < 20; depth++) top = parentOf(top)
    return top
  }
  const shown = all.flatMap(t => {
    const top = listedAs(t)
    return top && isOpenThread(top, now) ? [{ t, top }] : []
  })
  return {
    pinned: shown.filter(({ top }) => top.pinnedAt).sort((a, b) => byPinOrder(a.top, b.top)).map(({ t }) => t),
    others: shown.filter(({ top }) => !top.pinnedAt).map(({ t }) => t),
  }
}

/** Same ordering as the T3 sidebar's pinned block: keyed threads first, then newest-created. */
function byPinOrder(a: ThreadShell, b: ThreadShell): number {
  const ka = a.pinOrderKey ?? null
  const kb = b.pinOrderKey ?? null
  if (ka !== null && kb !== null) return ka < kb ? -1 : ka > kb ? 1 : a.id.localeCompare(b.id)
  if (ka !== null) return -1
  if (kb !== null) return 1
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id)
}

export function pinnedThreads(snapshot: ShellSnapshot, machine = { id: '', label: '' }): PinnedThread[] {
  const projects = new Map(snapshot.projects.map(p => [p.id, p.title]))
  return shownThreads(snapshot.threads).pinned.map(t => toPinned(t, projects, machine))
}

/** On one line, with what it is when it is not a thread of its own. */
function titleOf(t: ThreadShell): string {
  const title = t.title.replace(/\s+/g, ' ').trim() || 'Untitled'
  return isSubagent(t) ? `Subagent: ${title}` : t.lineage.sideChat ? `Side chat: ${title}` : title
}

export function toPinned(t: ThreadShell, projects: Map<string, string>, machine: { id: string; label: string }): PinnedThread {
  return {
      machineId: machine.id,
      machineLabel: machine.label,
      id: t.id,
      title: titleOf(t),
      project: projects.get(t.projectId) ?? '',
      status: effectiveStatus(t),
      needsInput: asksFor(t) !== null,
      updatedAt: t.updatedAt,
      runStartedAt: isBusy(effectiveStatus(t)) ? t.activityRunStartedAt ?? null : null,
      ...(isInside(t) ? { inside: t.lineage.parentThreadId ?? '' } : {}),
      ...(t.createdBy ? { createdBy: t.createdBy } : {}),
      ...(typeof t.group?.id === 'string' && typeof t.group.name === 'string' ? { group: { id: t.group.id, name: t.group.name }, createdAt: t.createdAt } : {}),
  }
}

/** It is waiting on you. A status of `waiting` alone is not: then it waits on its own subagents or commands, or a turn is starting. */
export const isAsking = (t: Pick<PinnedThread, 'needsInput'>) => t.needsInput

/** Threads that are waiting on you first, then the rest. Both groups keep their pin order. */
export function askingFirst<T extends Pick<PinnedThread, 'needsInput'>>(threads: T[]): T[] {
  return [...threads.filter(isAsking), ...threads.filter(t => !isAsking(t))]
}

/** Threads by project name, projects in the order their first thread comes. Threads with no project go last. */
export function byProject(threads: PinnedThread[]): Array<{ project: string; threads: PinnedThread[] }> {
  const groups = new Map<string, PinnedThread[]>()
  for (const t of threads) groups.set(t.project, [...(groups.get(t.project) ?? []), t])
  return [...groups].map(([project, list]) => ({ project, threads: list })).sort((a, b) => Number(!a.project) - Number(!b.project))
}
export const NO_PROJECT = 'No project'

export interface GroupOfThreads { id: string; name: string; threads: PinnedThread[] }

/**
 * The thread that runs a group: the first one you started yourself, when agents started others in it. T3
 * does not mark it, so a group with only your own threads, or only agents' threads, has none.
 */
export function coordinatorOf(threads: PinnedThread[], all: PinnedThread[] = threads): PinnedThread | undefined {
  const id = threads[0]?.group?.id
  const scope = id ? all.filter(t => t.group?.id === id) : all
  if (!scope.some(t => t.createdBy === 'agent')) return undefined
  const lead = scope.filter(t => t.createdBy === 'user').sort((a, b) => Date.parse(a.createdAt ?? '') - Date.parse(b.createdAt ?? ''))[0]
  return lead && threads.includes(lead) ? lead : undefined
}

/**
 * Threads by their T3 group, groups in the order their first thread comes, and the threads left over. A
 * group with one thread to show is not worth a row of its own, so that thread is left over too.
 */
export function byGroup(threads: PinnedThread[]): { groups: GroupOfThreads[]; rest: PinnedThread[] } {
  const all = new Map<string, GroupOfThreads>()
  for (const t of threads) {
    if (!t.group) continue
    const group = all.get(t.group.id)
    if (group) group.threads.push(t)
    else all.set(t.group.id, { ...t.group, threads: [t] })
  }
  const groups = [...all.values()].filter(g => g.threads.length > 1)
  const grouped = new Set(groups.flatMap(g => g.threads))
  return { groups, rest: threads.filter(t => !grouped.has(t)) }
}
