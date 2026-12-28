import { useState } from 'react'
import { ListItem } from 'even-toolkit/web/list-item'
import type { Fleet, FleetState } from '../../fleet'
import { byGroup, byProject, coordinatorOf, isAsking, isBusy, NO_PROJECT } from '../../t3/pinned'
import type { PinnedThread } from '../../t3/types'
import { Section, ThreadRow, useTick, type Toast } from '../ui'

/** Each list shows this many threads until you ask for the rest. */
const LIMIT = 5

function ThreadList({ title, note, empty, threads, multi, pinned, limit = LIMIT, onOpen, pin }: { title: string; note?: string; empty: string; threads: PinnedThread[]; multi: boolean; pinned: (t: PinnedThread) => boolean; limit?: number; onOpen: (t: PinnedThread) => void; pin: (t: PinnedThread) => (() => Promise<void>) | undefined }) {
  const [all, setAll] = useState(false)
  return (
    <Section label={title} note={note}>
      {threads.length
        ? (
          <>
            {(all ? threads : threads.slice(0, limit)).map(t => <ThreadRow key={`${t.machineId}:${t.id}`} thread={t} multi={multi} pinned={pinned(t)} onOpen={() => onOpen(t)} onPin={pin(t)} />)}
            {threads.length > limit && <ListItem title={all ? 'Show fewer' : `Show ${threads.length - limit} more`} onPress={() => setAll(v => !v)} />}
          </>
        )
        : <div className="bg-surface px-4 py-4 text-[15px] text-text-dim">{empty}</div>}
    </Section>
  )
}

/** Your threads. Tap one to open it on the glasses. */
export function ThreadsTab({ fleet, state, onToast }: { fleet: Fleet; state: FleetState; onToast: (t: Toast) => void }) {
  useTick(state.threads.some(t => t.runStartedAt))
  const multi = state.machines.length > 1
  const open = async (thread: PinnedThread) => {
    const result = await fleet.openOnGlasses(thread.machineId, thread.id)
    onToast(result === 'ok'
      ? { text: `Opened “${thread.title}” on your glasses`, ok: true }
      : { text: result === 'busy' ? 'Finish what you are doing on the glasses first' : 'Open this app from the glasses to connect them', ok: false })
  }
  /** Nothing for a read-only machine: T3 would refuse. */
  const pin = (thread: PinnedThread, pinned: boolean) => {
    const machine = fleet.machine(thread.machineId)
    if (!machine?.canOperateTasks) return undefined
    return async () => {
      try {
        await machine.setPinned(thread.id, pinned)
        onToast({ text: `${pinned ? 'Pinned' : 'Unpinned'} “${thread.title}”`, ok: true })
      } catch (error) {
        onToast({ text: error instanceof Error ? error.message : String(error), ok: false })
      }
    }
  }
  // What needs you and what is working come first, pinned or not, and all of them show.
  const everything = [...state.threads, ...state.others]
  const needYou = everything.filter(isAsking)
  const atWork = everything.filter(t => !isAsking(t) && isBusy(t.status))
  const quiet = (list: PinnedThread[]) => list.filter(t => !isAsking(t) && !isBusy(t.status))
  const pinned = new Set(state.threads)
  const { groups, rest } = state.settings.threadGroups ? byGroup(state.others) : { groups: [], rest: state.others }
  const grouped = groups.flatMap(g => {
    const lead = coordinatorOf(g.threads, everything)
    const threads = quiet([...(lead ? [lead] : []), ...g.threads.filter(t => t !== lead)])
    return threads.length ? [{ title: g.name, threads }] : []
  })
  const others = quiet(rest)
  const lists = [
    ...(needYou.length ? [{ title: 'Needs you', threads: needYou, limit: Infinity }] : []),
    ...(atWork.length ? [{ title: 'Working', threads: atWork, limit: Infinity }] : []),
    { title: 'Pinned', threads: quiet(state.threads), empty: state.threads.length ? 'Every pinned thread is listed above.' : 'Pin a thread below, or in T3, to keep it at the top here and on your glasses.' },
    ...grouped,
    ...(state.settings.groupByProject && others.length
      ? byProject(others).map(g => ({ title: g.project || NO_PROJECT, threads: g.threads }))
      : others.length || !grouped.length ? [{ title: 'Other threads', threads: others }] : []),
  ]
  return (
    <>
      {lists.map((list, i) => (
        <ThreadList key={list.title} empty="No other open threads." {...list} note={i ? undefined : 'Tap a thread to open it on your glasses.'} multi={multi} pinned={t => pinned.has(t)} onOpen={open} pin={t => pin(t, !pinned.has(t))} />
      ))}
    </>
  )
}
