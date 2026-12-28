import { FULL_W, MARK, type Mark } from './screens'
import { clipWidth, fitWidth, LINE_PX, SAFETY_PX, textWidth } from './font'
import { HEAD_H } from './heading'

/**
 * One layout for every screen, top to bottom: the heading strip, the card, the rows under it, and the line
 * at the bottom.
 *
 *   [2 need you]  ▶ 1 working                    9:41
 *   ╭───────────────────────────────────────────────╮
 *   │ ★ Migrate billing to v2 API      studio       │
 *   │   Needs you: Run a command?                   │
 *   ╰───────────────────────────────────────────────╯
 *     ★ Pick a charting library        needs you
 *     ▶ Fix flaky checkout e2e test    working 3m
 *       Release notes for 2.4          done 25m
 *     tap: answer · hold: talk         1 of 4
 *
 * The card never moves: it holds what a tap acts on, and swiping passes the rows through it. So your eyes stay
 * in one place, and a swipe only changes texts. Moving a frame would mean drawing the whole page again.
 *
 * What stands on the right starts at one line down the screen. It is not set against the right edge: the
 * glasses cannot align text, and padding it out with spaces leaves a ragged column, because their typeface
 * fits letters into each other by a pixel or two.
 */

/** Container ids and names, shared by all screens; each uses some of them. */
export const C = {
  head: [1, 'head'], side: [2, 'side'], status: [3, 'status'], body: [4, 'body'], bar: [5, 'bar'], selected: [6, 'selected'], input: [7, 'input'],
  prompt: [8, 'prompt'], thumb: [9, 'thumb'], rows: [15, 'rows'], quiet: [16, 'quiet'], sides: [17, 'sides'],
} as const
export type Slot = keyof typeof C

export interface Box { slot: Slot; x: number; y: number; w: number; h: number; text: string; brightness: number; card?: boolean }

/** Text brightness, 0 (dimmest) to 4: what is chosen, what to read, and the rest. */
export const DIM = 2
export const MID = 3
export const BRIGHT = 4

/** Space at the left and right edge. Marks and the first letters of every screen start here. */
export const EDGE = 10
export const INNER_W = FULL_W - 2 * EDGE
/** Where the rows of a screen start, and how many fit above the bottom line. */
export const BODY_Y = HEAD_H + 6
export const BODY_ROWS = 8
export const STATUS_Y = BODY_Y + BODY_ROWS * LINE_PX + 4

/** Where the right column starts, counted from EDGE, and how wide it is. */
const COLUMN = 416
const COLUMN_W = INNER_W - COLUMN
const COLUMN_GAP = 10
/** The most a text on the right may take of a line. */
const MAX_SIDE = Math.round((INNER_W * 2) / 3)

/** A card's border and the padding inside it. */
export const CARD = { border: 2, pad: 8 }
const CARD_INSET = CARD.border + CARD.pad

const SPACE_W = textWidth(' ')
const padTo = (text: string, px: number) => text + ' '.repeat(Math.max(1, Math.round((px - textWidth(text)) / SPACE_W)))

/** A state of a thread, `add` for "+", or a sign of its own such as a checkbox. */
export type Sign = Mark | 'add' | '●' | '■' | '□' | null | undefined
const glyph = (sign: Sign) => (!sign ? '' : sign === 'add' ? ' +' : sign in MARK ? MARK[sign as Mark] : sign)
/** Room for a sign. Titles line up under each other whether or not they have one. */
export const MARK_W = textWidth(`${MARK.ask} `)

/** A title after its sign, cut to `px`. */
const signed = (sign: Sign, text: string, px: number, signs: boolean, indent = 0) => {
  const start = ' '.repeat(indent) + (signs ? padTo(glyph(sign), MARK_W) : '')
  return start + fitWidth(text, px - textWidth(start))
}

/** `side` in the right column after `left`; one too wide for that against the right edge, and then `left` gives way. */
export function sided(left: (px: number) => string, side: string | undefined): string {
  if (!side) return left(INNER_W)
  return textWidth(side) > COLUMN_W - SAFETY_PX ? atEdge(left, side) : padTo(left(COLUMN - COLUMN_GAP + SAFETY_PX), COLUMN) + fitWidth(side, COLUMN_W)
}
/** `side` against the right edge, cut if it would leave `left` less than a third of the line. */
function atEdge(left: (px: number) => string, side: string): string {
  const cut = fitWidth(side, MAX_SIDE + SAFETY_PX)
  const at = INNER_W - SAFETY_PX - textWidth(cut)
  return padTo(left(at - COLUMN_GAP + SAFETY_PX), at) + cut
}

export interface CardText { mark?: Sign; title: string; side?: string; detail: string[] }
export interface RowLine { mark?: Sign; title: string; side?: string; indent?: boolean }

