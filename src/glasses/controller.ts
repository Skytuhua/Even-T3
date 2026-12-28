import type {
  AudioInputSource as AudioSource,
  EvenAppBridge,
  EvenHubEvent,
  OsEventTypeList as EventType,
} from '@evenrealities/even_hub_sdk'
import { holdInput, startSendHold, type HoldResult, type SendHold } from '../audio/hold'
import { speaker, type SpeakerState } from '../audio/speaker'
import { MemoryStore, SpeechCache } from '../audio/speechCache'
import { speechText } from '../t3/readAloud'
import { followTop, lineMap, offsetAtLine, type LineOf } from './follow'
import { Recorder } from '../audio/recorder'
import { AUDIO_PROBLEM_TEXT, audioProblem, durationMs, peak, pcm16ToWav } from '../audio/wav'
import type { Fleet, FleetState } from '../fleet'
import type { LiveWords } from '../voice/dictation'
import { keyTerms } from '../voice/terms'
import { onShow } from '../images/onShow'
import { BLANK, TILES, VIEW_H } from '../images/raster'
import { ThreadImages } from '../images/threadImages'
import { ImageViewer } from '../images/viewer'
import { currentStep, emptyLive, type PendingRequest, type ThreadLive } from '../t3/activity'
import { fitNote, isThreadPage, newThreadFor, sameModel, pagePrompt, PAGES, projectOn, readAloudFor, spokenText, threadPageId, voiceText, type NewThreadSettings, type Page, type PageUpdates, type ThreadPage } from '../settings'
import { isMissing, RESET_TEXT, type Insights } from '../t3/insights'
import { limitWarnings, visibleLimits, type LimitAccount } from '../t3/limits'
import { sendIds, VOICE_ANSWER, type SendIds } from '../t3/send'
import { ReadOnlyError, SCRATCH } from '../t3/launch'
import { newestReply, type Machine, type OpenThread } from '../t3/machine'
import { coordinatorOf, isBusy, type GroupOfThreads } from '../t3/pinned'
import { offered, type Suggestion } from '../t3/suggestion'
import type { PinnedThread, ThreadMessage } from '../t3/types'
import { clipWidth, fitWidth, LINE_PX, wrapWidth } from './font'
import { drawHeading, headingText, loadHeadings, type Heading } from './heading'
import {
  around, columns, rightColumn, BODY_ROWS, BODY_Y, BRIGHT, C, CARD, detailWidth, DIM, EDGE, INNER_W, MID, rowsUnder, sided, stackBoxes, STATUS_Y, statusBox,
  type Box, type Slot, type Stack,
} from './layout'
import { projectFromWords } from './voiceIntent'
import {
  MAX_MESSAGES, age, alignRight, BAR_W, MARK, plainText, chatBar, chatLines, clock, FULL_W, levelGlyph, markFor, rowsH, rowY, scrollbar, standing, spinner,
  buildRows, orderThreads, formatClock, groupCard, groupKey, listHeading, needYou, NEW_KEY, TEXT_W, THREAD_BODY_ROWS, threadCard, working,
  type GroupEntry, type ListEntry, type ListRow,
  answerShape, approvalView, DONE_KEY, MORE_KEY, questionView, SAY_KEY, type AnswerView,
} from './screens'
import { finishedThreads, freshWarnings, type FinishedHow, overBudget, snapshotOf, summarize, threadAlerts, type Alert, type SnapMap } from './alerts'
import { accountKey, approvalDecisions, askKey, familyKey, money, pageWindow, taskItems, taskKey, todaySpend, usageAccounts, usageItems, type Item, type PageLine, type PageMachine } from './pages'
import { extractSvg, hashText, renderSvgPng, type RenderedImage } from './svgImage'
import { contentChanged, initialScroll, jumpToBottom, scrollNewer, scrollOlder, swipeStep, visible, type ScrollState } from './scroll'
import { swipes } from './swipes'
import { ALL, asks, CARD_ROWS, cardIds, cardLines, NEEDS, readableOnCard, type CardLine } from './cards'
import { menuItems, MENU_NAMES, type MenuKey, type MenuName } from './menuOrder'
import { fitMenu, lastPickFirst, listActionItems, listMenu, MENU_SETTLE, MENU_SNOOZE, MENU_STOP, MENU_UNDO_SETTLE, sortMenu, stopItem, undoItem, type MenuItem } from './menus'
import { snoozeUntilTomorrow } from '../t3/threadActions'
import { APP_NAME } from '../name'

type Sdk = typeof import('@evenrealities/even_hub_sdk')
/** Rows at the bottom of a screen that the words you are saying may take. */
const SPOKEN_ROWS = 4

type Response = Parameters<Machine['respond']>[2]
type Screen = 'status' | 'list' | 'thread' | 'compose' | 'answer' | 'image'
/** A voice message: the words the T3 server heard, or the WAV for the agent to transcribe. */
type Voice = { text: string } | { wav: Uint8Array }

const SEEN_KEY = 't3g2.seen'
const NOTICE_MS = 4_500
/** How long "settled · menu: undo" stays up, and how long Undo settle is offered. */
const SETTLE_UNDO_MS = 6_000
const RENDER_MS = 300
const LEVEL_SLOTS = 8
/** Items in the glasses' own menu (tap, then long press). */
const MENU_CANCEL_SEND = 1
const MENU_SWAP = 2
const MENU_RECORD = 3
const MENU_SEND_NOW = 4
const MENU_DISCARD = 5
const MENU_REFRESH = 6
const MENU_NEW_PAGE = 7
const MENU_PICTURES = 8
const MENU_TASK_RUN = 9
const MENU_TASK_PAUSE = 10
const MENU_PAGE_REFRESH = 11
/** Menu ids for quick replies: MENU_QUICK + the reply's index. */
const MENU_QUICK = 40
/** Menu ids for T3's suggested message, used in turn. */
const MENU_SUGGEST = 60
/** Opens another thread that waits on you. Each thread offered gets the next id, so a menu left open still opens the one it names. */
const MENU_OPEN_WAITING = 75
const WAITING_IDS = 5
/** Opens the thread an alert is about; an id for each, for the same reason. */
const MENU_ALERT_THREAD = 82
const ALERT_IDS = 5
const SUGGEST_IDS = 10
const nextRow = (text: string) => `next: “${text}” · tap, then hold: menu`
/** How long an alert stays on the bottom line. */
const ALERT_MS = 8_000
/** Away from the app this long, then coming back counts as opening it (see jumpToAsk). */
const AWAY_FOR_JUMP_MS = 30_000
/** After opening, how long to watch for a thread that waits on you: the list can be a few seconds old. */
const JUMP_WINDOW_MS = 5_000
/** A question that opened by itself ignores taps this long: one may have been meant for the screen before. */
const TAP_GUARD_MS = 800
/** One you opened yourself ignores a second tap for less: a tap that bounced must not pick an answer. */
const OPENED_GUARD_MS = 400
/** A second tap this soon is one tap reported twice: two of your own this close arrive as a double tap. */
const TAP_REPEAT_MS = 300
/** A hold this soon after a tap is the gesture that opens the menu, not one to talk; the tap then did not mean to answer or confirm. */
const MENU_GESTURE_MS = 700
/** The menu opening or closing is told within this long of the gesture or the pick. */
const MENU_NEWS_MS = 1_500
/** A thread stays on the card this long before its latest reply is fetched, so swiping past costs nothing. */
const REST_MS = 500
/** Menu ids for switching page: MENU_PAGE + the page's index in PAGES. */
const MENU_PAGE = 20
/** The glasses allow 8 text containers per page (one is the invisible input layer). */
const MAX_TEXT_BOXES = 7
/** Dropped first, if a page would have too many: the scrollbar's track, then its thumb. */
const SHED_ORDER: Slot[] = ['bar', 'thumb']
/** How long one call to the glasses may take before the next one goes ahead without it. */
const DRAW_WAIT_MS = 8_000
/** Sent first when several texts changed: what you are reading or moving, then what is going on. */
const FIRST: Slot[] = ['selected', 'body', 'status']
/** Tries at a text the glasses refuse before the whole page is drawn again. */
const TEXT_TRIES = 3
/** A page drawn plainer than asked tries the whole page again after this, then twice as long each time. */
const PLAIN_RETRY_MS = 60_000
const PLAIN_RETRY_MAX_MS = 10 * 60_000
/** Pictures on a page, by position in its list. */
const IMAGES: Array<[id: number, name: string]> = [[11, 'image'], [12, 'image2'], [13, 'image3'], [14, 'image4']]
/** Tries at a picture the glasses refuse, before it is left out. */
const IMAGE_TRIES = 3
/** After a tap that opens the pictures, wait this long: a tap is also how opening the menu starts (tap, then hold). */
const PICTURES_DELAY_MS = 600
/** The highlighted row of the list follows whatever is at the top until you move it. */
const TOP = 'top'
/** Where a heading in plain words stands in the strip. */
const TOP_LINE = 4

const encoder = new TextEncoder()
/** The most bytes a text may have: on a new page, and when it is changed later. A page with a longer one is refused whole. */
const PAGE_TEXT_BYTES = 999
const LATER_TEXT_BYTES = 1999
/** `text` cut to `max` bytes, between two characters. Only odd text gets there: a full screen of prose has about 500. */
function within(text: string, max: number): string {
  if (text.length * 3 <= max || encoder.encode(text).length <= max) return text
  let bytes = 0
  let end = 0
  for (const char of text) {
    bytes += encoder.encode(char).length
    if (bytes > max) break
    end += char.length
  }
  return text.slice(0, end)
}
/**
 * Longest menu label, in UTF-8 bytes. The SDK allows 32, but the glasses refused a whole page, every time,
 * whose menu had a label cut to exactly 32 bytes ending in `…`. So stay below that, and cut with plain dots.
 */
const MENU_LABEL_BYTES = 31
/** "Loading…", or why it has not loaded yet while it is tried again. */
export function loadingText(problem: string | null): string {
  return problem ? `Can't load this yet: ${problem}\nTrying again…` : 'Loading…'
}

/** A menu label the glasses accept, cut on a character boundary. */
export function menuLabel(name: string): string {
  const clean = name.replace(/\s+/g, ' ').trim() || '·'
  if (encoder.encode(clean).length <= MENU_LABEL_BYTES) return clean
  let out = ''
  for (const char of clean) {
    if (encoder.encode(`${out}${char}...`).length > MENU_LABEL_BYTES) break
    out += char
  }
  return `${out.trimEnd()}...`
}
/** How long a first tap stays armed, waiting for the second. */
const ARM_MS = 6_000
const MENU_ALLOW = 12
const MENU_DENY = 13
const MENU_OPEN_ALERT = 14
const MENU_PIN = 19
/** Read aloud. Clear of the pages (20 up), quick replies (40 up) and suggestions (60 up). */
const MENU_READ_LATEST = 70
const MENU_READ_HERE = 71
const MENU_STOP_READING = 72
const MENU_AUTO_READ = 73
const MENU_HEAR = 74
/** Clear of the waiting threads (75 up). */
const MENU_NEW_THREAD = 80
/** How long the reason a message did not go out is shown before what to do about it, and how long the message is kept. */
const FAILURE_MS = 4_000
const RETRY_WAIT_SECONDS = 600
/** Why the screen did not change: a recording waits to be sent or discarded. */
const STAY_TEXT = 'Send or discard the recording first.'
/** Why holding did nothing: one message at a time. */
const DROPPED_TEXT = { cancelled: 'Cancelled. Nothing was sent.', expired: 'Voice message discarded (no action).' }
const BUSY_TEXT = 'Still sending the last one. Then hold again.'
/** The computer of what is open was removed or switched off on the phone. */
const GONE_TEXT = 'That computer is not connected any more.'
const BROKE_TEXT = 'The reading broke off.'
/** A double tap this soon after the menu or a notification came or went was meant for that, not for us. */
const COVERED_MS = 1000
/** For this long, a quick reply picked again after it failed is the same message. */
const SAME_MESSAGE_MS = 120_000
/** With no glasses to draw on, the wait before trying again: it doubles up to the second number. */
const CREATE_RETRY_MS = 1000
const CREATE_RETRY_MAX_MS = 10_000
/** What is at hand right now keeps its place at the top of the menu, and is not remembered as the last pick. */
const MENU_URGENT = new Set([MENU_CANCEL_SEND, MENU_SEND_NOW, MENU_DISCARD, MENU_ALLOW, MENU_DENY, MENU_OPEN_ALERT, MENU_UNDO_SETTLE, MENU_STOP_READING, MENU_HEAR, ...Array.from({ length: ALERT_IDS }, (_, i) => MENU_ALERT_THREAD + i)])
const MENU_KEYS: Partial<Record<number, MenuKey>> = {
  [MENU_SETTLE]: 'settle', [MENU_SNOOZE]: 'snooze', [MENU_PIN]: 'pin', [MENU_STOP]: 'stop', [MENU_RECORD]: 'record',
  [MENU_TASK_RUN]: 'runTask', [MENU_TASK_PAUSE]: 'pauseTask', [MENU_PAGE_REFRESH]: 'updatePage', [MENU_REFRESH]: 'refresh', [MENU_NEW_PAGE]: 'newPage', [MENU_NEW_THREAD]: 'newThread', [MENU_PICTURES]: 'pictures',
  [MENU_READ_LATEST]: 'readLatest', [MENU_READ_HERE]: 'readHere', [MENU_AUTO_READ]: 'autoRead',
}

/** A picture on a page: a PNG for the glasses' image container. */
interface ImageSlot { /** Text can stand in for it if the glasses refuse it. */ optional?: boolean; key: string; x: number; y: number; w: number; h: number; png: Uint8Array }
/** Its Allow comes with a warning, which only the open request shows. */
const warns = (request: Extract<PendingRequest, { kind: 'approval' }>) => request.options.some(o => o.warning && o.decision === approvalDecisions(request).allow)
const keyOf = (t: { machineId: string; id: string }) => `${t.machineId}:${t.id}`

/**
 * Where a voice message goes. Fixed when the recording stops, before the grace period, so opening another
 * thread (from the phone, say) while the message waits cannot send it somewhere else.
 */
type VoiceTarget =
  | { kind: 'reply'; machineId: string; thread: PinnedThread }
  | { kind: 'page'; page: ThreadPage }
  /**
   * A new thread from the compose screen. Everything the launch reads (machine, project, model, runtime and
   * voice settings) is captured with it, so changing the project or machine on the phone meanwhile cannot
   * launch it in another workspace or pair one machine with another machine's project.
   * `session` identifies the compose screen it was recorded on.
   */
  | { kind: 'new'; machineId: string | undefined; forPage: boolean; updates: PageUpdates; settings: NewThreadSettings; project: string; session: number }

/** At most `max` characters, cut at a word where there is one. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return `${(cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : cut).trimEnd()}…`
}

/**
 * A reply being read in the open thread, or the page being shown; `map` caches the line lookup. With
 * `from`, everything is read from that line on, counted from the reply's first line, to the thread's end.
 */
type Follow = ({ kind: 'thread'; key: string; messageId: ThreadMessage['id']; from?: number } | { kind: 'page'; page: string }) & { spoken: string; map?: { sig: string; lineOf: LineOf } }
/** `origin` is the thread or page it came from (`thread:<key>`, `page:<id>`): leaving it stops the reading. */
interface ReadItem { machine: Machine; text: string; label: string; follow?: Follow; origin?: string; reply?: { key: string; id: ThreadMessage['id'] } }

type Spans = Map<ThreadMessage['id'], [number, number]>

/** Said after a reply when the thread stopped for a reason other than finishing. */
const HOW_SPOKEN: Record<FinishedHow, string> = { done: '', asking: 'It is waiting for you.', failed: 'The run failed.' }

/** A question or approval, as words: what is asked, then the choices. */
function requestSpeech(request: PendingRequest | undefined): string {
  if (!request) return ''
  if (request.kind === 'approval') return [`Approval needed: ${request.what}.`, request.detail].filter(Boolean).join(' ')
  return request.questions.map(q => {
    const options = q.options.map(o => o.label).join(', ')
    return `Question: ${q.question}${/[?.!]$/.test(q.question) ? '' : '?'}${options ? ` Options: ${options}.` : ''}`
  }).join('\n\n')
}

/** What a screen shows at the bottom: words, how bright, and what stands at the right end. */
interface Status { text: string; brightness: number; side?: string }

/** The glasses UI. layout.ts says where things go; every screen here fills that in. */
type ComposeField = 'machine' | 'project' | 'model'
export class GlassesController {
  private screen: Screen = 'status'
  private created = false
  private layout = ''
  private sent = new Map<Slot, string>()
  private bright = new Map<Slot, number>()
  /** Until when the app counts as just opened (see jumpToAsk). It has no end until the threads are known. */
  private jumpUntil = Infinity
  /** The threads the menu offered to open, by menu id. */
  private offeredWaiting: string[] = []
  private offerCount = 0
  /** Open the first question or approval of the thread being opened, once it loads. */
  private autoAnswer = false
  private ignoreTapsUntil = 0
  /** When something else took the glasses screen, to tell coming back from a quick menu. */
  private awayAt = 0
  private allPinned: PinnedThread[] = []
  private allOthers: PinnedThread[] = []
  private current: PinnedThread | null = null
  private live: ThreadLive = emptyLive()
  private openThread: OpenThread | null = null
  /** Why the open thread has not loaded yet, while it is tried again. */
  private loadProblem: string | null = null
  private openSuggestion: OpenThread | null = null
  /** T3's suggested next message for the open thread. */
  private suggestion: Suggestion | null = null
  /** The suggestion in the menu now. A new one gets a new id, so a menu opened before it cannot send it. */
  private suggested = { id: MENU_SUGGEST, text: '' }
  /** The menu item picked last on each kind of screen, and the menu now on offer. */
  private lastPicks = new Map<string, [number, string]>()
  private offered: { kind: string; menu: Array<[number, string]> } = { kind: '', menu: [] }
  private scroll: ScrollState = initialScroll()
  /** The first message of the open thread that is in its lines. */
  private chatFrom: ThreadMessage['id'] | null = null
  /** The open thread's pictures, and the viewer looking through them. */
  private pictures: ThreadImages | null = null
  private viewer: ImageViewer | null = null
  /** Set between the tap that opens the pictures and opening them. */
  private viewerTimer: ReturnType<typeof setTimeout> | undefined
  private recorder: Recorder
  private sending = false
  /** The question whose answer is on its way. Apart from `sending`, which is a voice message, maybe to another thread. */
  private answering: GlassesController['answer'] = null
  /** The words of the message being spoken, as Deepgram hears them. */
  private spoken: LiveWords | null = null
  /** What the server heard in the voice message being sent, shown during the countdown. */
  private heard: string | null = null
  /** The countdown is over but the server is still turning the speech into text. */
  private awaitingWords = false
  /** Why the message that waits to be sent again did not go out, in words shown for a moment. */
  private failure: { text: string; until: number } | null = null
  /** A reply was being read when you started to talk: it goes on when you are done. */
  private quieted = false
  /** The grace period before a voice message goes out; tap, then hold (or Cancel voice send in the menu) cancels it. */
  private hold: SendHold | null = null
  /** Where the voice message in the grace period or being sent goes; the compose screen shows its settings. */
  private queued: VoiceTarget | null = null
  /** When the last voice send was cancelled, so the menu's Cancel arriving after the hold stays quiet. */
  private cancelledAt = 0
  private notice = ''
  private noticeTimer: ReturnType<typeof setTimeout> | undefined
  /** A thread settled from the glasses, undoable while the notice is up. */
  private undoSettle: { machineId: string; threadId: string; until: number } | null = null
  private renderTimer: ReturnType<typeof setTimeout> | undefined
  private seen: Record<string, string> = {}
  private rendering: Promise<void> = Promise.resolve()
  /** The page the glasses refused, and how many times in a row. */
  private refusedPage = { layout: '', times: 0 }
  /** A page shown without some of what it asked for, and when to try all of it again. */
  private plainPage: { layout: string; at: number; wait: number } | null = null
  /** The menu asked for last, and the screen it was for. */
  private shownMenu: { layout: string; menu?: Array<[number, string]>; items: string } | null = null
  /** How often the glasses refused the text a container should show now. */
  private refused = new Map<Slot, number>()
  /** The glasses have said yes to a text, so a no means something. */
  private textAccepted = false
  /** A hands-free recording: started from the menu, so it keeps going after the touchpad is released. */
  private latched = false
  /** The recording is being played back, and what the status row says about that. */
  private hearing = false
  private hearNote: string | null = null
  /** The speaker's state when last seen, to tell a reading that broke off from one that never started. */
  private speakerWas: SpeakerState = 'idle'
  /** Bumped by every start and stop, so words that arrive after a stop are not read. */
  private hearRun = 0
  /** The words for the recording under review, and how much of it they cover. */
  private reviewed: { machine: Machine | undefined; bytes: number; words: Promise<string | null>; audio: SpeechCache } | null = null
  /** You ended the recording or listened to it, so a double tap discards it. Not one that a notification or a double tap paused. */
  private finished = false
  /** The recording was an answer to a question that has been answered elsewhere since: it waits for your word. */
  private leftover = false
  /** Holding went on with a recording, which has more in it than what this hold added. */
  private resumed = false
  private coveredAt = 0
  private latest: { layout: string; boxes: Box[]; menu?: Array<[number, string]>; images: ImageSlot[] } | null = null
  /** The highlighted row, or TOP to follow the most urgent thread. */
  private cursorKey: string = TOP
  /** Where it was, for when its row goes: the next one takes its place. */
  private cursorWas = 0
  /** What is on the card, and what was there before if it changed by itself (a thread moved up), not by your swipe. */
  private onCard = { key: '', before: '', at: 0 }
  private movedCard = false
  private restTimer: ReturnType<typeof setTimeout> | undefined
  /** The thread or task on the card when the menu opened, which is what its items are about. */
  private menuItemKey: string | null = null
  /** Whether it was pinned, or the task was on, when the menu opened: "Pin or unpin" means the other one. */
  private menuItemOn: boolean | null = null
  private menuUp = false
  /** Without glasses: when to try to draw the first page again, and the wait before that. */
  private createAt = 0
  private createWait = 0
  /** A quick reply that has not arrived, as far as is known. */
  private unsent: { key: string; ids: SendIds; at: number } | null = null
  /** The recording is ending: the microphone is being turned off. */
  private releasing = false
  /** When the glasses last reported anything. */
  private heardAt = 0
  private pickedAt = 0
  private touchedAt = 0
  private tappedAt = 0
  /** The touchpad is held to talk. */
  private holding = false
  /** The open thread was waiting on you when you opened it, and whether you answered. */
  private openedAsking = false
  private answeredHere = false
  /** The top-level page the list screen shows. */
  private page: Page | null = null
  private pageTop = 0
  /** Keys of the pictures now on the glasses, by position. */
  private sentImages: string[] = []
  /** How often the glasses refused a picture, by its key. */
  private refusedImages = new Map<string, number>()
  /** Headings as plain text: for good, once the glasses keep refusing them as pictures. */
  private plainHeads = false
  /** The time in the heading. It waits while you speak: a picture would be in the way of the sound. */
  private timeShown = ''
  /** The dashboard card on show, and whether you are choosing between things on the "Needs you" card. */
  private card = ''
  private choosing = false
  /** A machine opened from its card: the list shows only its threads. */
  private scope: string | null = null
  /** The T3 groups opened in the list, by id. */
  private openGroups = new Set<string>()
  /**
   * The highlighted choice on a page (an account, a task, a thread that needs you). Lists reorder while you
   * look at them or have the menu open, so once drawn it is held by key; moving it lets go of the key.
   */
  private cursorAt = 0
  private heldKey: string | null = null
  private get pageCursor() { return this.cursorAt }
  private set pageCursor(at: number) { this.cursorAt = at; this.heldKey = null }
  /** The request the highlighted thread was asking, and the one you just answered here. */
  private heldRequest: string | null = null
  /** The approval that Allow and Deny in the menu are about. */
  private offeredAsk = ''
  private answered: string | null = null
  /**
   * What the last tap answered or confirmed. The menu opens with a tap and then a hold, so it only counts once no
   * hold can follow any more: until then `go` waits, and `undo` puts the screen back as it was.
   */
  private tapped: { undo: () => unknown; go?: () => unknown; timer: ReturnType<typeof setTimeout> } | null = null
  /** Something waiting for a second tap to confirm: a reset credit, an approval, a task run. */
  private armedState: { kind: 'reset' | 'allow' | 'task'; key: string; until: number } | null = null
  /** A first tap waiting for the second, until it expires (so a stray tap minutes later cannot confirm it). */
  private get armed(): { kind: 'reset' | 'allow' | 'task'; key: string } | null {
    // The menu offers more while it waits (Deny), and must keep offering it while you look for it.
    if (this.armedState && Date.now() > this.armedState.until && !this.menuUp) this.armedState = null
    return this.armedState
  }
  private set armed(value: { kind: 'reset' | 'allow' | 'task'; key: string } | null) {
    this.armedState = value ? { ...value, until: Date.now() + ARM_MS } : null
  }
  /** The provider whose accounts the Usage page is listing; null is the overview. */
  private usageDriver: string | null = null
  private pageImage: { key: string; png: RenderedImage | null } | null = null
  /** The last look at the threads, to notice what changed. */
  private lastSnap: SnapMap | null = null
  private limitActive = new Set<string>()
  /** `shown`: its thread was on the list's card when it came, so the menu does not offer to open it. */
  private alert: (Alert & { until: number; shown?: boolean }) | null = null
  /** The threads that "Open: …" in the menu is about, by alert. */
  private offeredAlerts: Array<{ machineId: string; threadId: string }> = []
  private alertCount = 0
  private alertTimer: ReturnType<typeof setTimeout> | undefined
  /** The live thread behind a thread page, while that page is showing. */
  private pageStream: { id: string; machine: Machine; handle: OpenThread } | null = null
  /** The connection the open thread is read over: a computer that is paired again or switched back on has a new one. */
  private openOn: Machine | null = null
  private pageLive: ThreadLive = emptyLive()
  /** Why the open page has not loaded yet, while it is tried again. */
  private pageProblem: string | null = null
  /** What the compose screen starts: a thread, or a thread that becomes a page. */
  private composeKind: 'thread' | 'page' = 'thread'
  /** How a page started by voice keeps itself current. */
  private composeUpdates: PageUpdates = 'timer'
  /** Bumped each time the compose screen opens, so a send can tell whether its compose screen is still up. */
  private composeSession = 0
  private tick = 0
  private levels: string[] = []
  /** What the voice is reading, so the screen can scroll along with it. */
  private follow: Follow | null = null
  private followTimer?: ReturnType<typeof setInterval>
  /** Replies waiting to be read, from auto-read. */
  private readQueue: ReadItem[] = []
  /** The last reply read in each thread, so auto-read does not read it again. */
  private lastRead = new Map<string, ThreadMessage['id']>()
  /** Where the reading now playing came from. */
  private readingOrigin: string | null = null
  private composeModel = ''
  /** Which New thread setting a swipe changes; a tap switches between them. */
  private composeField: ComposeField = 'machine'
  /** The question or approval being answered, and the answers so far. */
  private answer: {
    request: PendingRequest
    q: number
    cursor: number
    /** The first line on screen while reading a question too long to stand above its answers. */
    reading: number | null
    chosen: Record<string, string[]>
    /** Spoken answers: the words if the server transcribed them, else the WAV for the agent. */
    voiced: Record<string, Uint8Array | string>
  } | null = null

