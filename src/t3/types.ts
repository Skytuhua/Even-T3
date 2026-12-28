export type ThreadStatus =
  | 'idle' | 'preparing' | 'queued' | 'starting' | 'running' | 'waiting'
  | 'completed' | 'interrupted' | 'failed' | 'cancelled' | 'rolled_back'

export interface ThreadShell {
  id: string
  projectId: string
  title: string
  status: ThreadStatus
  latestRunId?: string | null
  pinnedAt?: string | null
  pinOrderKey?: string | null
  createdAt: string
  updatedAt: string
  archivedAt: string | null
  deletedAt: string | null
  lastVisitedAt?: string | null
  /** `auth_refresh` is between T3 and the agent; every other kind is for you. */
  pendingRuntimeRequest: { id?: string; kind?: string; userOnly?: boolean } | null
  /** Work the agent left running. `needsUserAction`: it ends only once you do something, like signing in. */
  pendingBackgroundTasks?: Array<{ needsUserAction?: boolean }>
  activityRunStartedAt?: string | null
  /** Status of the run that is live right now. Wins over `status`, which can lag (a steer cancels the old run). */
  activityRunStatus?: string | null
  settledOverride?: 'settled' | 'active' | null
  snoozedUntil?: string | null
  lineage: { relationshipToParent?: string | null; parentThreadId?: string | null; sideChat?: boolean; workflowStep?: boolean }
  /** `provider`: the agent's own helper, whose questions show in the thread it helps. */
  creationSource?: string
  /** The T3 group the thread is in. The same id is the same group in every project and on every machine. */
  group?: ThreadGroup | null
  /** Who started it: you, or an agent in another thread. */
  createdBy?: 'user' | 'agent' | 'system' | string
}

export interface ThreadGroup {
  id: string
  name: string
}

export interface ProjectShell {
  id: string
  title: string
}

export interface ShellSnapshot {
  threads: ThreadShell[]
  projects: ProjectShell[]
}

export interface ThreadMessage {
  id: number | string
  role: 'user' | 'assistant' | string
  text: string
  streaming: boolean
  createdAt: string
  /** 'agent' when another thread's agent wrote this user-role message. */
  createdBy?: 'user' | 'agent' | 'system' | string
  /** The thread that sent it, for agent-to-agent messages. */
  senderThreadId?: string
  /** Images and files sent with it. */
  attachments?: MessageAttachment[]
}

export interface MessageAttachment {
  type: 'image' | 'file' | string
  id: string
  name: string
  mimeType: string
  sizeBytes?: number
}

export interface ThreadBounded {
  ids?: unknown
  projection: { messages: ThreadMessage[] }
}

export interface PinnedThread {
  machineId: string
  machineLabel: string
  id: string
  title: string
  project: string
  status: ThreadStatus
  needsInput: boolean
  updatedAt: string
  /** Set while a run is active; drives the live elapsed timer. */
  runStartedAt: string | null
  /** The thread it lives inside: a subagent or side chat, listed only while it asks you something. */
  inside?: string
  /** Its group in T3, if it is in one. */
  group?: ThreadGroup
  /** When it was started, for a thread in a group. */
  createdAt?: string
  /** Who started the thread ('user', 'agent', 'system', ...). */
  createdBy?: ThreadShell['createdBy']
}
