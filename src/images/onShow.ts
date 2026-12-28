/** The picture now on the glasses, for the phone to show in full colour. */
export interface OnShow { name: string; url: string }

let current: OnShow | null = null
const listeners = new Set<() => void>()

export const onShow = {
  get current() { return current },
  set(next: OnShow | null) {
    if (next?.url === current?.url && next?.name === current?.name) return
    current = next
    for (const listener of listeners) listener()
  },
  onChange(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  },
}
