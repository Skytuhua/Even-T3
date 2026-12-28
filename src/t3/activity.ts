import { expandIds } from './ids'
import type { ThreadMessage } from './types'

/** Loose view of the turn items the server pushes; only the fields we label are read. */
export interface TurnItem {
  id: string
  type: string
  status: string
  ordinal?: number
  startedAt?: string | null
  fileName?: string
  input?: unknown
  toolName?: string | null
  pattern?: string
  patterns?: string[]
  steps?: Array<{ text: string; status: string }>
  streaming?: boolean
  exitCode?: number
  outputIndicatesFailure?: boolean
  // user_input_request / approval_request
  /** A string on some servers, a number on others; the commands that answer it take a string. */
  requestId?: string | number
  questions?: Question[]
  questionAnswer?: unknown
  requestKind?: string
  prompt?: string
  reason?: string
  options?: Array<{ decision: string; label: string; warning?: string }>
  /** An image file a tool looked at. */
  viewedImagePath?: string
  /** What a tool returned; left out of threads and updates, which say `outputOmitted` instead. */
  output?: unknown
  outputOmitted?: boolean
  /** The server no longer has the output. */
  outputExpired?: boolean
}

export interface QuestionOption {
  label: string
  description?: string
  value?: string
}

export interface Question {
  id: string
  header: string
  question: string
  options: QuestionOption[]
  multiSelect?: boolean
  allowCustomAnswer?: boolean
}

/** Something the agent is waiting on you for. */
export type PendingRequest =
  | { kind: 'question'; requestId: string; itemId: string; questions: Question[] }
  | { kind: 'approval'; requestId: string; itemId: string; what: string; detail: string; options: Array<{ decision: string; label: string; warning?: string }> }

const OPEN = new Set(['pending', 'waiting', 'running', 'idle'])

/** The request an item represents, if it is still open. */
export function requestFrom(item: TurnItem): PendingRequest | null {
  if (item.requestId === undefined || item.requestId === null || item.requestId === '' || !OPEN.has(item.status)) return null
  const requestId = String(item.requestId)
  if (item.type === 'user_input_request' && item.questions?.length && item.questionAnswer === undefined) {
    return { kind: 'question', requestId, itemId: item.id, questions: item.questions }
  }
  if (item.type === 'approval_request') {
    const what = APPROVAL_WHAT[item.requestKind ?? ''] ?? 'Approval needed'
    const options = item.options?.length
      ? item.options
      : [{ decision: 'accept', label: 'Allow' }, { decision: 'acceptForSession', label: 'Allow for this session' }, { decision: 'decline', label: 'Deny' }]
    return { kind: 'approval', requestId, itemId: item.id, what, detail: (item.prompt || item.reason || '').trim(), options }
  }
  return null
}

const APPROVAL_WHAT: Record<string, string> = {
  command: 'Run a command?',
  'file-read': 'Read a file?',
  'file-change': 'Change files?',
  'mcp-elicitation': 'A tool needs input',
  permission: 'Permission needed',
}

export interface Step {
  id: string
  label: string
  status: 'running' | 'done' | 'failed'
  ordinal: number
}

const LIVE = new Set(['running', 'pending', 'waiting', 'idle'])
const MAX_STEPS = 60

const base = (path: string) => path.split('/').filter(Boolean).at(-1) ?? path
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

function toolArgument(input: unknown): string {
  if (typeof input === 'string') return oneLine(input)
  if (input && typeof input === 'object') {
    const o = input as Record<string, unknown>
    for (const key of ['command', 'file_path', 'path', 'pattern', 'query', 'url', 'description']) {
      const value = o[key]
      if (typeof value === 'string' && value) return key.endsWith('path') ? base(value) : oneLine(value)
    }
  }
  return ''
}

