import { describe, expect, it } from 'vitest'
import { DEFAULT_VOICE_PROMPT } from '../config'
import { DEFAULT_VOICE_NOTE, fitNote, spokenText, voiceText } from '../settings'
import type { PendingRequest } from '../t3/activity'
import type { PinnedThread, ThreadMessage } from '../t3/types'
import { SAFETY_PX, textWidth } from './font'
import { headingText } from './heading'
import { detailWidth, INNER_W, rowsUnder, stackBoxes, STATUS_Y } from './layout'
import {
  alignRight, answerShape, approvalView, attentionFirst, buildRows, chatBar, chatLines, clock, DONE_KEY, formatClock, groupCard, levelGlyph, listHeading, markFor, MAX_MESSAGES,
  orderThreads, questionView, rowY, SAY_KEY, scrollbar, spell, spinner, standing, TEXT_W, threadCard, threadRow, type GroupEntry,
} from './screens'

const thread = (over: Partial<PinnedThread> = {}): PinnedThread => ({
  machineId: 'm', machineLabel: 'Mac', id: 'a', title: 'Fix login', project: 'app', status: 'completed',
  needsInput: false, updatedAt: '2026-01-01T00:00:00Z', runStartedAt: null, ...over,
})
const msg = (role: string, text: string, streaming = false): ThreadMessage => ({ id: text, role, text, streaming, createdAt: '' })
const NOW = Date.parse('2026-01-01T01:00:00Z')

describe('geometry', () => {
  it('fits 10 rows of 27 px inside 288 px', () => {
    expect(rowY(10)).toBeLessThanOrEqual(288)
  })
})

describe('marks', () => {
  it('ranks needs-you over running over the rest', () => {
    expect(markFor('running', true, false)).toBe('ask')
    expect(markFor('running', false, true)).toBe('run')
    expect(markFor('completed', false, true)).toBe('new')
    expect(markFor('completed', false, false)).toBe('done')
    expect(markFor('failed', false, false)).toBe('fail')
    expect(markFor('cancelled', false, false)).toBe('stop')
  })
})

