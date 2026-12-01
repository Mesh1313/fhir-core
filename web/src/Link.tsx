import type { MouseEvent, ReactNode } from 'react'
import { navigate } from './navigation'

/** In-app link. Modified clicks (open in new tab and so on) keep the browser's behaviour. */
export default function Link({ href, children }: { href: string; children: ReactNode }) {
  function onClick(e: MouseEvent) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(href)
  }
  return (
    <a href={href} onClick={onClick}>
      {children}
    </a>
  )
}