  constructor(
    private readonly sdk: Sdk,
    private readonly bridge: EvenAppBridge,
    private readonly fleet: Fleet,
    private readonly store: { get(k: string): Promise<string | null>; set(k: string, v: string): Promise<void> },
  ) {
    this.recorder = new Recorder(bridge, () => void this.finishRecording(), () => this.fleet.state.settings.maxRecordSeconds * 1000)
  }

  async start() {
    swipes.reset()
    try { this.seen = JSON.parse((await this.store.get(SEEN_KEY)) ?? '{}') } catch { this.seen = {} }
    this.bridge.onEvenHubEvent(event => this.onEvent(event))
    this.fleet.subscribe(state => void this.onFleet(state))
    this.fleet.setOpenHandler((machineId, threadId) => this.openFromPhone(machineId, threadId))
    speaker.onChange(() => this.onSpeaker())
    this.fleet.dictation.onChange(() => {
      const { problem } = this.fleet.dictation
      // Short, to fit the bottom line; the phone says what to do about it.
      if (problem) this.showAlert({ text: problem.reason === 'credit' ? 'Deepgram: no credit' : 'Deepgram: check key', key: 'deepgram' })
    })
    // Plain words until the typeface is there, which it is at once: it comes with the app.
    void loadHeadings().then(drawn => { if (drawn) this.scheduleRender() })
    // One clock drives timers, the activity spinner and the record meter. It only redraws what changed.
    setInterval(() => { this.tick++; this.refreshInsights(); this.unquiet(); void this.refresh() }, 1000)
    await this.onFleet(this.fleet.state)
  }

  // --- state -------------------------------------------------------------------------------

  private async onFleet(state: FleetState) {
    if (state.phase === 'loading') return this.showMessage(APP_NAME, 'Connecting…')
    if (state.phase === 'unpaired') {
      this.closeThreadStream()
      this.closePageStream()
      if (this.recorder.busy) void this.cancelRecording()
      this.current = null
      this.answer = null
      this.screen = 'status'
      return this.showMessage(APP_NAME, 'No computer connected yet.\n\nOpen this app on your phone and add a computer.\n\nTap to try the demo.')
    }
    if (!this.page || !state.settings.pages.includes(this.page)) this.page = state.settings.startPage
    this.allPinned = state.threads
    this.allOthers = state.others
    if (this.scope && !state.machines.some(m => m.id === this.scope)) this.scope = null
    this.markFirstSeen()
    this.checkAlerts(state)
    if (this.jumpToAsk(state)) return
    const on = this.current && this.machineOf(this.current)
    if (this.current && on && this.openThread && on !== this.openOn) {
      if (this.screen === 'image') this.screen = 'thread'
      this.closeThreadStream()
      this.readThread(this.current, on)
    }
    if (this.screen === 'thread' && this.current) {
      const fresh = this.machineOf(this.current)?.thread(this.current.id)
      if (fresh) this.current = fresh
      return this.scheduleRender()
    }
    if (this.screen === 'image') return this.scheduleRender()
    // Answering or composing is not interrupted by the feed changing underneath it.
    if (this.screen === 'compose') return
    if (this.screen === 'answer') return this.scheduleRender()
    const unreachable = state.machines.length > 0 && state.machines.every(m => m.link !== 'live' && m.error)
    if (unreachable && !state.threads.length && !state.others.length) {
      this.screen = 'status'
      return this.showMessage(APP_NAME, `Can't reach ${state.machines.length === 1 ? state.machines[0].label : 'your machines'}.\n\n${state.machines[0]?.error ?? ''}\n\nTrying again…`)
    }
    if (this.screen !== 'list') { this.screen = 'list'; this.layout = '' }
    return this.renderList()
  }

  private machineOf(thread: { machineId: string }): Machine | undefined {
    return this.fleet.machine(thread.machineId)
  }

  private markFirstSeen() {
    let changed = false
    for (const thread of [...this.allPinned, ...this.allOthers]) {
      if (!(keyOf(thread) in this.seen)) { this.seen[keyOf(thread)] = thread.updatedAt; changed = true }
    }
    if (changed) void this.store.set(SEEN_KEY, JSON.stringify(this.seen))
  }

  private inScope = (t: PinnedThread) => !this.scope || t.machineId === this.scope
  private get pinnedList() { return this.allPinned.filter(this.inScope) }
  private get otherList() { return this.allOthers.filter(this.inScope) }

  private get order() {
    const { groupByProject, threadGroups } = this.fleet.state.settings
    return orderThreads(this.pinnedList, this.otherList, this.unread, { projects: groupByProject, openGroups: threadGroups ? this.openGroups : null })
  }
  private get threads(): PinnedThread[] { return this.order.threads }

  private unread = (thread: PinnedThread) => thread.updatedAt > (this.seen[keyOf(thread)] ?? '')

  private markSeen(thread: PinnedThread) {
    // Called for every piece of a streaming reply; only a change is worth the phone's storage.
    if (this.seen[keyOf(thread)] === thread.updatedAt) return
    this.seen[keyOf(thread)] = thread.updatedAt
    void this.store.set(SEEN_KEY, JSON.stringify(this.seen))
  }

  /** The menu in the order set on the phone, with the last pick on top if that is on. */
  private arrangeMenu(layout: string, menu: Array<[number, string]>) {
    const [first, page] = layout.split(':')
    // The menu over a question is the list's, whose order it follows.
    const kind = first === 'page' ? page : first === 'answer' ? 'list' : first
    const { menuOrder, lastPickFirst: lastOnTop } = this.fleet.state.settings
    const name = MENU_NAMES.find((n): n is MenuName => n === kind)
    const items = name && menuOrder[name] ? menuItems(name, menuOrder) : undefined
    if (items || lastOnTop) {
      menu = sortMenu(menu, id => {
        if (MENU_URGENT.has(id)) return -1
        if (!items) return 0
        const key = this.menuKey(id)
        return key && items.includes(key) ? items.indexOf(key) : items.length
      })
    }
    if (lastOnTop) menu = lastPickFirst(menu, this.lastPicks.get(kind), MENU_URGENT)
    this.offered = { kind, menu }
    return menu
  }

  /** What a menu item is called in the order set on the phone. */
  private menuKey(id: number): MenuKey | undefined {
    if (id >= MENU_PAGE && id < MENU_QUICK) {
      const page = this.pages[id - MENU_PAGE]
      return isThreadPage(page) ? 'ownPages' : `page:${page}` as MenuKey
    }
    if (id >= MENU_QUICK && id < MENU_SUGGEST) return 'quick'
    if (id >= MENU_SUGGEST && id < MENU_SUGGEST + SUGGEST_IDS) return 'suggestion'
    if (id >= MENU_OPEN_WAITING && id < MENU_OPEN_WAITING + WAITING_IDS) return 'openWaiting'
    return MENU_KEYS[id]
  }

  /** Not Stop, a quick reply or the suggestion: they cannot be undone, so must not be what a quick second tap lands on. */
  private rememberPick(id: number) {
    const picked = this.offered.menu.find(([item]) => item === id)
    const sends = ['quick', 'suggestion'].includes(this.menuKey(id) ?? '')
    if (picked && id !== MENU_STOP && !sends && !MENU_URGENT.has(id)) this.lastPicks.set(this.offered.kind, picked)
  }

  // --- drawing -----------------------------------------------------------------------------

  /**
   * Draws a screen. The first draw of a layout rebuilds the page; later draws with the same layout only
   * push the containers whose text or brightness changed, which is flicker-free and cheap over BLE.
   */
  private draw(nextLayout: string, nextBoxes: Box[], menu?: Array<[number, string]>, images: ImageSlot[] = []): Promise<void> {
    // Only the newest frame matters: a frame queued behind a slow BLE update is dropped rather than
    // painted late over a newer screen.
    // The firmware takes at most 10 menu items of 32 bytes each, and rejects the whole page otherwise.
    if (menu) {
      const ids = new Set<number>()
      menu = menu.filter(([id]) => (ids.has(id) ? false : (ids.add(id), true))).slice(0, 10).map(([id, name]) => [id, menuLabel(name)])
      menu = this.arrangeMenu(nextLayout, menu)
    }
    // The menu and the pictures' places are only applied when the page is rebuilt, so a change there is a new layout.
    // Except for its order: the glasses open the menu where you left it until the page is rebuilt, so a last
    // pick that moves up waits for a rebuild that is needed anyway.
    const { menuOrder, lastPickFirst: lastOnTop } = this.fleet.state.settings
    let items = menu ? `${JSON.stringify(menuOrder)}${lastOnTop}${menu.map(([id, name]) => `${id}=${name}`).sort().join(',')}` : ''
    // Another menu means drawing the whole page again, which is slow. The menu cannot be opened while the
    // touchpad is held to talk, so it waits until you let go and the microphone opens without that in its way.
    const talking = this.recorder.busy && !this.recorder.paused && !this.latched
    if (talking && this.shownMenu?.layout === nextLayout) ({ menu, items } = this.shownMenu)
    this.shownMenu = { layout: nextLayout, menu, items }
    const signature = `${nextLayout}|${items}|${images.map(i => [i.x, i.y, i.w, i.h].join()).join(';')}`
    // Past the container limit the firmware rejects the whole page and keeps showing the old one, so
    // shed the least important layers instead.
    const boxes = [...nextBoxes]
    for (const slot of SHED_ORDER) {
      if (boxes.length <= MAX_TEXT_BOXES) break
      const at = boxes.findIndex(b => b.slot === slot)
      if (at >= 0) boxes.splice(at, 1)
    }
    if (boxes.length > MAX_TEXT_BOXES) console.error('[t3-remote] too many containers on', nextLayout, boxes.length)
    this.latest = { layout: signature, boxes, menu, images }
    this.rendering = this.rendering.catch(() => {}).then(async () => {
      const frame = this.latest
      if (!frame) return
      this.latest = null
      if (!this.created && Date.now() < this.createAt) return // no glasses yet: the next refresh asks again
      const { layout, boxes, menu, images } = frame
      if (layout === this.layout && this.created && !this.fullAgain(layout)) {
        // Each text is a message of its own over a slow link. Once a newer frame is waiting (another swipe),
        // the scrollbar and the rest of this one are left to it.
        const rank = (box: Box) => (FIRST.includes(box.slot) ? FIRST.indexOf(box.slot) : FIRST.length)
        for (const box of [...boxes].sort((a, b) => rank(a) - rank(b))) {
          if (this.latest && rank(box) === FIRST.length) return
          const text = within(box.text || ' ', LATER_TEXT_BYTES)
          if (this.sent.get(box.slot) === text && this.bright.get(box.slot) === box.brightness) continue
          if (this.sent.get(box.slot) !== text) this.refused.delete(box.slot)
          this.sent.set(box.slot, text)
          this.bright.set(box.slot, box.brightness)
          const [id, name] = C[box.slot]
          const shown = await this.reply(this.bridge.textContainerUpgrade(new this.sdk.TextContainerUpgrade({
            containerID: id, containerName: name, content: text, textColor: box.brightness,
          })))
          if (shown) { this.textAccepted = true; this.refused.delete(box.slot); continue }
          this.missed(box.slot)
          // The link is stuck: more texts would only wait behind this one. The next refresh sends the rest.
          if (shown === null) return
        }
        return this.sendImages(images)
      }
      // Refused before: try it as it is once more, then without its menu, then also without its texts, which
      // follow one by one. A screen without a menu still scrolls and talks; a refused page is stuck.
      const plainer = this.refusedPage.layout === layout ? this.refusedPage.times % 4 : 0
      this.layout = layout
      this.sent.clear()
      this.refused.clear()
      this.bright.clear()
      this.sentImages = []
      // Input goes to an empty full-screen layer underneath everything. The firmware animates a
      // scroll "bounce" on whichever container captures swipes; with nothing in it, nothing moves.
      const input = new this.sdk.TextContainerProperty({
        xPosition: 0, yPosition: 0, width: FULL_W, height: 288, containerID: C.input[0], containerName: C.input[1],
        content: ' ', isEventCapture: 1, paddingLength: 0, borderWidth: 0,
      })
      const textObject = [input, ...boxes.map(box => {
        const [id, name] = C[box.slot]
        // What is cut off here follows with the next refresh, as a change.
        const text = plainer === 3 ? ' ' : within(box.text || ' ', PAGE_TEXT_BYTES)
        this.sent.set(box.slot, text)
        this.bright.set(box.slot, box.brightness)
        return new this.sdk.TextContainerProperty({
          xPosition: box.x, yPosition: box.y, width: box.w, height: box.h,
          containerID: id, containerName: name, content: text, textColor: box.brightness,
          isEventCapture: 0, paddingLength: box.card ? CARD.pad : 0, borderWidth: box.card ? CARD.border : 0,
          ...(box.card ? { borderColor: 10, borderRadius: 8 } : {}),
        })
      })]
      // The menu is replaced wholesale on every rebuild, so each screen declares its own.
      const menuObject = menu && plainer < 2
        ? new this.sdk.MenuContainerProperty({ menuItems: menu.map(([itemID, itemName]) => new this.sdk.MenuItemProperty({ itemID, itemName })) })
        : undefined
      const imageObject = images.length && plainer < 3 ? images.map((image, i) => new this.sdk.ImageContainerProperty({
        xPosition: image.x, yPosition: image.y, width: image.w, height: image.h, containerID: IMAGES[i][0], containerName: IMAGES[i][1],
      })) : undefined
      const page = {
        containerTotalNum: textObject.length + (imageObject?.length ?? 0), textObject,
        ...(imageObject ? { imageObject } : {}), ...(menuObject ? { menuObject } : {}),
      }
      let shown: boolean
      let refused = false
      if (!this.created) {
        const result = await this.reply(this.bridge.createStartUpPageContainer(new this.sdk.CreateStartUpPageContainer(page)))
        // A reloaded WebView already owns a page; replace it instead.
        this.created = result === 0 || !!(await this.reply(this.bridge.rebuildPageContainer(new this.sdk.RebuildPageContainer(page))))
        shown = this.created
        if (!this.created) {
          console.error('[t3-remote] could not create the glasses page', result)
          this.createWait = Math.min(CREATE_RETRY_MAX_MS, this.createWait * 2 || CREATE_RETRY_MS)
          this.createAt = Date.now() + this.createWait
        }
      } else {
        const result = await this.reply(this.bridge.rebuildPageContainer(new this.sdk.RebuildPageContainer(page)))
        shown = !!result
        refused = result === false // no answer at all says nothing about what is on the page
        if (!shown) console.error('[t3-remote] page rebuild rejected', layout)
      }
      if (refused) this.refusedPage = { layout, times: this.refusedPage.layout === layout ? this.refusedPage.times + 1 : 1 }
      else if (shown) this.refusedPage = { layout: '', times: 0 }
      if (shown && plainer >= 2) {
        const wait = this.plainPage?.layout === layout ? Math.min(PLAIN_RETRY_MAX_MS, this.plainPage.wait * 2) : PLAIN_RETRY_MS
        this.plainPage = { layout, at: Date.now() + wait, wait }
      } else if (shown && this.plainPage?.layout === layout) this.plainPage = null
      // The old page is still up if the glasses refused this one. Forget that this layout is showing, so
      // the next frame rebuilds instead of writing new text into the wrong page.
      if (!shown) { this.layout = ''; return }
      // Drawn without its pictures: there are no containers to send them to.
      if (plainer >= 3) this.sentImages = images.map(image => image.key)
      await this.sendImages(images)
    })
    return this.rendering
  }

  /**
   * A page drawn without its menu, or emptier still, tries all of it again from time to time: the refusal
   * may have passed. Not while you hold to talk, when a redraw would get in the way of the microphone.
   */
  private fullAgain(layout: string): boolean {
    if (this.plainPage?.layout !== layout || Date.now() < this.plainPage.at || this.recorder.busy) return false
    this.refusedPage = { layout, times: 1 } // one more refusal goes straight back to the plainer page
    return true
  }

