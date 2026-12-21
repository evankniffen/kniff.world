import { useLayoutEffect, useRef } from 'react'
import { setTheme, useTheme } from '../theme'
import { paintLightRibbon } from './lightRibbon'
import { clamp, ease, mix } from './wordmarkDrawing'
import './light-study.css'

const lightModes = { daylight: 'Dawn', dusk: 'Dusk' } as const

export function LightStudy() {
  const light = useTheme()
  const position = useRef(light === 'dusk' ? 1 : 0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const draw = useRef<(() => void) | null>(null)

  useLayoutEffect(() => {
    const surface = canvas.current
    if (!surface) return
    const observer = new ResizeObserver(() => draw.current?.())
    observer.observe(surface)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const surface = canvas.current
    const ink = surface?.getContext('2d')
    if (!surface || !ink) return

    draw.current = () => {
      const width = surface.clientWidth
      const height = surface.clientHeight
      if (!width || !height) return
      const density = window.devicePixelRatio || 1
      const pixelWidth = Math.round(width * density)
      const pixelHeight = Math.round(height * density)
      if (surface.width !== pixelWidth) surface.width = pixelWidth
      if (surface.height !== pixelHeight) surface.height = pixelHeight
      ink.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
      ink.clearRect(0, 0, width, height)
      paintLightRibbon(ink, width, height, position.current)
    }

    const target = light === 'dusk' ? 1 : 0
    const start = position.current
    const staticLight = window.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)')
    if (start === target || staticLight.matches) {
      position.current = target
      draw.current()
      return
    }

    const washTime = getComputedStyle(document.documentElement).getPropertyValue('--theme-wash-duration').trim()
    const duration = parseFloat(washTime) * (washTime.endsWith('s') && !washTime.endsWith('ms') ? 1000 : 1) || 880
    const started = performance.now()
    let frame = 0

    const advance = (now: number) => {
      const elapsed = staticLight.matches ? 1 : clamp((now - started) / duration)
      position.current = mix(start, target, ease(elapsed))
      draw.current?.()
      if (elapsed < 1) frame = requestAnimationFrame(advance)
    }
    draw.current()
    frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
  }, [light])

  return (
    <figure className="light-study" data-light={light}>
      <canvas ref={canvas} className="light-field" role="img" aria-label="A suspended Möbius ribbon. Its shadow crosses the page as the light changes between dawn and dusk." />
      <figcaption>
        <div className="light-controls" role="group" aria-label="Site appearance">
          {(['daylight', 'dusk'] as const).map(mode => (
            <label key={mode} className="light-option">
              <input type="radio" name="site-appearance" value={mode} checked={light === mode} onChange={() => setTheme(mode)} />
              <span>{lightModes[mode]}</span>
            </label>
          ))}
        </div>
      </figcaption>
    </figure>
  )
}
