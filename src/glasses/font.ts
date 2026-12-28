/**
 * Advance widths (px) of the G2 firmware font, measured from the Even Hub simulator by rendering
 * each glyph 20 times (tools/calibrate.html). Line pitch is 27 px, so the 288 px screen holds 10 rows.
 * Glyphs not listed are assumed to be full-width symbols; a 0 means the font drops the glyph.
 */
const WIDTHS: Record<string, number> = {" ": 5, "!": 4, "\"": 6, "#": 14, "$": 12, "%": 14, "&": 15, "'": 4, "(": 6, ")": 6, "*": 8, "+": 10, ",": 5, "-": 10, ".": 5, "/": 5, "0": 12, "1": 7, "2": 11, "3": 12, "4": 12, "5": 12, "6": 12, "7": 12, "8": 12, "9": 12, ":": 4, ";": 5, "<": 10, "=": 10, ">": 10, "?": 12, "@": 17, "A": 13, "B": 12, "C": 11, "D": 12, "E": 10, "F": 10, "G": 12, "H": 12, "I": 5, "J": 8, "K": 12, "L": 9, "M": 16, "N": 12, "O": 12, "P": 12, "Q": 12, "R": 12, "S": 11, "T": 10, "U": 12, "V": 13, "W": 16, "X": 13, "Y": 13, "Z": 12, "[": 7, "\\": 5, "]": 7, "^": 10, "_": 9, "`": 0, "a": 11, "b": 11, "c": 10, "d": 11, "e": 10, "f": 7, "g": 11, "h": 11, "i": 5, "j": 5, "k": 9, "l": 4, "m": 16, "n": 11, "o": 10, "p": 11, "q": 11, "r": 7, "s": 10, "t": 6, "u": 11, "v": 11, "w": 15, "x": 11, "y": 11, "z": 9, "{": 8, "|": 4, "}": 8, "~": 16, "●": 20, "○": 20, "■": 20, "□": 20, "★": 20, "☆": 20, "▲": 20, "△": 20, "▶": 20, "▷": 20, "▼": 20, "▽": 20, "◀": 20, "◁": 20, "━": 20, "─": 20, "│": 20, "┃": 20, "█": 20, "▇": 20, "▆": 20, "▅": 20, "▄": 20, "▃": 20, "▂": 20, "▁": 20, "╭": 20, "╮": 20, "╯": 20, "╰": 20, "·": 5, "…": 10, "—": 15, "–": 15}

/** The same for the rest of the letters and signs it has, by width: accents, Greek, Cyrillic, punctuation, arrows. */
const MORE: Record<number, string> = {
  4: 'Ι',
  5: '¡¦ÌÍìíĮįİıĺļІіїј‘’‚′',
  6: '¹ľłţťŧίι',
  7: '°ÎÏîïĨĩĪīŀŕŗřΪЇ',
  8: 'ª²³ºĳ“”″‹›',
  9: 'ķĹĻĽĿŁźżžτгѓ„•',
  10: '±ÈÉÊË×çèéêëòóôõö÷ćċčĒēĖėĘęĚěōőśşšŢŤŦΓΕΤέγδεζκνξοςЃЈГкќџ∏√≠',
  11: '¤§ÇßàáâãäåñøùúûüýþÿāăąĆĊČďđğġģĲńņňŋŚŞŠũūůűųŷΞΣάήΰαβημπρσυφχезопстухэяёєѕў∑≤≥',
  12: '¢¥«¬»¿ÐÑÒÓÔÕÖÙÚÛÜÞðĎĐĞĠĢħĶŃŅŇŊŌŐŔŖŘŨŪŮŰŲŹŻŽΒΖΗΚΝΠΡθλЁЅЕЗТЧабвдийлнрцчьђћ†‡∂≈',
  13: '£®ÀÁÂÃÄÅØÝĀĂĄŶŸΑΔΘΛΟΥΧΫψωЄЌЎАБВКНПРСУХЦЬЭЯжфъ↖↗↘↙',
  14: 'ĦΦΨЏИЙЛОмшыю™↑↓↕',
  15: '¶¼½æœŵΩЂЋДЪщ€',
  16: '¾ŴΜМФШЫ',
  17: 'ŒЖЩЮ‰←→∞',
  18: '©Æљњ한',
  19: '↔',
  20: 'Њ‥⇒⇔┌┐└┘├┤┬┴┼═▒◆◇◎◯☎♠♣♥♪中日本',
  21: 'Љ',
}
for (const [width, glyphs] of Object.entries(MORE)) for (const glyph of glyphs) WIDTHS[glyph] = Number(width)

export const LINE_PX = 27
/**
 * Headroom kept at the end of every line. The measured advances can run a few px short of what the
 * firmware draws over a long line, and a line that spills wraps and pushes everything below it down.
 */
