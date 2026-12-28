import { useSyncExternalStore } from 'react'
import { onShow } from '../images/onShow'

/** What the glasses show in green, here in colour and in full. Only while a picture is open there. */
export function PictureCard() {
  const picture = useSyncExternalStore(listener => onShow.onChange(listener), () => onShow.current)
  if (!picture) return null
  return (
    <figure className="m-0 mb-1.5 overflow-hidden rounded-[6px] bg-surface">
      <img src={picture.url} alt={picture.name} className="block max-h-[60vh] w-full object-contain" />
      <figcaption className="truncate px-4 py-3 text-[13px] text-text-dim">On your glasses: {picture.name}</figcaption>
    </figure>
  )
}
