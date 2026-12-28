// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Fleet } from '../fleet'
import { browserStore } from '../store'
import { swipes } from '../glasses/swipes'
import { App } from './App'

const net = { fetch: vi.fn(async () => { throw new Error('Unexpected network access') }), WebSocket, inEven: false }
const open = async () => {
  const fleet = new Fleet(net, browserStore, 'test')
  await fleet.init()
  render(<App fleet={fleet} />)
  return fleet
}

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
  for (const name of ["localStorage", "sessionStorage"]) {
    const data = new Map<string, string>()
    vi.stubGlobal(name, { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value), removeItem: (key: string) => data.delete(key) })
  }
  net.fetch.mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  expect(net.fetch).not.toHaveBeenCalled()
})

describe('phone in demo mode', () => {
  it('opens the selected demo thread on the glasses and expands the list', async () => {
    const fleet = await open()
    const handler = vi.fn(async () => true)
    fleet.setOpenHandler(handler)
    fireEvent.click(screen.getByText('Try the demo'))
    fireEvent.click(await screen.findByText('Pick a charting library'))
    expect(handler).toHaveBeenCalledWith('demo', 'd7')
    expect((await screen.findByRole('status')).textContent).toContain('Opened')
    // Working and waiting threads have lists of their own, so it takes one more pinned thread to pass the limit.
    await act(() => fleet.machine('demo')!.setPinned('o1', true))
    fireEvent.click(await screen.findByText(/Show \d+ more/))
    expect(screen.getByText('Spike: cache product pages at the edge')).toBeTruthy()
    expect(screen.getByText('Show fewer')).toBeTruthy()
  })

  it('lists what needs you and what is working first, each thread once', async () => {
    await open()
    fireEvent.click(screen.getByText('Try the demo'))
    await screen.findByText('Pick a charting library')
    const headings = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)
    expect(headings.slice(0, 4)).toEqual(['Needs you', 'Working', 'Pinned', 'Other threads'])
    expect(screen.getAllByText('Fix flaky checkout e2e test')).toHaveLength(1)
    expect(screen.getByText('Fix flaky checkout e2e test').closest('section')!.textContent).toContain('Working')
    // In words, what each is doing or asking.
    expect(screen.getByText(/^Run a command\? pnpm db:migrate/)).toBeTruthy()
    expect(screen.getByText(/^(Reading|Running|Editing|Thinking).* · storefront$/)).toBeTruthy()
    // It can still be unpinned from there.
    expect(screen.getByRole('button', { name: 'Unpin Fix flaky checkout e2e test' })).toBeTruthy()
  })

  it('lists the other threads by project when asked', async () => {
    const fleet = await open()
    fireEvent.click(screen.getByText('Try the demo'))
    expect(await screen.findByText('Other threads')).toBeTruthy()
    await fleet.updateSettings({ groupByProject: true })
    await waitFor(() => expect(screen.queryByText('Other threads')).toBeNull())
    expect(screen.getByText('storefront')).toBeTruthy()
  })

  it('lists a T3 group under its name', async () => {
    const fleet = await open()
    fireEvent.click(screen.getByText('Try the demo'))
    expect(await screen.findByText('Other threads')).toBeTruthy()
    const demo = fleet.machine('demo') as unknown as { threads: Map<string, { shell: object }>; publish(): void; poll(): Promise<void> }
    for (const id of ['o1', 'o2']) demo.threads.get(id)!.shell = { ...demo.threads.get(id)!.shell, createdBy: id === 'o2' ? 'user' : 'agent', group: { id: 'g', name: 'Platform work' } }
    demo.publish()
    await demo.poll()
    expect(await screen.findByText('Platform work')).toBeTruthy()
    // The thread that runs the group comes first.
    const lead = screen.getByText('Bump Node to 24')
    expect(lead.compareDocumentPosition(screen.getByText(/^Spike/)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await fleet.updateSettings({ threadGroups: false })
    await waitFor(() => expect(screen.queryByText('Platform work')).toBeNull())
  })

  it('persists alert preferences and the open screen after reopening', async () => {
    const fleet = await open()
    fireEvent.click(screen.getByText('Try the demo'))
    fireEvent.click(await screen.findByRole('button', { name: 'Alerts' }))
    const getSwitch = () => screen.getByRole('switch', { name: 'A thread fails' })
    const initial = fleet.state.settings.alerts.failed
    fireEvent.click(getSwitch())
    await waitFor(() => expect(getSwitch().getAttribute('aria-checked')).toBe(String(!initial)))
    cleanup()
    const next = await open()
    expect(next.state.settings.alerts.failed).toBe(!initial)
    expect(getSwitch().getAttribute('aria-checked')).toBe(String(!initial))
  })

  it('takes the pages of the demo away with it', async () => {
    const fleet = await open()
    fireEvent.click(screen.getByText('Try the demo'))
    await screen.findByText('Pick a charting library')
    expect(fleet.state.settings.threadPages).toHaveLength(1)
    await act(() => fleet.remove('demo'))
    expect(fleet.state.settings.threadPages).toEqual([])
    expect(fleet.state.settings.pages).toEqual(['pinned', 'dashboard', 'usage', 'tasks'])
  })

  it('tells a new user what the app does and what to turn on first', async () => {
    await open()
    expect(screen.getByText(/See and answer your T3 Code threads on your glasses/)).toBeTruthy()
    expect(screen.getByText(/Turn on T3 Connect there/)).toBeTruthy()
  })

  it('says where the threads went when every computer is off', async () => {
    const session = { origin: 'https://desk.example.ts.net', accessToken: 't', expiresAt: Date.now() + 86_400_000, scope: 'orchestration:read' }
    localStorage.setItem('t3g2.machines', JSON.stringify([{ id: 'desk', label: 'desk', off: true, session }]))
    await open()
    expect(screen.getByText(/Your computers are turned off/)).toBeTruthy()
    expect(screen.queryByText(/Pin a thread below/)).toBeNull()
  })

  it('pins and unpins a thread, and says why it could not', async () => {
    const fleet = await open()
    fireEvent.click(screen.getByText('Try the demo'))
    const pinned = () => fleet.state.threads.some(t => t.title.startsWith('Bump Node'))
    fireEvent.click(await screen.findByRole('button', { name: /^Pin Bump Node/ }))
    await waitFor(() => expect(pinned()).toBe(true))
    expect((await screen.findByRole('status')).textContent).toContain('Pinned')
    fireEvent.click(screen.getByText(/Show \d+ more/))
    const unpin = () => screen.getByRole<HTMLButtonElement>('button', { name: /^Unpin Bump Node/ })
    await waitFor(() => expect(unpin().disabled).toBe(false))
    vi.spyOn(fleet.machine('demo')!, 'setPinned').mockRejectedValueOnce(new Error('T3 is offline'))
    fireEvent.click(unpin())
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('T3 is offline'))
    await waitFor(() => expect(unpin().disabled).toBe(false))
    fireEvent.click(unpin())
    await waitFor(() => expect(pinned()).toBe(false))
  })

  it('explains the gestures without leaving the app, with GitHub one tap further', async () => {
    await open()
    fireEvent.click(screen.getByText('Try the demo'))
    fireEvent.click(await screen.findByRole('button', { name: 'Help' }))
    expect(screen.getByText('Tap, then hold')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Thread Lens/ }).getAttribute('href')).toContain('github.com/astorrer/threadlens')
    expect(screen.getByRole('link', { name: /guide/ }).getAttribute('href')).toMatch(/docs\/guide$/)
  })

  it('shows under Help how the glasses report swipes', async () => {
    swipes.reset()
    await open()
    fireEvent.click(screen.getByText('Try the demo'))
    fireEvent.click(await screen.findByRole('button', { name: 'Help' }))
    expect(screen.getByText('Swipe on the glasses to see it here.')).toBeTruthy()
    act(() => { swipes.repeat('down', 1000); swipes.repeat('down', 1080) })
    expect(screen.getByText('Down · repeat')).toBeTruthy()
    expect(screen.getByText('80 ms later')).toBeTruthy()
  })

  it('says that it is unofficial and where your data goes before anything is connected, and later under Help', async () => {
    await open()
    const told = () => {
      expect(screen.getAllByText(/unofficial/).length).toBeGreaterThan(0)
      expect(screen.getByText('Your voice')).toBeTruthy()
      expect(screen.getByText('Receive nothing. There are no accounts, ads or tracking.')).toBeTruthy()
      expect(screen.getByRole('link', { name: 'Privacy policy on GitHub' }).getAttribute('href')).toBe('https://github.com/Skytuhua/Even-T3/blob/main/PRIVACY.md')
    }
    told()
    fireEvent.click(screen.getByText('Try the demo'))
    fireEvent.click(await screen.findByRole('button', { name: 'Help' }))
    told()
    expect(screen.getByText('Version').nextElementSibling?.textContent).toMatch(/^\d+\.\d+\.\d+$/)
    expect(screen.getByRole('link', { name: 'Report a problem' }).getAttribute('href')).toBe('https://github.com/Skytuhua/Even-T3/issues')
  })

  it('goes back to the home screen with the arrow', async () => {
    await open()
    fireEvent.click(screen.getByText('Try the demo'))
    fireEvent.click(await screen.findByRole('button', { name: 'Display' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Display')
    expect(screen.queryByText('Pinned')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    await screen.findByText('Pinned')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('T3 Remote')
  })

  it('shows minimal scopes and supports read-only pairing without submitting', async () => {
    await open()
    fireEvent.click(screen.getByText('Use an address and a code instead'))
    const command = () => screen.getByLabelText('Pairing command').textContent
    expect(command()).toBe('t3 auth pairing create --scope orchestration:read --scope orchestration:operate --scope filesystem:read --scope relay:read')
    fireEvent.click(screen.getByText(/Pairing permissions/))
    fireEvent.click(screen.getByRole('switch', { name: 'Manage providers' }))
    expect(command()).toContain('providers:manage')
    fireEvent.click(screen.getByRole('switch', { name: 'Read only' }))
    expect(command()).toBe('t3 auth pairing create --scope orchestration:read --scope filesystem:read --scope relay:read')
    expect(screen.queryByRole('switch', { name: 'Manage providers' })).toBeNull()
  })
})
