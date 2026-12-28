// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeAudio } from '../../test/fakeAudio'
import { fakeDeepgram } from '../../test/fakeDeepgram'
import { network, NOW, t3Server } from '../../test/t3Server'
import { speaker } from '../audio/speaker'
import { speechCache } from '../audio/speechCache'
import { Fleet } from '../fleet'
import { onShow } from '../images/onShow'
import type { Net } from '../net'
import { DEFAULT_SETTINGS, newThreadFor, readAloudFor } from '../settings'
import { App } from './App'

function memoryStore(): ConstructorParameters<typeof Fleet>[1] {
  const data = new Map<string, string>()
  return { get: async k => data.get(k) ?? null, set: async (k, v) => void data.set(k, v), remove: async k => void data.delete(k) }
}

const offline = { fetch: async () => { throw new Error('Unexpected network access') }, WebSocket, inEven: false } as unknown as Net
let fleet: Fleet

/** The app with the demo running, on the given tab. */
async function openTab(name: string) {
  fleet = new Fleet(offline, memoryStore(), 'test')
  await fleet.init()
  await fleet.startDemo()
  render(<App fleet={fleet} />)
  fireEvent.click(await screen.findByRole('button', { name }))
}

/** Picks an option in the dropdown on the settings row labelled `row`. */
async function choose(row: string, option: string | RegExp) {
  const line = screen.getByText(row, { selector: 'span' }).parentElement!.parentElement!
  fireEvent.click(within(line).getByRole('button'))
  const options = await screen.findAllByRole('button', { name: option })
  fireEvent.click(options.at(-1)!)
}
const saved = (check: () => void) => waitFor(check, { timeout: 2_000 })

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  const data = new Map<string, string>()
  for (const name of ['localStorage', 'sessionStorage']) {
    vi.stubGlobal(name, { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) })
  }
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
})
afterEach(() => {
  cleanup()
  for (const m of fleet.state.machines) fleet.machine(m.id)?.stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Seeing your words as you speak', () => {
  /** The Voice tab, with Deepgram on the network. */
  async function openVoice() {
    const deepgram = fakeDeepgram()
    fleet = new Fleet(deepgram.net, memoryStore(), 'test')
    await fleet.init()
    await fleet.startDemo()
    render(<App fleet={fleet} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Voice' }))
    return deepgram
  }
  const enter = (key: string) => {
    fireEvent.change(screen.getByLabelText('Deepgram API key'), { target: { value: key } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and test' }))
  }

  it('tests a key before keeping it, and turns on reviewing', async () => {
    await openVoice()
    expect(screen.getByLabelText('Deepgram API key').getAttribute('type')).toBe('password')
    enter('wrong')
    expect((await screen.findByRole('status')).textContent).toContain('refused the key')
    expect(fleet.dictation.hasKey).toBe(false)
    enter('good-key')
    await saved(() => expect(screen.getByRole('status').textContent).toContain('It works'))
    expect(screen.getByText('Key ending in -key')).toBeTruthy()
    expect(document.body.textContent).not.toContain('good-key')
    expect(fleet.state.settings.reviewBeforeSend).toBe(true)
  })

  it('says when only live speech is blocked, or the credit ran out', async () => {
    const { state } = await openVoice()
    state.refuse = true
    enter('good-key')
    await saved(() => expect(screen.getByRole('status').textContent).toContain('blocks live speech'))
    state.status = 402
    fireEvent.click(screen.getByRole('button', { name: 'Test' }))
    await saved(() => expect(screen.getByRole('status').textContent).toContain('out of credit'))
  })

  it('changes the language, turns off, and forgets the key', async () => {
    await openVoice()
    enter('good-key')
    await screen.findByText('Key ending in -key')
    await choose('I speak', 'Spanish')
    await saved(() => expect(fleet.state.settings.voiceLanguage).toBe('es'))
    fireEvent.click(screen.getByRole('switch', { name: 'Show words while I speak' }))
    await screen.findByText('Off: nothing is sent to Deepgram.')
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0])
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove' }))
    await screen.findByLabelText('Deepgram API key')
    expect(fleet.dictation.hasKey).toBe(false)
  })

  it('offers the language without a key too, for T3', async () => {
    await openVoice()
    await choose('I speak', 'German')
    await saved(() => expect(fleet.state.settings.voiceLanguage).toBe('de'))
  })

  it('stops saying the key works once it no longer does', async () => {
    const { state } = await openVoice()
    enter('good-key')
    await saved(() => expect(screen.getByRole('status').textContent).toContain('It works'))
    state.status = 402
    await act(async () => { await fleet.dictation.transcribe(new Uint8Array(3_200), []) })
    expect(screen.getByRole('status').textContent).toContain('out of credit')
  })
})

describe('Voice', () => {
  it('saves how voice messages are sent', async () => {
    await openTab('Voice')
    fireEvent.click(screen.getByRole('switch', { name: 'Transcribe on my T3 machine' }))
    await choose('Time to cancel', 'Send right away')
    await choose('Longest message', '5 minutes')
    expect(screen.getByText(/stops and sends at this length/)).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Review before sending' }))
    expect(await screen.findByText(/stops for review at this length/)).toBeTruthy()
    await saved(() => expect(fleet.state.settings).toMatchObject({ transcribeOnServer: false, sendDelay: 0, maxRecordSeconds: 300, reviewBeforeSend: true }))
  })

  it('saves edited quick replies without the blank ones, and restores the defaults', async () => {
    await openTab('Voice')
    fireEvent.change(screen.getByLabelText('Quick reply 1'), { target: { value: 'Looks good' } })
    fireEvent.change(screen.getByLabelText('Quick reply 2'), { target: { value: '  ' } })
    await saved(() => expect(fleet.state.settings.quickReplies).toEqual(['Looks good', ...DEFAULT_SETTINGS.quickReplies.slice(2)]))
    fireEvent.click(screen.getAllByText('Remove')[0])
    await saved(() => expect(fleet.state.settings.quickReplies).toEqual(DEFAULT_SETTINGS.quickReplies.slice(2)))
    fireEvent.click(screen.getByText('Reset to default'))
    await saved(() => expect(fleet.state.settings.quickReplies).toEqual(DEFAULT_SETTINGS.quickReplies))
  })

  it('saves the text around voice messages', async () => {
    await openTab('Voice')
    fireEvent.change(screen.getByLabelText('Text added to voice messages'), { target: { value: 'Be brief' } })
    fireEvent.change(screen.getByLabelText('Instructions sent with voice messages'), { target: { value: 'Use whisper' } })
    await saved(() => expect(fleet.state.settings).toMatchObject({ voiceNote: 'Be brief', voicePrompt: 'Use whisper' }))
  })

  it('leaves what you type alone while it saves', async () => {
    await openTab('Voice')
    const reply = (n: number) => screen.getByLabelText<HTMLInputElement>(`Quick reply ${n}`)
    fireEvent.click(screen.getByText('Add a reply'))
    fireEvent.change(reply(1), { target: { value: 'Merge ' } })
    await saved(() => expect(fleet.state.settings.quickReplies[0]).toBe('Merge'))
    // The space you typed and the line you added are still there.
    expect(reply(1).value).toBe('Merge ')
    expect(reply(5).value).toBe('')
    fireEvent.change(reply(1), { target: { value: '' } })
    await saved(() => expect(fleet.state.settings.quickReplies[0]).toBe('Ship it'))
    expect([reply(1).value, reply(2).value]).toEqual(['', 'Ship it'])
  })

  it('saves what was typed when you leave at once, by the arrow or by closing the app', async () => {
    await openTab('Voice')
    fireEvent.change(screen.getByLabelText('Quick reply 1'), { target: { value: 'Looks good' } })
    fireEvent.change(screen.getByLabelText('Text added to voice messages'), { target: { value: 'Be brief' } })
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    expect(fleet.state.settings).toMatchObject({ quickReplies: ['Looks good', ...DEFAULT_SETTINGS.quickReplies.slice(1)], voiceNote: 'Be brief' })
    vi.restoreAllMocks()
    fireEvent.change(screen.getByLabelText('Instructions sent with voice messages'), { target: { value: 'Use whisper' } })
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await screen.findByRole('navigation')
    expect(fleet.state.settings.voicePrompt).toBe('Use whisper')
  })

  it('leaves new-thread defaults to the Machines tab', async () => {
    await openTab('Voice')
    expect(screen.queryByText('New threads from the glasses')).toBeNull()
    expect(screen.queryByText('Permissions')).toBeNull()
  })
})

describe('Read aloud', () => {
  const model = (id: string, name: string, voices: string[]) => ({ id, name, voices })
  const catalog = { defaultModel: 'small', apiKeyProvider: null, speedAppliedByProvider: true, models: [model('small', 'Small', ['amy', 'ben']), model('big', 'Big', ['cat', 'dan'])] }
  beforeEach(() => { vi.stubGlobal('Audio', FakeAudio) })
  afterEach(() => { speaker.stop() })

  /** The Voice tab with a machine that can speak, and reading aloud turned on. */
  async function turnedOn() {
    await openTab('Voice')
    const machine = fleet.machine('demo')!
    vi.spyOn(machine, 'speechCatalog').mockResolvedValue(catalog)
    const said = vi.spyOn(machine, 'speech').mockResolvedValue({ url: 'http://t3/speech.mp3', rate: 1 })
    fireEvent.click(screen.getByRole('switch', { name: 'Read replies aloud' }))
    await screen.findByText('Test the voice')
    return said
  }

  it('says it is getting the voices, and why it has none when the machine does not answer', async () => {
    await openTab('Voice')
    const machine = fleet.machine('demo')!
    let fail: (error: Error) => void = () => {}
    vi.spyOn(machine, 'voices').mockReturnValue(new Promise((_, reject) => { fail = reject }))
    fireEvent.click(screen.getByRole('switch', { name: 'Read replies aloud' }))
    await screen.findByText(/Getting the voices on/)
    expect(screen.getByText('Test the voice').closest('button')?.disabled).toBe(true)
    fail(new Error('Demo did not answer. Reading aloud needs T3 0.1.15 or later, and the machine on.'))
    await screen.findByText(/did not answer/)
    expect(screen.queryByText(/Getting the voices on/)).toBeNull()
  })

  it('shows only its switch until it is turned on', async () => {
    await openTab('Voice')
    expect(screen.queryByText('Voice from')).toBeNull()
    expect(screen.queryByText('Turn on sound')).toBeNull()
  })

  it('saves the voice, speed and when to read', async () => {
    await turnedOn()
    await screen.findByText('Voice model')
    await choose('Voice model', 'Big')
    await saved(() => expect(readAloudFor(fleet.state.settings, 'demo')).toMatchObject({ enabled: true, model: 'big', voice: '' }))
    await choose('Voice', 'dan')
    await choose('Speed', '1.5×')
    fireEvent.click(screen.getByRole('switch', { name: 'Skip code' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Auto-read new replies' }))
    await screen.findByText('Auto-read from')
    await choose('Auto-read from', /pinned/i)
    await saved(() => expect(readAloudFor(fleet.state.settings, 'demo')).toMatchObject({ voice: 'dan', speed: 1.5, skipCode: false, autoRead: true, autoReadScope: 'pinned' }))
    await choose('Voice from', 'ElevenLabs')
    await saved(() => expect(readAloudFor(fleet.state.settings, 'demo')).toMatchObject({ provider: 'elevenlabs', model: '', voice: '' }))
  })

  it('tests the voice, with pause and stop at the top of the page', async () => {
    const said = await turnedOn()
    await screen.findByText('Voice model')
    fireEvent.click(screen.getByText('Test the voice'))
    await screen.findByText('Reading aloud')
    expect(said).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Pause reading' }))
    await screen.findByText('Paused')
    fireEvent.click(screen.getByRole('button', { name: 'Resume reading' }))
    await screen.findByText('Reading aloud')
    fireEvent.click(screen.getByRole('button', { name: 'Stop reading' }))
    await screen.findByText('Test the voice')
    expect(speaker.busy).toBe(false)
  })

  it('turned off while reading: the voice stops and the kept audio is removed', async () => {
    await turnedOn()
    await screen.findByText('Voice model')
    const clear = vi.spyOn(speechCache(), 'clear')
    fireEvent.click(screen.getByText('Test the voice'))
    await screen.findByText('Reading aloud')
    fireEvent.click(screen.getByRole('switch', { name: 'Read replies aloud' }))
    expect(speaker.busy).toBe(false)
    expect(speaker.lastEnd).toBe('off')
    expect(clear).toHaveBeenCalledOnce()
    await saved(() => expect(readAloudFor(fleet.state.settings, 'demo').enabled).toBe(false))
  })

  it('turned off for one machine: another machine’s reading goes on', async () => {
    await turnedOn()
    await screen.findByText('Voice model')
    await speaker.speak('reply', 'From the other machine', async () => ({ url: 'http://t3/other.mp3', rate: 1 }), 'other')
    fireEvent.click(screen.getByRole('switch', { name: 'Read replies aloud' }))
    expect(speaker.busy).toBe(true)
    expect(speaker.machineId).toBe('other')
  })

  it('says what is missing on the T3 machine', async () => {
    await openTab('Voice')
    fireEvent.click(screen.getByRole('switch', { name: 'Read replies aloud' }))
    await screen.findByText('Reading aloud needs a paired T3 server.')
    expect(screen.getByText('Test the voice').closest('button')!.disabled).toBe(true)
  })

  it('asks for the tap that lets the phone play sound', async () => {
    vi.spyOn(speaker, 'ready', 'get').mockReturnValue(false)
    await turnedOn()
    const unlock = vi.spyOn(speaker, 'unlock')
    fireEvent.click(await screen.findByText('Turn on sound'))
    expect(unlock).toHaveBeenCalledOnce()
    vi.restoreAllMocks()
  })
})

describe('Pages', () => {
  it('hides a page and moves the opening page off it', async () => {
    await openTab('Pages')
    expect(fleet.state.settings.startPage).toBe('pinned')
    fireEvent.click(screen.getAllByRole('switch')[0])
    await saved(() => expect(fleet.state.settings.pages).not.toContain('pinned'))
    expect(fleet.state.settings.pages).toContain(fleet.state.settings.startPage)
  })

  it('renames and removes a page made by a thread', async () => {
    await openTab('Pages')
    fireEvent.change(screen.getByLabelText('Page name'), { target: { value: 'My PRs' } })
    await saved(() => expect(fleet.state.settings.threadPages[0].title).toBe('My PRs'))
    fireEvent.click(screen.getByText('Remove'))
    const sheet = () => within(screen.getByRole('alertdialog', { name: 'Remove My PRs?' }))
    fireEvent.click(sheet().getByText('Cancel'))
    expect(fleet.state.settings.threadPages).toHaveLength(1)
    fireEvent.click(screen.getByText('Remove'))
    fireEvent.click(sheet().getByText('Remove'))
    await saved(() => expect(fleet.state.settings.threadPages).toEqual([]))
    expect(fleet.state.threads.concat(fleet.state.others).some(t => t.id === 'p1')).toBe(true)
  })

  it('keeps every letter of a page name when the phone saves slowly, and the old name when it is emptied', async () => {
    await openTab('Pages')
    const { store } = fleet as unknown as { store: { set: (key: string, value: string) => Promise<void> } }
    const set = store.set
    store.set = async (key, value) => { await new Promise(done => setTimeout(done, 50)); await set(key, value) }
    const name = screen.getByLabelText<HTMLInputElement>('Page name')
    // Each letter goes after what the field holds then, as when typing.
    for (const letter of ' now') fireEvent.change(name, { target: { value: name.value + letter } })
    expect(name.value).toBe('PRs & deploys now')
    await vi.waitFor(() => expect(fleet.state.settings.threadPages[0].title).toBe('PRs & deploys now'), { timeout: 2_000 })
    fireEvent.change(name, { target: { value: ' ' } })
    fireEvent.blur(name)
    expect(name.value).toBe('PRs & deploys')
    expect(fleet.state.settings.threadPages[0].title.trim()).not.toBe('')
  })

  it('makes a page from a description', async () => {
    await openTab('Pages')
    const make = screen.getByText('Make page').closest('button')!
    expect(make.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('What the new page should show'), { target: { value: 'Open incidents' } })
    fireEvent.click(make)
    expect((await screen.findByRole('status')).textContent).toContain('Page added')
    expect(fleet.state.settings.threadPages.at(-1)?.title).toBe('Open incidents')
  })

  it('says why a page could not be made, and keeps the description', async () => {
    await openTab('Pages')
    vi.spyOn(fleet.machine('demo')!, 'launch').mockRejectedValue(new Error('No model configured'))
    const idea = screen.getByLabelText('What the new page should show') as HTMLTextAreaElement
    fireEvent.change(idea, { target: { value: 'Open incidents' } })
    fireEvent.click(screen.getByText('Make page'))
    expect((await screen.findByRole('status')).textContent).toContain('No model configured')
    expect(idea.value).toBe('Open incidents')
    expect(fleet.state.settings.threadPages).toHaveLength(1)
  })

  it('turns an existing thread into a page', async () => {
    await openTab('Pages')
    await choose('Use a thread', 'Release notes for 2.4')
    await saved(() => expect(fleet.state.settings.threadPages.at(-1)).toMatchObject({ threadId: 'd3', title: 'Release notes for 2.4' }))
  })
})

describe('Rows and sheets', () => {
  it('switches with a tap anywhere on the row', async () => {
    await openTab('Alerts')
    fireEvent.click(screen.getByText('A thread fails'))
    await saved(() => expect(fleet.state.settings.alerts.failed).toBe(false))
    fireEvent.click(screen.getByText('It asks a question or wants an approval.'))
    await saved(() => expect(fleet.state.settings.alerts.needsYou).toBe(false))
  })

  it('names a choice, holds the focus in its sheet, and gives it back', async () => {
    await openTab('Display')
    const opener = screen.getByRole('button', { name: 'Density: Comfortable' })
    const page = opener.closest('body > div')!
    opener.focus()
    fireEvent.click(opener)
    expect(document.activeElement).toBe(screen.getByRole('dialog', { name: 'Density' }))
    expect(page.hasAttribute('inert')).toBe(true)
    expect(document.documentElement.style.overflow).toBe('hidden')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(page.hasAttribute('inert')).toBe(false)
    expect(document.documentElement.style.overflow).toBe('')
    expect(document.activeElement).toBe(opener)
  })

  it('goes back from a sheet to its page, then home', async () => {
    await openTab('Display')
    fireEvent.click(screen.getByRole('button', { name: /^Clock/ }))
    act(() => history.back())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Display')
    act(() => history.back())
    await screen.findByRole('navigation')
  })
})

describe('Display', () => {
  it('swaps light and dark on bright pictures unless told not to', async () => {
    await openTab('Display')
    const swap = screen.getByRole('switch', { name: 'Swap light and dark on bright pictures' })
    expect(swap.getAttribute('aria-checked')).toBe('true')
    fireEvent.click(swap)
    await saved(() => expect(fleet.state.settings.invertBright).toBe(false))
  })

  it('shows on the phone, in colour, the picture open on the glasses', async () => {
    await openTab('Display')
    expect(screen.queryByRole('figure')).toBeNull()
    act(() => onShow.set({ name: 'chart.png', url: 'blob:chart' }))
    expect(screen.getByRole('img', { name: 'chart.png' }).getAttribute('src')).toBe('blob:chart')
    expect(screen.getByRole('figure').textContent).toContain('On your glasses: chart.png')
    act(() => onShow.set(null))
    expect(screen.queryByRole('figure')).toBeNull()
  })

  it('saves density, scrolling, clock and list details', async () => {
    await openTab('Display')
    await choose('Density', /compact/i)
    await choose('Each swipe scrolls', /screen/i)
    await choose('Clock', /24/)
    fireEvent.click(screen.getByRole('switch', { name: 'Show per-model limits' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Group by project' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Show T3 groups' }))
    await saved(() => expect(fleet.state.settings).toMatchObject({ density: 'compact', scrollBy: 'page', clock: '24h', perModelLimits: false, groupByProject: true, threadGroups: false }))
  })

  it('shows the widget key only in builds that contain the widget', async () => {
    await openTab('Display')
    expect(screen.queryByLabelText('Widget key')).toBeNull()
  })

  it('saves the widget key', async () => {
    vi.stubEnv('VITE_WIDGET_ENDPOINT', 'https://bridge.test/widget')
    await openTab('Display')
    fireEvent.change(screen.getByLabelText('Widget key'), { target: { value: ' secret ' } })
    // Saving it changes nothing on the page, so look again and again.
    await vi.waitFor(async () => expect(await fleet.widgetKey()).toBe('secret'), { timeout: 2_000 })
    fireEvent.change(screen.getByLabelText('Widget key'), { target: { value: 'newer' } })
    cleanup()
    expect(await fleet.widgetKey()).toBe('newer')
  })
})

describe('Glasses pop-ups', () => {
  it('are offered only in builds that contain the widget', async () => {
    await openTab('Alerts')
    expect(screen.queryByText('Glasses pop-ups')).toBeNull()
  })

  it('saves what to hear about, where the widget sends it from', async () => {
    vi.stubEnv('VITE_WIDGET_ENDPOINT', 'https://bridge.test/widget')
    const store = memoryStore()
    fleet = new Fleet(offline, store, 'test')
    await fleet.init()
    await fleet.startDemo()
    render(<App fleet={fleet} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Alerts' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Any thread asks me something' }))
    await saved(() => expect(fleet.state.settings.notify.asking).toBe(false))
    fireEvent.click(screen.getByRole('switch', { name: 'A pinned thread finishes' }))
    await saved(() => expect(fleet.state.settings.notify.finishedPinned).toBe(false))
    fireEvent.click(screen.getByRole('switch', { name: "Today's spend passes my budget" }))
    await saved(() => expect(fleet.state.settings.notify.overBudget).toBe(false))
    await choose('The pop-up shows', /summary/)
    await saved(() => expect(fleet.state.settings.notify.detail).toBe('summary'))
    await choose('A limit passes', 'Never')
    await saved(() => expect(fleet.state.settings.notify.limitPercent).toBe(0))
    fireEvent.click(screen.getByRole('switch', { name: 'Quiet hours' }))
    await screen.findByText('From')
    await choose('From', '23:30')
    await saved(async () => expect(JSON.parse((await store.get('t3g2.notifyPrefs'))!)).toMatchObject({
      asking: false, finishedPinned: false, overBudget: false, limitPercent: 0, detail: 'summary', quietFrom: '23:30', quietTo: '07:00',
    }))
  })
})

describe('Alerts', () => {
  it('saves whether to open on what needs you', async () => {
    await openTab('Alerts')
    fireEvent.click(screen.getByRole('switch', { name: 'Open on what needs me' }))
    await saved(() => expect(fleet.state.settings.alerts.openOnAsk).toBe(true))
  })
})

describe('Machines', () => {
  it('sets what new threads on a machine start with, from what it offers', async () => {
    await openTab('Machines')
    fireEvent.click(screen.getByRole('button', { name: /Demo/ }))
    await screen.findByText('Default (demo-model)')
    await choose('Project', 'storefront')
    await choose('Model', 'Demo model · Demo')
    await choose('Permissions', 'Ask before every action')
    await saved(() => expect(newThreadFor(fleet.state.settings, 'demo')).toMatchObject({ projectId: 'web', instanceId: 'demo', model: 'demo-model' }))
    expect(fleet.state.settings.newThreadByMachine.demo.runtimeMode).not.toBe(DEFAULT_SETTINGS.runtimeMode)
    expect(fleet.state.settings.projectId).toBe(DEFAULT_SETTINGS.projectId)
  })

  it('stars models, which then come first in the model picker', async () => {
    await openTab('Machines')
    fireEvent.click(screen.getByRole('button', { name: /Demo/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Starred models/ }))
    fireEvent.click(screen.getByRole('switch', { name: 'Demo model · Demo' }))
    await saved(() => expect(fleet.state.settings.favoriteModels.demo).toEqual([{ instanceId: 'demo', model: 'demo-model', name: 'Demo model · Demo' }]))
    await choose('Model', '★ Demo model · Demo')
    await saved(() => expect(newThreadFor(fleet.state.settings, 'demo')).toMatchObject({ model: 'demo-model' }))
  })

  it('lists a star for a model the machine no longer offers, so it can be taken away', async () => {
    await openTab('Machines')
    await fleet.updateSettings({ favoriteModels: { demo: [{ instanceId: 'old', model: 'gone', name: 'Gone · Old' }] } })
    fireEvent.click(screen.getByRole('button', { name: /Demo/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Starred models/ }))
    fireEvent.click(screen.getByRole('switch', { name: /Gone · Old/ }))
    await saved(() => expect(fleet.state.settings.favoriteModels.demo).toEqual([]))
  })

  it("shows No project when the saved project isn't on this machine", async () => {
    await openTab('Machines')
    await fleet.updateSettings({ projectId: 'elsewhere' })
    fireEvent.click(screen.getByRole('button', { name: /Demo/ }))
    const line = (await screen.findByText('Project', { selector: 'span' })).parentElement!.parentElement!
    expect(within(line).getByRole('button').textContent).toContain('No project')
  })

  /** The real client against a pretend T3 server, starting unpaired. */
  async function unpaired() {
    const server = t3Server()
    server.codes.add('good-code').add('second')
    fleet = new Fleet(server.net, memoryStore(), 'test')
    await fleet.init()
    render(<App fleet={fleet} />)
    fireEvent.click(screen.getByText('Use an address and a code instead'))
    return { server }
  }
  const pair = (code: string) => {
    fireEvent.change(screen.getByLabelText('Server address or pairing link'), { target: { value: 'box.example.ts.net' } })
    fireEvent.change(screen.getByLabelText('Pairing code'), { target: { value: code } })
    fireEvent.click(screen.getByText('Connect'))
  }

  it('explains a rejected code, then pairs with a good one', async () => {
    const { server } = await unpaired()
    pair('old-code')
    await screen.findByText(/Pairing code rejected/)
    expect(fleet.state.machines).toEqual([])
    pair('good-code')
    await saved(() => expect(fleet.state.machines.map(m => m.label)).toEqual(['Box']))
    expect(server.exchanged).toEqual([{ code: 'good-code', scope: 'orchestration:read orchestration:operate filesystem:read relay:read' }])
  })

  it('says what to check when the address cannot be reached', async () => {
    const { server } = await unpaired()
    server.fetch.mockRejectedValue(new TypeError('Failed to fetch'))
    pair('good-code')
    await screen.findByText(/Can't reach box\.example\.ts\.net\. Check that Tailscale is on/)
    server.fetch.mockImplementation(async () => new Response('', { status: 530 }))
    fireEvent.change(screen.getByLabelText('Server address or pairing link'), { target: { value: 'prod-1.t3coderelay.com' } })
    fireEvent.click(screen.getByText('Connect'))
    await screen.findByText(/T3 Connect on/)
  })

  it('asks for picture files only while that is on', async () => {
    const { server } = await unpaired()
    fireEvent.click(screen.getByRole('switch', { name: 'Show image files' }))
    pair('good-code')
    await saved(() => expect(fleet.state.machines).toHaveLength(1))
    expect(server.exchanged[0].scope).not.toContain('filesystem')
  })

  it('copies the pairing command, and stays quiet when the web view refuses', async () => {
    await unpaired()
    const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValue(undefined)
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }))
    fireEvent.click(screen.getByText('Copy'))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('t3 auth pairing create --scope orchestration:read --scope orchestration:operate --scope filesystem:read --scope relay:read'))
    expect(screen.queryByText('Copied')).toBeNull()
    fireEvent.click(screen.getByText('Copy'))
    await screen.findByText('Copied')
  })

  it('offers the T3 Connect address the machine reports, and joins it to the same machine', async () => {
    const { server } = await unpaired()
    const answer = server.fetch.getMockImplementation()!
    server.fetch.mockImplementation(async (input, init) => input.endsWith('/api/connect/link-state')
      ? Response.json({ linked: true, linkRevoked: false, managedTunnelActive: true, tunnelHostname: 'prod-1.t3coderelay.com' })
      : answer(input, init))
    fireEvent.click(screen.getByRole('switch', { name: 'Read only' }))
    pair('good-code')
    fireEvent.click(await screen.findByRole('button', { name: 'Machines' }))
    fireEvent.click(await screen.findByText('Add T3 Connect for Box'))
    // Asks for the same access the Tailscale pairing has: here, read-only.
    expect(screen.getByLabelText('Pairing command').textContent).not.toContain('operate')
    fireEvent.change(screen.getByLabelText('Pairing code'), { target: { value: 'second' } })
    fireEvent.click(screen.getByText('Connect'))
    await saved(() => expect(fleet.state.machines).toMatchObject([{ label: 'Box', route: 'Tailscale', automatic: true }]))
    expect(server.exchanged.map(e => e.scope)).toEqual(Array(2).fill('orchestration:read filesystem:read relay:read'))
    await waitFor(() => expect(screen.queryByText(/T3 Connect for Box/)).toBeNull())
  })

  it('asks for access:read and access:write only when linked machines are wanted', async () => {
    await unpaired()
    expect(screen.getByLabelText('Pairing command').textContent).not.toContain('access:')
    fireEvent.click(screen.getByRole('switch', { name: 'Linked machines' }))
    expect(screen.getByLabelText('Pairing command').textContent).toContain('--scope access:read --scope access:write')
    expect(screen.getByText(/\+ extras/)).toBeTruthy()
  })

  describe('pairing links', () => {
    const paste = (text: string) => fireEvent.change(screen.getByLabelText('Pairing links'), { target: { value: text } })
    const results = () => within(screen.getByRole('list', { name: 'Pairing results' })).getAllByRole('listitem').map(li => li.textContent)
    async function three() {
      const servers = ['desk', 'laptop', 'studio'].map(name => t3Server(`https://${name}.tail.ts.net`, name, name))
      for (const s of servers.slice(0, 2)) s.codes.add('code-1')
      fleet = new Fleet(network(...servers), memoryStore(), 'test')
      await fleet.init()
      render(<App fleet={fleet} />)
      return servers
    }

    it('connect every computer pasted, say how each went, and keep the one that failed', async () => {
      const [, , studio] = await three()
      paste('https://desk.tail.ts.net/pair#token=code-1\nhttps://laptop.tail.ts.net/pair#token=code-1\nhttps://studio.tail.ts.net/pair#token=old\nhttps://desk.tail.ts.net/pair#token=code-1')
      fireEvent.click(screen.getByText('Connect 3 computers'))
      await waitFor(() => expect(results()).toEqual(['deskConnected', 'laptopConnected', expect.stringMatching(/^studio\.tail\.ts\.netPairing code rejected/)]))
      expect(fleet.state.machines.map(m => m.label).sort()).toEqual(['desk', 'laptop'])
      // The page stays on the results although two computers are in, with only the failed link left to put right.
      expect(screen.getByLabelText<HTMLTextAreaElement>('Pairing links').value).toBe('https://studio.tail.ts.net/pair#token=old')

      studio.codes.add('fresh')
      paste('https://studio.tail.ts.net/pair#token=fresh')
      fireEvent.click(screen.getByText('Connect'))
      await waitFor(() => expect(results()).toEqual(['studioConnected']))
      expect(fleet.state.machines).toHaveLength(3)
      fireEvent.click(screen.getByText('Done'))
      // On to the threads, with adding more under Machines.
      expect(screen.queryByLabelText('Pairing links')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Machines' }))
      expect(screen.getByText('Add a computer or another address')).toBeTruthy()
    })

    it('never leave you stuck here after a link fails, whichever way you go on', async () => {
      const [desk, laptop, studio] = await three()
      const bad = 'https://studio.tail.ts.net/pair#token=old'
      const fail = async () => { fireEvent.click(screen.getByText('Connect')); await screen.findByText(/Pairing code rejected/) }
      // One is in, and the one that is left fails again.
      paste(`https://desk.tail.ts.net/pair#token=code-1\n${bad}`)
      fireEvent.click(screen.getByText('Connect 2 computers'))
      await screen.findByText(/Pairing code rejected/)
      fireEvent.click(screen.getByText('Connect'))
      await waitFor(() => expect(results()).toEqual([expect.stringContaining('rejected')]))
      // By way of the address form as well.
      fireEvent.click(screen.getByText('Use an address and a code instead'))
      fireEvent.click(await screen.findByText('Done'))
      expect(screen.getByRole('navigation')).toBeTruthy()

      // Only a failed link, then a code that works.
      await act(() => fleet.remove('desk'))
      paste(bad)
      await fail()
      fireEvent.click(screen.getByText('Use an address and a code instead'))
      studio.codes.add('typed')
      fireEvent.change(screen.getByLabelText('Server address or pairing link'), { target: { value: 'studio.tail.ts.net' } })
      fireEvent.change(screen.getByLabelText('Pairing code'), { target: { value: 'typed' } })
      fireEvent.click(screen.getByText('Connect'))
      await screen.findByRole('navigation')
      expect(screen.getByText('Connected to studio')).toBeTruthy()

      // Only a failed link, then the demo.
      await act(() => fleet.remove('studio'))
      paste(bad)
      await fail()
      fireEvent.click(screen.getByText('Try the demo'))
      await screen.findByRole('navigation')
      expect([desk, laptop].map(s => s.exchanged.length)).toEqual([1, 0])
    })

    it('keep a link added while others connect', async () => {
      const [desk] = await three()
      const answer = desk.fetch.getMockImplementation()!
      let go = () => {}
      const held = new Promise<void>(done => { go = done })
      desk.fetch.mockImplementation(async (input, init) => { await held; return answer(input, init) })
      const [first, second] = ['desk', 'laptop'].map(name => `https://${name}.tail.ts.net/pair#token=code-1`)
      paste(first)
      fireEvent.click(screen.getByText('Connect'))
      paste(`${first}\n${second}`)
      go()
      await waitFor(() => expect(results()).toEqual(['deskConnected']))
      expect(screen.getByLabelText<HTMLTextAreaElement>('Pairing links').value).toBe(second)
    })

    it('say on the other pages what failed after you left, until you close it', async () => {
      const [, , studio] = await three()
      await act(() => fleet.startDemo())
      fireEvent.click(screen.getByRole('button', { name: 'Machines' }))
      fireEvent.click(screen.getByText('Add a computer or another address'))
      const answer = studio.fetch.getMockImplementation()!
      let go = () => {}
      const held = new Promise<void>(done => { go = done })
      studio.fetch.mockImplementation(async (input, init) => { await held; return answer(input, init) })
      paste('https://studio.tail.ts.net/pair#token=old')
      fireEvent.click(screen.getByText('Connect'))
      fireEvent.click(screen.getByRole('button', { name: 'Back' }))
      await screen.findByRole('navigation')
      go()
      expect((await screen.findByRole('status')).textContent).toMatch(/studio\.tail\.ts\.net is not connected\. Pairing code rejected/)
      fireEvent.click(screen.getByText('Close'))
      expect(screen.queryByRole('status')).toBeNull()
    })

    it('ask for a link when what was pasted has none', async () => {
      await three()
      paste('ABCD1234')
      fireEvent.click(screen.getByText('Connect'))
      expect((await screen.findByRole('alert')).textContent).toMatch(/No pairing link/)
      expect(fleet.state.machines).toEqual([])
    })

    it('ask for the right to find other computers only when that is on', async () => {
      const [desk] = await three()
      const pair = vi.spyOn(fleet, 'pair')
      paste('https://desk.tail.ts.net/pair#token=code-1')
      fireEvent.click(screen.getByText('Connect'))
      await saved(() => expect(fleet.state.machines).toHaveLength(1))
      expect(pair.mock.lastCall![2]!.linked).toBeFalsy()
      desk.codes.add('code-2')
      fireEvent.click(screen.getByRole('switch', { name: 'Find my other computers' }))
      paste('https://desk.tail.ts.net/pair#token=code-2')
      fireEvent.click(screen.getByText('Connect'))
      await waitFor(() => expect(pair).toHaveBeenCalledTimes(2))
      expect(pair.mock.lastCall![2]).toMatchObject({ linked: true, files: true })
    })
  })

  it('offers the machines linked to a paired one, adds one, and says why another cannot be', async () => {
    const zen = t3Server('https://zen.tail.ts.net', 'zen', 'zen')
    const dev = t3Server('https://dev.tail.ts.net', 'dev', 'dev')
    zen.handlers['peerLinks.list'] = () => ({ links: [
      { environmentId: 'dev', label: 'dev', urls: ['https://dev.tail.ts.net'], access: 'full-access', status: 'reachable' },
      { environmentId: 'mac', label: 'mac', urls: ['https://mac.tail.ts.net'], access: 'full-access', status: 'unreachable' },
    ] })
    zen.handlers['peerLinks.pairClient'] = ({ environmentId }: { environmentId: string }) => {
      if (environmentId === 'mac') return { type: 'unsupported', environmentId, label: 'mac', urls: [], reason: 'unreachable' }
      dev.codes.add('dev-code')
      return { type: 'credential', environmentId, label: 'dev', urls: ['https://dev.tail.ts.net'], credential: 'dev-code', expiresAt: NOW }
    }
    fleet = new Fleet(network(zen, dev), memoryStore(), 'test')
    await fleet.init()
    zen.codes.add('zen-code')
    await fleet.pair('zen.tail.ts.net', 'zen-code', { readOnly: true, linked: true })
    await vi.waitFor(() => zen.push('orchestration.subscribeShell', { kind: 'snapshot', snapshot: { threads: [], projects: [] } }))
    render(<App fleet={fleet} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Machines' }))
    await screen.findByText('2 linked machines found')
    screen.getByText('Linked to zen · Full access · Online')
    screen.getByText('Linked to zen · Full access · Offline')
    screen.getByText(/zen couldn't reach mac when it last tried/)

    fireEvent.click(screen.getByRole('button', { name: 'Add all' }))
    await screen.findByText(/zen can't reach mac now/)
    await saved(() => expect(fleet.state.machines.map(m => m.label)).toEqual(['zen', 'dev']))
    expect(dev.exchanged[0].scope).toBe('orchestration:read relay:read')
    expect(screen.getByText('1 linked machine found')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Add mac' }).textContent).toBe('Try again')
    expect(screen.queryByRole('button', { name: 'Add all' })).toBeNull()
  })

  it('tests the connection, turns the machine off and on, and removes it after asking', async () => {
    await unpaired()
    pair('good-code')
    fireEvent.click(await screen.findByRole('button', { name: 'Machines' }))
    fireEvent.click(await screen.findByRole('button', { name: /^Box/ }))
    fireEvent.click(screen.getByText('Test connection'))
    await screen.findByText('Live connection')
    expect(screen.queryByText('Failed')).toBeNull()

    fireEvent.click(screen.getByRole('switch', { name: 'Use this machine' }))
    await saved(() => expect(fleet.state.offMachines).toHaveLength(1))
    expect(fleet.state.threads).toEqual([])
    fireEvent.click(screen.getByRole('switch', { name: 'Use this machine' }))
    await saved(() => expect(fleet.state.machines).toHaveLength(1))

    const sheet = () => within(screen.getByRole('alertdialog', { name: 'Remove Box?' }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(sheet().getByText('Cancel'))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(fleet.state.machines).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(sheet().getByText('Remove'))
    await saved(() => expect(fleet.state.machines).toEqual([]))
    expect(fleet.state.notice).toContain('t3 auth session')
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }))
    fireEvent.click(screen.getByText('Copy'))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^t3 auth session \S+/)))
    fireEvent.click(screen.getByText('Close'))
    expect(fleet.state.notice).toBeNull()
  })
})

describe('Glasses menu', () => {
  it('moves an item in the chosen menu, and restores the default', async () => {
    await openTab('Display')
    fireEvent.click(screen.getByRole('switch', { name: 'Last pick first' }))
    await saved(() => expect(fleet.state.settings.lastPickFirst).toBe(true))
    await choose('Order of the menu on', 'Thread list')
    expect(screen.getByLabelText<HTMLButtonElement>('Move Settle up').disabled).toBe(true)
    fireEvent.click(screen.getByLabelText('Move Snooze until tomorrow up'))
    await saved(() => expect(fleet.state.settings.menuOrder.list?.slice(0, 2)).toEqual(['snooze', 'settle']))
    await saved(() => expect(within(screen.getByLabelText('Menu order: Thread list')).getAllByRole('listitem')[0].textContent).toContain('Snooze'))
    fireEvent.click(screen.getByText('Reset to default'))
    await saved(() => expect(fleet.state.settings.menuOrder).toEqual({}))
  })
})
