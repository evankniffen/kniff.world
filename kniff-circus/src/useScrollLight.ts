import { useEffect, type RefObject } from 'react'
import './scroll-light.css'

const clamp = (value: number) => Math.max(0, Math.min(1, value))

export function useScrollLight(scrollRef?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const track = scrollRef?.current ?? document.documentElement
    const scrollTarget = scrollRef ? track : window
    const content = scrollRef ? track : document.body
    let measureFrame = 0
    let scrollFrame = 0

    function updatePosition() {
      const distance = track.scrollHeight - track.clientHeight
      const position = distance > 0 ? clamp(track.scrollTop / distance) : 0
      track.style.setProperty('--scroll-position', `${(position * 100).toFixed(2)}%`)
    }

    function measure() {
      measureFrame = 0
      const { clientHeight, scrollHeight, scrollTop } = track
      const distance = scrollHeight - clientHeight

      if (distance > 0 && clientHeight > 0) {
        const viewportTop = scrollRef ? track.getBoundingClientRect().top + track.clientTop : 0
        const thumb = Math.min(1, Math.max(clientHeight / scrollHeight, 32 / clientHeight))
        const positions = new Set(Array.from(content.querySelectorAll('[data-scroll-mark]'), section => {
          const offset = scrollTop + section.getBoundingClientRect().top - viewportTop
          return ((thumb / 2 + clamp(offset / distance) * (1 - thumb)) * 100).toFixed(2) + '%'
        }))
        const marks = Array.from(positions, position =>
          `linear-gradient(var(--scroll-etch), var(--scroll-etch)) center ${position} / 8px 1px no-repeat`,
        )
        if (marks.length) track.style.setProperty('--scroll-marks', marks.join(', ') + ',')
        else track.style.removeProperty('--scroll-marks')
      } else {
        track.style.removeProperty('--scroll-marks')
      }

      updatePosition()
    }

    function scheduleMeasure() {
      if (!measureFrame) measureFrame = requestAnimationFrame(measure)
    }

    function schedulePosition() {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0
        updatePosition()
      })
    }

    const resize = new ResizeObserver(scheduleMeasure)
    const changes = new MutationObserver(scheduleMeasure)
    resize.observe(content)
    changes.observe(content, { childList: true, subtree: true })
    scrollTarget.addEventListener('scroll', schedulePosition, { passive: true })
    window.addEventListener('resize', scheduleMeasure)
    track.classList.add('light-scroll')
    measure()

    return () => {
      resize.disconnect()
      changes.disconnect()
      scrollTarget.removeEventListener('scroll', schedulePosition)
      window.removeEventListener('resize', scheduleMeasure)
      cancelAnimationFrame(measureFrame)
      cancelAnimationFrame(scrollFrame)
      track.classList.remove('light-scroll')
      track.style.removeProperty('--scroll-position')
      track.style.removeProperty('--scroll-marks')
    }
  }, [scrollRef])
}