export const SAFETY_PX = 14
const FALLBACK_PX = 20

export const charWidth = (char: string) => WIDTHS[char] ?? FALLBACK_PX

export function textWidth(text: string): number {
  let width = 0
  for (const char of text) width += charWidth(char)
  return width
}

/** What stands in for signs the font does not have, or has only as an empty box. */
const STAND_INS: Record<string, string> = {
  "'": '`', '  ': '\t', '√': '✅✓✔☑', '×': '❌❎✗✘✖✕☒', '(!)': '⚠⛔🚨', '□': '☐▫', '★': '⭐🌟', '♥': '❤', '♪': '♫🎵',
  '●': '🟢🔴🟡🟠🔵🟣⚪⚫◉', '→': '➜➡➔⇨', '←': '⬅⇐', '↑': '⬆⇧', '↓': '⬇⇩', '▶': '►▸', '◀': '◄◂', '▼': '▾', '▲': '▴',
  '•': '‣▪∙∘⋅', '-': '‐‑‒−', '—': '―', '│': '║', '▒': '░▓', 'μ': 'µ', 'Δ': '∆', s: 'ſ',
}
const SWAP = new Map(Object.entries(STAND_INS).flatMap(([to, from]) => [...from].map(sign => [sign, to] as const)))
/** Accents the font lacks. The letter under one says enough. */
const BARE = new Set('ĈĉĔĕĜĝĤĥĬĭĴĵŎŏŜŝŬŭЀЍѐѝ')
const PLAIN = /^[\n -_a-~]*$/
/** Joins and picks the look of an emoji, or marks where a word may break: nothing to see. */
const UNSEEN = /\u00ad|[\u200b-\u200f]|\u2060|\ufe0e|\ufe0f|\ufeff/g
const FLAG = /[\u{1f1e6}-\u{1f1ff}]/gu

/** The text with only what the font can show: another sign with the same meaning where there is one, no gap where there is none. */
export function renderable(text: string): string {
  if (PLAIN.test(text)) return text
  const swapped = [...text.normalize('NFC').replace(UNSEEN, '').replace(FLAG, letter => String.fromCharCode(letter.codePointAt(0)! - 0x1f1e6 + 65))]
    .map(char => SWAP.get(char) ?? (BARE.has(char) ? char.normalize('NFD')[0] : char)).join('')
  return swapped.replace(/(?:\p{Extended_Pictographic}|\p{Emoji_Modifier})+ ?/gu, run => {
    const shown = [...run].filter(char => char !== ' ' && char in WIDTHS).join('')
    return shown && run.endsWith(' ') ? `${shown} ` : shown
  })
}

/** Like `fitWidth`, but keeps runs of spaces, so space-padded columns stay lined up. */
export function clipWidth(text: string, widthPx: number): string {
  const clean = renderable(text).replace(/\s*\n\s*/g, ' ').replace(/\s+$/, '')
  return textWidth(clean) <= widthPx - SAFETY_PX ? clean : goesOn(clean, widthPx)
}

/** As much of `text` as fits with an `…` after it, which it always gets: there is more. */
export function goesOn(text: string, widthPx: number): string {
  const budget = widthPx - SAFETY_PX - charWidth('…')
  let out = ''
  let used = 0
  for (const char of text) {
    used += charWidth(char)
    if (used > budget) break
    out += char
  }
  return `${out.trimEnd()}…`
}

/** Truncates to `maxPx`, ending in an ellipsis when cut. */
export function fitWidth(text: string, widthPx: number): string {
  const clean = renderable(text).replace(/\s+/g, ' ').trim()
  return textWidth(clean) <= widthPx - SAFETY_PX ? clean : goesOn(clean, widthPx)
}

/** Word-wraps to lines no wider than `maxPx`, hard-breaking words that are longer than a line. */
export function wrapWidth(text: string, widthPx: number): string[] {
  const maxPx = widthPx - SAFETY_PX
  const lines: string[] = []
  for (const paragraph of renderable(text).split('\n')) {
    let line = ''
    let lineW = 0
    const space = charWidth(' ')
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      let rest = word
      let restW = textWidth(rest)
      if (restW > maxPx) {
        if (line) { lines.push(line); line = ''; lineW = 0 }
        rest = ''
        restW = 0
        for (const char of word) {
          if (rest && restW + charWidth(char) > maxPx) { lines.push(rest); rest = ''; restW = 0 }
          rest += char
          restW += charWidth(char)
        }
      }
      if (line && lineW + space + restW > maxPx) { lines.push(line); line = ''; lineW = 0 }
      line += (line ? ' ' : '') + rest
      lineW += (lineW ? space : 0) + restW
    }
    lines.push(line)
  }
  return lines
}
