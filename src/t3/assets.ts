import type { Net } from '../net'
import { outputImageCount } from '../images/find'
import { serverUrl } from './http'
import { hasScope } from './insights'
import { rpc, RpcError } from './rpc'
import type { Session } from './session'

/** What T3 can sign a short-lived address for. The names are T3's own. */
export type AssetResource =
  | { _tag: 'attachment'; attachmentId: string; fileName?: string; mimeType?: string; disposition: 'inline' }
  | { _tag: 'media-file'; threadId: string; path: string }
  | { _tag: 'tool-output-image'; threadId: string; itemId: string; index: number }

/** Lets the app open picture files a reply or a tool points at. T3 has no narrower permission for that. */
export const FILES_SCOPE = 'filesystem:read'
/** Bigger pictures are refused: a phone would struggle to hold them. */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024
const IMAGE_TIMEOUT_MS = 45_000

export class ImageError extends Error {
  constructor(readonly reason: 'permission' | 'gone' | 'large' | 'offline' | 'unreadable', message: string) {
    super(message)
    this.name = 'ImageError'
  }
}

const noPermission = (label: string) => new ImageError('permission', `${label} was paired without “Show image files”. Pair it again with that on to see this picture.`)
const gone = () => new ImageError('gone', 'This picture is no longer on the computer.')

/** The picture's bytes. `label` names the computer in errors. */
export async function loadImage(net: Net, session: Session, resource: AssetResource, label: string): Promise<Blob> {
  if (resource._tag === 'media-file' && !hasScope(session, FILES_SCOPE)) throw noPermission(label)
  let relativeUrl: string
  try {
    ({ relativeUrl } = await rpc<{ relativeUrl: string }>(net, session, 'assets.createUrl', { resource }))
  } catch (error) {
    if (!(error instanceof RpcError)) throw error
    if (error.tag === 'EnvironmentAuthorizationError') throw noPermission(label)
    if (error.tag?.startsWith('Asset')) throw gone()
    throw error
  }
  return download(serverUrl(session.origin, relativeUrl, 'The picture’s address was rejected.'))
}

/** How many pictures a finished tool returned, for a tool whose result the thread leaves out. */
export async function toolImageCount(net: Net, session: Session, threadId: string, itemId: string): Promise<number> {
  const { item } = await rpc<{ item: { output?: unknown } | null }>(net, session, 'orchestration.getTurnItem', { threadId, itemId })
  return outputImageCount(item?.output)
}

/**
 * XMLHttpRequest, not net.fetch: inside the Even app fetch is a native bridge that may not carry binary
 * bodies. The signed address needs no headers, and T3 allows any origin to read it.
 */
function download(url: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('GET', url)
    xhr.responseType = 'blob'
    xhr.timeout = IMAGE_TIMEOUT_MS
    const tooLarge = () => { reject(new ImageError('large', 'This picture is too big to show here (over 25 MB).')); xhr.abort() }
    xhr.onprogress = event => { if (Math.max(event.total, event.loaded) > MAX_IMAGE_BYTES) tooLarge() }
    xhr.onload = () => {
      const blob = xhr.response as Blob | null
      if (xhr.status === 404 || xhr.status === 410) return reject(gone())
      if (xhr.status !== 200 || !blob?.size) return reject(new ImageError('offline', `The picture did not load (${xhr.status}).`))
      if (blob.size > MAX_IMAGE_BYTES) return tooLarge()
      resolve(blob)
    }
    xhr.onerror = () => reject(new ImageError('offline', 'The picture did not load. Check the connection.'))
    xhr.ontimeout = () => reject(new ImageError('offline', 'The picture took too long to load.'))
    xhr.send()
  })
}
