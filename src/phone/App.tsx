import icon from '../../assets/icon.png'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { StatusDot } from 'even-toolkit/web/status-dot'
import { IcChevronBack, IcFeatAccessControl, IcFeatLearnExplore, IcFeatNotification, IcFeatTranscribe, IcStatusFaqs, IcStatusGlasses } from 'even-toolkit/web/icons/svg-icons'
import type { Fleet, FleetState } from '../fleet'
import { APP_NAME } from '../name'
import { AlertsTab } from './tabs/AlertsTab'
import { DisplayTab } from './tabs/DisplayTab'
import { HelpTab } from './tabs/HelpTab'
import { MachinesTab } from './tabs/MachinesTab'
import { PagesTab } from './tabs/PagesTab'
import { ThreadsTab } from './tabs/ThreadsTab'
import { VoiceTab } from './tabs/VoiceTab'
import { PictureCard } from './PictureCard'
import { SoundBar } from './SoundBar'
import { closeOpenSheet, Notice, useScrollFocusedIntoView, type Toast } from './ui'

const SCREENS = [
  { id: 'pages', label: 'Pages', Icon: IcFeatLearnExplore },
  { id: 'display', label: 'Display', Icon: IcStatusGlasses },
  { id: 'alerts', label: 'Alerts', Icon: IcFeatNotification },
  { id: 'voice', label: 'Voice', Icon: IcFeatTranscribe },
  { id: 'machines', label: 'Machines', Icon: IcFeatAccessControl },
  { id: 'help', label: 'Help', Icon: IcStatusFaqs },
] as const
type ScreenId = typeof SCREENS[number]['id']

const SCREEN_KEY = 't3g2.screen'
const asScreen = (value: unknown): ScreenId | null => SCREENS.find(s => s.id === value)?.id ?? null
const readScreen = (): ScreenId | null => {
  try { return asScreen(sessionStorage.getItem(SCREEN_KEY)) } catch { return null }
}

/** Home, or one settings screen above it. The phone's own back gesture works as well as the arrow. */
function useScreen(): { screen: ScreenId | null; open: (id: ScreenId) => void; back: () => void } {
  const [screen, setScreen] = useState(readScreen)
  const show = (id: ScreenId | null) => {
    setScreen(id)
    try { sessionStorage.setItem(SCREEN_KEY, id ?? '') } catch { /* private mode */ }
    window.scrollTo({ top: 0 })
  }
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      // Going back closes a sheet first, and stays on its page.
      if (screen && closeOpenSheet()) history.pushState({ screen }, '')
      else show(asScreen((event.state as { screen?: unknown } | null)?.screen))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [screen])
  const onEntry = () => asScreen((history.state as { screen?: unknown } | null)?.screen) !== null
  return {
    screen,
    // Never two screens deep, so going back always lands on home.
    open: id => { history[onEntry() ? 'replaceState' : 'pushState']({ screen: id }, ''); show(id) },
    // After a reload there may be no entry of ours to go back to.
    back: () => { if (onEntry()) history.back(); else show(null) },
  }
}

function useFleet(fleet: Fleet): FleetState {
  return useSyncExternalStore(listener => fleet.subscribe(listener), () => fleet.state)
}

export function App({ fleet }: { fleet: Fleet }) {
  const state = useFleet(fleet)
  useScrollFocusedIntoView()

  const paired = state.machines.length + state.offMachines.length > 0
  const { screen, open, back } = useScreen()
  /** Several computers are being connected from the first page, which stays up for their results. */
  const [pairing, setPairing] = useState(false)
  const setup = !paired || pairing
  const current = !setup ? SCREENS.find(s => s.id === screen) : undefined

  const [toast, setToast] = useState<Toast | null>(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(timer)
  }, [toast])

  const live = state.machines.filter(m => m.link === 'live').length
  const status = !paired ? 'Not connected' : !state.machines.length ? 'All machines off' : live === state.machines.length ? 'Connected' : live ? `${live} of ${state.machines.length} connected` : 'Offline'

  return (
    <div className="min-h-screen bg-bg max-w-xl mx-auto">
      <header className="sticky top-0 z-40 flex h-14 items-center bg-bg px-3">
        {current
          ? (
            <>
              <button type="button" aria-label="Back" onClick={back} className="-ml-2 flex h-11 w-11 cursor-pointer items-center justify-center"><IcChevronBack width={24} height={24} /></button>
              <h1 className="m-0 flex-1 pr-9 text-center text-[17px] font-normal tracking-[-0.17px]">{current.label}</h1>
            </>
          )
          : (
            <>
              <h1 className="m-0 flex flex-1 items-center gap-2 px-1 text-[20px] font-normal tracking-[-0.4px]"><img src={icon} width="24" height="24" alt="" className="[image-rendering:pixelated] dark:invert" />{APP_NAME}</h1>
              <span className="flex items-center gap-2 px-1 text-[13px] text-text-dim">
                <StatusDot connected={state.machines.length > 0 && live === state.machines.length} />
                {state.phase === 'loading' ? 'Starting…' : status}
              </span>
            </>
          )}
      </header>

      <main className="px-3">
        {paired && fleet.readsAloud && <SoundBar />}
        {paired && <PictureCard />}
        {toast && (
          <div role="status" className={`fixed inset-x-3 bottom-4 z-50 mx-auto max-w-xl rounded-[6px] px-4 py-3 text-[15px] ${toast.ok ? 'bg-accent text-text-highlight' : 'bg-[#cc2a20] text-white'}`}>{toast.text}</div>
        )}
        {state.notice && <Notice key={state.notice} text={state.notice} onClose={() => fleet.setNotice(null)} />}

        {setup && <MachinesTab fleet={fleet} state={state} onToast={setToast} onPairing={setPairing} />}
        {!setup && !current && (
          <>
            <nav aria-label="Settings" className="flex flex-wrap gap-1.5">
              {SCREENS.map(({ id, label, Icon }) => (
                <button key={id} type="button" onClick={() => open(id)} className={TILE}><Icon width={24} height={24} />{label}</button>
              ))}
            </nav>
            <ThreadsTab fleet={fleet} state={state} onToast={setToast} />
          </>
        )}
        {current?.id === 'pages' && <PagesTab fleet={fleet} state={state} onToast={setToast} />}
        {current?.id === 'display' && <DisplayTab fleet={fleet} state={state} />}
        {current?.id === 'alerts' && <AlertsTab fleet={fleet} state={state} />}
        {current?.id === 'voice' && <VoiceTab fleet={fleet} state={state} />}
        {current?.id === 'machines' && <MachinesTab fleet={fleet} state={state} onToast={setToast} />}
        {current?.id === 'help' && <HelpTab />}

        {/* Room for the last fields to scroll up above the keyboard. */}
        <div data-end className={!setup && !current ? 'h-10' : 'h-[60vh]'} />
      </main>
    </div>
  )
}

/** Three to a row, or fewer when large text needs the room. */
const TILE = 'flex h-24 flex-[1_1_30%] cursor-pointer flex-col items-start justify-between rounded-[6px] bg-surface p-3 text-left text-[15px] tracking-[-0.15px] text-text active:bg-surface-light'