describe('a thread in the list', () => {
  const doing = (over: Partial<PinnedThread> = {}) => thread({ title: 'Fix flaky test', status: 'running', runStartedAt: '2026-01-01T00:56:55Z', machineLabel: 'desk', ...over })
  const glance = (step: string | null, request: PendingRequest | null = null, reply: string | null = null) => ({ step, reply, request })
  const approval: PendingRequest = { kind: 'approval', requestId: 'r', itemId: 'i', what: 'Run a command?', detail: 'pnpm\n migrate', options: [] }
  const all = ['activity', 'reply', 'project', 'machine'] as const
  const card = (t: PinnedThread, g?: ReturnType<typeof glance>, over = {}) => threadCard(t, false, g, NOW, { fields: all, several: true, width: detailWidth(), ...over })

  it('says how it stands in words, beside its name', () => {
    const side = (over: Partial<PinnedThread>, unread = false) => threadRow(thread(over), unread, NOW).side
    expect(side({ needsInput: true })).toBe('needs you')
    expect(side({ status: 'running', runStartedAt: '2026-01-01T00:56:55Z' })).toBe('working 3m')
    expect(side({ status: 'running' })).toBe('working')
    expect(side({ status: 'completed' })).toBe('done 1h')
    expect(side({ status: 'completed' }, true)).toBe('new reply 1h')
    expect(side({ status: 'failed' })).toBe('failed 1h')
    expect(side({ status: 'cancelled' })).toBe('stopped 1h')
  })
  it('gives a sign only to threads with news', () => {
    const mark = (over: Partial<PinnedThread>, unread = false) => threadRow(thread(over), unread, NOW).mark
    expect([mark({ needsInput: true }), mark({ status: 'running' }), mark({}, true), mark({ status: 'failed' }), mark({}), mark({ status: 'idle' as never })]).toEqual(['ask', 'run', 'new', 'fail', null, null])
  })
  it('on the card says what it is doing, for how long, where, and its latest reply', () => {
    expect(card(doing(), glance('Running pnpm test', null, '## Halfway\n\nTwo of **four** done.'))).toEqual({
      mark: 'run', title: 'Fix flaky test', side: 'desk', detail: ['Working 3 min · Running pnpm test · app', 'Halfway Two of four done.'],
    })
    expect(card(doing({ runStartedAt: null, project: '' }))).toMatchObject({ detail: ['Working'] })
    expect(card(thread({ status: 'failed' }), glance(null, null, 'Out of memory.')).detail).toEqual(['Failed 1h ago · app', 'Out of memory.'])
  })
  it('on the card says what a waiting thread asks, on both lines if it is long', () => {
    const t = doing({ status: 'waiting', needsInput: true })
    expect(card(t, glance('Waiting for your OK', approval, 'Ready.')).detail).toEqual(['Needs you: Run a command? pnpm migrate', 'app · Ready.'])
    expect(card(t).detail[0]).toBe('Needs you: open it to see what')
    const long = card(t, glance(null, { ...approval, detail: 'word '.repeat(60) }, 'Ready.')).detail
    expect(long).toHaveLength(2)
    expect(long.join(' ')).not.toContain('Ready.')
  })
  it('shows only what is chosen in the settings', () => {
    const g = glance('Running pnpm test', null, 'On it.')
    const detail = (fields: Array<(typeof all)[number]>) => { const c = card(doing(), g, { fields }); return [c.side, ...c.detail] }
    expect(detail([])).toEqual(['', 'Working 3 min'])
    expect(detail(['activity'])).toEqual(['', 'Working 3 min · Running pnpm test'])
    expect(detail(['machine', 'project'])).toEqual(['desk', 'Working 3 min · app'])
    expect(detail(['reply'])).toEqual(['', 'Working 3 min', 'On it.'])
  })
  it('names the machine only when there are several', () => {
    expect(card(doing(), undefined, { several: false }).side).toBe('')
  })
  it('keeps the card to the lines it has', () => {
    expect(card(doing(), glance('Testing', null, 'On it.'), { rows: 1 }).detail).toHaveLength(1)
    expect(card(doing({ needsInput: true }), glance(null, { ...approval, detail: 'word '.repeat(60) }), { rows: 1 }).detail).toHaveLength(1)
  })
  it('changes its time once a minute, in words', () => {
    expect([5_000, 60_000, 3_599_000, 3_600_000, 4_320_000, 90_000_000, 172_800_000].map(spell)).toEqual(['under 1 min', '1 min', '59 min', '1 h', '1 h 12 min', '1 d 1 h', '2 d'])
  })
  it('says when a quiet thread ended', () => {
    expect(standing(thread(), NOW)).toBe('done 1h ago')
    expect(standing(thread({ updatedAt: new Date(NOW).toISOString() }), NOW)).toBe('done just now')
    expect(standing(thread({ status: 'idle' as never }), NOW)).toBe('1h ago')
  })
  it('right-aligns a text', () => {
    const padded = alignRight('12h', 80)
    expect(padded.trimStart()).toBe('12h')
    expect(textWidth(padded)).toBeLessThanOrEqual(80 - SAFETY_PX)
    expect(textWidth(padded)).toBeGreaterThan(80 - SAFETY_PX - 6)
  })
})

describe('the heading over the threads', () => {
  const mac = [{ label: 'MacBook Pro', connected: true }]
  const say = (...args: Parameters<typeof listHeading>) => headingText(listHeading(...args)).left
  it('reads what needs you first, then what is working, and says so when it is quiet', () => {
    expect(say([thread({ needsInput: true }), thread({ needsInput: true })], mac)).toContain('2 need you')
    expect(say([thread()], mac)).toBe('All quiet')
    expect(say([], mac)).toBe('No open threads')
    const both = listHeading([thread({ status: 'running' }), thread({ needsInput: true }), thread()], mac)
    expect(both.left).toEqual([{ text: '1 needs you', look: 'lamp' }, { text: '1 working', look: 'note', icon: 'run' }])
  })
  it('names a machine only while it is out of reach', () => {
    expect(say([], mac)).not.toContain('MacBook')
    expect(say([], [{ label: 'MacBook Pro', connected: false }])).toContain('MacBook Pro offline')
    expect(say([], [...mac, { label: 'a', connected: false }, { label: 'b', connected: false }])).toContain('2 offline')
  })
  it('over another page has its title, what needs you and the time, and leaves out the rest', () => {
    const heading = listHeading([thread({ status: 'running' }), thread({ needsInput: true })], mac, { title: 'Usage', extra: ['$4 today'], time: '9:41' })
    expect(heading.left.map(p => p.text)).toEqual(['Usage', '1 needs you', '$4 today'])
    expect(heading.right).toEqual([{ text: '9:41', look: 'quiet' }])
    expect(listHeading([thread()], mac, { title: 'Usage' }).left.map(p => p.text)).toEqual(['Usage'])
  })
})

