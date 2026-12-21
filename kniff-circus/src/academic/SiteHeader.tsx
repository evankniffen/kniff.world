import { useEffect, useRef, useState } from 'react'
import { useOpening } from './useOpening'
import { useWordmarkMotion } from './useWordmarkMotion'
import { rememberWordmarkAnimation, selectWordmarkAnimation, wordmarkAnimationNames, wordmarkAnimations, type WordmarkAnimation } from './wordmarkAnimations'
import { SiteWordmark } from './SiteWordmark'
import { SiteHeaderLayout } from './SiteHeaderLayout'
import './opening.css'

interface SiteHeaderProps {
  page: 'home' | 'coursework' | 'integrals'
}

const preview = new URLSearchParams(window.location.search).get('motion')
const motionQuery = preview === 'preview' || preview === 'shuffle' ? `?motion=${preview}` : ''
// One selection per document, including React's development remount.
const initialAnimation = selectWordmarkAnimation(preview)

export function SiteHeader({ page }: SiteHeaderProps) {
  const header = useRef<HTMLElement>(null)
  const period = useRef<HTMLSpanElement>(null)
  const motion = useRef<HTMLAnchorElement>(null)
  const [animation, setAnimation] = useState(initialAnimation)
  const hasCanvas = animation !== 'braid'
  const replay = useOpening(page === 'home', period)
  useWordmarkMotion(header, period, motion, animation)

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) setAnimation(selectWordmarkAnimation(preview))
    }

    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  function handleWordmark() {
    if (window.scrollY > 0) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({ top: 0, behavior: reduce ? 'instant' : 'smooth' })
    } else {
      replay()
    }
  }

  return (
    <SiteHeaderLayout
      page={page}
      headerRef={header}
      query={motionQuery}
      brand={(
        <div className="wordmark-group">
          {page === 'home' ? (
            <button className="wordmark" type="button" onClick={handleWordmark} aria-label="kniff.world, back to top or replay opening">
              <SiteWordmark period={period} />
            </button>
          ) : (
            <a className="wordmark" href={`/${motionQuery}`} aria-label="kniff.world, home"><SiteWordmark period={period} /></a>
          )}
          <a key={animation} ref={motion} className="wordmark-motion" data-animation={animation}
            href="/animations/" aria-label="View header animations" title="View header animations">
            {hasCanvas && <canvas aria-hidden="true" />}
            <span aria-hidden="true" />
            {!hasCanvas && <><span aria-hidden="true" /><span aria-hidden="true" /></>}
          </a>
        </div>
      )}
      preview={preview === 'preview' && (
        <select className="motion-preview" aria-label="Preview a wordmark animation" value={animation}
          onChange={event => setAnimation(rememberWordmarkAnimation(event.target.value as WordmarkAnimation))}>
          {wordmarkAnimationNames.map(name => <option key={name} value={name}>{wordmarkAnimations[name].label}</option>)}
        </select>
      )}
    />
  )
}
