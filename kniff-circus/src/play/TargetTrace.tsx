import { useLayoutEffect, useRef } from 'react'
import { useTheme } from '../theme'
import { nextTarget } from './helpers'

function drawTrace(canvas: HTMLCanvasElement, target: number, hits: number) {
  const { width, height } = canvas.getBoundingClientRect()
  const density = window.devicePixelRatio
  if (canvas.width !== Math.round(width * density)) canvas.width = Math.round(width * density)
  if (canvas.height !== Math.round(height * density)) canvas.height = Math.round(height * density)
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.setTransform(density, 0, 0, density, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const styles = getComputedStyle(canvas)
  const rule = styles.getPropertyValue('--play-rule')
  const ink = styles.getPropertyValue('--play-ink')
  const signal = styles.getPropertyValue('--play-dot')
  const center = width * .64
  const range = Math.max(29, target)
  const yAt = (value: number) => height / 2 + (21 - value) * (height - 16) / range
  const cursorY = yAt(nextTarget(target, hits))

  ctx.strokeStyle = rule
  ctx.lineWidth = 1
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.moveTo(0, yAt(21))
  ctx.lineTo(width, yAt(21))
  ctx.moveTo(center, cursorY)
  ctx.lineTo(center, height)
  ctx.stroke()

  ctx.strokeStyle = ink
  ctx.lineWidth = 1.65
  for (const [from, to, dash] of [[0, center, []], [center, width, [2, 4]]] as const) {
    ctx.setLineDash([...dash])
    ctx.beginPath()
    for (let x = from; x < to + 3; x += 3) {
      const position = Math.min(x, to)
      const k = hits + (position - center) * 4 * Math.PI / Math.max(1, width)
      ctx.lineTo(position, yAt(nextTarget(target, k)))
    }
    ctx.stroke()
  }
  ctx.fillStyle = signal
  ctx.fillRect(center - 4, cursorY - 4, 8, 8)
}

export function TargetTrace({ target, hits }: { target: number; hits: number }) {
  const surface = useRef<HTMLCanvasElement>(null)
  const position = useRef({ target, hits })
  const theme = useTheme()

  useLayoutEffect(() => {
    const canvas = surface.current
    if (!canvas) return
    const start = position.current
    const startTime = performance.now()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0

    const paint = () => drawTrace(canvas, position.current.target, position.current.hits)

    function animate(time: number) {
      const progress = reduce.matches ? 1 : Math.min(1, (time - startTime) / 320)
      const eased = 1 - (1 - progress) ** 3
      position.current = {
        target: start.target + (target - start.target) * eased,
        hits: start.hits + (hits - start.hits) * eased,
      }
      paint()
      if (progress < 1) frame = requestAnimationFrame(animate)
    }

    if (start.target === target && start.hits === hits) paint()
    else animate(startTime)
    const resize = new ResizeObserver(paint)
    resize.observe(canvas)
    return () => {
      resize.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [target, hits, theme])

  return (
    <figure className="target-trace" data-scroll-mark>
      <figcaption>
        Next target
        <strong>{Math.floor(nextTarget(target, hits))}</strong>
      </figcaption>
      <div className="trace-plot"><canvas ref={surface} aria-hidden="true" /></div>
      <div className="trace-notes">
        <span>Hits <b>{hits}</b></span>
        <span aria-label="21 plus half the current target times sine of total hits">21 + ½T sin k</span>
      </div>
    </figure>
  )
}