describe('scrollbar', () => {
  it('is empty when everything fits', () => {
    expect(scrollbar(5, 0, 9)).toEqual({ track: '', thumb: '' })
  })
  it('puts the bright thumb where the view is, and the dim track everywhere else', () => {
    const top = scrollbar(18, 0, 9)
    expect(top.thumb.split('\n').slice(0, 5)).toEqual(['┃', '┃', '┃', '┃', '┃'])
    expect(top.track.split('\n').slice(0, 6)).toEqual(['', '', '', '', '', '│'])
    const bottom = scrollbar(18, 9, 9)
    expect(bottom.thumb.split('\n').at(-1)).toBe('┃')
    expect(bottom.track.split('\n')[0]).toBe('│')
  })
  it('sits at the bottom while the chat follows the latest', () => {
    const bar = chatBar(40, 8, 0)
    expect(bar.thumb.split('\n').at(-1)).toBe('┃')
    expect(bar.track.split('\n')[0]).toBe('│')
  })
})

describe('chat lines', () => {
  it('marks your lines, separates turns, and ends a streaming reply with an ellipsis', () => {
    expect(chatLines([msg('user', 'hi'), msg('system', 'x'), msg('assistant', 'hello', true)])).toEqual(['You: hi', '', 'hello…'])
  })
  it('keeps your messages to one line, cut with an ellipsis', () => {
    const lines = chatLines([msg('user', 'word '.repeat(80)), msg('assistant', 'ok')])
    expect(lines[0].startsWith('You: ')).toBe(true)
    expect(lines[0].endsWith('…')).toBe(true)
    expect(textWidth(lines[0])).toBeLessThanOrEqual(TEXT_W)
    expect(lines).toEqual([lines[0], '', 'ok'])
  })
  it('uses the full width but never exceeds it', () => {
    const lines = chatLines([msg('assistant', 'word '.repeat(200))])
    for (const line of lines) expect(textWidth(line)).toBeLessThanOrEqual(TEXT_W)
    expect(textWidth(lines[0])).toBeGreaterThan(TEXT_W - 72)
  })
  it('only keeps the last few messages', () => {
    const many = Array.from({ length: 40 }, (_, i) => msg('assistant', `m${i}`))
    const lines = chatLines(many)
    expect(lines.filter(Boolean)).toHaveLength(MAX_MESSAGES)
    expect(lines.at(-1)).toBe('m39')
  })
  it('shows a message from another agent as one line with the sending thread name', () => {
    const fromAgent: ThreadMessage = { ...msg('user', 'GATE2 → DESK: #6707 not merged yet because the proof heading is missing'), createdBy: 'agent', senderThreadId: 't9' }
    const lines = chatLines([fromAgent, msg('assistant', 'On it.')], TEXT_W, MAX_MESSAGES, id => (id === 't9' ? 'Keel gate runner 2' : undefined))
    expect(lines[0].startsWith('From Keel gate runner 2: GATE2 → DESK')).toBe(true)
    expect(textWidth(lines[0])).toBeLessThanOrEqual(TEXT_W)
    expect(lines.slice(1)).toEqual(['', 'On it.'])
  })
  it('falls back to "another agent" when the sending thread is unknown', () => {
    const lines = chatLines([{ ...msg('user', 'hi'), createdBy: 'agent' }])
    expect(lines).toEqual(['From another agent: hi'])
  })
  it('collapses our voice prompt', () => {
    expect(chatLines([msg('user', 'Voice message from my Even G2 glasses, attached...')])).toEqual(['You: (voice message)'])
  })
})

