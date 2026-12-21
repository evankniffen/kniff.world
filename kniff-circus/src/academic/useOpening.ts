import { useEffect, useRef, type RefObject } from 'react'

export function useOpening(home: boolean, periodRef: RefObject<HTMLElement | null>) {
  const replay = useRef<() => void>(null)

  useEffect(() => {
    if (!home) return

    const root = document.documentElement
    const scene = document.getElementById('site-opening')
    const printType = scene?.querySelector<HTMLElement>('.opening-type')
    const printPeriod = printType?.querySelector('.wordmark-dot')
    const travelingPeriod = scene?.querySelector<HTMLElement>('.opening-pin')
    const headerPeriod = periodRef.current
    const headerType = headerPeriod?.parentElement
    if (!scene || !printType || !printPeriod || !travelingPeriod || !headerType || !headerPeriod) return

    const motion = matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)')
    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    let frame = 0
    let timeout = 0

    function finish() {
      cancelAnimationFrame(frame)
      window.clearTimeout(timeout)
      delete root.dataset.opening
    }

    const play = () => {
      finish()
      if (motion.matches || window.scrollY > 0) return

      root.dataset.opening = 'loading'
      frame = requestAnimationFrame(() => {
        const stage = scene.getBoundingClientRect()
        const source = printPeriod.getBoundingClientRect()
        const destination = headerPeriod.getBoundingClientRect()
        const print = printType.getBoundingClientRect()
        const header = headerType.getBoundingClientRect()
        const x = destination.left + destination.width / 2 - (source.left + source.width / 2)
        const y = destination.top + destination.height / 2 - (source.top + source.height / 2)
        printType.style.setProperty('--type-x', `${header.left + header.width / 2 - (print.left + print.width / 2)}px`)
        printType.style.setProperty('--type-y', `${header.top + header.height / 2 - (print.top + print.height / 2)}px`)
        printType.style.setProperty('--type-scale', `${header.width / print.width}`)
        travelingPeriod.style.setProperty('--pin-left', `${source.left - stage.left}px`)
        travelingPeriod.style.setProperty('--pin-top', `${source.top - stage.top}px`)
        travelingPeriod.style.setProperty('--pin-size', `${source.width}px`)
        travelingPeriod.style.setProperty('--dock-x', `${x}px`)
        travelingPeriod.style.setProperty('--dock-y', `${y}px`)
        travelingPeriod.style.setProperty('--dock-scale', `${destination.width / source.width}`)
        root.dataset.opening = 'docking'
        timeout = window.setTimeout(finish, 1240)
      })
    }

    replay.current = play
    if (root.dataset.opening === 'loading') {
      try {
        sessionStorage.setItem('kniff-opening-stamp-seen', '1')
      } catch { /* The opening still works when storage is unavailable. */ }
      play()
    }

    travelingPeriod.addEventListener('animationend', event => {
      if (event.animationName === 'period-dock') finish()
    }, options)
    for (const event of ['focusin', 'pointerdown', 'resize', 'scroll', 'pagehide']) {
      window.addEventListener(event, finish, options)
    }
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape') finish()
    }, options)
    motion.addEventListener('change', finish, options)

    return () => {
      listeners.abort()
      replay.current = null
      // React's development remount must still be able to play the initial scene.
      if (root.dataset.opening === 'docking') finish()
      else cancelAnimationFrame(frame)
    }
  }, [home, periodRef])

  return () => replay.current?.()
}
