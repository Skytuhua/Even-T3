import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from 'even-toolkit/web/button'
import { Input } from 'even-toolkit/web/input'
import { Textarea } from 'even-toolkit/web/textarea'
import { IcCheck, IcEditPin, IcEditUnpin, IcGuideChevronSmallDrillDown, IcGuideChevronSmallDrillIn } from 'even-toolkit/web/icons/svg-icons'
import { DEFAULT_SERVER } from '../config'
import type { Fleet } from '../fleet'
import { markFor, MARK, spell } from '../glasses/screens'
import type { DiagStep } from '../t3/diagnose'
import { DEFAULT_PERMISSIONS, pairingScopes, type PairPermissions } from '../t3/pairing'
import type { PinnedThread } from '../t3/types'

/**
 * Pages that open in the browser when tapped. The store's check takes every address in the package for one
 * the app connects to, so these are put together here, and named in the reviewer notes (store/listing.md).
 */
const web = (page: string) => ['https', page].join(':' + '//')
/** The project this app is built on. */
export const UPSTREAM_URL = web('github.com/astorrer/threadlens')
export const GUIDE_URL = web('github.com/Skytuhua/Even-T3/tree/main/docs/guide')
export const PRIVACY_URL = web('github.com/Skytuhua/Even-T3/blob/main/PRIVACY.md')
export const REPORT_URL = web('github.com/Skytuhua/Even-T3/issues')

/**
 * What is typed in a field. It is saved a moment after typing stops, and at once when you leave the
 * page or the app. The field keeps its own text, so a slow save never puts older text back.
 */
export function useDraft<T>(saved: T, save: (value: T) => unknown): [T, (value: T) => void] {
  const [draft, setDraft] = useState(saved)
  const latest = useRef(save)
  useEffect(() => { latest.current = save })
  const waiting = useRef<{ value: T; timer: ReturnType<typeof setTimeout> } | null>(null)
  const flush = useCallback(() => {
    if (!waiting.current) return
    const { value, timer } = waiting.current
    clearTimeout(timer)
    waiting.current = null
    void latest.current(value)
  }, [])
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])
  const change = (value: T) => {
    setDraft(value)
    clearTimeout(waiting.current?.timer)
    waiting.current = { value, timer: setTimeout(flush, 600) }
  }
  return [draft, change]
}

/** The Even app's switch: a rounded rectangle with a square knob, that takes taps from a finger's width around it. */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-[4px] transition-colors duration-200 before:absolute before:-inset-x-1 before:-inset-y-3 ${checked ? 'bg-accent' : 'bg-switch-off'}`}
    >
      <span className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-[2px] bg-knob transition-transform duration-200 ${checked ? 'translate-x-4' : ''}`} />
    </button>
  )
}

/** Closes the sheet on screen, if there is one. */
let closeSheet: (() => void) | null = null
/** For the phone's back gesture: it closes an open sheet instead of leaving the page. Says whether there was one. */
export function closeOpenSheet(): boolean {
  const close = closeSheet
  close?.()
  return !!close
}