describe('live indicators', () => {
  it('cycles the spinner', () => {
    expect(new Set(Array.from({ length: 6 }, (_, i) => spinner(i))).size).toBeGreaterThan(3)
  })
  it('maps silence low and loud speech high', () => {
    expect(levelGlyph(0)).toBe('▁')
    expect(levelGlyph(32767)).toBe('█')
    expect(['▄', '▅', '▆']).toContain(levelGlyph(2500))
  })
  it('times a recording', () => {
    expect([clock(5_000), clock(65_000), clock(3_725_000)]).toEqual(['0:05', '1:05', '1:02:05'])
  })
})

describe('answer screens', () => {
  const q = { header: 'Library', question: 'Which charting library should we use?', options: [{ label: 'Recharts', description: '98 kB' }, { label: 'Visx' }] }
  it('shows a question with its options, the one chosen before marked, and which question it is', () => {
    const v = questionView(q, 0, 2, ['Visx'], false)
    expect(v.side).toBe('question 1 of 2')
    expect(v.prompt).toEqual(['Which charting library should we use?'])
    expect(v.rows.map(r => [r.mark, r.label, r.detail])).toEqual([[null, 'Recharts', '98 kB'], ['●', 'Visx', undefined]])
  })
  it('adds checkboxes and a Done row for multi-select', () => {
    const v = questionView({ ...q, multiSelect: true }, 1, 2, ['Recharts'], false)
    expect(v.rows.map(r => r.mark)).toEqual(['■', '□', null])
    expect(v.rows.at(-1)).toMatchObject({ key: DONE_KEY, label: 'Done, 1 picked' })
    expect(questionView({ ...q, multiSelect: true }, 0, 1, [], false).rows.at(-1)!.label).toBe('Done')
  })
  it('says when the answer was given by voice', () => {
    expect(questionView(q, 0, 1, [], true).side).toBe('answered by voice')
    expect(questionView(q, 1, 2, [], true).side).toBe('answered by voice, question 2 of 2')
    expect(questionView(q, 0, 1, [], false).side).toBe('')
  })
  it('shows an approval as what it wants to do, then its options', () => {
    const v = approvalView('Run a command?', 'pnpm db:migrate', [{ decision: 'accept', label: 'Allow' }, { decision: 'decline', label: 'Deny' }])
    expect(v.prompt).toEqual(['Run a command?', 'pnpm db:migrate'])
    expect(v.rows).toEqual([{ key: 'accept', label: 'Allow', mark: null }, { key: 'decline', label: 'Deny', mark: null }])
    expect(approvalView('Run a command?', '', []).prompt).toEqual(['Run a command?'])
  })

  const long = 'Reads the whole repository first, then proposes a plan, waits for your sign-off, and only then edits files, running the tests after every change so a regression is caught early.'
  const options = (n: number, description?: string) => Array.from({ length: n }, (_, i) => ({ label: `Option ${i}`, description }))
  it('always leaves two other choices in sight, however long the question or its options', () => {
    for (const question of ['Which?', long, long.repeat(6)]) for (const description of [undefined, 'Short.', long]) for (const n of [1, 2, 3, 8]) {
      const view = questionView({ header: '', question, options: options(n, description) }, 0, 1, [], false)
      const { prompt, cut, cardRows, detail } = answerShape(view)
      // The choice that shows all of it is one of them.
      expect(rowsUnder(cardRows, prompt.length)).toBeGreaterThanOrEqual(Math.min(2, n - 1 + Number(cut)))
      expect(prompt.at(-1)!.endsWith('…')).toBe(prompt.length < view.prompt.length)
      expect(cut).toBe([prompt, ...view.rows.map(detail)].some(lines => lines.at(-1)?.endsWith('…')))
      for (const row of view.rows) {
        expect(detail(row).length).toBeLessThanOrEqual(cardRows - 1)
        for (const line of detail(row)) expect(textWidth(line)).toBeLessThanOrEqual(detailWidth() - SAFETY_PX)
      }
    }
  })
  it('makes the card as tall as the longest description, so it keeps its size', () => {
    const view = questionView({ header: '', question: 'Which?', options: [...options(1), ...options(1, 'Short.'), ...options(1, long)] }, 0, 1, [], false)
    const { cardRows, detail } = answerShape(view)
    expect(cardRows).toBe(4)
    expect(view.rows.map(r => detail(r).length)).toEqual([0, 1, 3])
  })
  it('goes on under its first line with an answer too long for one, before what describes it', () => {
    const label = 'Rewrite the import so that it streams the file and keeps the order of the rows as they were'
    const view = questionView({ header: '', question: 'How?', options: [{ label, description: 'Slower.' }, ...options(1)] }, 0, 1, [], false)
    const { title, detail, cut } = answerShape(view)
    expect(cut).toBe(false)
    expect([title(view.rows[0]), ...detail(view.rows[0])].join(' ')).toBe(`${label} Slower.`)
    expect(textWidth(title(view.rows[0]))).toBeLessThanOrEqual(detailWidth() - SAFETY_PX)
  })
  it('has every word of the question and its answers to read, if they do not all fit', () => {
    const view = questionView({ header: '', question: long, options: [...options(1, long), { label: long }] }, 0, 1, [], false)
    expect(answerShape(view).cut).toBe(true)
    const words = (text: string) => text.split(/\s+/).filter(w => w && w !== '•')
    expect(words(view.full.join(' '))).toEqual(words([long, view.rows[0].label, long, long].join(' ')))
    for (const line of view.full) expect(textWidth(line)).toBeLessThanOrEqual(INNER_W - SAFETY_PX)
  })
  it('asks for a spoken answer when a question offers none, however long it is', () => {
    for (const question of ['Why?', ...[3, 4, 5, 6, 9].map(n => long.repeat(n))]) for (const multiSelect of [false, true]) {
      const view = questionView({ header: '', question, options: [], multiSelect }, 0, 1, [], false)
      expect(view.rows).toEqual([{ key: SAY_KEY, label: 'Hold and say your answer', mark: null }])
      const { prompt, cut, cardRows } = answerShape(view)
      expect(rowsUnder(cardRows, prompt.length)).toBeGreaterThanOrEqual(Number(cut))
      expect(stackBoxes({ prompt, cardRows, card: { title: '', detail: [] }, rows: [], status: { text: '', brightness: 1 } }).boxes.find(b => b.slot === 'selected')).toSatisfy((b: { y: number; h: number }) => b.y + b.h <= STATUS_Y)
    }
  })
})

