import { IcGuideChevronSmallDrillIn } from 'even-toolkit/web/icons/svg-icons'
import { PRIVACY_URL, Section } from './ui'

export function Facts({ items }: { items: Array<[string, string]> }) {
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

/** Rows that open a page in the browser. */
export function Links({ items }: { items: Array<[label: string, url: string]> }) {
  return items.map(([label, url]) => (
    <a key={url} href={url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-4 bg-surface p-4 text-[15px] tracking-[-0.15px] text-text no-underline">
      {label}
      <IcGuideChevronSmallDrillIn width={24} height={24} className="shrink-0" />
    </a>
  ))
}

const DATA: Array<[what: string, where: string]> = [
  ['Threads, pictures and messages', 'Go between this phone and your own computers.'],
  ['Your voice', 'Recorded only while you talk to a thread. It goes to Deepgram if you add a Deepgram key, and otherwise to your own computer.'],
  ['Pairings and keys', 'Stay on this phone. Remove a computer or a key here to delete them.'],
  ['The makers of this app', 'Receive nothing. There are no accounts, ads or tracking.'],
]

/** Where everything goes. It is also on the first page, to be read before anything is connected. */
export function YourData() {
  return (
    <Section label="Your data">
      <Facts items={DATA} />
      <Links items={[['Privacy policy on GitHub', PRIVACY_URL]]} />
    </Section>
  )
}
