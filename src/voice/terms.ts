/** Names a general speech model mishears, for the ones you are likely to say. */

/** Words said at T3 whatever the project. */
const COMMON = ['T3 Code', 'Claude', 'Codex', 'GitHub', 'TypeScript', 'localhost']
const MAX_TERMS = 40
/** Deepgram refuses a request with more than 500 tokens of names. Its count is not ours, so this stays well under. */
const MAX_COST = 400

/** At most this many tokens: a token is at least two plain letters, while other scripts may take a few for one. */
const cost = (term: string) => [...term].reduce((sum, c) => sum + (c < '\x80' ? 0.5 : 3), 1)

/** The words of a title that look like names (`useAuth`, `v2.1`, `README`), not its ordinary words. */
export const namesIn = (title: string): string[] =>
  title.split(/[\s,;:()"'“”]+/).map(w => w.replace(/[.?!]+$/, '')).filter(w => /[a-z][A-Z]|[A-Z]{2}|\d|[\w][-_.][\w]/.test(w))

/** What Deepgram is told to listen for: project names whole, names from thread titles, then the common ones. */
export function keyTerms(projects: string[], titles: string[]): string[] {
  const kept: string[] = []
  const seen = new Set<string>()
  let spent = 0
  for (const raw of [...projects, ...titles.flatMap(namesIn), ...COMMON]) {
    // Commas, semicolons and colons mean something to Deepgram, which then ignores the name.
    const term = raw.replace(/[\s,;:]+/g, ' ').trim().slice(0, 50)
    const key = term.toLowerCase()
    if (term.length < 3 || seen.has(key) || kept.length === MAX_TERMS || spent + cost(term) > MAX_COST) continue
    seen.add(key)
    kept.push(term)
    spent += cost(term)
  }
  return kept
}
