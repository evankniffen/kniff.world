import type { RefObject } from 'react'
import './site-header.css'

export function SiteWordmark({ period }: { period?: RefObject<HTMLSpanElement | null> }) {
  return (
    <span className="wordmark-type" aria-hidden="true">
      <span>kniff</span><span ref={period} className="wordmark-dot" /><span>world</span>
    </span>
  )
}
