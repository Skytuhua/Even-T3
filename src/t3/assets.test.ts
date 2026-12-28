import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeXhr, stubXhr } from '../../test/fakeXhr'
import { NOW, t3Server } from '../../test/t3Server'
import { FILES_SCOPE, loadImage, MAX_IMAGE_BYTES, toolImageCount } from './assets'
import { Machine } from './machine'
import { RpcError } from './rpc'

const relativeUrl = '/api/assets/signed.token/home.png'
const file = { _tag: 'media-file', threadId: 't', path: 'shots/home.png' } as const
const upload = { _tag: 'attachment', attachmentId: 'a', disposition: 'inline' } as const

function setup(createUrl: () => unknown = () => ({ relativeUrl, expiresAt: 0 })) {
  const server = t3Server()
  server.session.scope += ` ${FILES_SCOPE}`
  server.handlers['assets.createUrl'] = createUrl
  const load = (resource: Parameters<typeof loadImage>[2] = file) => loadImage(server.net, server.session, resource, 'Studio')
  return { server, load }
}

beforeEach(stubXhr)
afterEach(() => vi.unstubAllGlobals())

describe('loading a picture', () => {
  it('asks for a signed address and reads it from the paired computer, without its token', async () => {
    const { server, load } = setup()
    const loading = load()
    await vi.waitFor(() => expect(FakeXhr.last).toBeDefined())
    expect(server.calls).toEqual([{ tag: 'assets.createUrl', payload: { resource: file } }])
    expect(FakeXhr.last!.url).toBe(server.session.origin + relativeUrl)
    expect(FakeXhr.last!.headers).toEqual({})
    FakeXhr.last!.answer(200, new Blob(['png']))
    expect(await (await loading).text()).toBe('png')
  })

  it('never follows an address to another server', async () => {
    for (const bad of ['//evil.example/a', '@evil.example/a', 'https://evil.example/a', '\\\\evil.example\\a']) {
      const { load } = setup(() => ({ relativeUrl: bad }))
      await expect(load()).rejects.toThrow('address was rejected')
    }
    expect(FakeXhr.last).toBeUndefined()
  })

  it('says which permission is missing, before asking when it can tell', async () => {
    const { server, load } = setup(() => { throw new RpcError('The authenticated token is missing required scope.', 'EnvironmentAuthorizationError') })
    await expect(load(upload)).rejects.toMatchObject({ reason: 'permission' })
    server.session.scope = 'orchestration:read'
    server.calls.length = 0
    await expect(load()).rejects.toThrow('Studio was paired without “Show image files”')
    expect(server.calls).toEqual([])
  })

  it('says when the file is gone, both when asking and when loading', async () => {
    const { load } = setup(() => { throw new RpcError('', 'AssetWorkspaceAssetNotFoundError') })
    await expect(load()).rejects.toMatchObject({ reason: 'gone' })
    const later = setup().load()
    await vi.waitFor(() => expect(FakeXhr.last).toBeDefined())
    FakeXhr.last!.answer(404, new Blob(['no']))
    await expect(later).rejects.toMatchObject({ reason: 'gone' })
  })

  it('stops a picture that is too big as soon as its size is known', async () => {
    const loading = setup().load()
    await vi.waitFor(() => expect(FakeXhr.last).toBeDefined())
    FakeXhr.last!.onprogress?.({ total: MAX_IMAGE_BYTES + 1, loaded: 1000 })
    await expect(loading).rejects.toMatchObject({ reason: 'large' })
    expect(FakeXhr.last!.aborted).toBe(true)
  })

  it('tells a lost connection, a slow one and an error from the server apart', async () => {
    const fail = async (how: (xhr: FakeXhr) => void) => {
      FakeXhr.last = undefined
      const loading = setup().load().catch((e: Error) => e.message)
      await vi.waitFor(() => expect(FakeXhr.last).toBeDefined())
      how(FakeXhr.last!)
      return loading
    }
    expect(await fail(x => x.onerror?.())).toContain('Check the connection')
    expect(await fail(x => x.ontimeout?.())).toContain('took too long')
    expect(await fail(x => x.answer(500, new Blob(['oops'])))).toContain('(500)')
    expect(await fail(x => x.answer(200, new Blob([])))).toContain('did not load')
  })
})

describe('pictures of a finished tool', () => {
  it('are counted from the full result', async () => {
    const { server } = setup()
    server.handlers['orchestration.getTurnItem'] = () => ({ item: { output: { content: [{ type: 'text' }, { type: 'image', mimeType: 'image/png' }] } } })
    expect(await toolImageCount(server.net, server.session, 't', 'i')).toBe(1)
    expect(server.calls.at(-1)).toEqual({ tag: 'orchestration.getTurnItem', payload: { threadId: 't', itemId: 'i' } })
    server.handlers['orchestration.getTurnItem'] = () => ({ item: null })
    expect(await toolImageCount(server.net, server.session, 't', 'i')).toBe(0)
  })
})

describe('a picture written into a message', () => {
  it('is read on the phone, without any request', async () => {
    const { server } = setup()
    const machine = new Machine(server.net, { id: 'box', label: 'Box', session: server.session }, () => {}, () => {})
    const blob = await machine.image({ key: 'k', name: 'dot', at: NOW, from: 'agent', source: { _tag: 'data', uri: 'data:image/png;base64,aGVs\nbG8=' } })
    expect([blob.type, await blob.text()]).toEqual(['image/png', 'hello'])
    expect(server.fetch).not.toHaveBeenCalled()
    machine.stop()
  })
})