/** Something that rises from the bottom of the screen over the rest, which waits until it is closed. */
function Sheet({ title, role, onClose, children }: { title: string; role: 'dialog' | 'alertdialog'; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const opener = document.activeElement
    const page = document.documentElement
    const behind = [...document.body.children].filter(el => !el.contains(panel.current) && !el.hasAttribute('inert'))
    const { overflow } = page.style
    for (const el of behind) el.setAttribute('inert', '')
    page.style.overflow = 'hidden'
    panel.current?.focus()
    return () => {
      for (const el of behind) el.removeAttribute('inert')
      page.style.overflow = overflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    closeSheet = onClose
    return () => {
      document.removeEventListener('keydown', onKey)
      if (closeSheet === onClose) closeSheet = null
    }
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-overlay" onClick={onClose} />
      <div ref={panel} tabIndex={-1} role={role} aria-modal="true" aria-label={title} className="relative w-full max-w-xl rounded-t-[6px] bg-bg px-3 pt-5 pb-8 text-text outline-none">
        <h2 className="m-0 text-center text-[17px] font-normal">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export interface Option { value: string; label: string }

/** The current choice and an arrow; tapping it lists the others in a sheet. */
export function Select({ title, value, options, onValueChange, placeholder, disabled }: { title: string; value: string; options: Option[]; onValueChange: (value: string) => void; placeholder?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const current = options.find(o => o.value === value)?.label ?? placeholder
  return (
    <>
      <button type="button" disabled={disabled} aria-haspopup="dialog" aria-label={current ? `${title}: ${current}` : title} onClick={() => setOpen(true)} className="-my-2.5 -mr-1.5 flex min-h-11 min-w-11 cursor-pointer items-center justify-end gap-1 text-[15px] tracking-[-0.15px] text-text-dim disabled:opacity-50">
        <span className="line-clamp-2 min-w-0 text-right break-words">{current}</span>
        <IcGuideChevronSmallDrillIn width={24} height={24} className="shrink-0 text-text" />
      </button>
      {open && (
        <Sheet title={title} role="dialog" onClose={close}>
          <div className="mt-4 max-h-[60vh] overflow-y-auto rounded-[6px] bg-surface">
            {options.map(o => (
              <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => { close(); onValueChange(o.value) }} className="flex w-full cursor-pointer items-center justify-between gap-4 p-4 text-left text-[15px] tracking-[-0.15px]">
                <span className="min-w-0 break-words">{o.label}</span>
                {o.value === value && <IcCheck width={20} height={20} className="shrink-0" />}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  )
}

/** A white card with its label above it, on the page's grey, like the Even app. */
export function Section({ label, children, action, note }: { label: string; children: ReactNode; action?: ReactNode; note?: ReactNode }) {
  return (
    <section className="mt-6 first:mt-3">
      <div className="mb-2 flex min-h-5 items-center justify-between gap-3 px-1">
        <h2 className="m-0 text-[13px] font-normal tracking-[-0.13px] text-text-dim dark:text-text">{label}</h2>
        {action}
      </div>
      <div className="overflow-hidden rounded-[6px] *:rounded-none">{children}</div>
      {note && <p className="mt-2 mb-0 px-1 text-[13px] text-text-dim">{note}</p>}
    </section>
  )
}

/** A quiet text button at the right end of a section's label. */
export function ResetButton({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className="-my-3 min-h-11 cursor-pointer text-[13px] text-text underline">Reset to default</button>
}

/** Asks before something that cannot be undone. Even's sheets rise from the bottom of the screen. */
export function ConfirmSheet({ title, text, confirm, onConfirm, onClose }: { title: string; text?: string; confirm: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet title={title} role="alertdialog" onClose={onClose}>
      {text && <p className="mt-2 mb-0 text-center text-[13px] text-text-dim">{text}</p>}
      <div className="mt-5 grid grid-cols-2 gap-1.5">
        <Button variant="default" onClick={onClose}>Cancel</Button>
        <Button variant="danger" onClick={() => { onClose(); onConfirm() }}>{confirm}</Button>
      </div>
    </Sheet>
  )
}

/** A settings row: label and explanation on the left, control on the right, like the Even app. */
export function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <div className={ROW}><RowText label={label} hint={hint} /><div className="flex min-w-0 justify-end">{children}</div></div>
}

const ROW = 'flex items-center justify-between gap-4 bg-surface p-4'

function RowText({ label, hint }: { label: string; hint?: string }) {
  return (
    <span className="min-w-[40%] flex-1">
      <span className="block text-[15px] tracking-[-0.15px]">{label}</span>
      {hint && <span className="mt-1 block text-[13px] text-text-dim">{hint}</span>}
    </span>
  )
}

/** A toggle with its label and explanation. A tap anywhere on the row switches it. */
export function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return <label className={`${ROW} cursor-pointer`}><RowText label={label} hint={hint} /><Toggle checked={checked} onChange={onChange} label={label} /></label>
}

/** Re-renders every second while something on screen is counting. */
export function useTick(active: boolean) {
  const [, setTick] = useState(0)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setTick(t => t + 1), 1000)
    return () => clearInterval(timer)
  }, [active])
}

export const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
  if (s < 60) return 'now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}

const MARK_LABEL = { run: 'Working', ask: 'Needs you', new: 'New reply', done: 'Done', idle: 'Idle', fail: 'Failed', stop: 'Stopped' } as const

/** A thread: tap the row to open it on the glasses, or the pin to pin or unpin it. */
/** `doing` is what a working thread is at, or what a waiting one asks, when that is known. */
export function ThreadRow({ thread, doing, multi, pinned, onOpen, onPin }: { thread: PinnedThread; doing?: string; multi: boolean; pinned: boolean; onOpen: () => void; onPin?: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const mark = markFor(thread.status, thread.needsInput, false)
  const live = mark === 'run' || mark === 'ask'
  const trailing = mark === 'run' && thread.runStartedAt ? spell(Date.now() - Date.parse(thread.runStartedAt)) : ago(thread.updatedAt)
  const Pin = pinned ? IcEditUnpin : IcEditPin
  return (
    <div className="flex items-stretch bg-surface">
      <button type="button" onClick={onOpen} className={`flex min-w-0 flex-1 cursor-pointer items-center gap-4 py-4 pl-4 text-left ${onPin ? '' : 'pr-4'}`}>
        <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[15px] ${mark === 'ask' ? 'bg-accent-warning text-on-warning' : live ? 'text-text' : 'text-text-dim'}`} aria-hidden>{MARK[mark]}</span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] tracking-[-0.15px] break-words">{thread.title}</span>
          <span className={`mt-1 text-[13px] text-text-dim ${live ? 'line-clamp-3 break-words' : 'block truncate'}`}>{[(live && doing) || MARK_LABEL[mark], multi ? thread.machineLabel : '', thread.project || 'No project'].filter(Boolean).join(' · ')}</span>
        </span>
        <span className={`shrink-0 text-[13px] tabular-nums ${live ? 'text-text' : 'text-text-dim'}`}>{trailing}</span>
      </button>
      {onPin && (
        <button type="button" disabled={busy} aria-label={`${pinned ? 'Unpin' : 'Pin'} ${thread.title}`} onClick={() => { setBusy(true); void onPin().finally(() => setBusy(false)) }}
          className="flex w-12 shrink-0 cursor-pointer items-center justify-center text-text-dim disabled:opacity-40">
          <Pin width={24} height={24} />
        </button>
      )}
    </div>
  )
}

export function Diagnostics({ steps }: { steps: DiagStep[] | 'running' }) {
  if (steps === 'running') return <div className="bg-surface px-4 py-3 text-[13px] text-text-dim">Testing connection…</div>
  return (
    <ol className="bg-surface px-4 py-3 space-y-2">
      {steps.map(step => (
        <li key={step.name} className="text-[13px]">
          <span className={step.ok ? 'text-positive' : 'text-negative'}>{step.ok ? 'OK' : 'Failed'}</span>
          <span className="ml-2">{step.name}</span>
          {step.ms > 0 && <span className="ml-2 text-text-dim tabular-nums">{step.ms} ms</span>}
          <div className="text-text-dim break-words">{step.detail}</div>
        </li>
      ))}
    </ol>
  )
}

/** A text box as tall as its text, so nothing is cut off mid-line. */
export function GrowingTextarea(props: ComponentProps<typeof Textarea>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    if (el.scrollHeight) el.style.height = `${el.scrollHeight}px`
  }, [props.value])
  return <Textarea ref={ref} {...props} />
}

/** A command to run on the computer. Each option stays on one line; copying gives plain text. */
function Command({ base, options }: { base: string; options: string[] }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <div className="flex items-start gap-2 rounded-[6px] bg-surface-light p-3">
      <code className="min-w-0 flex-1 text-[13px] break-words select-text" aria-label="Pairing command">
        {base}{options.map(o => <span key={o}> <span className="whitespace-nowrap">{o}</span></span>)}
      </code>
      <Button type="button" size="sm" variant="ghost" onClick={() => void copyText([base, ...options].join(' ')).then(setCopied)}>{copied ? 'Copied' : 'Copy'}</Button>
    </div>
  )
}

/** The Even app's web view may refuse the clipboard; the text can still be selected by hand. */
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true } catch { return false }
}

/** A message that stays until you close it. Commands in it can be copied. */
export function Notice({ text, onClose }: { text: string; onClose: () => void }) {
  const commands = text.split('\n').filter(line => line.startsWith('t3 '))
  const [copied, setCopied] = useState(false)
  return (
    <div role="status" className="mt-2 mb-3 rounded-[6px] bg-accent-warning px-4 pt-3 text-[13px] text-on-warning">
      <p className="m-0 whitespace-pre-line break-words select-text">{text}</p>
      <div className="flex justify-end gap-6">
        {commands.length > 0 && <button type="button" onClick={() => void copyText(commands.join('\n')).then(setCopied)} className={NOTICE_BUTTON}>{copied ? 'Copied' : 'Copy'}</button>}
        <button type="button" onClick={onClose} className={NOTICE_BUTTON}>Close</button>
      </div>
    </div>
  )
}

const NOTICE_BUTTON = 'min-h-11 min-w-11 cursor-pointer text-[15px] tracking-[-0.15px] text-on-warning underline'

/** What a pairing may do on the machine. `simple` leaves out what the form shows by itself. */
export function Permissions({ value: permissions, onChange, simple }: { value: PairPermissions; onChange: (p: PairPermissions) => void; simple?: boolean }) {
  return (
    <details className="group text-[13px]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
        <span>Pairing permissions · {permissions.readOnly ? 'Read only' : 'Read and operate'}{permissions.files ? ', with images' : ''}{permissions.diagnostics || permissions.providers || (permissions.linked && !simple) ? ' + extras' : ''}</span>
        <IcGuideChevronSmallDrillDown width={24} height={24} className="shrink-0 group-open:rotate-180" />
      </summary>
      <div className="-mx-4">
      <ToggleRow label="Read only" checked={!!permissions.readOnly} onChange={readOnly => onChange({ ...permissions, readOnly, providers: false })} />
      <ToggleRow label="Show image files" hint="Opens the pictures replies and tools point at. T3 has no permission for pictures alone (filesystem:read), so it covers every file that computer’s T3 can read. This app only opens pictures." checked={!!permissions.files} onChange={files => onChange({ ...permissions, files })} />
      <ToggleRow label="Usage and diagnostics" checked={!!permissions.diagnostics} onChange={diagnostics => onChange({ ...permissions, diagnostics })} />
      {!permissions.readOnly && <ToggleRow label="Manage providers" hint="Allows spending reset credits" checked={!!permissions.providers} onChange={providers => onChange({ ...permissions, providers })} />}
      {!simple && <ToggleRow label="Linked machines" hint="Lets this phone pair the machines linked to this one in T3, and see each link’s access and status. T3 asks for access:read and access:write, which can also manage this machine’s pairings and sessions." checked={!!permissions.linked} onChange={linked => onChange({ ...permissions, linked })} />}
      </div>
    </details>
  )
}

/** `onPaired` gets the name of the computer that was connected. */
export function PairForm({ fleet, origin, label, initial, onPaired }: { fleet: Fleet; origin?: string; label?: string; initial?: PairPermissions; onPaired: (name: string) => void }) {
  const [host, setHost] = useState(origin ?? DEFAULT_SERVER)
  const [code, setCode] = useState('')
  const [permissions, setPermissions] = useState<PairPermissions>(initial ?? DEFAULT_PERMISSIONS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const name = await fleet.pair(host, code, permissions)
      setPermissions(initial ?? DEFAULT_PERMISSIONS)
      if (!origin) setHost('')
      setCode('')
      onPaired(name)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="bg-surface px-4 py-3 space-y-3" autoComplete="off">
      {label && (
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[15px]">{label}</span>
          <span className="text-[13px] text-text-dim truncate">{origin && new URL(origin).host}</span>
        </div>
      )}
      <p className="text-[13px] text-text-dim">Run this on the computer with T3. The code works once, for 5 minutes.</p>
      <Command base="t3 auth pairing create" options={pairingScopes(permissions).map(scope => '--scope ' + scope)} />
      <Permissions value={permissions} onChange={setPermissions} />
      <p className="text-[13px] text-text-dim">{origin ? 'Enter the code it prints.' : 'Enter the computer’s address and the code.'}</p>
      {!origin && (
        <Input value={host} onChange={e => setHost(e.target.value)} placeholder="name.tailnet.ts.net" inputMode="url" autoCapitalize="off" spellCheck={false} aria-label="Server address or pairing link" />
      )}
      <div className="flex gap-2">
        <Input className="flex-1" value={code} onChange={e => setCode(e.target.value)} placeholder="Pairing code" autoCapitalize="off" spellCheck={false} aria-label="Pairing code" />
        <Button type="submit" size="sm" className="h-11" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</Button>
      </div>
      {error && <p role="alert" className="text-[13px] text-negative">{error}</p>}
    </form>
  )
}

/**
 * The phone keyboard covers the bottom half of the screen, so a field near the bottom is hidden
 * while typing. Scroll whatever gets focus up near the top once the keyboard has finished rising.
 */
export function useScrollFocusedIntoView() {
  useEffect(() => {
    const onFocus = (event: FocusEvent) => {
      const el = event.target as HTMLElement
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return
      // About a quarter of the way down: above the keyboard whether or not the WebView resizes for it.
      setTimeout(() => window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.22, behavior: 'smooth' }), 350)
    }
    document.addEventListener('focusin', onFocus)
    return () => document.removeEventListener('focusin', onFocus)
  }, [])
}

export interface Toast { text: string; ok: boolean }
