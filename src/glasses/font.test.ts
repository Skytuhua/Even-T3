import { describe, expect, it } from 'vitest'
import { clipWidth, fitWidth, renderable, SAFETY_PX, textWidth, wrapWidth } from './font'

describe('font metrics', () => {
  it('sums measured advances', () => {
    expect(textWidth('il')).toBe(9)
    expect(textWidth('mm')).toBe(32)
    expect(textWidth('●')).toBe(20)
  })
  it('treats unknown glyphs as full-width', () => {
    expect(textWidth('日')).toBe(20)
  })
  it('swaps glyphs the font drops', () => {
    expect(renderable('use `npm`')).toBe("use 'npm'")
  })
})

describe('what the font can show', () => {
  it.each([
    ['✅ Tests pass', '√ Tests pass'], ['❌ failed ⚠️ careful', '× failed (!) careful'], ['☐ todo ☑ done', '□ todo √ done'],
    ['🟢 up ⭐ star ➜ next', '● up ★ star → next'], ['a‑b‣c', 'a-b•c'], ['Ship it 🚀', 'Ship it '], ['🚀 Ship 👩‍👩‍👧‍👦 it 🇳🇱 ❤️', 'Ship it NL ♥'],
    ['cafe\u0301', 'café'], ['soft\u00adhyphen', 'softhyphen'], ['ĉu ŝi', 'cu si'], ['▶ go © 2026', '▶ go © 2026'], ['中文 Привет ñ', '中文 Привет ñ'],
  ])('shows %s as %s', (text, shown) => { expect(renderable(text)).toBe(shown) })
  it('knows how wide accented letters are, so a line is not cut early', () => {
    expect(textWidth('éüñ')).toBe(textWidth('eun'))
    expect(textWidth('Привет')).toBeLessThan(6 * 15)
  })
})

describe('fitWidth', () => {
  it('leaves headroom at the end of the line', () => {
    expect(textWidth(fitWidth('a'.repeat(100), 120))).toBeLessThanOrEqual(120 - SAFETY_PX)
  })
  it('keeps text that fits', () => {
    expect(fitWidth('hello', 200)).toBe('hello')
  })
  it('truncates with an ellipsis inside the budget', () => {
    const out = fitWidth('a'.repeat(100), 120)
    expect(out.endsWith('…')).toBe(true)
    expect(textWidth(out)).toBeLessThanOrEqual(120)
  })
})

describe('one line', () => {
  it('stays one line when the text has several', () => {
    expect(clipWidth('Fix it\n  now', 576)).toBe('Fix it now')
    expect(fitWidth('Fix it\n  now', 576)).toBe('Fix it now')
  })
})

describe('wrapWidth', () => {
  it('breaks a text without spaces, however long, and keeps all of it', () => {
    const text = 'abcdefghij'.repeat(20_000)
    const started = performance.now()
    const lines = wrapWidth(`see ${text} end`, 400)
    expect(performance.now() - started).toBeLessThan(1000)
    expect(lines[0]).toBe('see')
    expect(lines.join('').replace(/^see| end$/g, '')).toBe(text)
    for (const line of lines) expect(textWidth(line)).toBeLessThanOrEqual(400 - SAFETY_PX)
  })
  it('never produces a line wider than the budget', () => {
    const text = 'The quick brown fox jumps over the lazy dog. WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW and more words here.'
    for (const line of wrapWidth(text, 200)) expect(textWidth(line)).toBeLessThanOrEqual(200)
  })
  it('fills lines rather than breaking early', () => {
    const lines = wrapWidth('aaa bbb ccc ddd', textWidth('aaa bbb') + SAFETY_PX)
    expect(lines).toEqual(['aaa bbb', 'ccc ddd'])
  })
  it('keeps blank lines between paragraphs', () => {
    expect(wrapWidth('one\n\ntwo', 300)).toEqual(['one', '', 'two'])
  })
})
