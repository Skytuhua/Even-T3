import { useEffect, useReducer, useState } from 'react'
import { Button } from 'even-toolkit/web/button'
import { Input } from 'even-toolkit/web/input'
import type { Fleet, FleetState } from '../../fleet'
import { VOICE_LANGUAGES } from '../../settings'
import type { KeyTest } from '../../voice/dictation'
import { ConfirmSheet, Row, Section, Select, ToggleRow } from '../ui'

/** What a test found, in words. */
const found = (test: KeyTest) => !test.ok ? { good: false, text: test.message }
  : test.live ? { good: true, text: 'It works. Hold the touchpad and talk: your words appear on the glasses.' }
    : { good: true, text: 'The key works, but this network blocks live speech. Your words come after you let go.' }

/** Words from Deepgram while you speak: the key, a test of it, and the language. */
export function LiveVoice({ fleet, state }: { fleet: Fleet; state: FleetState }) {
  const { dictation } = fleet
  const s = state.settings
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  useEffect(() => dictation.onChange(redraw), [dictation])
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ReturnType<typeof found> | null>(null)
  const [removing, setRemoving] = useState(false)

  const save = async () => {
    setBusy(true)
    setResult(null)
    const test = await dictation.test(key)
    // A key that was refused is not kept; the field stays, to be corrected.
    if (test.ok) {
      await dictation.setKey(key)
      setKey('')
      // Seeing your words is worth most when you can still change your mind about them.
      await fleet.updateSettings({ liveVoice: true, reviewBeforeSend: true })
    }
    setResult(found(test))
    setBusy(false)
  }
  const test = async () => {
    setBusy(true)
    setResult(null)
    setResult(found(await dictation.test()))
    setBusy(false)
  }

  // A key can stop working after a good test, so a problem found since then counts more.
  const message = (result?.good && dictation.problem ? null : result) ?? (dictation.problem ? { good: false, text: `${dictation.problem.message} Until then your T3 machine writes down what you say.` } : null)
  const status = message && <p role="status" className={`m-0 text-[13px] ${message.good ? 'text-positive' : 'text-negative'}`}>{message.text}</p>

  const language = (
    <Row label="I speak" hint={dictation.hasKey ? undefined : 'Also used when your T3 machine writes down what you say.'}>
      <Select title="I speak" value={s.voiceLanguage} options={VOICE_LANGUAGES} onValueChange={voiceLanguage => void fleet.updateSettings({ voiceLanguage })} />
    </Row>
  )

  if (!dictation.hasKey) return (
    <Section label="See your words as you speak" note="The key stays on this phone. While you talk, the sound goes to Deepgram, which is asked not to keep it or train on it. Without a key, your T3 machine writes down what you say after you let go.">
      <form autoComplete="off" onSubmit={e => { e.preventDefault(); void save() }} className="bg-surface p-4 space-y-3">
        <ol className="mt-0 mb-3 list-decimal space-y-1 pl-5 text-[13px] text-text-dim">
          <li>Sign up at <span className="text-text select-text">console.deepgram.com</span>. A new account comes with free credit.</li>
          <li>There, open Settings, then API Keys, and create a key.</li>
          <li>Paste it here.</li>
        </ol>
        <Input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="Deepgram API key" aria-label="Deepgram API key" autoComplete="off" spellCheck={false} />
        {status}
        <Button type="submit" className="w-full" disabled={busy || !key.trim()}>{busy ? 'Testing the key…' : 'Save and test'}</Button>
      </form>
      {language}
    </Section>
  )

  return (
    <Section label="See your words as you speak">
      <ToggleRow
        label="Show words while I speak"
        hint={s.liveVoice ? 'Written down by Deepgram. If it cannot be reached, your T3 machine does it.' : 'Off: nothing is sent to Deepgram.'}
        checked={s.liveVoice}
        onChange={liveVoice => void fleet.updateSettings({ liveVoice })}
      />
      {language}
      <div className="bg-surface px-4 py-3 space-y-3">
        {status}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-text-dim">Key ending in {dictation.keyEnd}</span>
          <span className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setRemoving(true)}>Remove</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void test()}>{busy ? 'Testing…' : 'Test'}</Button>
          </span>
        </div>
      </div>
      {removing && <ConfirmSheet title="Remove the Deepgram key?" text="Your T3 machine then writes down what you say." confirm="Remove" onConfirm={() => { setResult(null); void dictation.setKey('') }} onClose={() => setRemoving(false)} />}
    </Section>
  )
}
