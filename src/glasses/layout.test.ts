import { describe, expect, it } from 'vitest'
import { LINE_PX, SAFETY_PX, textWidth } from './font'
import { around, BODY_Y, columns, detailWidth, EDGE, INNER_W, rightColumn, rowsUnder, sided, stackBoxes, STATUS_Y, statusBox, type Box, type Stack } from './layout'

const HINT = { text: 'tap: open · hold: talk', brightness: 2, side: '1 of 12' }
const long = 'a very long title that goes on and on '.repeat(4)
const stack = (over: Partial<Stack> = {}): Stack => ({
  card: { mark: 'ask', title: 'Migrate billing', side: 'studio', detail: ['Needs you: Run a command?', 'app'] }, cardRows: 3,
  rows: Array.from({ length: 9 }, (_, i) => ({ mark: i ? null : 'run' as const, title: `Thread ${i}`, side: 'done 2h' })), status: HINT, ...over,
})
const get = (boxes: Box[], slot: Box['slot']) => boxes.find(b => b.slot === slot)!
/** Where a card's inside or a text's first line is. */
const bottom = (b: Box) => b.y + b.h

describe('the layout every screen shares', () => {
  it('puts the card, the rows and the bottom line below each other without overlap, for any shape', () => {
    for (const promptRows of [0, 1, 2, 3, 4, 5]) for (const cardRows of [1, 2, 3, 4, 7]) {
      if (promptRows + cardRows > 7) continue
      const { boxes } = stackBoxes(stack({ prompt: Array(promptRows).fill('Which one?'), cardRows }))
      const card = get(boxes, 'selected')
      const above = get(boxes, 'prompt')
      const under = get(boxes, 'rows')
      if (above) expect(bottom(above)).toBeLessThanOrEqual(card.y)
      expect(above?.y ?? card.y).toBe(BODY_Y)
      if (under) expect(bottom(card)).toBeLessThanOrEqual(under.y)
      expect(bottom(under ?? card)).toBeLessThanOrEqual(STATUS_Y)
      expect(under ? under.text.split('\n').length : 0).toBe(Math.min(9, rowsUnder(cardRows, promptRows)))
      expect(bottom(get(boxes, 'status'))).toBeLessThanOrEqual(288)
    }
  })
  it('shows four more threads under a thread', () => {
    expect(rowsUnder(3)).toBe(4)
  })
  it('keeps every line within the screen, whatever its texts', () => {
    const { boxes } = stackBoxes(stack({
      card: { mark: 'ask', title: long, side: 'the computer in the office', detail: [long, long] },
      rows: Array.from({ length: 4 }, () => ({ mark: 'run' as const, title: long, side: 'free in 13h 59m and more', indent: true })), status: { text: long, brightness: 2, side: '12 of 40' },
    }))
    for (const box of boxes) for (const line of box.text.split('\n')) expect(textWidth(line), line).toBeLessThanOrEqual(box.w - SAFETY_PX + 4)
    // Both ends of the card's title survive.
    expect(get(boxes, 'selected').text).toMatch(/^★ .*… +the computer in the office$/)
  })
  it('leaves room for the title beside a computer with a very long name', () => {
    const line = sided(() => 'Migrate billing', 'the big computer that stands in the corner of the office upstairs, third floor')
    expect(line).toMatch(/^Migrate billing +the big computer .*…$/)
    expect(textWidth(line)).toBeLessThanOrEqual(INNER_W - SAFETY_PX + 4)
  })
  it('moves where you are to the edge when the bottom line needs its room for a gesture', () => {
    const text = 'tap: next question · hold: say it · double tap: thread'
    expect(statusBox({ text, brightness: 2, side: '3 of 4' }).text).toMatch(/^tap: next question · hold: say it · double tap: thread +3 of 4$/)
    expect(textWidth(statusBox({ text, brightness: 2, side: '3 of 4' }).text)).toBeLessThanOrEqual(INNER_W - SAFETY_PX + 4)
  })
  it('starts titles at one line down the screen, with or without a sign', () => {
    const { boxes } = stackBoxes(stack({ rows: [{ mark: 'run', title: 'X', side: 'a' }, { mark: null, title: 'X', side: 'b' }, { mark: 'add', title: 'X' }, { mark: 'run', title: 'X', indent: true }] }))
    const starts = get(boxes, 'rows').text.split('\n').map(line => textWidth(line.slice(0, line.indexOf('X'))))
    for (const start of starts.slice(0, 3)) expect(Math.abs(start - starts[0])).toBeLessThanOrEqual(3)
    expect(starts[3]).toBeGreaterThan(starts[0] + 15)
    // The card's details start under its title.
    const body = get(boxes, 'body')
    expect(Math.abs(body.x - EDGE - starts[0])).toBeLessThanOrEqual(3)
  })
  it('puts what stands on the right in a column of its own, row for row', () => {
    const { boxes } = stackBoxes(stack({ rows: [{ title: 'A', side: 'needs you' }, { title: 'B' }, { title: 'C', side: 'done 2h' }] }))
    const [rows, sides] = [get(boxes, 'rows'), get(boxes, 'sides')]
    expect(sides.text.split('\n')).toEqual(['needs you', '', 'done 2h'])
    expect([sides.y, sides.h]).toEqual([rows.y, rows.h])
    expect(sides.x).toBe(rightColumn.x)
    // The card and the bottom line pad to the same column.
    for (const text of [sided(() => 'Allow', '1 of 3'), statusBox(HINT).text]) {
      expect(Math.abs(textWidth(text.slice(0, text.indexOf('1 of'))) + EDGE - rightColumn.x)).toBeLessThanOrEqual(3)
    }
    expect(columns([{ left: 'CPU 19%' }, { left: 'Next run', right: 'in 9m' }])).toEqual({ left: 'CPU 19%\nNext run', right: '\nin 9m' })
  })
  it('keeps a layout while only its texts change, so a swipe never draws the page again', () => {
    const { key } = stackBoxes(stack())
    expect(stackBoxes(stack({ rows: [], card: { title: 'Other', detail: [] }, status: { text: 'x', brightness: 3 } })).key).toBe(key)
    expect(stackBoxes(stack({ spoken: ['You: hello'] })).key).toBe(key)
    expect(stackBoxes(stack({ cardRows: 2 })).key).not.toBe(key)
  })
  it('gives the rows to the words you are saying, the newest ones if they do not all fit', () => {
    const { boxes } = stackBoxes(stack({ spoken: Array.from({ length: 9 }, (_, i) => `line ${i}`) }))
    expect(get(boxes, 'rows')).toMatchObject({ text: 'line 5\nline 6\nline 7\nline 8', brightness: 4 })
    expect(get(boxes, 'sides').text).toBe('')
  })
  it('keeps no room for signs on a screen without them', () => {
    const { boxes } = stackBoxes(stack({ plain: true, card: { title: 'Allow', detail: ['Once'] }, cardRows: 2, rows: [{ title: 'Deny' }] }))
    expect([get(boxes, 'selected').text, get(boxes, 'rows').text]).toEqual(['Allow', 'Deny'])
    expect(get(boxes, 'body').x).toBe(EDGE)
    expect(detailWidth(true)).toBe(INNER_W)
  })
  it('counts on the glasses\' line height', () => {
    expect(get(stackBoxes(stack()).boxes, 'rows').h % LINE_PX).toBe(0)
  })
})

describe('the wheel', () => {
  it('has what comes next under the card, and goes round', () => {
    expect(around(['a', 'b', 'c', 'd'], 1)).toEqual(['c', 'd', 'a'])
    expect(around(['a'], 0)).toEqual([])
  })
})