export interface Stack {
  /** Read before choosing: a question, or what to do here. */
  prompt?: string[]
  card: CardText
  /** Lines in the card, the title included. The same for everything that can be in it, so it keeps its size. */
  cardRows: number
  rows: RowLine[]
  /** No signs on this screen, so no room is kept for them. */
  plain?: boolean
  /** Takes the place of the rows: the words you are saying. */
  spoken?: string[]
  status: { text: string; brightness: number; side?: string }
}

const cardBottom = (promptRows: number, cardRows: number, gap: number) => BODY_Y + (promptRows && promptRows * LINE_PX + gap) + cardRows * LINE_PX + 2 * CARD_INSET + 5
const rowsWith = (promptRows: number, cardRows: number, gap: number) => Math.max(0, Math.floor((STATUS_Y - cardBottom(promptRows, cardRows, gap)) / LINE_PX))
/** How many rows fit under a card of `cardRows` lines with `promptRows` lines above it. */
export const rowsUnder = (cardRows: number, promptRows = 0) => rowsWith(promptRows, cardRows, TIGHT)
/** Between a prompt and the card: more where that does not cost a row. */
const TIGHT = 4
const LOOSE = 10
const gapFor = (promptRows: number, cardRows: number) => (rowsWith(promptRows, cardRows, LOOSE) === rowsUnder(cardRows, promptRows) ? LOOSE : TIGHT)

/** The bottom line: what a gesture does here, or news. Its right end says where you are, and moves to the edge rather than have a gesture cut off. */
export function statusBox({ text, brightness, side }: Stack['status']): Box {
  const left = (px: number) => fitWidth(text, px)
  const line = side && left(COLUMN - COLUMN_GAP + SAFETY_PX) !== text ? atEdge(left, side) : sided(left, side)
  return { slot: 'status', x: EDGE, y: STATUS_Y, w: INNER_W, h: LINE_PX, text: line, brightness }
}

/** Width of a card's detail lines, which start under its title. */
export const detailWidth = (plain = false) => INNER_W - (plain ? 0 : MARK_W)

/** `key` names the layout: the same key means only texts changed. */
export function stackBoxes({ prompt = [], card, cardRows, rows, plain = false, spoken = [], status }: Stack): { key: string; boxes: Box[] } {
  const promptRows = prompt.length
  const gap = gapFor(promptRows, cardRows)
  const y = BODY_Y + (promptRows && promptRows * LINE_PX + gap)
  const room = rowsUnder(cardRows, promptRows)
  const under = { y: cardBottom(promptRows, cardRows, gap), h: room * LINE_PX }
  const shown = spoken.length ? [] : rows.slice(0, room)
  const indent = plain ? 0 : INDENT
  const row = (r: RowLine) => signed(r.mark, r.title, r.side ? COLUMN - COLUMN_GAP + SAFETY_PX : INNER_W, !plain, r.indent ? indent : 0)
  const boxes: Box[] = [
    ...(promptRows ? [{ slot: 'prompt' as const, x: EDGE, y: BODY_Y, w: INNER_W, h: promptRows * LINE_PX, text: prompt.join('\n'), brightness: MID }] : []),
    { slot: 'selected', x: 0, y, w: FULL_W, h: cardRows * LINE_PX + 2 * CARD_INSET, text: sided(px => signed(card.mark, card.title, px, !plain), card.side), brightness: BRIGHT, card: true },
    ...(cardRows > 1 ? [{
      slot: 'body' as const, x: FULL_W - EDGE - detailWidth(plain), y: y + CARD_INSET + LINE_PX, w: detailWidth(plain), h: (cardRows - 1) * LINE_PX,
      text: card.detail.slice(0, cardRows - 1).map(l => clipWidth(l, detailWidth(plain))).join('\n'), brightness: MID,
    }] : []),
    ...(room ? [
      { slot: 'rows' as const, x: EDGE, w: INNER_W, ...under, text: spoken.length ? spoken.slice(-room).join('\n') : shown.map(row).join('\n'), brightness: spoken.length ? BRIGHT : DIM },
      { slot: 'sides' as const, ...rightColumn, ...under, text: shown.map(r => (r.side ? fitWidth(r.side, COLUMN_W) : '')).join('\n'), brightness: DIM },
    ] : []),
    statusBox(status),
  ]
  return { key: `${promptRows}:${cardRows}:${plain}`, boxes }
}
/** Spaces before a thread of an open group. */
const INDENT = 5

/** Lines with something on the right, as the texts of two containers side by side. */
export function columns(lines: Array<{ left: string; right?: string }>): { left: string; right: string } {
  return {
    left: lines.map(l => clipWidth(l.left, l.right ? COLUMN - COLUMN_GAP + SAFETY_PX : INNER_W)).join('\n'),
    right: lines.map(l => (l.right ? fitWidth(l.right, COLUMN_W) : '')).join('\n'),
  }
}
/** Where the right column of a text at EDGE stands. */
export const rightColumn = { x: EDGE + COLUMN, w: COLUMN_W }

/** Wraps around, so the first and last of a few choices are one swipe apart. */
export const around = <T,>(list: T[], at: number): T[] => [...list.slice(at + 1), ...list.slice(0, at)]
