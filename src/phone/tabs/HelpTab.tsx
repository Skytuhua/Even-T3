import { useSyncExternalStore } from 'react'
import { IcGuideChevronSmallDrillIn } from 'even-toolkit/web/icons/svg-icons'
import { MARK } from '../../glasses/screens'
import { swipes } from '../../glasses/swipes'
import { GUIDE_URL, UPSTREAM_URL, Section } from '../ui'

const GESTURES: Array<[gesture: string, does: string]> = [
  ['Swipe', 'Bring the next thread into the box, or scroll. The list goes round: after the last thread come New thread and the first.'],
  ['Tap', 'Open what is in the box. If the thread needs you, its question opens straight away.'],
  ['Hold and speak', 'Talk to the thread in the box, or to the one that is open. Let go to send. It works for answers too.'],
  ['Swipe up from the top, then hold', 'Say what a new thread should do.'],
  ['Double tap', 'Go back. Far down the list, it goes to the top. At the top, it leaves the app.'],
  ['Tap, then hold', 'Open the menu: dashboard, usage, scheduled tasks, pin, settle, snooze, stop.'],
  ['Tap in a thread with pictures', 'See them, newest first. Swipe for the others, tap to zoom, double tap to go back.'],
]

const BEFORE_SENDING: Array<[string, string]> = [
  ['Swipe', 'Send now.'],
  ['Tap', 'Stop the countdown. Then swipe to send, or hold to discard. After a minute it is discarded.'],
]

const MARKS: Array<[string, string]> = [
  [MARK.ask, 'Needs you: a question or an approval'],
  [MARK.run, 'Working. In the box, you also see on what'],
  [MARK.new, 'New reply you have not opened'],
  [MARK.done, 'Done'],
  [MARK.fail, 'Failed'],
  [MARK.stop, 'Stopped'],
]

const PROBLEMS: Array<[string, string]> = [
  ['A machine is offline', 'Tap it under Machines, then test the connection. It says which step fails.'],
  ['A thread is missing', 'Settled and snoozed threads are hidden. So are threads on a machine that is turned off.'],
  ['Pictures do not open', 'Pair the computer again with Show image files on. A picture the agent has since deleted cannot be shown.'],
  ['My words do not show as I speak', 'Add a Deepgram key under Voice, then tap Save and test. Without one, your own T3 machine turns the message into text after you let go.'],
  ['Not allowed to do something', 'The machine was paired as read only, or without that permission. Pair it again with the permission on.'],
]

function Facts({ items }: { items: Array<[string, string]> }) {
  return (
    <dl className="m-0 bg-surface">
      {items.map(([term, text]) => (
        <div key={term} className="p-4">
          <dt className="text-[15px] tracking-[-0.15px]">{term}</dt>
          <dd className="mt-1 ml-0 text-[13px] text-text-dim">{text}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Shows how the glasses report swipes, to tell a repeat from a second swipe. */
function SwipeCheck() {
  const reports = useSyncExternalStore(swipes.subscribe, () => swipes.reports)
  return (
    <Section label="Swipe check" note="The glasses can report one swipe twice. A repeat is ignored, so one swipe moves one step. A swipe you meant that shows as a repeat came too soon after the last one.">
      <ul className="m-0 list-none bg-surface p-0 py-2">
        {reports.length === 0 && <li className="px-4 py-2 text-[15px] tracking-[-0.15px]">Swipe on the glasses to see it here.</li>}
        {reports.map(r => (
          <li key={r.id} className="flex justify-between gap-4 px-4 py-2 text-[15px] tracking-[-0.15px]">
            <span>{r.way === 'up' ? 'Up' : 'Down'}{r.repeat ? ' · repeat' : ''}</span>
            <span className="text-text-dim">{r.gap === null ? 'first' : r.gap < 10_000 ? `${r.gap} ms later` : 'over 10 s later'}</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

/** The basics, without leaving the app: the Even app closes us when you swipe back from a website. */
export function HelpTab() {
  return (
    <>
      <Section label="On the glasses"><Facts items={GESTURES} /></Section>
      <Section label="Before a voice message sends" note="Set how long the countdown is, or turn it off, under Voice."><Facts items={BEFORE_SENDING} /></Section>
      <Section label="What the marks mean">
        <dl className="m-0 bg-surface py-2">
          {MARKS.map(([mark, text]) => (
            <div key={mark} className="flex items-center gap-4 px-4 py-2 text-[15px] tracking-[-0.15px]">
              <dt className="w-6 shrink-0 text-center">{mark}</dt>
              <dd className="m-0">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section label="If something is wrong"><Facts items={PROBLEMS} /></Section>
      <SwipeCheck />
      <Section label="About" note="This is an unofficial app, built on the open source Thread Lens. It isn’t made or endorsed by T3 Tools, Even Realities or the Thread Lens authors. GitHub opens in place of this app, and swiping back from it closes the app.">
        {([['The full guide on GitHub', GUIDE_URL], ['Thread Lens on GitHub', UPSTREAM_URL]] as const).map(([label, url]) => (
          <a key={url} href={url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-4 bg-surface p-4 text-[15px] tracking-[-0.15px] text-text no-underline">
            {label}
            <IcGuideChevronSmallDrillIn width={24} height={24} className="shrink-0" />
          </a>
        ))}
      </Section>
    </>
  )
}
