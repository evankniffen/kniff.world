import type { ReactNode, RefObject } from 'react'
import { ThemeToggle } from '../ThemeToggle'
import { SiteWordmark } from './SiteWordmark'

interface SiteHeaderLayoutProps {
  page: 'home' | 'coursework' | 'play' | 'animations' | 'integrals'
  headerRef?: RefObject<HTMLElement | null>
  brand?: ReactNode
  preview?: ReactNode
  query?: string
}

export function SiteHeaderLayout({ page, headerRef, brand, preview, query = '' }: SiteHeaderLayoutProps) {
  return (
    <header ref={headerRef} className="site-header">
      {brand ?? <a className="wordmark" href="/" aria-label="kniff.world, home"><SiteWordmark /></a>}
      <nav aria-label="Site">
        <a href={`/${query}`} aria-current={page === 'home' ? 'page' : undefined}>Homebase</a>
        <a href={`/coursework/${query}`} aria-current={page === 'coursework' ? 'page' : undefined}>Coursework</a>
        <a href={`/integrals/${query}`} aria-current={page === 'integrals' ? 'page' : undefined}>Integrals</a>
        <a href="/play/" aria-current={page === 'play' ? 'page' : undefined}>Play</a>
        <ThemeToggle />
      </nav>
      {preview && <div className="site-header-preview">{preview}</div>}
    </header>
  )
}
