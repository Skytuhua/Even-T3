import { useEffect, useRef, useState } from 'react'
import { Button } from 'even-toolkit/web/button'
import type { Fleet } from '../../fleet'
import { DEFAULT_PERMISSIONS, pairingLinks, parsePairing, type PairPermissions } from '../../t3/pairing'
import { GrowingTextarea, Permissions, ToggleRow } from '../ui'

interface Result { link: string; name: string; state: 'waiting' | 'busy' | 'ok' | 'failed'; text: string }

/** Which computer a link is for, before it has said its name. */
function hostOf(link: string): string {
  try { return new URL(parsePairing(link).origin).host } catch { return 'This link' }
}

/**
 * Pairs every computer whose pairing link is pasted, one after another, and says how each went.
 * `onStart` lets the page keep this open once the first computer is in; `onDone` closes it. `canLeave`:
 * this is the first page and a computer is connected, so Done has to show whatever the last links did.
 */
export function PairLinks({ fleet, canLeave, onStart, onDone }: { fleet: Fleet; canLeave: boolean; onStart: () => void; onDone: () => void }) {
  const [text, setText] = useState('')
  const [permissions, setPermissions] = useState<PairPermissions>(DEFAULT_PERMISSIONS)
  const [results, setResults] = useState<Result[]>([])
  const [error, setError] = useState('')
  const busy = results.some(r => r.state === 'waiting' || r.state === 'busy')
  const links = pairingLinks(text)
  const left = useRef(false)
  useEffect(() => {
    left.current = false
    return () => { left.current = true }
  }, [])

  const connect = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    if (!links.length) return setError('No pairing link in there. In T3, use Copy next to the link.')
    onStart()
    const list = links.map((link): Result => ({ link, name: hostOf(link), state: 'waiting', text: 'Waiting' }))
    const say = (at: number, change: Partial<Result>) => { list[at] = { ...list[at], ...change }; setResults([...list]) }
    setResults([...list])
    for (const [at, { link }] of list.entries()) {
      say(at, { state: 'busy', text: 'Connecting…' })
      try {
        say(at, { name: await fleet.pair(link, '', permissions), state: 'ok', text: 'Connected' })
      } catch (e) {
        say(at, { state: 'failed', text: e instanceof Error ? e.message : 'Could not connect.' })
      }
    }
    // Used links go. One that failed stays, to try again or replace, and so does what was added meanwhile.
    const used = new Set(list.filter(r => r.state === 'ok').map(r => r.link))
    setText(now => now.split('\n').flatMap(line => {
      const inLine = pairingLinks(line)
      return inLine.some(link => used.has(link)) ? inLine.filter(link => !used.has(link)) : line.trim() ? line : []
    }).join('\n'))
    // The results went with the page, so say on every page what still needs doing.
    const failed = list.filter(r => r.state === 'failed')
    if (left.current && failed.length) fleet.setNotice([fleet.state.notice, ...failed.map(r => `${r.name} is not connected. ${r.text}`)].filter(Boolean).join('\n'))
  }

  return (
    <form onSubmit={e => void connect(e)} autoComplete="off" className="bg-surface">
      <div className="space-y-3 px-4 py-3">
        <ol className="mt-0 mb-3 list-decimal space-y-1 pl-5 text-[13px] text-text-dim">
          <li>On each computer, open T3, then Settings, then Sharing &amp; access.</li>
          <li>Turn on T3 Connect there, which works from anywhere. If you use Tailscale, you can turn on Tailscale HTTPS instead.</li>
          <li>Choose Create link for that address, and copy it.</li>
          <li>Paste the links here, all at once if you like. Each works once, for 5 minutes.</li>
        </ol>
        <GrowingTextarea value={text} onChange={e => setText(e.target.value)} rows={3} placeholder="Pairing links, one per line" aria-label="Pairing links" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
      </div>
      <ToggleRow
        label="Find my other computers"
        hint="If a computer is linked to your others in T3, they show up here to add with one tap. Lets this app make pairings on it (access:read and access:write)."
        checked={!!permissions.linked}
        onChange={linked => setPermissions({ ...permissions, linked })}
      />
      <div className="space-y-3 px-4 py-3">
        <Permissions value={permissions} onChange={setPermissions} simple />
        <Button type="submit" className="w-full" disabled={busy || !text.trim()}>{busy ? 'Connecting…' : links.length > 1 ? `Connect ${links.length} computers` : 'Connect'}</Button>
        {error && <p role="alert" className="m-0 text-[13px] text-negative">{error}</p>}
        {results.length > 0 && (
          <ul aria-label="Pairing results" className="m-0 list-none space-y-2 p-0 text-[13px]">
            {results.map(r => (
              <li key={r.link}>
                <span className="block break-words">{r.name}</span>
                <span className={`block break-words ${r.state === 'ok' ? 'text-positive' : r.state === 'failed' ? 'text-negative' : 'text-text-dim'}`}>{r.text}</span>
              </li>
            ))}
          </ul>
        )}
        {!busy && (canLeave || results.some(r => r.state === 'ok')) && <Button type="button" variant="secondary" className="w-full" onClick={onDone}>Done</Button>}
      </div>
    </form>
  )
}