/** Tools by what they do, in plain words. Agents name the same tool differently. */
const TOOL_WORDS: Array<[RegExp, string]> = [
  [/^(read|view|view_?image|read_?file|notebookread)$/i, 'Reading'],
  [/^(write|write_?file|create_?file)$/i, 'Writing'],
  [/^(edit|multiedit|notebookedit|str_?replace|apply_?patch)$/i, 'Editing'],
  [/^(bash|shell|exec|exec_?command|run_?command)$/i, 'Running'],
  [/^(grep|glob|search|search_?files|find)$/i, 'Searching for'],
  [/^(ls|list|list_?dir|list_?files)$/i, 'Looking in'],
  [/^web_?fetch$/i, 'Opening'],
  [/^web_?search$/i, 'Searching the web for'],
  [/^(task|agent)$/i, 'Helper working on'],
  [/^todo_?write$/i, 'Planning'],
]
/** The words on their own, when nothing says which file or command. */
const ALONE: Record<string, string> = { Reading: 'Reading a file', Writing: 'Writing a file', Editing: 'Editing a file', Running: 'Running a command', 'Searching for': 'Searching', 'Looking in': 'Looking around', Opening: 'Opening a web page', 'Searching the web for': 'Searching the web', 'Helper working on': 'Helper agent working' }

const doing = (words: string, what: string) => (what ? `${words} ${what}` : ALONE[words] ?? words)

/** `mcp__browser__take_screenshot` is "take screenshot". */
const plainName = (tool: string) => tool.split('__').at(-1)!.replace(/_+/g, ' ').trim()

/** What an item is doing, in words anyone can read, or null for items that are not activity. */
export function labelFor(item: TurnItem): string | null {
  switch (item.type) {
    case 'command_execution': return doing('Running', oneLine(typeof item.input === 'string' ? item.input : ''))
    case 'file_change': return doing('Editing', item.fileName ? base(item.fileName) : '')
    case 'file_search': return doing('Searching for', item.pattern ?? '')
    case 'web_search': return doing('Searching the web for', item.patterns?.[0] ?? '')
    case 'dynamic_tool': {
      const name = item.toolName?.trim() ?? ''
      const known = TOOL_WORDS.find(([pattern]) => pattern.test(name))?.[1]
      if (known === 'Planning') return known
      if (known) return doing(known, toolArgument(item.input))
      return name ? `Using ${plainName(name)}` : 'Using a tool'
    }
    case 'reasoning': return 'Thinking'
    case 'assistant_message': return item.streaming ? 'Writing a reply' : null
    case 'subagent': return 'Helper agent working'
    case 'todo_list': {
      const step = item.steps?.find(s => s.status === 'running') ?? item.steps?.find(s => s.status === 'pending')
      return step ? `Plan: ${oneLine(step.text)}` : null
    }
    case 'approval_request': return 'Waiting for your OK'
    case 'user_input_request': return 'Asking you a question'
    default: return null
  }
}

function stepStatus(item: TurnItem): Step['status'] {
  if (LIVE.has(item.status)) return 'running'
  if (item.status === 'failed' || item.outputIndicatesFailure || (item.exitCode ?? 0) !== 0) return 'failed'
  return 'done'
}

/** Live view of one thread: its messages plus the trail of what the agent has been doing. */
export interface ThreadLive {
  sequence: number
  messages: ThreadMessage[]
  steps: Step[]
  /** Open questions and approvals, oldest first. */
  requests: PendingRequest[]
  /** Finished tools that may have made or shown a picture, oldest first. */
  tools?: ToolResult[]
}

/** A finished tool, as far as its pictures go. */
export interface ToolResult {
  itemId: string
  name: string
  /** When it started, to put its pictures in order with the messages. */
  at: string
  /** The image file it looked at. */
  viewed?: string
  /** What it returned, when the server sent it; `omitted` when it has to be asked for. */
  output?: unknown
  omitted: boolean
}

export const emptyLive = (): ThreadLive => ({ sequence: 0, messages: [], steps: [], requests: [], tools: [] })

function upsertRequest(requests: PendingRequest[], item: TurnItem): PendingRequest[] {
  if (item.type !== 'user_input_request' && item.type !== 'approval_request') return requests
  const others = requests.filter(r => r.itemId !== item.id)
  const open = requestFrom(item)
  return open ? [...others, open] : others
}