describe('buildRows', () => {
  it('starts with New thread, then has every thread', () => {
    const many = Array.from({ length: 25 }, (_, i) => thread({ id: `t${i}`, title: `Thread ${i}` }))
    const rows = buildRows(many, () => false, NOW)
    expect(rows.map(r => r.key)).toEqual(['new', ...many.map(t => `m:${t.id}`)])
  })
})

describe('density', () => {
  it('compact chat drops the blank line between messages', () => {
    const ms = [msg('user', 'hi'), msg('assistant', 'hello')]
    expect(chatLines(ms)).toEqual(['You: hi', '', 'hello'])
    expect(chatLines(ms, undefined, undefined, undefined, false)).toEqual(['You: hi', 'hello'])
  })
})

describe('voice instructions in the chat', () => {
  it('collapse to "(voice message)", with the reply-size note appended', () => {
    expect(chatLines([msg('user', voiceText({ voicePrompt: DEFAULT_VOICE_PROMPT, voiceNote: DEFAULT_VOICE_NOTE, density: 'compact' }))])).toEqual(['You: (voice message)'])
  })
  it('show a transcribed message as its words, without the reply-size note', () => {
    expect(chatLines([msg('user', spokenText('Ship it.', { voiceNote: DEFAULT_VOICE_NOTE, density: 'compact' }))])).toEqual(['You: Ship it.'])
  })
  it('hide your own note too, even with "about the page" after it', () => {
    const mine = { voiceNote: 'Max {lines} lines.', density: 'compact' as const }
    const said = `${spokenText('Ship it.', mine)}\n\nThis is about the page.`
    expect(chatLines([msg('user', said)], undefined, undefined, undefined, true, fitNote(mine))).toEqual(['You: Ship it.'])
  })
})

