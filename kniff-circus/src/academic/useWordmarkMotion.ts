import { useEffect, type RefObject } from 'react'
import { braidPose } from './braidStudy'
import { wordmarkAnimations, type WordmarkAnimation } from './wordmarkAnimations'
import './wordmark-motion.css'

const clamp = (value: number) => Math.max(0, Math.min(1, value))
const ease = (value: number) => value * value * (3 - 2 * value)

export function useWordmarkMotion(
  headerRef: RefObject<HTMLElement | null>,
  periodRef: RefObject<HTMLElement | null>,
  trackRef: RefObject<HTMLElement | null>,
  animation: WordmarkAnimation,
) {
  useEffect(() => {
    const header = headerRef.current
    const period = periodRef.current
    const track = trackRef.current
    const wordmark = period?.closest<HTMLElement>('.wordmark')
    if (!header || !period || !track || !wordmark) return

    const root = document.documentElement
    const motion = window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)')
    const marks = Array.from(track.querySelectorAll('span'))
    const canvas = track.querySelector('canvas')
    const ink = canvas?.getContext('2d')
    const study = canvas ? wordmarkAnimations[animation].create() : null
    const colors = { ink: getComputedStyle(track).color, accent: getComputedStyle(marks[0]).color }
    let distance = 0
    let originX = 0
    let originY = 0
    let width = 0
    let height = 0
    let frame = 0
    let target = 0
    let position = 0
    let lastFrame = 0
    let catchingUp = false

    function drawMark(mark: HTMLElement, x: number, y: number, spread: number) {
      const offsetX = originX + (x - originX) * spread
      const offsetY = originY + (y - originY) * spread + Math.sin(Math.PI * spread) * 11
      mark.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) translate(-50%, -50%)`
    }

    function drawBraid(position: number, spread: number) {
      const pose = braidPose(position)
      marks.forEach((mark, index) => {
        const { x, rise, move, crossing, tangent } = pose[index]
        drawMark(mark, width * x, height / 2 + rise * 7, spread)
        mark.style.setProperty('--braid-trace', `${Math.abs(move) * crossing * width * .13}px`)
        const heading = Math.atan2(tangent * Math.PI * 7, move * width * .38)
        mark.style.setProperty('--braid-heading', `${heading}rad`)
      })
    }

    const render = (now: number) => {
      frame = 0
      const requested = distance > 0 ? clamp(window.scrollY / distance) : 0
      const largeJump = Math.abs(requested - target) * distance >= 120
      target = requested

      // Follow ordinary scrolling directly. A semester jump keeps the page's
      // instant landing but sweeps the wordmark through the skipped positions.
      const elapsed = catchingUp ? now - lastFrame : 16
      catchingUp = distance > 0 && !motion.matches && (catchingUp || largeJump)
      if (catchingUp) {
        position += (target - position) * (1 - Math.exp(-elapsed / 54))
        catchingUp = Math.abs(target - position) * distance > 1.5
      }
      if (catchingUp) schedule()
      else position = target
      lastFrame = now

      const active = !motion.matches && (!study || !!ink) && position > 0
      wordmark.toggleAttribute('data-wordmark-moving', active)
      if (!active) return

      const entrance = .09
      const spread = ease(clamp(position / entrance))
      const travel = clamp((position - entrance) / (1 - entrance))
      track.style.setProperty('--wordmark-spread', `${spread}`)
      if (study && ink) {
        ink.clearRect(0, 0, width, height)
        ink.save()
        const point = study({ ink, width, height, spread, colors, align: 'start' }, travel)
        ink.restore()
        drawMark(marks[0], point.x, point.y, spread)
      } else {
        drawBraid(travel, spread)
      }
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(render)
    }

    const measure = () => {
      distance = root.scrollHeight - root.clientHeight
      const size = parseFloat(getComputedStyle(period).width)
      width = track.clientWidth
      height = track.clientHeight
      originX = wordmark.offsetLeft + period.offsetLeft - track.offsetLeft + size / 2
      originY = wordmark.offsetTop + period.offsetTop - track.offsetTop + size / 2
      track.style.setProperty('--wordmark-dot-size', `${size}px`)
      root.style.setProperty('--academic-header-height', `${header.offsetHeight}px`)

      if (canvas && ink) {
        const scale = window.devicePixelRatio || 1
        canvas.width = Math.round(width * scale)
        canvas.height = Math.round(height * scale)
        ink.setTransform(scale, 0, 0, scale, 0, 0)
        ink.lineJoin = 'round'
        ink.lineCap = 'round'
      }
      schedule()
    }

    const resize = new ResizeObserver(measure)
    resize.observe(header)
    resize.observe(document.body)
    const theme = new MutationObserver(() => {
      colors.ink = getComputedStyle(track).color
      colors.accent = getComputedStyle(marks[0]).color
      schedule()
    })
    theme.observe(root, { attributes: true, attributeFilter: ['data-theme'] })
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', measure)
    motion.addEventListener('change', schedule)
    measure()
    target = position = distance > 0 ? clamp(window.scrollY / distance) : 0

    return () => {
      resize.disconnect()
      theme.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', measure)
      motion.removeEventListener('change', schedule)
      cancelAnimationFrame(frame)
      wordmark.removeAttribute('data-wordmark-moving')
      root.style.removeProperty('--academic-header-height')
    }
  }, [animation, headerRef, periodRef, trackRef])
}
