import { vi } from 'vitest'

/** An XMLHttpRequest that waits for the test to answer it. `last` is the newest one sent. */
export class FakeXhr {
  static last: FakeXhr | undefined
  url = ''
  status = 0
  response: Blob | null = null
  responseType = ''
  timeout = 0
  aborted = false
  readonly headers: Record<string, string> = {}
  onload?: () => void
  onerror?: () => void
  ontimeout?: () => void
  onprogress?: (event: { total: number; loaded: number }) => void
  open(_method: string, url: string) { this.url = url }
  setRequestHeader(name: string, value: string) { this.headers[name] = value }
  send() { FakeXhr.last = this }
  abort() { this.aborted = true }
  answer(status: number, body: Blob) { this.status = status; this.response = body; this.onload?.() }
}

export function stubXhr() {
  FakeXhr.last = undefined
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
}