describe('formatClock', () => {
  const at = (h: number, m: number) => new Date(2026, 9, 27, h, m)
  it('formats 12-hour, 24-hour and hidden', () => {
    expect(formatClock(at(15, 5), '12h')).toBe('3:05 PM')
    expect(formatClock(at(0, 7), '12h')).toBe('12:07 AM')
    expect(formatClock(at(12, 0), '12h')).toBe('12:00 PM')
    expect(formatClock(at(15, 5), '24h')).toBe('15:05')
    expect(formatClock(at(0, 7), '24h')).toBe('00:07')
    expect(formatClock(at(15, 5), 'off')).toBe('')
  })
})

describe('the order of the list', () => {
  const named = (id: string, over: Partial<PinnedThread> = {}) => thread({ id, title: id, status: 'completed', ...over })
  it('puts threads that need you first, then working ones, then new replies, then the rest, keeping order within each', () => {
    const list = [named('a'), named('b'), named('c', { needsInput: true }), named('d'), named('e', { status: 'running' })]
    const unread = (t: PinnedThread) => t.id === 'b' || t.id === 'e' // a running thread's updates are not "new"
    expect(attentionFirst(list, unread).map(t => t.id)).toEqual(['c', 'e', 'b', 'a', 'd'])
  })
  it('puts whatever is at work above every quiet thread, pinned or not', () => {
    const pinned = [named('p'), named('pr', { status: 'running' })]
    const others = [named('o'), named('or', { status: 'running' }), named('oa', { needsInput: true })]
    for (const projects of [false, true]) {
      const { threads, headings } = orderThreads(pinned, others, () => false, { projects, openGroups: null })
      expect(threads.map(t => t.id)).toEqual(['oa', 'pr', 'or', 'p', 'o'])
      expect([...headings.values()]).toEqual(projects ? ['app'] : [])
    }
  })
  it('has a heading only over groups and projects', () => {
    const list = ['a', 'b', 'c', 'd'].map(id => named(id))
    expect(orderThreads(list.slice(0, 2), list.slice(2), () => false, { projects: false, openGroups: null }).headings.size).toBe(0)
    const rows = buildRows(list, () => false, NOW, new Map([[2, 'web']]))
    expect(rows.map(r => [r.title, Boolean(r.heading)])).toEqual([['New thread', false], ['a', false], ['b', false], ['── web', true], ['c', false], ['d', false]])
  })
  it('groups the rest by project when asked: what needs you, then pinned, then each project', () => {
    const others = [named('w1', { project: 'web' }), named('n', { project: '' }), named('a1', { project: 'api' }), named('w2', { project: 'web' }), named('ask', { project: 'api', needsInput: true })]
    const pinned = [named('p'), named('pask', { needsInput: true })]
    const { threads, headings } = orderThreads(pinned, others, t => t.id === 'w2', { projects: true, openGroups: null })
    expect(threads.map(t => t.id)).toEqual(['pask', 'ask', 'p', 'w2', 'w1', 'a1', 'n'])
    expect([...headings]).toEqual([[3, 'web'], [5, 'api'], [6, 'No project']])
  })
  it('puts a T3 group in one row where its first thread was, ranked by its most urgent thread', () => {
    const group = { id: 'g', name: 'Faster builds' }
    const others = [named('x'), named('g1', { group }), named('y'), named('g2', { group, needsInput: true }), named('g3', { group, status: 'running' }), named('alone', { group: { id: 'h', name: 'One left' } })]
    const closed = orderThreads([], others, () => false, { projects: false, openGroups: new Set() })
    const rows = buildRows(closed.entries, () => false, NOW)
    expect(rows.map(r => r.title)).toEqual(['New thread', 'Faster builds', 'x', 'y', 'alone'])
    expect(rows[1]).toMatchObject({ mark: 'ask', side: '1 needs you' })
    const card = (entry: unknown) => groupCard(entry as GroupEntry, () => false)
    expect(card(closed.entries[0])).toEqual({ mark: 'ask', title: 'Faster builds', side: '3 threads', detail: ['1 needs you · 1 working', 'g2, g3'] })
    expect(closed.threads).toHaveLength(6)
    const { entries } = orderThreads([], others, () => false, { projects: false, openGroups: new Set(['g']) })
    const open = buildRows(entries, () => false, NOW)
    expect(open.map(r => r.title)).toEqual(['New thread', 'Faster builds', 'g2', 'g3', 'g1', 'x', 'y', 'alone'])
    expect(open.map(r => Boolean(r.indent))).toEqual([false, false, true, true, true, false, false, false])
    // Open, its threads say it themselves.
    expect(open[1].side).toBe('3 threads')
    expect(card(entries[0]).detail).toEqual(['1 needs you · 1 working'])
    const quiet = orderThreads([], ['q1', 'q2'].map(id => named(id, { group })), () => false, { projects: false, openGroups: new Set() })
    expect(card(quiet.entries[0])).toMatchObject({ mark: null, detail: ['Nothing working', 'q1, q2'] })
  })
  it('puts the thread that runs a group first in it, before the ones that need you', () => {
    const group = { id: 'g', name: 'Faster builds' }
    const at = (hour: number) => ({ group, createdAt: `2026-12-22T0${hour}:00:00Z` })
    const others = [
      named('w1', { ...at(3), createdBy: 'agent' }),
      named('w2', { ...at(4), createdBy: 'agent', needsInput: true }),
      named('sys', { ...at(0), createdBy: 'system' }),
      named('added later', { ...at(5), createdBy: 'user' }),
      named('lead', { ...at(1), createdBy: 'user' }),
    ]
    const titles = (list: PinnedThread[], pinned: PinnedThread[] = []) => {
      const rows = buildRows(orderThreads(pinned, list, () => false, { projects: false, openGroups: new Set(['g']) }).entries, () => false, NOW)
      return rows.slice(2).map(r => (r.lead ? `${r.title}, coordinator` : r.title))
    }
    expect(titles(others)).toEqual(['lead, coordinator', 'w2', 'w1', 'sys', 'added later'])
    // Nothing tells which one runs a group of only your own threads.
    expect(titles(others.map(t => ({ ...t, createdBy: 'user' })))).toEqual(['w2', 'w1', 'sys', 'added later', 'lead'])
    // If the coordinator is pinned, a second user thread does not inherit the label.
    const [lead] = others.filter(t => t.id === 'lead')
    expect(titles(others.filter(t => t !== lead), [lead])).toEqual(['w2', 'w1', 'sys', 'added later', 'lead'])
  })
  it('keeps pinned threads out of their group, so they stay on top', () => {
    const group = { id: 'g', name: 'Faster builds' }
    const { entries, headings } = orderThreads([named('p', { group })], [named('a', { group }), named('b', { group })], () => false, { projects: false, openGroups: new Set() })
    expect(buildRows(entries, () => false, NOW, headings).map(r => r.title)).toEqual(['New thread', 'p', 'Faster builds'])
  })
  it('lists quiet groups before the projects, as they can span several', () => {
    const quiet = { id: 'q', name: 'Quiet' }
    const asking = { id: 'k', name: 'Asking' }
    const others = [named('w', { project: 'web' }), named('q1', { group: quiet, project: 'web' }), named('q2', { group: quiet, project: 'api' }), named('k1', { group: asking }), named('k2', { group: asking, needsInput: true })]
    const { entries, headings, projectsFrom } = orderThreads([named('p')], others, () => false, { projects: true, openGroups: new Set() })
    expect(buildRows(entries, () => false, NOW, headings).map(r => r.title)).toEqual(['New thread', 'Asking', 'p', '── Groups', 'Quiet', '── web', 'w'])
    expect(projectsFrom).toBe(3)
  })
})