  /**
   * What the glasses answered: false if the call failed, null if no answer came in time. Every draw waits
   * for the one before, so a call that never answers would otherwise freeze the screen for good.
   */
  private async reply<T>(call: Promise<T>): Promise<T | false | null> {
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      return await Promise.race([call, new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), DRAW_WAIT_MS) })])
    } catch { return false } finally { clearTimeout(timer) }
  }

  /**
   * A text did not reach the glasses, which still show the old one. Forget that it was sent, so the next
   * refresh sends it again; if that keeps failing, draw the whole page again instead.
   */
  private missed(slot: Slot) {
    const tries = (this.refused.get(slot) ?? 0) + 1
    this.refused.set(slot, tries)
    if (tries < TEXT_TRIES) this.bright.delete(slot) // `sent` stays, to tell a retry from a new text
    else if (this.textAccepted) this.layout = ''
  }

  /** Sends the pictures that changed, one at a time as the glasses require. */
  private async sendImages(images: ImageSlot[]) {
    for (const [i, image] of images.entries()) {
      // Another swipe is already waiting: its card matters more than this picture.
      if (this.latest) return
      // A new page starts out empty, so an empty piece needs no sending.
      if ((this.sentImages[i] ?? BLANK) === image.key) continue
      this.sentImages[i] = image.key
      const [containerID, containerName] = IMAGES[i]
      const answer = await this.reply<unknown>(this.bridge.updateImageRawData(new this.sdk.ImageRawDataUpdate({ containerID, containerName, imageData: image.png })))
      const result = answer === null || answer === false ? 'sendFailed' : answer
      if (typeof result !== 'string' || result === 'success') { this.refusedImages.delete(image.key); continue }
      // Lost on the way: forget that it was sent, so the next refresh sends it again.
      const tries = (this.refusedImages.get(image.key) ?? 0) + 1
      this.refusedImages.set(image.key, tries)
      if (tries < IMAGE_TRIES) { this.sentImages[i] = ''; this.scheduleRender() }
      // Words can stand in for this one.
      else if (image.optional) { this.plainHeads = true; this.scheduleRender(); return }
      // No answer at all: the link is stuck, and more pieces would only wait behind this one.
      if (answer === null) return
    }
  }

  /** Dim track and bright thumb, overlaid. */
  private barBoxes(bar: { track: string; thumb: string }, y: number, h: number): Box[] {
    return [
      { slot: 'bar', x: FULL_W - BAR_W, y, w: BAR_W, h, text: bar.track, brightness: 1 },
      { slot: 'thumb', x: FULL_W - BAR_W, y, w: BAR_W, h, text: bar.thumb, brightness: BRIGHT },
    ]
  }

  /** The strip at the top: drawn, or plain words where that is off or cannot be done. */
  private heading(heading: Heading): { key: string; boxes: Box[]; images: ImageSlot[] } {
    const drawn = this.fleet.state.settings.drawnTitles && !this.plainHeads ? drawHeading(heading) : null
    if (drawn) return { key: 'drawn', boxes: [], images: drawn.map(tile => ({ ...tile, optional: true })) }
    const { left, right } = headingText(heading)
    return {
      key: 'plain', images: [],
      boxes: [{ slot: 'head', x: EDGE, y: TOP_LINE, w: INNER_W, h: LINE_PX, text: sided(px => fitWidth(left, px), right), brightness: BRIGHT }],
    }
  }

  private get time() {
    if (!this.recorder.busy) this.timeShown = formatClock(new Date(), this.fleet.state.settings.clock)
    return this.timeShown
  }

  /** The heading of a page about threads or machines: what waits on you, what is out of reach, the budget and the time. */
  private pageHeading(title = '', { extra = [], threads = [...this.allPinned, ...this.allOthers], counts }: { extra?: string[]; threads?: PinnedThread[]; counts?: boolean } = {}) {
    const machines = this.fleet.state.machines.map(m => ({ label: m.label, connected: m.link === 'live' }))
    const spent = todaySpend(this.pageMachines())
    const budget = this.fleet.state.settings.dailyBudget
    const over = overBudget(spent, budget) ? [`${money(spent ?? 0)} of $${budget}`] : []
    return this.heading(listHeading(threads, machines, { title, extra: [...over, ...extra], time: this.time, counts }))
  }

  private showMessage(title: string, body: string) {
    const head = this.heading({ left: [{ text: title, look: 'title' }], right: [] })
    return this.draw(`message:${title}:${head.key}`, [
      ...head.boxes,
      { slot: 'body', x: EDGE, y: BODY_Y, w: INNER_W, h: STATUS_Y + LINE_PX - BODY_Y, text: body.split('\n').flatMap(l => (l ? wrapWidth(l, INNER_W) : [''])).join('\n'), brightness: MID },
    ], undefined, head.images)
  }

  private scheduleRender() {
    if (this.renderTimer) return
    this.renderTimer = setTimeout(() => { this.renderTimer = undefined; void this.refresh() }, RENDER_MS)
  }

  private refresh() {
    if (this.screen === 'answer') return this.renderAnswer()
    if (this.screen === 'list') return this.renderList()
    if (this.screen === 'thread') return this.renderThread()
    if (this.screen === 'compose') return this.renderCompose()
    if (this.screen === 'image') return this.renderImage()
  }

  // --- list --------------------------------------------------------------------------------

  private rows(): ListRow[] {
    const { entries, headings } = this.order
    return buildRows(entries, this.unread, Date.now(), headings)
  }

  private get cardRows() { return this.fleet.state.settings.density === 'compact' ? 2 : 3 }

  /** Tells each machine which threads the list is showing, so it can follow what they are doing. */
  private watchVisible(rows: ListRow[], cursor: number) {
    const { listFields } = this.fleet.state.settings
    // A little beyond the screen, so the next swipe has its card ready.
    const near = new Set(rows.slice(Math.max(0, cursor - 1), cursor + rowsUnder(this.cardRows) + 2).map(r => r.key))
    const shown = this.threads.filter(t => near.has(keyOf(t)))
    const card = listFields.includes('reply') && Date.now() - this.onCard.at >= REST_MS ? shown.find(t => keyOf(t) === this.onCard.key) : undefined
    for (const { id } of this.fleet.state.machines) {
      this.fleet.machine(id)?.watch(shown.filter(t => t.machineId === id), { activity: listFields.includes('activity'), replyFor: card?.machineId === id ? card.id : null })
    }
  }

  /** The highlighted row. */
  private cursor(rows: ListRow[]): number {
    const first = this.firstRow(rows)
    if (this.cursorKey === TOP) return first
    const at = rows.findIndex(r => r.key === this.cursorKey)
    if (at >= 0) return at
    // A thread inside a closed group: its group's row. A group that has no row any more: the thread left from it.
    const group = this.threads.find(t => keyOf(t) === this.cursorKey)?.group
    const left = this.threads.find(t => t.group && groupKey(t.group.id) === this.cursorKey)
    const stand = group ? groupKey(group.id) : left && keyOf(left)
    const other = stand ? rows.findIndex(r => r.key === stand) : -1
    if (other >= 0) return other
    // Settled, or gone: the next one takes its place.
    const next = Math.max(first, Math.min(this.cursorWas, rows.length - 1))
    return rows[next].heading ? next + 1 : next
  }

  /** Notes what is on the card, and whether it got there by itself. */
  private noteCard(key: string) {
    const by = this.movedCard
    this.movedCard = false
    if (key === this.onCard.key) return
    this.onCard = { key, before: by ? '' : this.onCard.key, at: Date.now() }
    if (!this.fleet.state.settings.listFields.includes('reply')) return
    clearTimeout(this.restTimer)
    this.restTimer = setTimeout(() => { if (this.screen === 'list') void this.renderList() }, REST_MS)
  }

  /**
   * The row a tap or a hold is about: the one on the card. If another thread took its place a moment ago you
   * meant the one before, or none if that has gone.
   */
  private meantRow(rows: ListRow[]): ListRow | undefined {
    const { before, at } = this.onCard
    if (before && Date.now() - at < TAP_GUARD_MS) return rows.find(r => r.key === before)
    return rows[this.cursor(rows)]
  }

  /** Puts the highlight on a row, or with TOP lets it follow the most urgent thread. */
  private highlight(key: string) {
    this.cursorKey = key
    this.movedCard = true
  }

  /** What the card says about the highlighted row. */
  private listCard(row: ListRow): Stack['card'] {
    const rows = this.cardRows - 1
    if (row.key === NEW_KEY) {
      const { project, machine, model } = this.composePlace()
      const where = [project === 'No project' ? 'Without a project' : `In ${project}`, this.fleet.state.machines.length > 1 && machine ? `on ${machine.record.label}` : ''].filter(Boolean).join(' ')
      return { mark: 'add', title: 'New thread', side: model, detail: ['Hold and say what it should do.', where].slice(0, rows) }
    }
    const group = this.groupOnRow(row.key)
    if (group) return groupCard(group, this.unread)
    const thread = this.threads.find(t => keyOf(t) === row.key)!
    const card = threadCard(thread, this.unread(thread), this.machineOf(thread)?.glance(thread.id), Date.now(), {
      fields: this.fleet.state.settings.listFields, several: this.fleet.state.machines.length > 1 && !this.scope, width: detailWidth(), rows,
    })
    return row.lead ? { ...card, side: ['coordinator', card.side].filter(Boolean).join(' · ') } : card
  }

  /** What a tap and a hold do to the highlighted row, and the way back up from far down. */
  private listHint(row: ListRow, cursor: number, first: number): string {
    const far = this.farDown(cursor) ? ' · double tap: top' : ''
    if (row.key === NEW_KEY) return 'hold: talk · tap: change where it starts'
    const group = this.groupOnRow(row.key)
    if (group) return `tap: ${group.open ? 'close' : 'open'} group${this.leadOf(group.group) ? ' · hold: talk to it' : ''}${far}`
    const act = `tap: ${row.mark === 'ask' ? 'answer' : 'open'} · hold: talk`
    return cursor === first ? `${act} · swipe up: new thread` : act + far
  }

  /** Past the first screen of threads, where a double tap goes back to the top before it leaves. */
  private farDown(cursor: number) { return cursor > rowsUnder(this.cardRows) + 1 }

  private renderList() {
    if (this.onCards) return this.renderDashboard()
    if (this.page === 'usage') return this.renderUsage()
    if (this.page === 'tasks') return this.renderTasks()
    if (this.page && isThreadPage(this.page)) return this.renderThreadPage(this.page)
    this.closePageStream()
    const rows = this.rows()
    const cursor = this.cursor(rows)
    this.cursorWas = cursor
    const row = rows[cursor]
    this.noteCard(row.key)
    this.watchVisible(rows, cursor)
    const choices = rows.filter(r => !r.heading && r.key !== NEW_KEY)
    const place = choices.indexOf(row) + 1
    const head = this.pageHeading(this.scope ? this.fleet.machine(this.scope)?.record.label : '', { threads: this.threads, counts: true })
    const { key, boxes } = stackBoxes({
      card: this.listCard(row), cardRows: this.cardRows,
      // The rows go round: after the last thread comes the top again.
      rows: cursor === 0 ? rows.slice(1) : around(rows, cursor),
      status: this.bottomLine({ text: this.listHint(row, cursor, this.firstRow(rows)), brightness: DIM, ...(place && choices.length > 1 ? { side: `${place} of ${choices.length}` } : {}) }),
    })
    const operate = this.fleet.state.machines.some(m => this.fleet.machine(m.id)?.canOperateTasks)
    // The same items on every row: another menu means drawing the whole page again, which is slow.
    const actions: Array<[number, string]> = operate && choices.length ? [...listActionItems(), [MENU_PIN, 'Pin or unpin']] : []
    return this.draw(`list:${key}:${head.key}`, [...head.boxes, ...boxes],
      listMenu(this.alertMenu(), this.undoMenu(), [...actions, [MENU_NEW_THREAD, 'New thread']], this.pageMenu(), this.newPageMenu()), head.images)
  }

  private firstRow(rows: ListRow[]) { return Math.max(0, rows.findIndex((r, i) => i > 0 && !r.heading)) }

  /** The bottom line: a recording or a message going out, then a notice, then news, and else `usual`. */
  private bottomLine(usual: Status): Status {
    if (this.voiceState || this.notice) return this.statusRow(false)
    const alert = this.activeAlert()
    return alert ? { text: alert.text, brightness: BRIGHT } : usual
  }

  /** Something you said is being recorded, waits or is on its way. */
  private get voiceState() { return this.recorder.busy || this.goingOut || this.hold !== null }

  /** A message or an answer is on its way. On a question only its own answer counts: it can be answered meanwhile. */
  private get goingOut() { return this.screen === 'answer' ? this.answering !== null && this.answering === this.answer : this.sending || this.answering !== null }

  // --- pages -------------------------------------------------------------------------------

  private get pages(): Page[] { return this.fleet.state.settings.pages }

  private threadPage(page: Page): ThreadPage | undefined {
    return this.fleet.state.settings.threadPages.find(p => p.id === page)
  }

  private pageLabel(page: Page): string {
    if (isThreadPage(page)) return this.threadPage(page)?.title ?? 'Page'
    return PAGES.find(p => p.value === page)?.label ?? page
  }

  /** Menu entries that switch page, without the one on screen. */
  private pageMenu(always = false): Array<[number, string]> {
    if (this.recordingWaits && !always) return []
    return this.pages.map((page, i): [Page, number] => [page, MENU_PAGE + i])
      // A machine's threads, opened from its card, are neither the cards nor the full list: offer both.
      .filter(([page]) => page !== this.page || this.scope)
      .slice(0, 6)
      .map(([page, id]) => [id, this.pageLabel(page)])
  }

  /** Stops following the threads a list or the dashboard was showing; the next page says what it needs. */
  private unwatchAll() {
    for (const m of this.fleet.state.machines) this.fleet.machine(m.id)?.watch([], { activity: false, replyFor: null })
  }

  /** The list of threads is showing: the Threads page, or one machine's. */
  private get onList() { return this.screen === 'list' && (this.page === 'pinned' || this.scope !== null) }

  /** The dashboard's cards are showing, not a machine opened from one. */
  private get onCards() { return this.page === 'dashboard' && !this.scope }

  private switchPage(page: Page) {
    if (!this.pages.includes(page) || this.staysForRecording()) return
    if (this.page && page !== this.page) this.stopReadingFrom(`page:${this.page}`)
    this.card = ''
    this.choosing = false
    this.scope = null
    // The menu can open over a thread that the tap before it opened.
    if (this.current) this.stopReadingFrom(`thread:${keyOf(this.current)}`)
    this.closeThreadStream()
    this.answer = null
    this.current = null
    this.unwatchAll()
    this.page = page
    this.highlight(TOP)
    this.pageTop = 0
    this.pageCursor = 0
    this.armed = null
    this.usageDriver = null
    this.screen = 'list'
    this.clearNotice()
    this.refreshInsights()
    void this.renderList()
  }

  private pageMachines(): PageMachine[] {
    const showPerModel = this.fleet.state.settings.perModelLimits
    return this.fleet.state.machines.map(m => {
      const insights = this.fleet.machine(m.id)?.insights ?? { limits: null, usage: null, host: null, scheduled: null }
      // Limits for a single model are left out everywhere (pools, free counts, warnings) when switched off.
      const limits = insights.limits && !isMissing(insights.limits) ? visibleLimits(insights.limits, showPerModel) : insights.limits
      return { id: m.id, label: m.label, online: m.link === 'live', insights: { ...insights, limits } }
    })
  }

  /**
   * Keeps the numbers behind the pages and alerts fresh. A page being looked at refreshes what it shows;
   * otherwise only what an alert or the budget needs, and only if that is switched on.
   */
  private refreshInsights() {
    if (this.fleet.state.phase !== 'ready') return
    const { alerts, dailyBudget } = this.fleet.state.settings
    const parts = new Set<keyof Insights>()
    if (this.screen === 'list') {
      if (this.page === 'dashboard') ['host', 'limits', 'usage', 'scheduled'].forEach(p => parts.add(p as keyof Insights))
      else if (this.page === 'usage') { parts.add('limits'); parts.add('usage') }
      else if (this.page === 'tasks') parts.add('scheduled')
    }
    if (alerts.limitPercent > 0) parts.add('limits')
    if (dailyBudget > 0) parts.add('usage')
    if (!parts.size) return
    for (const m of this.fleet.state.machines) this.fleet.machine(m.id)?.refreshInsights(false, [...parts])
  }

  /** A page a thread wrote: its text to read, a picture beside it, and the line being read aloud lit. */
  private drawPage(kind: string, title: string, lines: PageLine[], status: Status, menu: Array<[number, string]>, image?: ImageSlot) {
    const lit = lines.findIndex(l => l.lit)
    this.pageTop = pageWindow(lines, this.pageTop, BODY_ROWS, lit)
    const spoken = this.spokenRows()
    const at = lines.slice(this.pageTop, this.pageTop + BODY_ROWS)
    const blank: PageLine = { text: '' }
    // What you are saying takes the bottom of the page.
    const shown = spoken.length ? [...at, ...Array<PageLine>(BODY_ROWS - at.length).fill(blank)].slice(0, BODY_ROWS - spoken.length - 1).concat(blank, spoken.map(text => ({ text }))) : at
    const bar = scrollbar(lines.length, this.pageTop, BODY_ROWS)
    const width = image ? image.x - EDGE - 8 : bar.thumb ? TEXT_W : INNER_W
    const layer = (keep: (l: PageLine) => boolean) => shown.map(l => (keep(l) ? clipWidth(l.text, width - 6) : '')).join('\n')
    const head = this.pageHeading(title)
    const place = { x: EDGE, y: BODY_Y, w: width, h: rowsH(BODY_ROWS) }
    return this.draw(`page:${kind}:${bar.thumb ? 'bar' : 'nobar'}:${lit < 0 ? '' : 'lit'}:${head.key}`, [
      ...head.boxes,
      // Around the line being read, everything else steps down.
      { slot: 'body', ...place, text: layer(l => !l.lit), brightness: lit < 0 && !lines[0]?.dim ? MID : DIM },
      ...(lit < 0 ? [] : [{ slot: 'selected' as const, ...place, text: layer(l => Boolean(l.lit)), brightness: BRIGHT }]),
      ...(bar.thumb ? this.barBoxes(bar, BODY_Y, rowsH(BODY_ROWS)) : []),
      statusBox(status),
    ], menu, [...head.images, ...(image ? [image] : [])])
  }

  /** A page of things to go through, one on the card: Usage and Scheduled tasks. */
  private drawItems(kind: string, title: string, items: Item[], chosen: Item | undefined, status: Status, menu: Array<[number, string]>, extra: string[] = []) {
    const at = chosen ? items.indexOf(chosen) : 0
    const card = chosen ?? { title: 'Nothing here yet', detail: [] }
    const { key, boxes } = stackBoxes({
      card, cardRows: 1 + Math.min(4, Math.max(1, ...items.map(i => i.detail.length))), plain: !items.some(i => i.mark),
      rows: around(items, at).map(({ mark, title: name, row }) => ({ mark, title: name, side: row })),
      status: { ...status, ...(items.length > 1 && !status.side ? { side: `${at + 1} of ${items.length}` } : {}) },
    })
    const head = this.pageHeading(title, { extra })
    return this.draw(`page:${kind}:${key}:${head.key}`, [...head.boxes, ...boxes], menu, head.images)
  }

  private usageList(): Item[] { return usageItems(this.pageMachines(), Date.now(), this.usageDriver) }
  private taskList(): Item[] { return taskItems(this.pageMachines(), Date.now()) }

  /** The item on the card, which stays there as the list changes. */
  private chosenItem(items: Item[]): Item | undefined {
    const key = this.holdCursor(items.map(i => i.key))
    return items.find(i => i.key === key)
  }

  /** Puts the cursor on its held key, or if that is gone keeps its place in the list, and holds what is there. */
  private holdCursor(keys: string[]): string | null {
    const at = this.heldKey === null ? -1 : keys.indexOf(this.heldKey)
    this.cursorAt = at >= 0 ? at : Math.max(0, Math.min(this.cursorAt, keys.length - 1))
    this.heldKey = keys[this.cursorAt] ?? null
    return this.heldKey
  }

  // --- dashboard ----------------------------------------------------------------------------

  private cardInput() {
    return {
      threads: [...this.allPinned, ...this.allOthers], machines: this.pageMachines(), now: Date.now(),
      step: (t: PinnedThread) => this.machineOf(t)?.glance(t.id)?.step ?? null,
      request: (t: PinnedThread) => this.machineOf(t)?.glance(t.id)?.request ?? null,
    }
  }

  /** The cards, and the one on show: it stays put as others come and go, and starts on the first. */
  private cards(input = this.cardInput()): { ids: string[]; at: number } {
    const ids = cardIds(input)
    if (!ids.includes(this.card)) { this.card = ids[0]; this.choosing = false; this.pageCursor = 0 }
    return { ids, at: ids.indexOf(this.card) }
  }

  /** The highlighted thread on the "Needs you" card. A single one needs no choosing. */
  private askedThread(input = this.cardInput()) {
    this.cards(input)
    const waiting = asks(input.threads)
    const keys = waiting.map(askKey)
    if (this.choosing && this.heldKey !== null) {
      // What you chose was answered somewhere else, or asks something new. Never slide onto another request:
      // the menu may be open on the old one. After your own answer, moving on to the next is what you want.
      const held = waiting.find(t => askKey(t) === this.heldKey)
      const now = held && input.request(held)?.requestId
      const changed = !held || (this.heldRequest !== null && now !== undefined && now !== this.heldRequest)
      if (changed && this.answered !== this.heldKey) { this.choosing = false; this.pageCursor = 0 }
      if (changed) { this.answered = null; this.heldRequest = null }
    }
    if (this.card !== NEEDS || !(this.choosing || waiting.length === 1)) return null
    const before = this.heldKey
    this.holdCursor(keys)
    const thread = waiting[this.cursorAt]
    const request = input.request(thread)
    this.heldRequest = request?.requestId ?? (this.heldKey === before ? this.heldRequest : null)
    // One that is cut off here, or whose Allow comes with a warning, is opened first, to be read.
    const decisions = request?.kind === 'approval' && this.fleet.state.settings.dashboardActions && readableOnCard(request) && !warns(request) ? approvalDecisions(request) : null
    return { thread, key: `${askKey(thread)}:${request?.requestId ?? ''}`, request, decisions, machine: this.machineOf(thread) }
  }

  private renderDashboard() {
    this.closePageStream()
    const input = this.cardInput()
    // Follow the threads that are working or asking, so the cards can say what each is doing.
    for (const m of this.fleet.state.machines) {
      const busy = input.threads.filter(t => t.machineId === m.id && (isBusy(t.status) || t.needsInput))
      this.fleet.machine(m.id)?.watch(busy.slice(0, 6), { activity: true, replyFor: null })
    }
    const { ids, at } = this.cards(input)
    const asked = this.askedThread(input)
    const route = (id: string) => this.fleet.state.machines.find(m => m.id === id)?.route ?? ''
    const [title, ...lines] = cardLines(this.card, input, this.choosing ? this.pageCursor : null, route)
    const inner = { y: BODY_Y + CARD.border + CARD.pad + LINE_PX, h: (CARD_ROWS - 1) * LINE_PX }
    const picked = (l: CardLine) => this.choosing && l.tone === 'bright'
    const { left, right } = columns(this.choosing ? [] : lines)
    // While you choose, one thread is lit and the rest steps down.
    const layer = (lit: boolean) => lines.map(l => (picked(l) === lit ? sided(px => clipWidth(l.left, px), l.right) : '')).join('\n')
    const { boxes } = stackBoxes({
      card: { title: title.left, side: title.right, detail: [] }, cardRows: CARD_ROWS, rows: [], plain: true,
      status: this.cardStatus(asked, ids.length > 1 ? `${at + 1} of ${ids.length}` : ''),
    })
    const spent = todaySpend(input.machines)
    const head = this.pageHeading('', { extra: spent === null ? [] : [`${money(spent)} today`] })
    // A new menu rebuilds the whole page, so it waits for a tap rather than changing as cards go by.
    const engaged = this.choosing || (this.armed?.kind === 'allow' && this.armed.key === asked?.key)
    // An open menu stays about what it was opened on.
    if (asked && engaged && !this.menuUp) this.offeredAsk = asked.key
    const actions: Array<[number, string]> = !engaged ? [] : [
      ...(asked?.decisions?.allow ? [[MENU_ALLOW, 'Allow'] as [number, string]] : []),
      ...(asked?.decisions?.deny ? [[MENU_DENY, 'Deny'] as [number, string]] : []),
    ]
    return this.draw(`cards:${this.choosing}:${head.key}`, [
      ...head.boxes,
      ...boxes.map(box => (box.slot === 'body' ? { ...box, text: this.choosing ? layer(false) : left, brightness: this.choosing ? DIM : MID } : box)),
      this.choosing ? { slot: 'rows', x: EDGE, w: INNER_W, ...inner, text: layer(true), brightness: BRIGHT }
        : { slot: 'sides', ...rightColumn, ...inner, text: right, brightness: MID },
    ], [...this.alertMenu(), ...actions, ...this.pageMenu(), [MENU_REFRESH, 'Refresh']], head.images)
  }

  /** The bottom line: what a tap and a hold do here. */
  private cardStatus(asked: ReturnType<GlassesController['askedThread']>, side: string): Status {
    if (this.armed?.kind === 'allow' && this.armed.key === asked?.key) return { text: this.confirming ? 'Allowing…' : `tap again: allow · swipe: cancel${asked.decisions?.deny ? ' · menu: deny' : ''}`, brightness: BRIGHT }
    const say = (text: string): Status => this.bottomLine({ text, brightness: DIM, ...(side && !this.choosing ? { side } : {}) })
    if (asked) return say(`${asked.decisions?.allow ? `tap: allow${this.choosing && asked.decisions.deny ? ' · menu: deny' : ''}` : 'tap: answer'} · hold: talk${this.choosing ? ' · double tap: back' : ''}`)
    if (this.card === NEEDS) return say('tap: choose one')
    if (this.card === ALL) return say(`${this.pages.includes('pinned') ? 'tap: all threads' : 'swipe: next card'} · hold: new thread`)
    return say('tap: see its threads · hold: new thread')
  }

  private swipeCards(by: number) {
    if (this.confirming) return
    if (this.armed) this.armed = null
    else if (this.choosing) this.pageCursor = Math.max(0, this.pageCursor + by)
    else {
      const { ids, at } = this.cards()
      this.card = ids[Math.max(0, Math.min(ids.length - 1, at + by))]
      this.pageCursor = 0
    }
    void this.renderDashboard()
  }

  /** Talks to the thread on the card; on a machine's card, starts a new thread there. */
  private async talkDashboard() {
    const asked = this.askedThread()
    if (asked) return void this.open(asked.thread, { talk: true })
    if (this.card === NEEDS) return this.showNotice('Tap to choose a thread first.', 3000)
    await this.talkNewThread(this.card === ALL ? null : this.card)
  }

  /** A card opens what it is about. On an approval the first tap asks and the second allows. */
  private async tapDashboard() {
    const asked = this.askedThread()
    if (!asked) {
      if (this.card === NEEDS) { this.choosing = true; this.pageCursor = 0 }
      else if (this.card === ALL) { if (this.pages.includes('pinned')) this.switchPage('pinned'); else await this.showNotice('Turn on the Threads page on your phone.', 3000); return }
      else { this.scope = this.card; this.highlight(TOP); this.unwatchAll() }
      return void this.renderList()
    }
    const { thread, key, request, decisions, machine } = asked
    if (request?.kind !== 'approval' || !decisions?.allow) return void this.open(thread, { answer: true })
    if (this.armed?.kind !== 'allow' || this.armed.key !== key) { this.armed = { kind: 'allow', key }; return void this.renderDashboard() }
    this.afterTap(() => this.refresh(), () => {
      this.armed = null
      // Answered on another device in the moment after your tap.
      if (this.cardInput().request(thread)?.requestId !== request.requestId) return this.showNotice('That was already answered.', 3000)
      return this.answerApproval(thread, request, machine, 'allow')
    })
    void this.renderDashboard()
  }

  /** Allow or deny from the menu: an explicit choice, so no second tap. */
  private async decideDashboard(which: 'allow' | 'deny') {
    const asked = this.askedThread()
    // The menu can outlive the approval it was opened on.
    if (!asked || asked.request?.kind !== 'approval' || asked.key !== this.offeredAsk) return this.showNotice('That was already answered.', 3000)
    this.armed = null
    await this.answerApproval(asked.thread, asked.request, asked.machine, which)
  }

  private async answerApproval(thread: PinnedThread, request: Extract<PendingRequest, { kind: 'approval' }>, machine: Machine | undefined, which: 'allow' | 'deny') {
    if (!machine) return
    const decision = approvalDecisions(request)[which]
    if (!decision) return
    this.answered = askKey(thread)
    try {
      await machine.respond(thread.id, request.requestId, { decision })
      await this.showNotice(`${which === 'allow' ? 'Allowed' : 'Denied'}: ${thread.title}`, 4000)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  // --- usage ----------------------------------------------------------------------------------

  private renderUsage() {
    this.closePageStream()
    const items = this.usageList()
    const chosen = this.chosenItem(items)
    const account = chosen ? this.accountFor(chosen.key) : null
    const status: Status = this.armed?.kind === 'reset' && account && this.armed.key === chosen?.key
      ? { text: this.confirming ? `Resetting ${account.name}…` : `tap again: spend 1 of ${account.credits} reset credits · swipe: cancel`, brightness: BRIGHT }
      : this.bottomLine({
        text: this.usageDriver ? `${account?.credits && account.reset ? 'tap: use a reset credit' : 'swipe: accounts'} · double tap: back`
          : chosen?.key.startsWith('fam:') && this.accountsOf(chosen.key).length > 1 ? 'tap: see each account' : 'swipe: more · tap, then hold: menu',
        brightness: DIM,
      })
    const menu: Array<[number, string]> = [...this.alertMenu(), ...this.pageMenu(), [MENU_REFRESH, 'Refresh']]
    const provider = this.usageDriver && this.accountsOf(familyKey(this.usageDriver))[0]?.provider
    return this.drawItems(`usage:${this.usageDriver ?? ''}`, provider ? `${provider} accounts` : 'Usage', items, chosen, status, menu)
  }

  /** The accounts behind a provider on the Usage page that report limits. */
  private accountsOf(key: string): LimitAccount[] {
    return usageAccounts(this.pageMachines()).filter(a => familyKey(a.driver) === key && a.windows.length)
  }

  private accountFor(key: string): LimitAccount | null {
    return usageAccounts(this.pageMachines()).find(a => accountKey(a.key) === key) ?? null
  }

  /** On the overview a tap opens a provider's accounts; on an account it asks, then spends a reset credit. */
  private async tapUsage() {
    const key = this.chosenItem(this.usageList())?.key
    if (!key) return
    if (key.startsWith('fam:')) {
      // One account has nothing more to show than its card does.
      if (this.accountsOf(key).length < 2 && !this.accountsOf(key)[0]?.credits) return
      this.usageDriver = key.slice(4)
      this.pageCursor = 0
      this.armed = null
      return void this.renderUsage()
    }
    const account = this.accountFor(key)
    if (!account) return
    const machine = this.fleet.machine(account.machineId)
    if (!account.credits || !account.reset) return this.showNotice('This account has no reset credits.', 3000)
    if (!machine?.canReset) return this.showNotice('Resetting needs providers:manage. Pair again with that scope.', 6000)
    if (this.armed?.kind !== 'reset' || this.armed.key !== key) { this.armed = { kind: 'reset', key }; return void this.renderUsage() }
    const { name, reset } = account
    this.afterTap(() => this.refresh(), async () => {
      this.armed = null
      await this.showNotice(`Resetting ${name}…`, 20_000)
      try {
        const result = await machine.resetLimit(reset)
        await this.showNotice(result.warning ?? RESET_TEXT[result.outcome], 5000)
      } catch (error) {
        await this.showNotice(error, 6000)
      }
    })
    void this.renderUsage()
  }

  // --- scheduled tasks ----------------------------------------------------------------------------

  /** The task on the card, or the one `key` names, and the machine that owns it. */
  private selectedTask(key = this.chosenItem(this.taskList())?.key) {
    const machines = this.pageMachines()
    if (!key) return null
    for (const m of machines) {
      const tasks = m.insights.scheduled
      const task = tasks && !isMissing(tasks) ? tasks.find(t => taskKey(m.id, t.id) === key) : undefined
      if (task) return { key, task, machine: this.fleet.machine(m.id) }
    }
    return null
  }

  private renderTasks() {
    this.closePageStream()
    const items = this.taskList()
    const item = this.chosenItem(items)
    const chosen = this.selectedTask()
    const status: Status = this.armed?.kind === 'task' && this.armed.key === chosen?.key
      ? { text: this.confirming ? `Starting ${chosen.task.title}…` : 'tap again: run it now · swipe: cancel', brightness: BRIGHT }
      : this.bottomLine({ text: !chosen ? 'tap, then hold: menu' : chosen.task.enabled ? 'tap: run now · menu: pause' : 'menu: resume', brightness: DIM })
    const menu: Array<[number, string]> = [
      ...this.alertMenu(),
      ...(chosen ? [[MENU_TASK_RUN, 'Run now'], [MENU_TASK_PAUSE, 'Pause or resume']] as Array<[number, string]> : []),
      ...this.pageMenu(),
      [MENU_REFRESH, 'Refresh'],
    ]
    return this.drawItems('tasks', 'Scheduled tasks', items, item, status, menu)
  }

  private async tapTasks() {
    const chosen = this.selectedTask()
    if (!chosen) return
    if (!chosen.task.enabled) return this.showNotice('Paused. Resume it from the menu.', 3000)
    if (this.armed?.kind !== 'task' || this.armed.key !== chosen.key) { this.armed = { kind: 'task', key: chosen.key }; return void this.renderTasks() }
    this.afterTap(() => this.refresh(), () => this.runTask(chosen))
    void this.renderTasks()
  }

  /** The menu's item switches something that was switched elsewhere while the menu was open: it is as you wanted. */
  private switchedAlready(on: boolean, now: string) {
    const before = this.menuItemOn
    this.menuItemOn = null
    if (before === null || before === on) return false
    void this.showNotice(`${now} already.`, 3000)
    return true
  }

  /** The task the menu was opened on, which may have left the list since. */
  private menuTask() {
    const chosen = this.selectedTask(this.menuItemKey ?? undefined)
    if (!chosen) void this.showNotice('That task is no longer there.', 3000)
    return chosen
  }

  private async runTask(chosen: ReturnType<GlassesController['selectedTask']>) {
    this.armed = null
    if (!chosen?.machine) return
    if (!chosen.machine.canOperateTasks) return this.showNotice('Running tasks needs operate access. Pair again with it.', 6000)
    try {
      await chosen.machine.runTask(chosen.task.id)
      await this.showNotice(`Started: ${chosen.task.title}`, 4000)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  private async toggleTask(chosen: ReturnType<GlassesController['selectedTask']>) {
    this.armed = null
    if (!chosen?.machine || this.switchedAlready(chosen.task.enabled, chosen.task.enabled ? 'Resumed' : 'Paused')) return
    if (!chosen.machine.canOperateTasks) return this.showNotice('Pausing tasks needs operate access. Pair again with it.', 6000)
    try {
      await chosen.machine.setTaskPaused(chosen.task.id, chosen.task.enabled)
      await this.showNotice(`${chosen.task.enabled ? 'Paused' : 'Resumed'}: ${chosen.task.title}`, 3000)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  // --- thread pages ----------------------------------------------------------------------------

  private closePageStream() {
    this.pageStream?.handle.close()
    this.pageStream = null
  }

  private renderThreadPage(page: ThreadPage['id']) {
    const meta = this.threadPage(page)
    const machine = meta && this.fleet.machine(meta.machineId)
    if (!meta || !machine) return this.drawPage('tpage', this.pageLabel(page), [{ text: 'The computer this page lives on is not connected here.', dim: true }], this.bottomLine({ text: 'tap, then hold: menu', brightness: DIM }), this.pageMenu())
    if (this.pageStream?.id !== page || this.pageStream.machine !== machine) {
      if (this.pageStream?.id !== page) { this.pageLive = emptyLive(); this.pageImage = null }
      this.closePageStream()
      this.pageProblem = null
      this.pageStream = { id: page, machine, handle: machine.openThread(meta.threadId, live => { this.pageLive = live; this.scheduleRender() }, problem => { this.pageProblem = problem; this.scheduleRender() }) }
    }
    const thread = machine.thread(meta.threadId)
    const reply = this.pageLive.messages.findLast(m => m.role === 'assistant' && m.text.trim())
    // A chart in the reply is drawn as a picture beside the text.
    const { text, svg } = reply ? extractSvg(reply.text) : { text: '', svg: null }
    const image = svg ? this.imageFor(svg) : null
    const textWidthPx = image ? FULL_W - BAR_W - 4 - image.w - EDGE - 8 : TEXT_W
    const body = reply ? plainText(text).split('\n').flatMap(line => (line.trim() ? wrapWidth(line, textWidthPx - 8) : [''])) : []
    const reading = reply ? this.followPage(page, body) : null
    const lines: PageLine[] = !this.pageLive.sequence && !reply ? loadingText(this.pageProblem).split('\n').map(text => ({ text, dim: true }))
      : body.length ? body.map((text, i) => (i === reading ? { text, lit: true } : { text })) : [{ text: 'Nothing here yet.', dim: true }, { text: 'Hold and say what this page should show.', dim: true }]
    const busy = thread ? isBusy(thread.status) : false
    const step = currentStep(this.pageLive)
    const since = reply ? age(reply.createdAt, Date.now()) : ''
    const updated = since && `updated ${since === 'now' ? 'just now' : `${since} ago`}`
    const status: Status = this.voiceState ? this.statusRow(busy)
      : !this.notice && speaker.busy ? this.readingRow()
      : this.bottomLine(busy ? { text: `${spinner(this.tick)} Updating${step ? ` · ${step.label}` : '…'}`, brightness: MID } : { text: 'hold: change this page', brightness: DIM, side: updated })
    const title = meta.title || thread?.title || 'Page'
    const slot: ImageSlot | undefined = image ? { key: image.key, x: FULL_W - BAR_W - 4 - image.w, y: BODY_Y, w: image.w, h: image.h, png: image.png } : undefined
    // The firmware takes 10 items: one for reading (auto-read is in the thread menu and on the phone), and one for a waiting thread, taking from the page switches.
    const read = this.readMenu().slice(0, 1)
    const waiting = this.waitingMenu()
    return this.drawPage(`tpage:${page}`, title, lines, status, [...read, ...this.voiceMenu(), ...this.alertMenu(), ...waiting, [MENU_PAGE_REFRESH, 'Update this page'], ...this.pageMenu().slice(0, Math.max(0, 6 - read.length - waiting.length)), ...this.newPageMenu()], slot)
  }

  /** The picture for a page's SVG: drawn once per distinct SVG, shown when ready. */
  private imageFor(svg: string): { key: string; png: Uint8Array; w: number; h: number } | null {
    const key = hashText(svg)
    if (this.pageImage?.key === key) return this.pageImage.png ? { key, ...this.pageImage.png } : null
    this.pageImage = { key, png: null }
    // A WebView that will not draw the SVG (or read the canvas back) just shows no picture.
    void renderSvgPng(svg).catch(() => null).then(rendered => {
      if (this.pageImage?.key !== key) return
      this.pageImage = { key, png: rendered }
      if (rendered) this.scheduleRender()
    })
    return null
  }

  /** Asks the thread behind the page to rewrite it now. */
  private async refreshThreadPage() {
    const meta = this.page && isThreadPage(this.page) ? this.threadPage(this.page) : undefined
    const machine = meta && this.fleet.machine(meta.machineId)
    const thread = meta && machine?.thread(meta.threadId)
    if (!machine || !thread) return
    try {
      await machine.sendText(thread, 'Update this page now with fresh data. Reply with the whole page.')
      await this.showNotice('Asked for an update.', 3000)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  private moveCursor(delta: number) {
    const rows = this.rows()
    const at = this.cursor(rows)
    // Down goes round, as the rows on screen show. Up stops at the top, so swiping up always ends there.
    let next = at + delta
    while (rows[next]?.heading) next += delta
    if (next >= rows.length) next = 0
    if (next < 0) return
    this.highlight(next === this.firstRow(rows) ? TOP : rows[next].key)
    void this.renderList()
  }

  private openCursor() {
    const row = this.meantRow(this.rows())
    if (!row) return
    if (row.key === NEW_KEY) return void this.newThread()
    const group = this.groupOnRow(row.key)
    if (group) return this.toggleGroup(group.group.id)
    const thread = this.threads.find(t => keyOf(t) === row.key)
    if (thread) void this.open(thread, { answer: true })
  }

  /** Holding talks to what is on the card: the thread, a group's coordinator, or a new thread. */
  private async talkCursor() {
    const row = this.meantRow(this.rows())
    if (!row) return
    if (row.key === NEW_KEY) return this.talkNewThread(this.scope)
    const group = this.groupOnRow(row.key)?.group
    if (group) {
      const lead = this.leadOf(group)
      if (!lead) return this.showNotice('Open the group first, then hold on a thread.', 3000)
      return this.open(lead, { talk: true })
    }
    const thread = this.threads.find(t => keyOf(t) === row.key)
    if (thread) await this.open(thread, { talk: true })
  }

  /** A new thread, started by speaking at once. On `machineId`, or the usual one. */
  private async talkNewThread(machineId: string | null) {
    if (machineId) await this.fleet.setDefaultMachine(machineId)
    if (!this.holding) return // let go meanwhile
    void this.openCompose()
    await this.startRecording()
  }

  /** The thread a hold on a group talks to: the one that runs it, if any does. */
  private leadOf(group: GroupOfThreads) { return coordinatorOf(group.threads, [...this.allPinned, ...this.allOthers]) }

  private groupOnRow(key: string): GroupEntry | undefined {
    return this.order.entries.find((e): e is GroupEntry => 'open' in e && groupKey(e.group.id) === key)
  }

  /** Opens or closes a group, which stays on the card: opened, its threads are the rows under it. */
  private toggleGroup(id: string) {
    this.highlight(groupKey(id))
    if (!this.openGroups.delete(id)) this.openGroups.add(id)
    void this.renderList()
  }

  /** The open group the highlight is on or in. */
  private groupAtCursor(): string | null {
    if (!this.onList) return null
    const rows = this.rows()
    const { key } = rows[this.cursor(rows)]
    const inside = (e: ListEntry) => 'open' in e && e.open && (groupKey(e.group.id) === key || e.group.threads.some(t => keyOf(t) === key))
    return (this.order.entries.find(inside) as GroupEntry | undefined)?.group.id ?? null
  }

  /** From one machine's list, the thread starts on that machine. */
  private async newThread() {
    if (this.scope) await this.fleet.setDefaultMachine(this.scope)
    await this.openCompose()
  }

  // --- opened from the phone ---------------------------------------------------------------

  /**
   * The user tapped a thread on the phone page. Show it on the glasses from wherever they are, unless
   * they are mid-recording or sending, or an answer is being written down, which a tap on the phone must not
   * throw away.
   */
  private async openFromPhone(machineId: string, threadId: string): Promise<boolean> {
    if (this.recordingWaits || this.sending || this.answering || (this.hold && this.screen === 'answer')) return false
    const thread = this.fleet.machine(machineId)?.thread(threadId)
    if (!thread) return false
    this.answer = null
    await this.open(thread)
    return true
  }

  // --- thread ------------------------------------------------------------------------------

  private closeThreadStream() {
    this.openThread?.close()
    this.openThread = null
    this.openSuggestion?.close()
    this.openSuggestion = null
    this.suggestion = null
    this.dropViewer()
    this.pictures?.close()
    this.pictures = null
    clearTimeout(this.renderTimer)
    this.renderTimer = undefined
  }

  /**
   * Opens a thread. With `answer`, straight on what it asks; with `talk`, recording what you say to it, as the
   * answer if it asked a question.
   */
  private async open(thread: PinnedThread, { answer = false, talk = false, byItself = false }: { answer?: boolean; talk?: boolean; byItself?: boolean } = {}) {
    if (this.staysForRecording()) return
    const machine = this.machineOf(thread)
    if (!machine) return
    // The list already knows what it asks, so there is nothing to wait for.
    const known = answer || talk ? machine.glance(thread.id)?.request ?? null : null
    const request = known && (answer || known.kind === 'question') ? known : null
    this.closeThreadStream()
    this.closePageStream()
    this.unwatchAll()
    this.answer = null
    this.current = thread
    this.screen = 'thread'
    this.openedAsking = thread.needsInput
    this.answeredHere = false
    this.autoAnswer = answer && !request
    this.live = emptyLive()
    this.loadProblem = null
    this.scroll = initialScroll()
    this.clearNotice()
    this.markSeen(thread)
    this.readThread(thread, machine)
    const shown = request ? this.openAnswer(request) : this.renderThread()
    if (request) this.guardTaps(shown, byItself ? TAP_GUARD_MS : OPENED_GUARD_MS)
    if (talk) return this.startRecording()
    await shown
  }

  /** Follows the open thread over `machine`. */
  private readThread(thread: PinnedThread, machine: Machine) {
    this.openOn = machine
    const pictures = new ThreadImages(thread.id, itemId => machine.toolImages(thread.id, itemId), () => this.onPictures(pictures))
    this.pictures = pictures
    this.openThread = machine.openThread(thread.id, live => {
      this.live = live
      pictures.update(live)
      this.viewer?.update(pictures.list)
      if (this.autoAnswer && this.screen === 'thread' && live.sequence) {
        this.autoAnswer = false
        if (live.requests[0] && !this.recorder.busy && !this.hold) {
          this.guardTaps(this.openAnswer(live.requests[0]), TAP_GUARD_MS)
          return
        }
      }
      if (this.dropAnswered()) return
      if (this.current) this.markSeen(this.machineOf(this.current)?.thread(this.current.id) ?? this.current)
      this.scheduleRender()
    }, problem => { this.loadProblem = problem; this.scheduleRender() })
    if (machine.canOperateTasks) {
      this.openSuggestion = machine.openSuggestion(thread.id, suggestion => {
        this.suggestion = suggestion
        this.scheduleRender()
      })
    }
  }

  /** Ignores taps until `shown` is on the glasses, then a moment more: one may have been meant for the screen before. */
  private guardTaps(shown: Promise<unknown> | undefined, ms: number) {
    this.ignoreTapsUntil = Infinity
    void Promise.resolve(shown).finally(() => { this.ignoreTapsUntil = Date.now() + ms })
  }

  /**
   * Back to where the thread was opened. The list keeps it on the card, unless you came to answer it and
   * have: then the next one that needs you is there.
   */
  private async closeThread() {
    const { current } = this
    if (current) {
      this.stopReadingFrom(`thread:${keyOf(current)}`)
      const asks = this.machineOf(current)?.thread(current.id)?.needsInput
      const next = this.openedAsking && (this.answeredHere || !asks) ? this.waitingThreads().find(t => keyOf(t) !== keyOf(current)) : undefined
      // While the answer is on its way the thread still stands at the top, asking.
      this.highlight(!next ? keyOf(current) : asks ? keyOf(next) : TOP)
    }
    this.closeThreadStream()
    this.clearNotice()
    this.current = null
    this.screen = 'list'
    await this.renderList()
  }

  // --- pictures ----------------------------------------------------------------------------

  /** A tool turned out to have made a picture. */
  private onPictures(pictures: ThreadImages) {
    if (this.pictures !== pictures) return
    this.viewer?.update(pictures.list)
    this.scheduleRender()
  }

  /** Opens the newest picture; `wait` gives a tap time to turn into tap-and-hold, which opens the menu. */
  private openPictures(wait: boolean) {
    const machine = this.current && this.machineOf(this.current)
    if (!machine || !this.pictures?.list.length || this.staysForRecording()) return
    if (this.viewerTimer !== undefined) wait = false // a second tap: open it now
    else {
      this.dropViewer()
      this.viewer = new ImageViewer(this.pictures.list, image => machine.image(image), () => { if (this.screen === 'image') void this.renderImage() },
        this.fleet.state.settings.invertBright ? 'auto' : false)
      this.viewer.start() // loads during the wait
    }
    clearTimeout(this.viewerTimer)
    const show = () => { this.viewerTimer = undefined; this.screen = 'image'; void this.renderImage() }
    if (!wait) return show()
    this.viewerTimer = setTimeout(show, PICTURES_DELAY_MS)
    void this.renderThread()
  }

  private dropViewer() {
    clearTimeout(this.viewerTimer)
    this.viewerTimer = undefined
    this.viewer?.close()
    this.viewer = null
    this.refusedImages.clear()
    onShow.set(null)
  }

  /** Something other than a tap followed the tap: it was not meant for the pictures. */
  private stopOpening() {
    if (this.viewerTimer === undefined) return
    this.dropViewer()
    this.scheduleRender()
  }

  private closePictures() {
    this.dropViewer()
    this.screen = 'thread'
    return this.renderThread()
  }

  private renderImage() {
    const { viewer } = this
    if (!viewer) return
    onShow.set(viewer.shownPicture)
    const { left, right } = viewer.caption
    // Told over the picture's name: what the agent asks is answered in the thread.
    const text = this.notice || this.activeAlert()?.text || (this.live.requests[0] ? '★ needs you · double tap: back' : '')
    const half = FULL_W / 2
    const caption: Box[] = [
      { slot: 'status', x: EDGE, y: VIEW_H + 1, w: half - EDGE, h: rowsH(1), text: fitWidth(text || left, half - EDGE), brightness: text ? BRIGHT : MID },
      { slot: 'side', x: half, y: VIEW_H + 1, w: half, h: rowsH(1), text: alignRight(fitWidth(right, half), half - EDGE), brightness: DIM },
    ]
    const problem = viewer.problem ?? (viewer.image ? null : 'These pictures are gone from the thread.')
    const menu: Array<[number, string]> = [...this.alertMenu(), ...this.waitingMenu(), ...(problem ? [] : [[MENU_SWAP, 'Swap light and dark'] as [number, string]]), [MENU_RECORD, 'Record hands-free']]
    if (problem) {
      return this.draw('image:problem', [
        { slot: 'body', x: EDGE, y: rowY(3), w: INNER_W, h: rowsH(4), text: wrapWidth(problem, INNER_W).join('\n'), brightness: MID },
        ...caption,
      ], menu)
    }
    const tiles = viewer.tiles.length ? viewer.tiles : TILES.map(tile => ({ ...tile, key: BLANK, png: new Uint8Array() }))
    return this.draw('image', caption, menu, tiles)
  }

  /** The bottom line: what you are saying goes before notices, then news, then what the thread is doing, then what to do here. */
  private statusRow(busy: boolean): Status {
    const lit = (text: string, side?: string): Status => ({ text, brightness: BRIGHT, ...(side ? { side } : {}) })
    // Said over the recording's own line, which would otherwise hide it.
    if (this.notice === STAY_TEXT && this.recordingWaits) return lit(STAY_TEXT)
    if (this.notice === BUSY_TEXT && (this.sending || this.answering || this.hold)) return lit(BUSY_TEXT)
    if (this.confirming && this.recorder.busy) return lit(this.reviews && !this.recorder.paused ? 'Stopping…' : 'Sending…', clock(this.recorder.elapsedMs))
    if (this.recorder.paused) {
      if (this.leftover) return lit('Answered elsewhere · tap: send anyway · double tap: discard')
      const at = clock(this.recorder.elapsedMs)
      if (this.canHear && this.hearNote) return lit(this.hearNote, at)
      const more = this.recorder.full ? '' : ' · hold: add more'
      if (this.canHear) return lit(`tap: send · swipe: hear it${this.finished ? ' · double tap: discard' : more}`, at)
      return this.finished ? lit(`tap: send · double tap: discard${more}`, at) : lit(`Paused · tap: send · swipe: discard${more}`, at)
    }
    if (this.recorder.recording) {
      const next = this.reviews ? (this.latched ? 'tap: stop and check' : 'let go to check it') : this.latched ? 'tap: send · double tap: pause' : 'let go to send'
      return lit(`● REC  ${this.levels.slice(this.latched ? 2 : 0).join('')}   ${next}`, clock(this.recorder.elapsedMs))
    }
    if (this.recorder.busy) return lit('● Opening the microphone…')
    if (this.hold && this.failure) return lit(Date.now() < this.failure.until ? this.failure.text : 'Not sent · swipe: try again · hold: discard')
    if (this.hold?.waiting) return lit('Not sent yet · swipe: send · hold: cancel')
    if (this.hold && this.awaitingWords) return lit(`${spinner(this.tick)} Writing down your words… · tap, then hold: cancel`)
    if (this.hold) return lit(`Sending in ${this.hold.left} · swipe: now · tap, then hold: cancel`)
    if (this.goingOut) return lit(`${spinner(this.tick)} Sending…`)
    if (this.notice) return lit(this.notice)
    const alert = this.activeAlert()
    if (alert) return lit(alert.text)
    if (this.viewerTimer !== undefined) return lit('Opening the picture…')
    if (speaker.busy) return this.readingRow()
    const back = this.scroll.following ? '' : `▼ ${this.scroll.unseen ? `${this.scroll.unseen} new · ` : ''}tap: latest`
    const request = this.live.requests[0]
    if (request && !back) {
      const what = request.kind === 'question'
        ? `${request.questions.length > 1 ? `${request.questions.length} questions` : 'A question'} for you`
        : request.what.replace(/\?$/, '')
      return lit(`★ ${what} · tap: answer`)
    }
    const thread = this.current
    if (thread?.needsInput && !this.answeredHere && this.live.sequence && !request) return lit('★ Needs you: answer this one in T3', back)
    if (busy && thread) return lit(`${spinner(this.tick)} ${[working(thread.runStartedAt, Date.now()), currentStep(this.live)?.label].filter(Boolean).join(' · ')}`, back)
    if (back) return { text: 'swipe: scroll · hold: talk', brightness: MID, side: back }
    const next = this.nextMessage()
    if (next) return { text: nextRow(next), brightness: MID }
    const count = this.pictures?.list.length ?? 0
    const side = thread ? standing(thread, Date.now()) : ''
    if (count) return { text: `tap: see ${count === 1 ? 'the picture' : `${count} pictures`} · hold: talk`, brightness: DIM, side }
    return { text: 'hold: talk · tap, then hold: menu', brightness: DIM, side }
  }

  /** Chat lines, naming the sending thread for agent-to-agent messages. */
  private chat(spans?: Spans, others?: Set<number>) {
    const machine = this.current && this.machineOf(this.current)
    // Scrolled up, the first message stays the first: dropping it would move the lines you are reading.
    const said = this.live.messages.filter(m => m.role === 'user' || m.role === 'assistant')
    const from = this.scroll.following ? -1 : said.findIndex(m => m.id === this.chatFrom)
    const limit = from < 0 ? MAX_MESSAGES : Math.max(MAX_MESSAGES, said.length - from)
    this.chatFrom = said.at(-Math.min(limit, said.length))?.id ?? null
    return chatLines(this.live.messages, undefined, limit, id => machine?.shell.threads.get(id)?.title, this.fleet.state.settings.density !== 'compact', fitNote(this.fleet.state.settings), spans, others)
  }

  private renderThread() {
    if (!this.current) return
    const thread = this.current
    const busy = isBusy(thread.status)
    const canOperate = !!this.machineOf(thread)?.canOperateTasks
    const rows = THREAD_BODY_ROWS
    const spans: Spans = new Map()
    const others = new Set<number>()
    const lines = this.chat(spans, others)
    this.scroll = contentChanged(this.scroll, lines.length, rows)
    const reading = this.followThread(lines, spans, rows)
    const view = visible(lines, this.scroll, rows).lines
    const first = Math.max(0, lines.length - this.scroll.fromBottom - view.length)
    // The line being read is lit, and so is what you are saying: it takes the bottom of the chat, wherever you
    // have scrolled to. The rest steps down so it stands out.
    const spoken = this.spokenRows()
    const chat = view.map((text, i) => ({ text, look: first + i === reading ? 'lit' : others.has(first + i) ? 'quiet' : 'body' }))
    const over = Math.max(0, chat.length + spoken.length + 1 - rows)
    const shown = !spoken.length ? chat : [...chat.slice(over), { text: '', look: 'body' }, ...spoken.map(text => ({ text, look: 'lit' }))]
    const lit = shown.some(l => l.look === 'lit')
    const layer = (keep: (look: string) => boolean) => shown.map(l => (keep(l.look) ? l.text : '')).join('\n')
    const loading = !this.live.sequence && !this.live.messages.length
    const empty = shown.length ? '' : loading ? loadingText(this.loadProblem) : 'No messages yet.'
    // The same count as over the list: this thread, if it waits on you, and the others that do.
    const waiting = asks([...this.allPinned, ...this.allOthers]).length
    const several = this.fleet.state.machines.length > 1
    const head = this.heading({
      left: [{ text: thread.title, look: 'title' }, ...(several ? [{ text: thread.machineLabel, look: 'note' as const }] : [])],
      right: [...(waiting ? [{ text: needYou(waiting), look: 'lamp' as const }] : []), { text: this.time, look: 'quiet' }],
    })
    const bar = chatBar(lines.length, rows, this.scroll.fromBottom)
    const place = { x: EDGE, y: BODY_Y, w: TEXT_W, h: rowsH(rows) }
    return this.draw(`thread:${keyOf(thread)}:${lit ? 'lit' : ''}:${head.key}`, [
      ...head.boxes,
      { slot: 'body', ...place, text: empty || layer(look => (lit ? look !== 'lit' : look === 'body')), brightness: lit ? DIM : MID },
      lit ? { slot: 'selected', ...place, text: layer(look => look === 'lit'), brightness: BRIGHT }
        // Your own words are a step dimmer than the reply, which is what you came to read.
        : { slot: 'quiet', ...place, text: layer(look => look === 'quiet'), brightness: DIM },
      ...this.barBoxes(bar, BODY_Y, rowsH(rows)),
      statusBox(this.statusRow(busy)),
    ], fitMenu(
      [
        ...this.voiceMenu(), ...this.alertMenu(), ...this.undoMenu(), ...(canOperate && busy ? [stopItem()] : []), ...this.waitingMenu(),
        ...(this.pictures?.list.length ? [[MENU_PICTURES, 'View pictures'] as [number, string]] : []), ...this.readMenu(),
      ],
      this.quickMenu(),
      ...this.awayMenu(thread, canOperate),
    ), head.images)
  }

  // --- answering ---------------------------------------------------------------------------

  private openAnswer(request: PendingRequest) {
    this.answer = { request, q: 0, cursor: 0, reading: null, chosen: {}, voiced: {} }
    this.screen = 'answer'
    this.clearNotice()
    return this.renderAnswer()
  }

  /** Leaves a question that was answered on another device. What you were saying to it stays, and goes out only if you still want it to. */
  private dropAnswered(): boolean {
    const id = this.answer?.request.requestId
    if (this.screen !== 'answer' || !id || !this.live.sequence || this.answering === this.answer || this.live.requests.some(r => r.requestId === id)) return false
    // What you said to it is ending, being written down or counting down: that says what became of it.
    if (this.releasing) { void this.closeAnswer(); return true }
    if (this.hold && !this.queued) { this.hold.cancel(); void this.closeAnswer(); return true }
    if (!this.recorder.busy) { void this.closeAnswer('Answered somewhere else.'); return true }
    void this.closeAnswer()
    this.latched = false
    this.finished = true
    this.leftover = true
    void this.pauseRecording().then(() => { if (!this.recorder.busy) void this.showNotice('Answered somewhere else.') })
    return true
  }

  private closeAnswer(notice?: string) {
    this.answer = null
    this.screen = 'thread'
    if (notice) void this.showNotice(notice)
    return this.renderThread()
  }

  private answerView(): AnswerView | null {
    const a = this.answer
    if (!a) return null
    if (a.request.kind === 'approval') return approvalView(a.request.what, a.request.detail, a.request.options)
    const q = a.request.questions[a.q]
    return questionView(q, a.q, a.request.questions.length, a.chosen[q.id] ?? [], Boolean(a.voiced[q.id]))
  }

  /** The answers, and one more that shows all of a question too long to stand above them. */
  private answerRows(view: AnswerView): AnswerView['rows'] {
    return answerShape(view).cut ? [...view.rows, { key: MORE_KEY, label: 'Read all of it', mark: null }] : view.rows
  }

  private answerHint(rows: AnswerView['rows'], cursor: number): Status {
    const a = this.answer!
    const side = rows.length > 1 ? `${cursor + 1} of ${rows.length}` : ''
    const say = (text: string): Status => this.bottomLine({ text, brightness: DIM, ...(side ? { side } : {}) })
    if (rows[cursor]?.key === MORE_KEY) return say('tap: read')
    if (rows[cursor]?.key === SAY_KEY) return say(`hold: say it · ${rows.length > 1 ? 'swipe: read all' : a.q ? 'double tap: back' : 'double tap: thread'}`)
    // Not all of it fits above the answers: the way to the rest is one swipe up from the first.
    const back = !cursor && rows.at(-1)?.key === MORE_KEY ? 'swipe up: read all' : a.q ? 'double tap: back' : 'double tap: thread'
    if (a.request.kind === 'approval') return say(`tap: choose · hold: talk · ${back}`)
    if (!a.request.questions[a.q].multiSelect) return say(`tap: choose · hold: say it · ${back}`)
    return say(`tap: ${rows[cursor]?.key === DONE_KEY ? (a.q < a.request.questions.length - 1 ? 'next question' : 'send') : 'tick'} · hold: say it · ${back}`)
  }

  /**
   * The menu over a question: what the list offers for its thread, so it is the same menu whether it opens just
   * before or just after the tap on the list has brought the question up.
   */
  private answerMenu(): Array<[number, string]> {
    if (this.recorder.paused) return this.voiceMenu()
    const operate = this.current && this.machineOf(this.current)?.canOperateTasks
    // Not another menu when you start to speak: it would mean drawing the page again.
    return listMenu(this.alertMenu(), this.undoMenu(), [...(operate ? listActionItems() : []), ...(operate ? [[MENU_PIN, 'Pin or unpin'] as [number, string]] : []), [MENU_NEW_THREAD, 'New thread']], this.pageMenu(true), [[MENU_RECORD, 'Record hands-free']])
  }

  private renderAnswer() {
    const view = this.answerView()
    const a = this.answer
    if (!view || !a) return
    const menu = this.answerMenu()
    const several = this.fleet.state.machines.length > 1
    const thread = this.current
    const head = this.heading({
      left: [{ text: thread?.title ?? '', look: 'title' }, ...(several && thread ? [{ text: thread.machineLabel, look: 'note' as const }] : [])],
      right: [{ text: view.side, look: 'quiet' }, { text: this.time, look: 'quiet' }],
    })
    if (a.reading !== null) {
      a.reading = Math.max(0, Math.min(a.reading, view.full.length - BODY_ROWS))
      const bar = scrollbar(view.full.length, a.reading, BODY_ROWS)
      return this.draw(`answer:all:${a.request.requestId}:${a.q}:${head.key}`, [
        ...head.boxes,
        { slot: 'body', x: EDGE, y: BODY_Y, w: INNER_W, h: rowsH(BODY_ROWS), text: view.full.slice(a.reading, a.reading + BODY_ROWS).join('\n'), brightness: MID },
        ...this.barBoxes(bar, BODY_Y, rowsH(BODY_ROWS)),
        statusBox(this.bottomLine({ text: 'swipe: scroll · tap: answer', brightness: DIM })),
      ], menu, head.images)
    }
    const rows = this.answerRows(view)
    a.cursor = Math.max(0, Math.min(rows.length - 1, a.cursor))
    const { prompt, cardRows, title, detail } = answerShape(view)
    const row = rows[a.cursor]
    const { key, boxes } = stackBoxes({
      prompt, cardRows, plain: !rows.some(r => r.mark === '□' || r.mark === '■'),
      card: { mark: row.mark, title: title(row), detail: detail(row) },
      rows: around(rows, a.cursor).map(r => ({ mark: r.mark, title: r.label })),
      // What you are saying takes the place of the other answers.
      spoken: this.spokenRows(rowsUnder(cardRows, prompt.length)),
      status: this.answerHint(rows, a.cursor),
    })
    return this.draw(`answer:${a.request.requestId}:${a.q}:${key}:${head.key}`, [...head.boxes, ...boxes], menu, head.images)
  }

  /** Back from a question: from all of its words to the answers, from a later one to the one before, else to the thread. */
  private leaveAnswer() {
    const a = this.answer
    // Answered, and only on its way: a double tap goes back to the list, as it does once it has arrived.
    if (a && this.answering === a) { this.answer = null; return this.closeThread() }
    if (a?.reading != null) { a.reading = null; return this.renderAnswer() }
    if (!a || !a.q || a.request.kind !== 'question') return this.closeAnswer()
    a.q--
    const before = a.chosen[a.request.questions[a.q].id]?.[0]
    a.cursor = Math.max(0, this.answerView()!.rows.findIndex(r => r.key === before))
    return this.renderAnswer()
  }

  /** Records the chosen row: approvals answer; questions advance, then submit. All of it is taken back if a hold follows the tap. */
  private async chooseAnswer() {
    const a = this.answer
    const view = this.answerView()
    if (!a || !view) return
    const before = { q: a.q, cursor: a.cursor, reading: a.reading, chosen: { ...a.chosen }, voiced: { ...a.voiced } }
    const undo = () => {
      if (this.answering === a) this.answering = null
      if (this.answer !== a) return
      Object.assign(a, before)
      if (!this.dropAnswered()) return this.renderAnswer()
    }
    this.afterTap(undo)
    const thread = this.current
    const send = async (response: Response) => {
      this.answering = a
      this.afterTap(undo, () => {
        if (this.answering === a) this.answering = null
        // Answered on another device in the moment after your tap.
        if (this.answer === a && this.dropAnswered()) return
        return this.submitAnswer(response, a, thread)
      })
      await this.renderAnswer()
    }
    if (a.reading !== null) { a.reading = null; return this.renderAnswer() }
    const row = this.answerRows(view)[a.cursor]
    if (!row) return
    if (row.key === MORE_KEY) { a.reading = 0; return this.renderAnswer() }
    if (row.key === SAY_KEY) return this.showNotice('Hold, and say your answer.', 2500)
    if (a.request.kind === 'approval') return send({ decision: row.key })
    const q = a.request.questions[a.q]
    if (q.multiSelect) {
      if (row.key === DONE_KEY) {
        if (!(a.chosen[q.id]?.length) && !a.voiced[q.id]) return this.showNotice('Pick at least one, or hold to say it.', 2500)
        return this.nextQuestion(send)
      }
      const current = a.chosen[q.id] ?? []
      a.chosen[q.id] = current.includes(row.key) ? current.filter(k => k !== row.key) : [...current, row.key]
      delete a.voiced[q.id]
      return this.renderAnswer()
    }
    a.chosen[q.id] = [row.key]
    delete a.voiced[q.id]
    return this.nextQuestion(send)
  }

  private async nextQuestion(send = (response: Response) => this.submitAnswer(response)) {
    const a = this.answer
    if (!a || a.request.kind !== 'question') return
    if (a.q < a.request.questions.length - 1) {
      a.q++
      a.cursor = 0
      a.reading = null
      // A tap that bounced must not answer this one too.
      const shown = this.renderAnswer()
      this.guardTaps(shown, OPENED_GUARD_MS)
      return shown
    }
    const answers: Record<string, string | string[]> = {}
    for (const q of a.request.questions) {
      const voiced = a.voiced[q.id]
      answers[q.id] = typeof voiced === 'string' ? voiced : voiced ? VOICE_ANSWER : q.multiSelect ? (a.chosen[q.id] ?? []) : (a.chosen[q.id]?.[0] ?? '')
    }
    const wavs = Object.entries(a.voiced).filter((e): e is [string, Uint8Array] => typeof e[1] !== 'string')
    return send({ answers, ...(wavs.length ? { voiceByQuestionId: Object.fromEntries(wavs) } : {}) })
  }

  /** Sends the answer to the thread it was given in, also when you have gone on since. */
  private async submitAnswer(response: Response, a = this.answer, thread = this.current) {
    const machine = thread && this.machineOf(thread)
    const arrived = () => { if (this.answering === a) this.answering = null }
    if (!a || !thread) return arrived()
    if (!machine) { arrived(); return this.showNotice(GONE_TEXT, 4000) }
    this.answering = a
    // So the list has the next thread that needs you on the card, even if you go back before the answer has arrived.
    if (this.current === thread) this.answeredHere = true
    await this.refresh()
    try {
      await machine.respond(thread.id, a.request.requestId, response)
      arrived()
      if (this.current === thread) {
        this.live = { ...this.live, requests: this.live.requests.filter(r => r.requestId !== a.request.requestId) }
        this.scroll = jumpToBottom(this.scroll)
      }
      // You may be elsewhere by now.
      if (this.answer === a) await this.closeAnswer('Answer sent.')
      else await this.showNotice(`Answer sent: ${thread.title}`, 3000)
    } catch (error) {
      arrived()
      if (this.current === thread) this.answeredHere = false
      await this.showNotice(this.answer === a ? error : `${thread.title}: ${error instanceof Error ? error.message : error}`, 8000)
    }
  }

  // --- compose -----------------------------------------------------------------------------

  private async openCompose(kind: 'thread' | 'page' = 'thread') {
    if (this.staysForRecording()) return
    this.composeKind = kind
    this.composeSession++
    // The menu can open over a thread that the tap before it opened.
    if (this.current) this.stopReadingFrom(`thread:${keyOf(this.current)}`)
    this.answer = null
    this.current = null
    this.closeThreadStream()
    this.closePageStream()
    this.screen = 'compose'
    this.clearNotice()
    this.composeModel = ''
    this.composeField = this.composeFields()[0]
    await this.renderCompose()
    const machine = this.fleet.defaultMachine
    if (machine && !newThreadFor(this.fleet.state.settings, machine.id).model) {
      const config = await machine.config().catch(() => null)
      // Another machine was chosen meanwhile: its own default comes from cycleComposeMachine.
      if (this.fleet.defaultMachine !== machine) return
      this.composeModel = config?.defaultModel?.model ?? ''
      if (this.screen === 'compose') await this.renderCompose()
    }
  }

  /** Switch the machine a new thread starts on, in the same order as the phone's Machines list. */
  private async cycleComposeMachine(step: number) {
    const machines = this.fleet.state.machines
    if (machines.length < 2) return
    const at = Math.max(0, machines.findIndex(m => m.id === this.fleet.defaultMachine?.id))
    await this.fleet.setDefaultMachine(machines[(at + step + machines.length) % machines.length].id)
    this.composeModel = ''
    await this.renderCompose()
    const machine = this.fleet.defaultMachine
    if (machine && !newThreadFor(this.fleet.state.settings, machine.id).model) {
      const config = await machine.config().catch(() => null)
      if (this.fleet.defaultMachine !== machine) return
      this.composeModel = config?.defaultModel?.model ?? ''
      if (this.screen === 'compose') await this.renderCompose()
    }
  }

  /** Step through "No project" and the machine's projects, and save the choice like the phone's Project picker. */
  private async cycleComposeProject(step: number) {
    const ids = [SCRATCH, ...(this.fleet.defaultMachine?.projects() ?? []).map(p => p.id)]
    if (ids.length < 2) return
    const machine = this.fleet.defaultMachine
    if (!machine) return
    const at = Math.max(0, ids.indexOf(this.composeProjectId(machine)))
    await this.fleet.updateNewThread(machine.id, { projectId: ids[(at + step + ids.length) % ids.length] })
    if (this.screen === 'compose') await this.renderCompose()
  }

  /** What a tap steps through on the compose screen: machine only with several, model only with starred ones. */
  private composeFields(): ComposeField[] {
    const machine = this.fleet.defaultMachine
    return [
      ...(this.fleet.state.machines.length > 1 ? ['machine' as const] : []),
      'project' as const,
      ...(machine && this.fleet.state.settings.favoriteModels[machine.id]?.length ? ['model' as const] : []),
    ]
  }

  /** Step through the server default and the machine's starred models, and save the choice like the phone's Model picker. */
  private async cycleComposeModel(step: number) {
    const machine = this.fleet.defaultMachine
    if (!machine) return
    // Skip stars for models the server no longer offers; with its models unknown, offer them all.
    const config = await machine.config().catch(() => null)
    const offered = (this.fleet.state.settings.favoriteModels[machine.id] ?? [])
      .filter(f => !config || config.models.some(m => sameModel(f, { instanceId: m.instanceId, model: m.slug })))
    const choices = [{ instanceId: '', model: '' }, ...offered]
    if (choices.length < 2 || this.fleet.defaultMachine !== machine) return
    const current = newThreadFor(this.fleet.state.settings, machine.id)
    const at = Math.max(0, choices.findIndex(c => sameModel(c, current)))
    const next = choices[(at + step + choices.length) % choices.length]
    await this.fleet.updateNewThread(machine.id, { instanceId: next.instanceId, model: next.model })
    if (!next.model && !this.composeModel) this.composeModel = config?.defaultModel?.model ?? ''
    if (this.screen === 'compose') await this.renderCompose()
  }

  /** The chosen project lives on one machine. On a machine that doesn't have it, start the thread with no project. */
  private composeProjectId(machine: Machine | undefined) {
    const id = newThreadFor(this.fleet.state.settings, machine?.id).projectId
    return machine ? projectOn(id, machine.projects()) : id
  }

  /** Where a new thread starts: on `machineId` or the usual machine, or as fixed when `queued` was recorded. */
  private composePlace(queued?: Extract<VoiceTarget, { kind: 'new' }>, machineId = this.scope) {
    const machine = queued ? (queued.machineId ? this.fleet.machine(queued.machineId) : undefined) : (machineId && this.fleet.machine(machineId)) || this.fleet.defaultMachine
    const settings = queued?.settings ?? newThreadFor(this.fleet.state.settings, machine?.id)
    const projectId = queued?.settings.projectId ?? this.composeProjectId(machine)
    const favorite = settings.model ? this.fleet.state.settings.favoriteModels[machine?.id ?? '']?.find(f => sameModel(f, settings)) : undefined
    return {
      machine,
      project: projectId === SCRATCH ? 'No project' : machine?.projects().find(p => p.id === projectId)?.title ?? 'Project',
      model: favorite?.name || settings.model,
    }
  }

  private renderCompose() {
    // While a message recorded here waits or sends, show where it will go, not what the phone has changed to.
    const queued = this.queued?.kind === 'new' && this.queued.session === this.composeSession ? this.queued : undefined
    const { machine, project, model } = this.composePlace(queued, null)
    const values: Record<ComposeField, { title: string; side: string }> = {
      machine: { title: machine?.record.label ?? 'No machine', side: 'Machine' },
      project: { title: project, side: 'Project' },
      model: { title: model || this.composeModel || 'Default model', side: 'Model' },
    }
    const fields = this.composeFields()
    // Model drops out when its stars are all taken away.
    const on = fields.includes(this.composeField) ? this.composeField : 'project'
    const page = this.composeKind === 'page'
    const prompt = page ? ['Hold and say what the page should show,', 'and how often it should update.'] : ['Hold and say what you want. Let go to start.']
    const { key, boxes } = stackBoxes({
      prompt, plain: true, card: { ...values[on], detail: [] }, cardRows: 1,
      rows: [...around(fields, fields.indexOf(on)), ...(fields.includes('model') ? [] : ['model' as const])].map(f => values[f]),
      spoken: this.spokenRows(rowsUnder(1, prompt.length)),
      status: this.bottomLine({ text: fields.length > 1 ? `swipe: change ${on} · tap: next · hold: talk` : `swipe: change ${on} · hold: talk`, brightness: DIM }),
    })
    const head = this.heading({ left: [{ text: page ? 'New page' : 'New thread', look: 'title' }], right: [{ text: this.time, look: 'quiet' }] })
    // The pages too: a tap and then a hold on New thread in the list may open this menu instead of the list's.
    return this.draw(`compose:${key}:${head.key}`, [...head.boxes, ...boxes], [...this.voiceMenu(), ...this.pageMenu(true)], head.images)
  }

  // --- notices -----------------------------------------------------------------------------

  private clearNotice() {
    clearTimeout(this.noticeTimer)
    this.notice = ''
  }

  private async showNotice(message: unknown, ms = NOTICE_MS) {
    this.notice = message instanceof Error ? message.message : String(message)
    clearTimeout(this.noticeTimer)
    this.noticeTimer = setTimeout(() => { this.notice = ''; void this.refresh() }, ms)
    await this.refresh()
  }

  // --- alerts ------------------------------------------------------------------------------

  /** The alert on the bottom line, while it is fresh. */
  private activeAlert() {
    if (this.alert && Date.now() >= this.alert.until) this.alert = null
    return this.alert
  }

  private showAlert(alert: Alert | null) {
    if (!alert) return
    this.alert = { ...alert, until: Date.now() + ALERT_MS }
    clearTimeout(this.alertTimer)
    this.alertTimer = setTimeout(() => { this.alert = null; void this.refresh() }, ALERT_MS + 50)
    void this.refresh()
  }

  /** Is this thread the one the user is looking at? Then it needs no announcement. */
  private isWatching(a: Alert): boolean {
    const target = a.action
    if (!target || target === 'usage') return false
    if (this.screen === 'thread' && this.current) return this.current.machineId === target.thread.machineId && this.current.id === target.thread.threadId
    const page = this.page && this.screen === 'list' && isThreadPage(this.page) ? this.threadPage(this.page) : undefined
    return Boolean(page && page.machineId === target.thread.machineId && page.threadId === target.thread.threadId)
  }

  /** Looks for what changed since last time (a thread needs you, finished, failed) and for limits running out. */
  private checkAlerts(state: FleetState) {
    const { alerts } = state.settings
    // Threads behind pages are not pinned or listed, so look them up by id.
    const pageThreads = state.settings.threadPages.flatMap(p => { const t = this.fleet.machine(p.machineId)?.thread(p.threadId); return t ? [t] : [] })
    const pageKeys = new Set(pageThreads.map(keyOf))
    const next = snapshotOf([...state.threads, ...state.others, ...pageThreads], pageKeys)
    const changes = threadAlerts(this.lastSnap, next, alerts).filter(a => !this.isWatching(a))
    for (const done of finishedThreads(this.lastSnap, next)) this.autoRead(done, state)
    this.lastSnap = next

    const warnings = limitWarnings(usageAccounts(this.pageMachines()), alerts.limitPercent, Date.now())
    const { fresh, active } = freshWarnings(warnings, this.limitActive)
    this.limitActive = active
    const limit: Alert[] = this.page === 'usage' ? [] : fresh.map(w => ({ key: w.key, text: `${MARK.ask} ${w.text}`, action: 'usage' as const }))
    this.showAlert(summarize([...limit, ...changes]))
  }

  /** Opens what an alert in the menu was about, even if it has gone from the bottom line since: a thread, or Usage. */
  private followAlert(about: { machineId: string; threadId: string } | 'usage') {
    if (this.staysForRecording()) return
    this.alert = null
    clearTimeout(this.alertTimer)
    if (about === 'usage') {
      if (this.pages.includes('usage')) this.switchPage('usage')
      else void this.showNotice('Turn on the Usage page on your phone.', 3000)
      return
    }
    const thread = this.fleet.machine(about.machineId)?.thread(about.threadId)
    if (thread) void this.open(thread, { answer: true })
    else void this.showNotice('That thread is no longer there.', 3000)
  }

  /** While an alert shows, the menu offers to open what it is about. */
  private alertMenu(): Array<[number, string]> {
    if (this.recordingWaits) return []
    const alert = this.activeAlert()
    if (!alert?.action) return []
    if (alert.action === 'usage') return [[MENU_OPEN_ALERT, 'Open Usage']]
    const { machineId, threadId } = alert.action.thread
    // The thread is on the card already: a tap opens it, and another menu would mean drawing the page again. So would
    // offering it once you swipe on.
    alert.shown ??= this.screen === 'list' && !this.onCards && this.onCard.key === `${machineId}:${threadId}`
    if (alert.shown) return []
    let slot = this.offeredAlerts.findIndex(t => t.machineId === machineId && t.threadId === threadId)
    if (slot < 0) {
      slot = this.alertCount++ % ALERT_IDS
      this.offeredAlerts[slot] = { machineId, threadId }
    }
    return [[MENU_ALERT_THREAD + slot, `Open: ${alert.text.replace(/^\S+\s/, '')}`]]
  }

  /** Threads waiting on you on any machine, pinned first, apart from the one open now. */
  private waitingThreads(): PinnedThread[] {
    const open = this.screen === 'thread' && this.current ? keyOf(this.current) : ''
    return [...this.allPinned, ...this.allOthers].filter(t => markFor(t.status, t.needsInput, false) === 'ask' && keyOf(t) !== open)
  }

  /** In a thread or on your own page: a way to the next thread that waits on you. An alert offers its own. */
  private waitingMenu(): Array<[number, string]> {
    if (this.recordingWaits) return []
    const next = this.activeAlert()?.action ? undefined : this.waitingThreads()[0]
    if (!next) return []
    let slot = this.offeredWaiting.indexOf(keyOf(next))
    if (slot < 0) {
      slot = this.offerCount++ % WAITING_IDS
      this.offeredWaiting[slot] = keyOf(next)
    }
    return [[MENU_OPEN_WAITING + slot, `Open: ${next.title}`]]
  }

  /**
   * With "Open on what needs me" on: when the app opens, or comes back after a while, go to a thread
   * that waits on you and open its question. Once per opening, and not after you have touched anything.
   */
  private jumpToAsk(state: FleetState): boolean {
    if (state.phase !== 'ready' || Date.now() > this.jumpUntil) return false
    if (!state.threads.length && !state.others.length) return false // not loaded yet
    if (!state.settings.alerts.openOnAsk || (this.screen !== 'list' && this.screen !== 'status') || this.recordingWaits || this.hold) { this.jumpUntil = 0; return false }
    this.jumpUntil = Math.min(this.jumpUntil, Date.now() + JUMP_WINDOW_MS)
    const next = this.waitingThreads()[0]
    if (!next) return false
    this.jumpUntil = 0
    void this.open(next, { answer: true, byItself: true })
    return true
  }

  /** What T3 suggests you say next, if the status row has room to show all of it: you see what you send. */
  private nextMessage(): string | null {
    if (!this.suggestion || !this.current) return null
    const text = offered(this.suggestion, this.machineOf(this.current)?.shell.threads.get(this.current.id))
    return text && fitWidth(nextRow(text), INNER_W) === nextRow(text) ? text : null
  }

  private async sendSuggestion(id: number) {
    if (id !== this.suggested.id || this.nextMessage() !== this.suggested.text) return this.showNotice('That suggestion has changed. Nothing was sent.', 3000)
    await this.sendQuick(this.suggested.text)
  }

  /** T3's suggestion, then your canned replies: one tap sends the words. */
  private quickMenu(): Array<[number, string]> {
    if (this.hold || this.recorder.busy) return []
    const next = this.nextMessage()
    if (next && next !== this.suggested.text) this.suggested = { id: MENU_SUGGEST + ((this.suggested.id - MENU_SUGGEST + 1) % SUGGEST_IDS), text: next }
    return [
      ...(next ? [[this.suggested.id, `Send: ${next}`] as [number, string]] : []),
      ...this.fleet.state.settings.quickReplies.slice(0, 5).map((text, i): [number, string] => [MENU_QUICK + i, text]),
    ]
  }

  // --- thread actions ----------------------------------------------------------------------

  /** The thread on a list row, if that row is a thread rather than `+ New thread` or a section. */
  private threadAt(rows: ListRow[], cursor: number): PinnedThread | undefined {
    const row = rows[cursor]
    return row ? this.threads.find(t => keyOf(t) === row.key) : undefined
  }

  /** The thread a menu action applies to: the open one, or the one on the card when the menu opened. */
  private actionThread(): PinnedThread | undefined {
    // A tap opens the menu too (tap, then hold), and may have opened the thread first.
    if (this.current) return this.current
    if (this.screen !== 'list') return undefined
    const rows = this.rows()
    return this.threadAt(rows, this.menuItemKey === null ? this.cursor(rows) : rows.findIndex(r => r.key === this.menuItemKey))
  }

  /** Undo settle, only while its notice is still up. */
  private undoMenu(): Array<[number, string]> {
    return this.undoSettle && Date.now() < this.undoSettle.until ? [undoItem()] : []
  }

  /**
   * Files a thread away and, from the thread screen, drops back to the list. The menu offers Undo
   * settle for as long as the notice shows.
   */
  private async settleThread(thread: PinnedThread) {
    const machine = this.machineOf(thread)
    if (!machine) return
    // It leaves the thread, and with it what you are saying to it.
    if (this.current && this.staysForRecording()) return
    try {
      await machine.settleThread(thread.id)
    } catch (error) {
      return this.showNotice(error, 6000)
    }
    this.undoSettle = { machineId: thread.machineId, threadId: thread.id, until: Date.now() + SETTLE_UNDO_MS }
    // You may have started to talk to it since: that goes on, and goes to it.
    const talking = this.recordingWaits || (this.hold && this.screen === 'answer')
    if (this.current && keyOf(this.current) === keyOf(thread) && !talking) {
      this.answer = null
      this.stopReadingFrom(`thread:${keyOf(thread)}`)
      this.closeThreadStream()
      this.current = null
      this.screen = 'list'
    }
    await this.showNotice('Settled · menu: undo', SETTLE_UNDO_MS)
  }

  private async undoSettleAction() {
    const undo = this.undoSettle
    // The menu may have stood open past the seconds it is offered for.
    if (!undo) return
    this.undoSettle = null
    const machine = this.fleet.machine(undo.machineId)
    if (!machine) return
    try {
      await machine.unsettleThread(undo.threadId)
      await this.showNotice('Back in the list.', 3000)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  private async snoozeThread(thread: PinnedThread) {
    const machine = this.machineOf(thread)
    if (!machine) return
    const until = snoozeUntilTomorrow(new Date())
    try {
      await machine.snoozeThread(thread.id, until)
    } catch (error) {
      return this.showNotice(error, 6000)
    }
    const at = new Date(until)
    await this.showNotice(`Snoozed until ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`, 4000)
  }

  private async stopThread(thread: PinnedThread) {
    const machine = this.machineOf(thread)
    if (!machine) return
    try {
      await machine.stopThread(thread.id)
      await this.showNotice('Stopped.', 3000)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  /** Pin or unpin the open or highlighted thread, so it shows on (or leaves) the Pinned list. */
  private pinMenu(thread: PinnedThread): Array<[number, string]> {
    if (this.recorder.busy || this.hold) return []
    const machine = this.machineOf(thread)
    if (!machine?.canOperateTasks) return []
    const pinned = machine.isPinned(thread.id)
    return [[MENU_PIN, pinned ? 'Unpin thread' : 'Pin thread']]
  }

  /**
   * The rest of a thread's menu: what always has room, and what is there when room is left. The gesture for the
   * menu starts with a tap, which opens the thread on the list's card, so this has what the list's menu is for.
   */
  private awayMenu(thread: PinnedThread, canOperate: boolean): [MenuItem[], MenuItem[]] {
    const pages = this.pageMenu()
    // A subagent has no place of its own in T3's lists, so there is nothing to file away or pin.
    const own = thread.inside === undefined
    const [settle, snooze] = canOperate && own ? listActionItems() : []
    const stays = this.recordingWaits || this.hold !== null
    return [
      [...(settle ? [settle] : []), ...(own ? this.pinMenu(thread) : []), ...(stays ? [] : [[MENU_NEW_THREAD, 'New thread'] as MenuItem]), ...pages.slice(0, 1)],
      [...(snooze && !stays ? [snooze] : []), ...pages.slice(1)],
    ]
  }

  private async togglePin(thread: PinnedThread) {
    const machine = this.machineOf(thread)
    if (!machine) return
    const pin = !machine.isPinned(thread.id)
    if (this.switchedAlready(!pin, pin ? 'Unpinned' : 'Pinned')) return
    try {
      await machine.setPinned(thread.id, pin)
      await this.showNotice(pin ? 'Pinned.' : 'Unpinned.', 2500)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  private async sendQuick(text: string) {
    const thread = this.current
    const machine = thread && this.machineOf(thread)
    if (!thread || this.screen !== 'thread') return
    if (!machine) return this.showNotice(GONE_TEXT, 4000)
    // Picked again right after it failed, it goes as the same message: it may have arrived after all, and T3
    // takes the same one only once.
    const key = `${keyOf(thread)} ${text}`
    const { unsent } = this
    const again = unsent?.key === key && Date.now() - unsent.at < SAME_MESSAGE_MS && !this.live.messages.some(m => m.id === unsent.ids.messageId)
    const ids = again ? unsent.ids : sendIds()
    this.unsent = { key, ids, at: Date.now() }
    try {
      await machine.sendText(thread, text, ids)
      if (this.unsent?.ids === ids) this.unsent = null
      this.scroll = jumpToBottom(this.scroll)
      await this.showNotice(`Sent: ${text}`, 3000)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  // --- read aloud --------------------------------------------------------------------------

  /** The read-aloud setup of a machine: each machine has its own. */
  private readSettingsFor(machineId: string | undefined) { return readAloudFor(this.fleet.state.settings, machineId) }

  /** The machine of the thread or page on the glasses, whose setup the menus follow. */
  private get readMachineId(): string | undefined {
    if (this.screen === 'thread' && this.current) return this.current.machineId
    const meta = this.page && isThreadPage(this.page) ? this.threadPage(this.page) : undefined
    return meta?.machineId
  }

  private get readSettings() { return this.readSettingsFor(this.readMachineId) }

  /** Read-aloud items for the thread and page menus: stop while reading, and auto-read on or off. */
  private readMenu(): Array<[number, string]> {
    if (!this.readSettings.enabled || this.recorder.busy || this.hold) return []
    const auto: [number, string] = [MENU_AUTO_READ, this.readSettings.autoRead ? 'Turn off auto-read' : 'Turn on auto-read']
    if (speaker.busy) return [[MENU_STOP_READING, 'Stop reading'], auto]
    if (this.screen === 'thread') return [[MENU_READ_LATEST, 'Read latest reply'], [MENU_READ_HERE, 'Read from here'], auto]
    return [[MENU_READ_LATEST, 'Read this page'], auto]
  }

  /**
   * While reading aloud, a tap pauses the voice and the next tap resumes it, where a tap has nothing
   * else to do: in a thread (unless a question or approval waits) and on your own pages.
   */
  private get tapPauses() {
    return (this.screen === 'thread' && !(this.scroll.following && this.live.requests[0]))
      || (this.screen === 'list' && !!this.page && isThreadPage(this.page))
  }

  private readingRow(): Status {
    const what = speaker.paused ? 'Paused' : speaker.state === 'loading' ? `${spinner(this.tick)} Getting the voice` : 'Reading aloud'
    const more = this.readQueue.length ? `${this.readQueue.length} more` : ''
    const tap = !this.tapPauses ? 'tap: answer' : speaker.paused ? 'tap: go on' : 'tap: pause'
    return { text: `${what} · ${tap} · double tap: stop`, brightness: BRIGHT, ...(more ? { side: more } : {}) }
  }

  private async toggleAutoRead() {
    const machineId = this.readMachineId
    if (!machineId) return
    const readAloud = { ...this.readSettings, autoRead: !this.readSettings.autoRead }
    await this.fleet.updateReadAloud(machineId, { autoRead: readAloud.autoRead })
    const scope = readAloud.autoReadScope === 'pinned' ? 'pinned threads' : 'this thread'
    await this.showNotice(readAloud.autoRead ? `Auto-read on: new replies in ${scope} are read aloud` : 'Auto-read off', 3500)
  }

  /** What to read: the newest reply (on a page, the page), or the thread from the first line on screen to its end. */
  private readTarget(what: 'latest' | 'here'): ReadItem | string {
    const { skipCode } = this.readSettings
    if (this.screen === 'thread' && this.current) {
      const machine = this.machineOf(this.current)
      if (!machine) return 'This machine is not paired.'
      const key = keyOf(this.current)
      const ending = this.current.status === 'failed' ? HOW_SPOKEN.failed : requestSpeech(this.live.requests[0])
      if (what === 'here') {
        const spans: Spans = new Map()
        const lines = this.chat(spans)
        const start = Math.max(0, lines.length - this.scroll.fromBottom - THREAD_BODY_ROWS)
        const text = [this.speechFrom(start, lines, spans), ending].filter(Boolean).join('\n\n')
        // Tied to the reply it starts in (or the first one after), so it holds when messages above it go.
        const anchor = [...spans].findLast(([, [first]]) => first <= start) ?? [...spans][0]
        return { machine, text, label: 'from here', origin: `thread:${key}`, follow: anchor && { kind: 'thread', key, messageId: anchor[0], from: start - anchor[1][0], spoken: text } }
      }
      const reply = this.live.messages.findLast(m => m.role === 'assistant' && m.text.trim())
      if (!reply) return 'No reply to read yet.'
      const text = [speechText(reply.text, skipCode), ending].filter(Boolean).join('\n\n')
      return { machine, text, label: reply.streaming ? 'reply so far' : 'latest reply', follow: { kind: 'thread', key, messageId: reply.id, spoken: text }, origin: `thread:${key}`, reply: { key, id: reply.id } }
    }
    const meta = this.page && isThreadPage(this.page) ? this.threadPage(this.page) : undefined
    const machine = meta && this.fleet.machine(meta.machineId)
    if (this.screen !== 'list' || !meta || !machine) return 'Nothing to read here.'
    const reply = this.pageLive.messages.findLast(m => m.role === 'assistant' && m.text.trim())
    if (!reply) return 'Nothing on this page yet.'
    const text = speechText(extractSvg(reply.text).text, skipCode)
    return { machine, text, label: 'page', follow: { kind: 'page', page: meta.id, spoken: text }, origin: `page:${meta.id}`, reply: { key: `${meta.machineId}:${meta.threadId}`, id: reply.id } }
  }

  /** The thread as words from line `start` on. Replies are read from their own text, so code can be skipped. */
  private speechFrom(start: number, lines: string[], spans: Spans): string {
    const parts: string[] = []
    const said = lines
    for (let i = start; i < lines.length; i++) {
      const [id, [first, count]] = [...spans].find(([, [at, n]]) => i >= at && i < at + n) ?? [null, [i, 1]]
      if (id === null) { parts.push(said[i]); continue }
      const reply = speechText(this.live.messages.find(m => m.id === id)?.text ?? '', this.readSettings.skipCode)
      parts.push(i === first ? reply : reply.slice(offsetAtLine(reply, lines.slice(first, first + count), i - first)))
      i = first + count - 1
    }
    return parts.filter(part => part.trim()).join('\n\n')
  }

  private readAloud(what: 'latest' | 'here') {
    const target = this.readTarget(what)
    if (typeof target === 'string') return this.showNotice(target, 3000)
    return this.startReading(target)
  }

  private async startReading(item: ReadItem) {
    if (!item.text.trim()) return this.showNotice('Nothing to read.', 3000)
    this.follow = item.follow ?? null
    this.readingOrigin = item.origin ?? null
    if (item.reply) this.lastRead.set(item.reply.key, item.reply.id)
    try {
      await speaker.speak(item.label, item.text, () => item.machine.speech(item.text, this.readSettingsFor(item.machine.id)), item.machine.id)
    } catch (error) {
      await this.showNotice(error, 6000)
    }
  }

  /** The speaker started, finished or was stopped: keep the screen in step, and read what is queued next. */
  private onSpeaker() {
    clearInterval(this.followTimer)
    const was = this.speakerWas
    this.speakerWas = speaker.state
    if (speaker.state === 'playing' && this.follow) this.followTimer = setInterval(() => this.scheduleRender(), 400)
    if (speaker.state === 'idle') {
      const { hearing } = this
      this.hearing = false
      // It broke off after it had started: say so. One that fails to load throws, and that is shown already.
      const broke = speaker.lastEnd === 'failed' && (was === 'playing' || was === 'paused')
      if (hearing) this.hearNote = broke ? BROKE_TEXT : null
      else if (broke) void this.showNotice(BROKE_TEXT, 4000)
      this.follow = null
      this.readingOrigin = null
      if (speaker.lastEnd === 'stopped' && !hearing) this.readQueue = [] // hearing a recording keeps the replies waiting after it
      else this.readNext()
    }
    this.scheduleRender()
  }

  private readNext() {
    this.readQueue = this.readQueue.filter(item => this.readSettingsFor(item.machine.id).enabled)
    if (speaker.busy || !this.readQueue.length) return
    // Not over a recording: wait for it to go out.
    if (this.recorder.busy || this.hold) { setTimeout(() => this.readNext(), 2000); return }
    void this.startReading(this.readQueue.shift()!)
  }

  private queueReading(item: ReadItem) {
    // Each reply once: not one already read, or one already waiting.
    const { reply } = item
    if (reply && (this.lastRead.get(reply.key) === reply.id || this.readQueue.some(q => q.reply?.key === reply.key && q.reply.id === reply.id))) return
    this.readQueue.push(item)
    this.readNext()
  }

  /** A thread finished: with auto-read on, read its new reply (the open thread's, or any pinned one's). */
  private autoRead(done: { machineId: string; threadId: string; title: string; page: boolean; how: FinishedHow }, state: FleetState) {
    const r = readAloudFor(state.settings, done.machineId)
    if (!r.enabled || !r.autoRead) return
    const key = `${done.machineId}:${done.threadId}`
    const openThread = this.screen === 'thread' && this.current !== null && keyOf(this.current) === key
    const meta = this.screen === 'list' && this.page && isThreadPage(this.page) ? this.threadPage(this.page) : undefined
    const openPage = Boolean(meta && `${meta.machineId}:${meta.threadId}` === key)
    if (openThread || openPage) {
      // The final words can land just after the status changes.
      setTimeout(() => {
        const stillOpen = openThread ? this.screen === 'thread' && this.current !== null && keyOf(this.current) === key : this.page === meta?.id
        // Nothing new when your own message is the latest: the run that stopped was not a reply to it yet.
        const fresh = newestReply(openThread ? this.live.messages : this.pageLive.messages)
        const target = stillOpen && fresh ? this.readTarget('latest') : null
        if (target && typeof target !== 'string') this.queueReading(target)
      }, 1500)
      return
    }
    const pinned = done.page || state.threads.some(t => t.machineId === done.machineId && t.id === done.threadId)
    if (r.autoReadScope !== 'pinned' || !pinned) return
    const machine = this.fleet.machine(done.machineId)
    if (!machine) return
    void machine.latestReply(done.threadId).then(reply => {
      if (!reply) return
      const text = [`${done.title}.`, speechText(extractSvg(reply.text).text, r.skipCode), HOW_SPOKEN[done.how]].filter(Boolean).join('\n\n')
      this.queueReading({ machine, text, label: done.title, reply: { key, id: reply.id } })
    }, () => {})
  }

  /** While a reply in this thread is read, keep the line being spoken on screen (see followTop). Returns that line. */
  private followThread(lines: string[], spans: Spans, rows: number): number | null {
    const f = this.follow
    if (f?.kind !== 'thread' || !this.current || f.key !== keyOf(this.current)) return null
    const span = spans.get(f.messageId)
    if (!span) return null
    const offset = this.followOffset()
    if (offset === null) return null
    const first = Math.max(0, span[0] + (f.from ?? 0))
    const shown = f.from === undefined ? lines.slice(first, first + span[1]) : lines.slice(first)
    const line = first + this.lineOf(f, shown)(offset)
    const total = lines.length
    const top = followTop(line, Math.max(0, total - this.scroll.fromBottom - rows), rows, total)
    const fromBottom = Math.max(0, total - top - rows)
    this.scroll = { fromBottom, following: fromBottom === 0, unseen: 0, total: lines.length }
    return line
  }

  /** The same for a page: the line being spoken, which the page keeps in view and lights up. */
  private followPage(page: string, body: string[]): number | null {
    const f = this.follow
    if (f?.kind !== 'page' || f.page !== page) return null
    const offset = this.followOffset()
    if (offset === null) return null
    const line = this.lineOf(f, body)(offset)
    this.pageTop = followTop(line, this.pageTop, BODY_ROWS, body.length)
    return line
  }

  /**
   * Where the voice is in the text being read. Until the first word is timed (and while the voice is
   * still being made) that is the start, so the view goes to the top of the reply straight away.
   */
  private followOffset(): number | null {
    return speaker.busy ? speaker.spokenOffset() ?? 0 : null
  }

  /** Leaving a thread or page stops what is being read from it, and what is queued from it. Replies of other threads still follow. */
  private stopReadingFrom(origin: string) {
    const others = this.readQueue.filter(item => item.origin !== origin)
    if (speaker.busy && this.readingOrigin === origin) speaker.stop() // empties the queue
    this.readQueue = others
    this.readNext()
  }

  /** Spoken offset to shown line, worked out again only when the shown lines change. */
  private lineOf(f: Follow, shown: string[]): LineOf {
    const sig = `${shown.length}:${shown[0] ?? ''}:${shown.at(-1) ?? ''}`
    if (f.map?.sig !== sig) f.map = { sig, lineOf: lineMap(f.spoken, shown) }
    return f.map.lineOf
  }

  // --- voice -------------------------------------------------------------------------------

  /** The glasses menu (tap, then long press) on screens that can record. */
  private voiceMenu(): Array<[number, string]> {
    if (this.hold) return [[MENU_CANCEL_SEND, 'Cancel voice send']]
    if (this.recorder.paused && this.canHear) return [[MENU_SEND_NOW, 'Send recording'], [MENU_HEAR, 'Hear recording'], [MENU_DISCARD, 'Discard recording']]
    if (this.recorder.paused || (this.latched && this.recorder.busy)) return [[MENU_SEND_NOW, 'Send recording'], [MENU_DISCARD, 'Discard recording']]
    return [[MENU_RECORD, 'Record hands-free']]
  }

  /**
   * A recording waits to be sent: being made, paused or in review. It goes to the screen it was made on,
   * so leaving that screen would send it elsewhere or lose it. Once it counts down its place is kept, so
   * you can move on then.
   */
  private get recordingWaits() { return this.recorder.busy }

  /** While a recording waits, refuses to leave the screen and says why. */
  private staysForRecording(): boolean {
    if (!this.recordingWaits) return false
    void this.showNotice(STAY_TEXT, 3000)
    return true
  }

  /** Starting a new page leaves the screen: not offered while a recording waits. */
  private newPageMenu(): Array<[number, string]> {
    return this.recordingWaits ? [] : [[MENU_NEW_PAGE, 'New page by voice']]
  }

  private async startHandsFree() {
    if (this.hold || this.recorder.busy) return
    this.latched = true
    await this.startRecording()
    if (!this.recorder.busy) this.latched = false // the mic did not open, or the screen cannot record
  }

  private async startRecording() {
    if (this.hold) return
    if (this.sending || (this.answering && this.answering === this.answer)) return this.showNotice(BUSY_TEXT, 3000)
    if (this.screen === 'answer' && this.answer?.request.kind !== 'question') return
    const onPage = this.screen === 'list' && this.page !== null && isThreadPage(this.page)
    if ((this.screen !== 'thread' && this.screen !== 'compose' && this.screen !== 'answer' && !onPage)) return
    if (this.recorder.busy && !this.recorder.paused) return
    if (!this.voiceMachine()) return this.showNotice(GONE_TEXT, 4000)
    if (this.recorder.full) return // at the longest message: there is nothing to add
    // Said now, not after you have spoken.
    if (this.voiceMachine()?.canOperate === false) return this.showNotice(new ReadOnlyError(), 6000)
    const resuming = this.recorder.paused
    const { finished } = this
    this.stopHearing()
    // The glasses would hear the voice too, and take it for yours.
    if (speaker.busy && !speaker.paused) { speaker.pause(); this.quieted = true }
    this.finished = false
    this.leftover = false
    this.resumed = resuming
    // Open the request socket now so sending on release doesn't wait for a handshake.
    this.voiceMachine()?.warm()
    this.clearNotice()
    if (!resuming) this.levels = Array.from({ length: LEVEL_SLOTS }, () => levelGlyph(0))
    this.listen(resuming)
    const pending = this.refresh()
    const ok = await this.recorder.start(this.sdk.AudioInputSource.Glasses as AudioSource)
    await pending
    if (!ok) {
      // Still the message you were checking, so a swipe goes on reading and does not throw it away.
      if (this.recorder.paused) { this.spoken?.end(); if (this.recorder.refused) this.finished = finished }
      else if (!this.recorder.busy) this.stopListening() // else a newer start is listening
      // Called off while it was opening, by a notification or an answer given elsewhere: nothing is wrong with it.
      return this.recorder.refused ? this.showNotice('Mic unavailable. Check the Even app permissions.') : this.refresh()
    }
    if (this.recorder.releasedWhileOpening) return this.finishRecording()
    await this.refresh()
  }

  /** Once your message is out of the way, the reply you talked over goes on. */
  private unquiet() {
    if (!this.quieted || this.recorder.busy || this.hold || this.sending) return
    this.quieted = false
    if (speaker.paused) speaker.resume().catch(error => void this.showNotice(error, 6000))
  }

  /** Has Deepgram write down what is about to be said, when a key is set. Without one, words come after you let go. */
  private listen(resuming: boolean) {
    const { dictation } = this.fleet
    if (!resuming) this.stopListening()
    if (!dictation.ready) return
    // A message begun without it cannot be completed by it.
    if (resuming && !this.spoken) return
    this.spoken ??= dictation.listen(this.voiceTerms(), () => this.scheduleRender())
    this.spoken.begin()
  }

  private stopListening() {
    this.spoken?.cancel()
    this.spoken = null
  }

  /** Names that may come up in the message: the thread it goes to, its project, and the other projects and threads there. */
  private voiceTerms(): string[] {
    const machine = this.voiceMachine()
    const { current } = this
    const there = this.threads.filter(t => t.machineId === machine?.id).slice(0, 10)
    return keyTerms([...(current ? [current.project] : []), ...(machine?.projects() ?? []).map(p => p.title)], [...(current ? [current.title] : []), ...there.map(t => t.title)])
  }

  /**
   * What you are saying, or said while it waits to go out, as rows for the bottom of the screen it goes to:
   * marked as yours like in the chat, the newest last. Empty when there are no words yet.
   */
  private spokenRows(rows = SPOKEN_ROWS): string[] {
    const text = this.recorder.busy ? this.spoken?.text : (this.hold || this.sending) && this.queuedHere ? this.heard : ''
    if (!text) return []
    const lines = wrapWidth(`You: ${text}`, TEXT_W)
    return lines.length > rows ? [`…${lines.at(-rows)}`, ...lines.slice(1 - rows)] : lines
  }

  /** The message waiting to go out was recorded on this screen. */
  private get queuedHere(): boolean {
    const { queued } = this
    if (!queued) return this.screen === 'answer' // a spoken answer
    if (queued.kind === 'new') return this.screen === 'compose' && queued.session === this.composeSession
    if (queued.kind === 'page') return this.screen === 'list' && this.page === queued.page.id
    return this.screen === 'thread' && this.current !== null && keyOf(this.current) === keyOf(queued.thread)
  }

  /** The machine a voice message on this screen goes to. */
  private voiceMachine(): Machine | undefined {
    const page = this.screen === 'list' && this.page && isThreadPage(this.page) ? this.threadPage(this.page) : undefined
    if (this.screen === 'compose') return this.fleet.defaultMachine
    if (page) return this.fleet.machine(page.machineId)
    return this.current ? this.machineOf(this.current) : undefined
  }

  /**
   * Waits for the server's transcript with the send still cancellable (tap, then hold). Returns false
   * if it was cancelled.
   */
  private async waitForWords(words: Promise<unknown>): Promise<boolean> {
    let written = false
    void words.then(() => { written = true })
    let result: HoldResult | 'ready'
    do {
      const hold = startSendHold(() => void this.refresh(), 3600)
      this.hold = hold
      this.awaitingWords = true
      void this.refresh()
      result = await Promise.race([hold.done, words.then(() => 'ready' as const)])
      if (result === 'ready' && hold.waiting) result = await hold.done
      hold.cancel()
      // Sent by a swipe before the words are there: it goes on waiting for them.
    } while (result === 'sent' && !written)
    this.hold = null
    this.awaitingWords = false
    return result !== 'cancelled' && result !== 'expired'
  }

  /**
   * A moment to change your mind (set on the phone; 0 sends at once). A swipe sends now; tap, then hold cancels
   * (as does Cancel voice send in the menu that gesture opens). A tap with nothing after it discards the message
   * once the wait limit passes, so a stray tap cannot leave it queued for ever.
   */
  private async countDown(delay: number): Promise<HoldResult> {
    if (delay <= 0) return 'sent'
    const hold = startSendHold(() => void this.refresh(), delay)
    this.hold = hold
    void this.refresh() // the first tick came before `this.hold` was set
    const result = await hold.done
    if (this.hold === hold) this.hold = null
    if (result !== 'sent') this.cancelledAt = Date.now()
    return result
  }

  private async stopAndSend() {
    // Checked already: it goes at once.
    const delay = this.reviews && this.finished ? 0 : this.fleet.state.settings.sendDelay
    this.latched = false
    this.finished = false
    this.leftover = false
    this.stopHearing()
    const { reviewed } = this
    this.reviewed = null
    const asked = this.screen === 'answer' && this.answer?.request.kind === 'question' ? this.answer : null
    this.releasing = true
    const recording = await this.recorder.release().finally(() => { this.releasing = false })
    if (!recording) return this.refresh()
    const spoken = this.takeSpoken()
    // Answered on another device as the microphone closed: these words were for the question, not for the thread.
    if (asked && this.answer !== asked) { spoken?.cancel(); return this.showNotice('Answered somewhere else. Yours was not sent.', 4000) }
    // Nothing is uploaded unless it is audible speech.
    const problem = audioProblem(recording.pcm)
    if (problem) { spoken?.cancel(); return this.showNotice(AUDIO_PROBLEM_TEXT[problem]) }
    const ms = durationMs(recording.pcm)

    const wav = pcm16ToWav(recording.pcm)
    // Speech to text on the user's own T3 server starts now, during the countdown. null means it
    // cannot (old server, no model, an error): then the WAV goes to the agent as before.
    const machine = this.voiceMachine()
    let said: string | null | undefined
    this.heard = null
    const known = reviewed?.machine === machine && reviewed?.bytes === recording.pcm.length ? reviewed.words : null
    const words = (known ?? this.wordsFor(machine, recording.pcm, spoken))
      .then(text => {
        said = text
        if (this.hold || this.sending) { this.heard = text || null; void this.refresh() }
        return text
      })
    const nothingHeard = () => this.showNotice('Heard no words. Nothing was sent.', 3000)

    // A spoken answer to the current question.
    if (this.screen === 'answer' && this.answer?.request.kind === 'question') {
      const a = this.answer
      const { questions } = this.answer.request
      const q = questions[a.q]
      const waited = said !== undefined || await this.waitForWords(words)
      const elsewhere = () => this.showNotice('Answered somewhere else. Yours was not sent.', 4000)
      if (this.answer !== a) return elsewhere()
      if (!waited) return this.showNotice('Cancelled. Nothing was sent.', 3000)
      const text = await words
      if (this.answer !== a) return elsewhere()
      if (text === '') return nothingHeard()
      // The last answer sends them all, after the same moment to change your mind as any message.
      if (a.q === questions.length - 1) {
        this.heard = text
        const result = await this.countDown(delay)
        this.heard = null
        if (this.answer !== a) return elsewhere()
        if (result !== 'sent') return this.showNotice(DROPPED_TEXT[result], 3000)
      }
      a.voiced[q.id] = text ?? wav
      delete a.chosen[q.id]
      return this.nextQuestion()
    }
    // Where it goes is decided now, not after the wait: the user may open another thread meanwhile.
    const target = this.voiceTarget()
    if (!target) return this.showNotice('This thread is no longer available.')
    this.queued = target
    try {
      this.heard = said || null
      const result = await this.countDown(delay)
      if (result !== 'sent') { this.heard = null; return this.showNotice(DROPPED_TEXT[result], 3000) }
      if (said === undefined && !(await this.waitForWords(words))) { this.heard = null; return this.showNotice('Cancelled. Nothing was sent.', 3000) }
      const text = await words
      if (text === '') { this.heard = null; return nothingHeard() }
      this.heard = text

      const voice = text === null ? { wav } : { text }
      const ids = sendIds()
      for (;;) {
        this.sending = true
        await this.refresh()
        try {
          if (target.kind === 'new') return await this.sendNewThread(target, voice, ids)
          if (target.kind === 'page') return await this.sendToPage(target.page, voice, ids)
          return await this.sendReply(target, voice, ms, ids)
        } catch (error) {
          this.sending = false
          if (!(await this.tryAgain(error))) return this.showNotice('Voice message discarded.', 3000)
        }
      }
    } finally {
      if (this.queued === target) { this.queued = null; this.heard = null }
    }
  }

  /** The message did not go out. It is kept until you send it again with a swipe, or discard it with a hold. */
  private async tryAgain(error: unknown): Promise<boolean> {
    this.failure = { text: error instanceof Error ? error.message : String(error), until: Date.now() + FAILURE_MS }
    const hold = startSendHold(() => void this.refresh(), 1, RETRY_WAIT_SECONDS)
    this.hold = hold
    hold.wait()
    void this.refresh()
    const result = await hold.done
    if (this.hold === hold) this.hold = null
    this.failure = null
    if (result === 'cancelled') this.cancelledAt = Date.now()
    return result === 'sent'
  }

  /** Where a voice message recorded on this screen goes, or null if there is nowhere to send it. */
  private voiceTarget(): VoiceTarget | null {
    if (this.screen === 'compose') {
      const machine = this.fleet.defaultMachine
      const settings = { ...newThreadFor(this.fleet.state.settings, machine?.id), projectId: this.composeProjectId(machine) }
      const project = !machine || settings.projectId === SCRATCH ? '' : machine.projects().find(p => p.id === settings.projectId)?.title ?? ''
      return {
        kind: 'new', machineId: machine?.id, forPage: this.composeKind === 'page', updates: this.composeUpdates,
        settings, project, session: this.composeSession,
      }
    }
    const page = this.screen === 'list' && this.page && isThreadPage(this.page) ? this.threadPage(this.page) : undefined
    if (page) return { kind: 'page', page }
    const thread = this.current
    const machine = thread && this.machineOf(thread)
    if (!thread || !machine) return null
    return { kind: 'reply', machineId: thread.machineId, thread }
  }

  private async sendReply(target: Extract<VoiceTarget, { kind: 'reply' }>, voice: Voice, ms: number, ids: SendIds) {
    const machine = this.fleet.machine(target.machineId)
    if (!machine) {
      this.sending = false
      return this.showNotice('Voice message discarded: its machine is gone.', 4000)
    }
    // Missing from the thread list is not proof the thread is gone (a reconnect can bring back a filtered
    // list), so send anyway; if the server has really lost it, it rejects the send and that error shows.
    const thread = machine.thread(target.thread.id) ?? target.thread
    const settings = this.fleet.state.settings
    if ('text' in voice) await machine.sendText(thread, spokenText(voice.text, settings), ids)
    else await machine.sendVoice(thread, voice.wav, voiceText(settings), ids)
    this.sending = false
    const here = this.screen === 'thread' && this.current !== null && keyOf(this.current) === keyOf(thread)
    if (here) {
      this.scroll = jumpToBottom(this.scroll)
      await this.showNotice('text' in voice ? `Sent: ${voice.text}` : `Sent ${(ms / 1000).toFixed(1)}s of audio.`)
    } else {
      await this.showNotice(`Sent to ${thread.title}.`, 3000)
    }
  }

  /** A voice message to the thread behind a page: what to change on it. */
  private async sendToPage(page: ThreadPage, voice: Voice, ids: SendIds) {
    const machine = this.fleet.machine(page.machineId)
    // A page removed meanwhile is discarded; its thread is sent to as in sendReply, even if not listed.
    if (!machine || !this.fleet.state.settings.threadPages.some(p => p.id === page.id)) {
      this.sending = false
      return this.showNotice('Voice message discarded: its page was removed.', 4000)
    }
    const thread = machine.thread(page.threadId) ?? { id: page.threadId, status: 'idle' as const }
    const about = 'This is about the page you keep for my glasses: reply with the whole updated page.'
    const settings = this.fleet.state.settings
    if ('text' in voice) await machine.sendText(thread, `${spokenText(voice.text, settings)}\n\n${about}`, ids)
    else await machine.sendVoice(thread, voice.wav, `${voiceText(settings)}\n\n${about}`, ids)
    this.sending = false
    await this.showNotice('Sent. The page will update.', 3000)
  }

  private async sendNewThread(target: Extract<VoiceTarget, { kind: 'new' }>, voice: Voice, ids: SendIds) {
    const machine = target.machineId ? this.fleet.machine(target.machineId) : undefined
    if (!machine) throw new Error('No T3 machine paired.')
    // Only what was captured when the recording stopped: the phone may have changed project or machine since.
    const { forPage, updates } = target
    let { settings, project } = target
    // "In web app, add dark mode": the project comes from the words, for this thread only.
    const named = 'text' in voice && !forPage ? projectFromWords(voice.text, machine.projects()) : null
    if (named) {
      settings = { ...settings, projectId: named.project.id }
      project = named.project.title
      voice = { text: named.rest }
    }
    const stamp = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    // Words name the thread. A recording cannot: its text is our transcription prompt, so it keeps the time.
    const words = 'text' in voice ? voice.text.replace(/\s+/g, ' ').trim() : ''
    const title = forPage ? (words ? `Glasses page: ${shorten(words, 40)}` : `Glasses page ${stamp}`) : words ? shorten(words, 60) : `Glasses ${stamp}`
    const said = 'text' in voice ? spokenText(voice.text, settings) : voiceText(settings)
    const threadId = await machine.launch({
      ids, settings, title, autoTitle: !forPage && words !== '', text: forPage ? `${pagePrompt(updates)}\n\n${said}` : said,
      ...('wav' in voice ? { attachment: { name: `voice-${Date.now()}.wav`, mimeType: 'audio/wav', bytes: voice.wav } } : {}),
    })
    // `sending` stays set until the screen is settled, so the phone cannot open a thread in between. Even so,
    // only take over the screen if the compose screen this was recorded on is still the one showing.
    const stillComposing = () => this.screen === 'compose' && this.composeSession === target.session
    if (forPage) {
      const id = threadPageId(machine.id, threadId)
      const page: ThreadPage = { id, machineId: machine.id, threadId, title: words ? shorten(words, 24) : 'New page', updates }
      // The page lists are read fresh: they may have changed during the launch, and are not launch settings.
      const current = this.fleet.state.settings
      await this.fleet.updateSettings({
        threadPages: [...current.threadPages, page],
        pages: [...current.pages, id],
      })
      this.sending = false
      if (!stillComposing()) return this.showNotice('Page started.', 3000)
      this.composeKind = 'thread'
      this.screen = 'list'
      return this.switchPage(id)
    }
    this.sending = false
    const where = named ? ` in ${project}` : ''
    if (!stillComposing()) return this.showNotice(`Started${where}: ${title}`, 3000)
    // The new thread may not be in the feed yet; open it from what we know and let the stream fill in.
    await this.open(machine.thread(threadId) ?? {
      machineId: machine.id, machineLabel: machine.record.label, id: threadId, title, project,
      status: 'starting', needsInput: false, updatedAt: new Date().toISOString(), runStartedAt: new Date().toISOString(),
    })
    if (named) await this.showNotice(`New thread in ${project}.`, 3000)
  }

  /** Keeps what was said; the user can continue, send, or discard. */
  private async pauseRecording() {
    const paused = await this.recorder.pause()
    // Whether it kept anything or not, the microphone is off now.
    if (this.recorder.paused) this.spoken?.end()
    else if (!this.recorder.busy) this.stopListening()
    if (paused) await this.refresh()
  }

  private get reviews() { return this.fleet.state.settings.reviewBeforeSend }

  /** Released, or tapped hands-free: sends, or with "Review before sending" on, waits for a tap to send. */
  private async finishRecording() {
    if (!this.reviews) return this.stopAndSend()
    // Let go while the mic was still opening: startRecording comes back here once it has.
    if (!this.recorder.recording && !this.recorder.paused) return void await this.recorder.release()
    if (this.recorder.empty) return this.cancelRecording(AUDIO_PROBLEM_TEXT.short)
    this.latched = false
    this.finished = true
    await this.pauseRecording()
  }

  /** With reviewing and reading aloud both on, a recording can be heard before it is sent. */
  private get canHear() { return this.reviews && this.hearSettings.enabled }
  /** The read-aloud setup of the machine the message goes to. */
  private get hearSettings() { return this.readSettingsFor(this.voiceMachine()?.id) }

  /** The server's words for the recording so far, asked for once: what you hear is what is sent. Null when it cannot. */
  private reviewWords(): Promise<string | null> {
    const machine = this.voiceMachine()
    const pcm = this.recorder.captured()
    if (this.reviewed?.machine === machine && this.reviewed?.bytes === pcm.length) return this.reviewed.words
    const words = this.wordsFor(machine, pcm, this.spoken)
    this.reviewed = { machine, bytes: pcm.length, words, audio: new SpeechCache(new MemoryStore()) }
    return words
  }

  /** The recording is over: whoever sends it takes its words along. */
  private takeSpoken(): LiveWords | null {
    const { spoken } = this
    this.spoken = null
    return spoken
  }

  /**
   * The words in a recording: those heard live; else from Deepgram, given all of it at once; else from the
   * T3 machine. Null when none of them can, and the agent gets the recording.
   */
  private async wordsFor(machine: Machine | undefined, pcm: Uint8Array, spoken: LiveWords | null): Promise<string | null> {
    if (audioProblem(pcm)) return null
    const { dictation, state: { settings } } = this.fleet
    const terms = this.voiceTerms()
    const heard = (await spoken?.words(pcm.length)) ?? (dictation.ready ? await dictation.transcribe(pcm, terms) : null)
    if (heard !== null) return heard
    if (!settings.transcribeOnServer || !machine) return null
    return machine.transcribe(pcm, settings.voiceLanguage).catch(() => null)
  }

  /** Reads back what the server heard, or plays the recording itself when there are no words for it. */
  private async hearRecording() {
    if (!this.recorder.paused || !this.canHear) return
    this.stopHearing()
    const run = this.hearRun
    const note = (text: string | null) => {
      if (run !== this.hearRun) return
      this.hearNote = text
      void this.refresh()
    }
    this.finished = true
    const pcm = this.recorder.captured()
    const problem = audioProblem(pcm)
    if (problem) return note(AUDIO_PROBLEM_TEXT[problem])
    note('getting your words…')
    const machine = this.voiceMachine()
    const text = await this.reviewWords()
    if (run !== this.hearRun || !this.recorder.paused) return
    this.follow = null
    this.readingOrigin = null
    this.hearing = true
    note(text === null ? '▶ playing your recording' : text ? `▶ “${text}”` : 'Heard no words.')
    try {
      if (text === null || !machine) {
        await speaker.speak('your message', '', async () => {
          const url = URL.createObjectURL(new Blob([pcm16ToWav(pcm) as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }))
          return { url, rate: 1, release: () => URL.revokeObjectURL(url) }
        })
      } else {
        const said = text ? `You said: ${text}` : 'I heard no words.'
        // Its audio is kept only for this review, in memory: it cannot be heard after that, and in the
        // replies' own cache it would push one of those out.
        const kept = this.reviewed?.audio
        await speaker.speak('your message', said, () => machine.speech(said, this.hearSettings, kept), machine.id)
      }
    } catch (error) {
      note(error instanceof Error ? error.message : String(error))
    }
  }

  private stopHearing() {
    this.hearRun++
    this.hearNote = null
    if (this.hearing) speaker.stop()
  }

  private async cancelRecording(reason?: string) {
    this.latched = false
    this.finished = false
    this.leftover = false
    this.stopHearing()
    this.reviewed = null
    this.stopListening()
    await this.recorder.cancel()
    if (reason) await this.showNotice(reason, 2500)
    else await this.refresh()
  }

  // --- input -------------------------------------------------------------------------------

  /** A tap answered or confirmed something: `go` does it once no hold can follow, and `undo` puts the screen back if one does. */
  private afterTap(undo: () => unknown, go?: () => unknown) {
    clearTimeout(this.tapped?.timer)
    this.tapped = { undo, go, timer: setTimeout(() => this.keepTap(), MENU_GESTURE_MS) }
  }

  /** A tap that ends a recording, and says so at once. */
  private tapRecording(go: () => unknown) {
    this.afterTap(() => this.refresh(), go)
    void this.refresh()
  }

  /** It was a tap and nothing else. */
  private keepTap() {
    const { tapped } = this
    this.tapped = null
    clearTimeout(tapped?.timer)
    void tapped?.go?.()
  }

  /** It was the first half of the gesture for the menu. */
  private takeBackTap() {
    const { tapped } = this
    this.tapped = null
    clearTimeout(tapped?.timer)
    void tapped?.undo()
  }

  /** A confirming tap still waits to see that it is not the start of that gesture. */
  private get confirming() { return Boolean(this.tapped?.go) }

  private onEvent(event: EvenHubEvent) {
    const { OsEventTypeList: T } = this.sdk
    if (event.audioEvent) {
      const chunk = new Uint8Array(event.audioEvent.audioPcm)
      if (this.recorder.push(chunk)) this.spoken?.push(chunk)
      if (this.recorder.recording) {
        this.levels = [...this.levels.slice(1 - LEVEL_SLOTS), levelGlyph(peak(chunk))]
        this.scheduleRender()
      }
      return
    }
    // A single tap is eventType 0, which protobuf omits, so default it only inside a present envelope.
    const typeOf = (envelope?: { eventType?: EventType }) => (envelope ? envelope.eventType ?? T.CLICK_EVENT : null)
    const sys = typeOf(event.sysEvent)
    const text = typeOf(event.textEvent)
    const list = typeOf(event.listEvent)
    const any = (type: EventType) => sys === type || text === type || list === type

    if (any(T.SYSTEM_EXIT_EVENT) || any(T.ABNORMAL_EXIT_EVENT)) {
      this.keepTap()
      speaker.stop()
      this.hold?.cancel()
      void this.cancelRecording()
      return
    }
    const now = Date.now()
    // The phone's clock was set back: what came before must not look as if it was a moment ago until it catches up.
    if (now < this.heardAt) {
      this.tappedAt = this.touchedAt = this.pickedAt = this.coveredAt = 0
      this.armed = null
      if (this.ignoreTapsUntil !== Infinity) this.ignoreTapsUntil = 0
    }
    this.heardAt = now
    this.createAt = 0 // someone is wearing them
    if (any(T.CLICK_EVENT) && now - this.tappedAt < TAP_REPEAT_MS) return
    const enter = any(T.FOREGROUND_ENTER_EVENT)
    const exit = any(T.FOREGROUND_EXIT_EVENT)
    // The app's own menu reports the same two events as something else covering the screen, the other way
    // round: entering as it opens, right after the gesture for it, and leaving as it closes.
    // While you hold to talk it cannot be the menu, unless a tap came just before.
    const menuOpens = enter && !this.awayAt && now - this.touchedAt < MENU_NEWS_MS && !(this.holding && this.touchedAt - this.tappedAt > MENU_NEWS_MS)
    const menuCloses = exit && (this.menuUp || now - this.pickedAt < MENU_NEWS_MS)
    if (menuOpens) this.menuUp = true
    if (menuCloses) this.menuUp = false
    const covered = menuOpens || (exit && !menuCloses)
    const uncovered = menuCloses || (enter && !menuOpens)
    if (!enter && !exit) this.jumpUntil = 0
    // The glasses' own menu (tap, then long press).
    if (event.menuItemClickEvent) {
      const item = event.menuItemClickEvent.itemID ?? -1
      this.pickedAt = now
      this.rememberPick(item)
      this.stopOpening()
      this.takeBackTap()
      if (item === MENU_CANCEL_SEND) {
        if (this.hold) this.hold.cancel()
        // The hold of tap-then-hold has usually cancelled it already; keep that notice.
        else if (Date.now() - this.cancelledAt > 10_000) void this.showNotice('Nothing to cancel.', 2000)
      } else if (item >= MENU_PAGE && item < MENU_PAGE + this.pages.length) {
        this.switchPage(this.pages[item - MENU_PAGE])
      } else if (item >= MENU_QUICK && item < MENU_QUICK + 5) {
        const reply = this.fleet.state.settings.quickReplies[item - MENU_QUICK]
        if (reply) void this.sendQuick(reply)
      } else if (item >= MENU_SUGGEST && item < MENU_SUGGEST + SUGGEST_IDS) {
        void this.sendSuggestion(item)
      } else if (this.screen === 'list' && [MENU_SETTLE, MENU_SNOOZE, MENU_PIN].includes(item) && !this.actionThread()) {
        void this.showNotice(this.menuItemKey?.includes(':') ? 'That thread has left the list.' : 'Swipe to a thread first.', 3000)
      } else if ([MENU_SETTLE, MENU_SNOOZE, MENU_PIN].includes(item) && this.actionThread()?.inside !== undefined) {
        void this.showNotice('Answer it, and it leaves the list by itself.', 4000)
      } else if (item === MENU_SETTLE) {
        const thread = this.actionThread()
        if (thread) void this.settleThread(thread)
      } else if (item === MENU_SNOOZE) {
        const thread = this.actionThread()
        if (thread) void this.snoozeThread(thread)
      } else if (item === MENU_PIN) {
        const thread = this.actionThread()
        if (thread) void this.togglePin(thread)
      } else if (item === MENU_STOP) {
        const thread = this.actionThread()
        if (thread) void this.stopThread(thread)
      } else if (item === MENU_UNDO_SETTLE) {
        void this.undoSettleAction()
      } else if (item === MENU_TASK_RUN) {
        const task = this.menuTask()
        if (task) void this.runTask(task)
      } else if (item === MENU_TASK_PAUSE) {
        const task = this.menuTask()
        if (task) void this.toggleTask(task)
      } else if (item === MENU_PAGE_REFRESH) {
        void this.refreshThreadPage()
      } else if (item >= MENU_OPEN_WAITING && item < MENU_OPEN_WAITING + WAITING_IDS) {
        const next = this.waitingThreads().find(t => keyOf(t) === this.offeredWaiting[item - MENU_OPEN_WAITING])
        if (next) void this.open(next, { answer: true })
        else void this.showNotice('That thread is no longer waiting.', 2500)
      } else if (item === MENU_READ_LATEST) {
        void this.readAloud('latest')
      } else if (item === MENU_READ_HERE) {
        void this.readAloud('here')
      } else if (item === MENU_STOP_READING) {
        speaker.stop()
      } else if (item === MENU_AUTO_READ) {
        void this.toggleAutoRead()
      } else if (item === MENU_OPEN_ALERT) {
        this.followAlert('usage')
      } else if (item >= MENU_ALERT_THREAD && item < MENU_ALERT_THREAD + ALERT_IDS) {
        const about = this.offeredAlerts[item - MENU_ALERT_THREAD]
        if (about) this.followAlert(about)
      } else if (item === MENU_ALLOW || item === MENU_DENY) {
        void this.decideDashboard(item === MENU_ALLOW ? 'allow' : 'deny')
      } else if (item === MENU_REFRESH) {
        for (const m of this.fleet.state.machines) this.fleet.machine(m.id)?.refreshInsights(true)
      } else if (item === MENU_NEW_THREAD) {
        void this.newThread()
      } else if (item === MENU_NEW_PAGE) {
        void this.openCompose('page')
      } else if (item === MENU_RECORD) {
        // A message about a picture goes to its thread, which shows how it is going.
        if (this.screen === 'image') void this.closePictures()
        // Words cannot allow or deny: they go to the thread.
        if (this.screen === 'answer' && this.answer?.request.kind === 'approval') void this.closeAnswer()
        void this.startHandsFree()
      } else if (item === MENU_PICTURES) {
        this.openPictures(false)
      } else if (item === MENU_SWAP) {
        this.viewer?.swap()
      } else if (item === MENU_SEND_NOW) {
        void this.stopAndSend()
      } else if (item === MENU_HEAR) {
        void this.hearRecording()
      } else if (item === MENU_DISCARD) {
        void this.cancelRecording('Recording discarded.')
      }
      return
    }
    if (!any(T.CLICK_EVENT)) this.stopOpening()
    const way = text === T.SCROLL_TOP_EVENT ? 'up' : text === T.SCROLL_BOTTOM_EVENT ? 'down' : null
    const repeat = way !== null && swipes.repeat(way, now)
    const wasTapped = now - this.tappedAt < MENU_GESTURE_MS
    if (any(T.CLICK_EVENT)) this.tappedAt = now
    if (!enter && !exit) this.touchedAt = now
    // Letting go comes after the menu has opened; any other gesture is for the app, so the menu has closed.
    if (!enter && !exit && sys !== T.LONG_PRESS_RELEASE_EVENT) { this.menuItemKey = null; this.menuItemOn = null; this.menuUp = false }
    if (sys === T.LONG_PRESS_RELEASE_EVENT) this.holding = false
    const awayFor = enter && this.awayAt ? now - this.awayAt : 0
    // Remembered during a countdown too: coming back must not pass for the menu opening, which stops the clock.
    if (exit && !menuCloses) this.awayAt = now
    else if (enter && !menuOpens) this.awayAt = 0
    // While a send is counting down: a swipe sends now; tap, then hold cancels. The tap stops the clock
    // so the hold (or Cancel in the menu it opens) cannot lose the race to a short countdown. A double tap
    // does nothing, so one meant for a notification cannot cancel the message by accident.
    if (this.hold) {
      if (text === T.SCROLL_TOP_EVENT || text === T.SCROLL_BOTTOM_EVENT) { if (!this.awaitingWords || this.hold.waiting) holdInput(this.hold, 'swipe') }
      // On its own it is meant to say more. Only after a tap does it cancel.
      else if (sys === T.LONG_PRESS_EVENT) { if (this.hold.waiting) holdInput(this.hold, 'longPress'); else void this.showNotice(BUSY_TEXT, 3000) }
      else if (covered) holdInput(this.hold, 'foregroundExit')
      else if (uncovered) holdInput(this.hold, 'foregroundEnter')
      else if (any(T.CLICK_EVENT)) holdInput(this.hold, 'tap')
      return
    }
    if (enter || exit) this.coveredAt = now
    if (menuOpens) {
      // Its items are about what was on the card when it opened, whatever moves up meanwhile.
      if (this.onList) this.menuItemKey = this.meantRow(this.rows())?.key ?? null
      else if (this.screen === 'list' && this.page === 'tasks') this.menuItemKey = this.heldKey
      const thread = this.actionThread()
      this.menuItemOn = thread ? this.machineOf(thread)?.isPinned(thread.id) ?? null : this.page === 'tasks' ? this.selectedTask()?.task.enabled ?? null : null
      this.takeBackTap()
      // The hold of the gesture was not one to talk. What was said before it stays.
      if (this.holding && this.recorder.busy && !this.latched) { this.holding = false; void (this.resumed ? this.pauseRecording() : this.cancelRecording()) }
      return
    }
    if (menuCloses) return
    // Something else took the screen (a notification, the Even menu): pause, don't lose the recording.
    if (exit) return void this.pauseRecording()
    if (enter) {
      // Back after a while, not just from a notification: start at the top again, and look for a question waiting.
      if (awayFor > AWAY_FOR_JUMP_MS) {
        this.jumpUntil = now + JUMP_WINDOW_MS
        if (this.onList) { this.highlight(TOP); void this.renderList() }
      }
      if (!this.jumpToAsk(this.fleet.state)) void this.fleet.machine(this.current?.machineId ?? this.fleet.defaultMachine?.id)?.poll()
      return
    }

    if (any(T.DOUBLE_CLICK_EVENT)) {
      this.keepTap()
      // Double taps while talking are usually dismissing notifications. Pause on the first; while
      // paused, ignore them so the recording survives a stack of notifications — unless you finished it for review.
      if (this.recorder.recording || (this.recorder.busy && !this.recorder.paused)) void this.pauseRecording()
      else if (this.recorder.paused) {
        // Leaves a finished recording, so the usual menu is back. One paused by a double tap or a
        // notification stays: more double taps are likely for more notifications.
        if (!this.finished || Date.now() - this.coveredAt < COVERED_MS) return
        // The first double tap stops a voice, yours or a reply's; the next one discards.
        if (this.hearing || this.hearNote || (speaker.busy && !speaker.paused)) { this.stopHearing(); speaker.stop(); void this.refresh() }
        else void this.cancelRecording('Recording discarded.')
      }
      else if (this.screen === 'status') void this.bridge.shutDownPageContainer(1) // nothing to go back to
      // While reading aloud, the first double tap only stops the voice; the next one goes back.
      else if (speaker.busy) speaker.stop()
      else if (this.screen === 'answer') void this.leaveAnswer()
      else if (this.screen === 'image') void this.closePictures()
      else if (this.screen === 'thread') void this.closeThread()
      else if (this.screen === 'compose') { this.screen = 'list'; void this.renderList() }
      else if (this.armed) { this.armed = null; void this.renderList() }
      else if (this.groupAtCursor() !== null) this.toggleGroup(this.groupAtCursor()!)
      else if (this.onList && this.farDown(this.cursor(this.rows()))) { this.highlight(TOP); void this.renderList() }
      else if (this.scope) { this.scope = null; this.unwatchAll(); void this.renderList() }
      else if (this.choosing) { this.choosing = false; void this.renderList() }
      else if (this.page === 'usage' && this.usageDriver) { this.usageDriver = null; this.pageCursor = 0; void this.renderList() }
      else if (this.page !== this.fleet.state.settings.startPage) this.switchPage(this.fleet.state.settings.startPage)
      else { speaker.stop(); void this.bridge.shutDownPageContainer(1) }
      return
    }
    if (sys === T.LONG_PRESS_EVENT) {
      if (wasTapped) { this.takeBackTap(); return } // tap, then hold: the menu
      if (this.latched && !this.recorder.paused) return // hands-free: the touchpad is not held
      this.latched = false // holding to continue a paused hands-free recording goes back to push-to-talk
      this.holding = true
      if (this.screen === 'list' && this.onCards) void this.talkDashboard()
      else if (this.onList) void this.talkCursor()
      else if (this.screen === 'list' && !(this.page && isThreadPage(this.page))) void this.showNotice('Hold talks to a thread. Open the threads first.', 3000)
      // Talking about the picture: its thread shows the recording.
      else if (this.screen === 'image') { void this.closePictures(); void this.startRecording() }
      // Words cannot allow or deny: they go to the thread, as they do from the list.
      else if (this.screen === 'answer' && this.answer?.request.kind === 'approval') { void this.closeAnswer(); void this.startRecording() }
      else void this.startRecording()
      return
    }
    if (sys === T.LONG_PRESS_RELEASE_EVENT) {
      if (this.latched) return
      if (this.recorder.recording || (this.recorder.busy && !this.recorder.paused)) void this.finishRecording()
      return
    }

    // A swipe straight after the tap that sends means to hurry it, not to throw the message away.
    if (way && this.confirming && this.recorder.busy) { if (!repeat) this.keepTap(); return }
    if (this.recorder.paused) {
      // The menu, with Discard in it, opens with a tap and a hold: that tap must not send.
      if (any(T.CLICK_EVENT)) { if (!this.confirming) this.tapRecording(() => { if (this.recorder.paused) return this.stopAndSend() }); return }
      // With replies read aloud, a swipe reads the recording back to you.
      if (way && this.canHear) { if (!repeat) void this.hearRecording(); return }
      // In review, a swipe never discards: in a thread (or on a page) it scrolls so you can read back while you think.
      if (this.finished) {
        if (!way || (this.screen !== 'thread' && !(this.screen === 'list' && this.page && isThreadPage(this.page)))) return
      } else {
        // One just after a notification was meant for that, like a double tap.
        if (way && now - this.coveredAt >= COVERED_MS) void this.cancelRecording('Recording discarded.')
        return
      }
    }

    // A hands-free recording: tap sends, or stops it for review. Swipes are ignored so a stray one cannot lose it.
    if (this.latched && this.recorder.busy) {
      if (any(T.CLICK_EVENT) && !this.confirming) this.tapRecording(() => { if (this.latched && this.recorder.busy) return this.finishRecording() })
      return
    }

    if (any(T.CLICK_EVENT)) {
      if (this.confirming) return
      this.keepTap()
      if (this.screen === 'status' && this.fleet.state.phase === 'unpaired') { void this.fleet.startDemo(); return }
      if (speaker.busy && this.tapPauses) {
        speaker.togglePause().catch(error => void this.showNotice(error, 6000))
        return
      }
      if (this.screen === 'list' && this.page === 'usage') void this.tapUsage()
      else if (this.screen === 'list' && this.onCards) void this.tapDashboard()
      else if (this.screen === 'list' && this.page === 'tasks') void this.tapTasks()
      else if (this.screen === 'list' && this.page && isThreadPage(this.page)) { this.pageTop = 0; void this.renderList() }
      else if (this.screen === 'list') this.openCursor()
      else if (this.screen === 'answer') { if (this.answering !== this.answer && Date.now() >= this.ignoreTapsUntil) void this.chooseAnswer() }
      else if (this.screen === 'compose') {
        const fields = this.composeFields()
        if (fields.length < 2 || this.recorder.busy || this.sending) return
        const at = fields.indexOf(fields.includes(this.composeField) ? this.composeField : 'project')
        this.composeField = fields[(at + 1) % fields.length]
        void this.renderCompose()
      }
      else if (this.screen === 'image') this.viewer?.tap()
      // Tap in a thread: answer what the agent is asking, jump back to the newest message, or look at the pictures.
      else if (this.screen === 'thread') {
        // A tap that bounced must not answer it unread.
        if (this.scroll.following && this.live.requests[0]) this.guardTaps(this.openAnswer(this.live.requests[0]), OPENED_GUARD_MS)
        else if (this.scroll.following && this.pictures?.list.length) this.openPictures(true)
        else {
          // A hold after it opens the menu, whose "Read from here" is about where you were.
          const { scroll, current } = this
          const back = () => {
            if (this.screen !== 'thread' || !current || !this.current || keyOf(this.current) !== keyOf(current)) return
            this.scroll = scroll
            return this.renderThread()
          }
          this.afterTap(back)
          this.scroll = jumpToBottom(this.scroll)
          void this.renderThread()
        }
      }
      return
    }

    if (way) {
      const up = way === 'up'
      const by = this.fleet.state.settings.scrollBy
      // One swipe is one step. Reading line by line, a repeat only scrolls a little further.
      if (repeat && !(this.screen === 'thread' && by === 'line')) return
      // Scrolling by hand takes over from the voice; it keeps reading.
      this.follow = null
      const pageStep = (up ? -1 : 1) * swipeStep(by, BODY_ROWS)
      if (this.screen === 'list' && this.onCards) this.swipeCards(up ? -1 : 1)
      else if (this.screen === 'list' && (this.page === 'usage' || this.page === 'tasks')) {
        if (this.confirming) return
        this.armed = null
        const { length } = this.page === 'tasks' ? this.taskList() : this.usageList()
        if (length) this.pageCursor = (this.pageCursor + (up ? -1 : 1) + length) % length
        void this.renderList()
      } else if (this.screen === 'list' && this.page && isThreadPage(this.page)) {
        this.pageTop = Math.max(0, this.pageTop + (by === 'page' ? pageStep : up ? -1 : 1))
        void this.renderList()
      } else if (this.screen === 'list') this.moveCursor(up ? -1 : 1)
      else if (this.screen === 'image') this.viewer?.swipe(up ? -1 : 1)
      else if (this.screen === 'answer' && this.answer) {
        if (this.answering === this.answer) return // the box stays on the answer that is on its way
        const a = this.answer
        const view = this.answerView()!
        const { length } = this.answerRows(view)
        if (a.reading !== null) a.reading += (up ? -1 : 1) * swipeStep(by, BODY_ROWS)
        else if (length) a.cursor = (a.cursor + (up ? -1 : 1) + length) % length
        void this.renderAnswer()
      }
      else if (this.screen === 'compose' && !this.recorder.busy && !this.sending) {
        const fields = this.composeFields()
        const field = fields.includes(this.composeField) ? this.composeField : 'project'
        this.composeField = field
        const step = up ? -1 : 1
        void (field === 'machine' ? this.cycleComposeMachine(step) : field === 'model' ? this.cycleComposeModel(step) : this.cycleComposeProject(step))
      }
      else if (this.screen === 'thread') {
        const total = this.chat().length
        const step = swipeStep(by, THREAD_BODY_ROWS)
        this.scroll = up ? scrollOlder(this.scroll, total, THREAD_BODY_ROWS, step) : scrollNewer(this.scroll, total, THREAD_BODY_ROWS, step)
        // Scrolling should feel immediate, not wait for the batched redraw.
        void this.renderThread()
      }
    }
  }
}