function upsertStep(steps: Step[], item: TurnItem): Step[] {
  const label = labelFor(item)
  if (!label) return steps
  const step: Step = { id: item.id, label, status: stepStatus(item), ordinal: item.ordinal ?? Number.MAX_SAFE_INTEGER }
  const at = steps.findIndex(s => s.id === item.id)
  const next = at >= 0 ? steps.map((s, i) => (i === at ? { ...step, ordinal: s.ordinal } : s)) : [...steps, step]
  next.sort((a, b) => a.ordinal - b.ordinal)
  return next.slice(-MAX_STEPS)
}

const MAX_TOOLS = 60

function upsertTool(tools: ToolResult[], item: TurnItem): ToolResult[] {
  if (item.type !== 'dynamic_tool' || item.status !== 'completed') return tools
  const others = tools.filter(t => t.itemId !== item.id)
  const viewed = item.viewedImagePath?.trim() || undefined
  if (!viewed && item.output === undefined && !(item.outputOmitted && !item.outputExpired)) return others
  const tool: ToolResult = {
    itemId: item.id, name: item.toolName || 'tool', at: item.startedAt ?? '', viewed,
    output: item.output, omitted: item.output === undefined && !!item.outputOmitted && !item.outputExpired,
  }
  return [...others, tool].slice(-MAX_TOOLS)
}

function upsertMessage(messages: ThreadMessage[], message: ThreadMessage): ThreadMessage[] {
  const at = messages.findIndex(m => m.id === message.id)
  if (at >= 0) return messages.map((m, i) => (i === at ? message : m))
  return [...messages, message].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
}

export function fromSnapshot(snapshot: {
  snapshotSequence: number
  ids?: string[]
  projection: { messages: ThreadMessage[]; visibleTurnItems?: Array<{ item?: TurnItem }> }
}): ThreadLive {
  let steps: Step[] = []
  let requests: PendingRequest[] = []
  let tools: ToolResult[] = []
  for (const { item } of expandIds(snapshot).projection.visibleTurnItems ?? []) {
    if (!item) continue
    steps = upsertStep(steps, item)
    requests = upsertRequest(requests, item)
    tools = upsertTool(tools, item)
  }
  return { sequence: snapshot.snapshotSequence, messages: snapshot.projection.messages, steps, requests, tools }
}

export interface ThreadEvent {
  kind: string
  /** On a `snapshot`, which T3 sends in place of a replay when too much was missed. */
  snapshotSequence?: number
  projection?: Parameters<typeof fromSnapshot>[0]['projection']
  sequence?: number
  event?: { type: string; payload?: unknown }
}

/** Applies one pushed stream item. Unknown events only advance the resume cursor. */
export function applyEvent(live: ThreadLive, item: ThreadEvent): ThreadLive {
  if (item.kind === 'snapshot' && item.projection) return fromSnapshot(item as Parameters<typeof fromSnapshot>[0])
  if (item.kind !== 'event' || !item.event) return live
  const sequence = Math.max(live.sequence, item.sequence ?? 0)
  const { type, payload } = item.event
  if (type === 'message.updated') {
    return { ...live, sequence, messages: upsertMessage(live.messages, payload as ThreadMessage) }
  }
  if (type === 'turn-item.updated') {
    const item = payload as TurnItem
    return { ...live, sequence, steps: upsertStep(live.steps, item), requests: upsertRequest(live.requests, item), tools: upsertTool(live.tools ?? [], item) }
  }
  return sequence === live.sequence ? live : { ...live, sequence }
}

export const currentStep = (live: ThreadLive): Step | null => live.steps.findLast(s => s.status === 'running') ?? null

/** A short phrase for what the agent is waiting on: "Run a command?" or the question itself. */
export function requestSummary(request: PendingRequest | null | undefined): string {
  if (!request) return ''
  if (request.kind === 'approval') return [request.what, request.detail].filter(Boolean).join(' ')
  return request.questions[0]?.question ?? 'a question'
}
