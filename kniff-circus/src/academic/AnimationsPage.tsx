import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useTheme } from '../theme'
import { useScrollLight } from '../useScrollLight'
import { SiteHeaderLayout } from './SiteHeaderLayout'
import { SiteLink } from './SiteLink'
import { wordmarkAnimationNames, wordmarkAnimations, type WordmarkAnimation } from './wordmarkAnimations'
import { circle, type StudyFrame, type WordmarkStudy } from './wordmarkDrawing'
import './animations-page.css'

const firstStudies: WordmarkAnimation[] = [
  'wilsonTree', 'tutteEmbedding', 'rhombicDodecahedron',
  'mobiusStrip', 'oloidRotation', 'heisenbergGroup', 'hilbertCurve', 'apollonianGasket', 'pascalGasket', 'gameOfLife',
  'shearEddies', 'zetaPath', 'dihedralGroups', 'eulerIdentity', 'cornuSpiral', 'lorenzAttractor',
  'keplerLaws', 'threeBody', 'gravityBasins',
]
const gallery = [...firstStudies, ...wordmarkAnimationNames.filter(name => !firstStudies.includes(name))]
const previewPositions: Partial<Record<WordmarkAnimation, number>> = {
  wilsonTree: .69,
  tutteEmbedding: .36,
  pascalGasket: .91,
}

interface AnimationProps {
  name: WordmarkAnimation
  active: WordmarkAnimation | null
  setActive: Dispatch<SetStateAction<WordmarkAnimation | null>>
}

function AnimationStudy({ name, active, setActive }: AnimationProps) {
  const study = wordmarkAnimations[name]
  const theme = useTheme()
  const previewPosition = previewPositions[name] ?? .52
  const duration = name === 'wilsonTree' ? 7400 : 5200
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<WordmarkStudy | null>(null)
  const paint = useRef<(() => void) | null>(null)
  const position = useRef(previewPosition)
  const started = useRef(false)
  const [progress, setProgress] = useState(previewPosition)
  const playing = active === name

  useLayoutEffect(() => {
    const surface = canvas.current
    const ink = surface?.getContext('2d')
    if (!surface || !ink) return

    const render = renderer.current ??= study.create()
    const styles = getComputedStyle(surface)
    const colors = { ink: styles.getPropertyValue('--ink'), accent: styles.getPropertyValue('--print-red') }

    const draw = () => {
      const width = surface.clientWidth
      const height = surface.clientHeight
      if (!width || !height) return
      const density = window.devicePixelRatio || 1
      const pixelWidth = Math.round(width * density)
      const pixelHeight = Math.round(height * density)
      if (surface.width !== pixelWidth) surface.width = pixelWidth
      if (surface.height !== pixelHeight) surface.height = pixelHeight
      ink.setTransform(density, 0, 0, density, 0, 0)
      ink.clearRect(0, 0, width, height)
      ink.lineJoin = 'round'
      ink.lineCap = 'round'
      const frame: StudyFrame = { ink, width, height, spread: 1, colors }
      ink.save()
      const point = render(frame, position.current)
      ink.restore()
      circle(frame, point, Math.min(4, width * .012), 1, true, colors.accent)
    }

    paint.current = draw
    const resize = new ResizeObserver(draw)
    resize.observe(surface)
    draw()
    return () => {
      resize.disconnect()
      paint.current = null
    }
  }, [study, theme])

  useEffect(() => {
    if (!playing) return

    const start = performance.now() - position.current * duration
    let request = 0
    function advance(now: number) {
      const next = Math.max(0, Math.min(1, (now - start) / duration))
      position.current = next
      setProgress(next)
      paint.current?.()
      if (next < 1) request = requestAnimationFrame(advance)
      else setActive(current => current === name ? null : current)
    }
    request = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(request)
  }, [duration, name, playing, setActive])

  function seek(value: number) {
    position.current = value
    setProgress(value)
    paint.current?.()
  }

  const button = playing ? 'Pause' : progress === 1 ? 'Replay' : 'Play'
  return (
    <article className="animation-study" aria-labelledby={`animation-${name}`} data-scroll-mark>
      <h2 id={`animation-${name}`}>{study.label}</h2>
      <div className="animation-canvas">
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      <div className="animation-controls">
        <button type="button" aria-label={`${button} ${study.label}`} onClick={() => {
          if (playing) setActive(null)
          else {
            if (!started.current || progress === 1) seek(0)
            started.current = true
            setActive(name)
          }
        }}>{button}</button>
        <input
          type="range" min="0" max="1000" value={Math.round(progress * 1000)}
          aria-label={`Scrub ${study.label}`} aria-valuetext={`${Math.round(progress * 100)}%`}
          onChange={event => {
            setActive(null)
            started.current = true
            seek(Number(event.target.value) / 1000)
          }}
        />
      </div>
      <p>{study.description}</p>
      <SiteLink className="animation-reference" href={study.reference.href}>{study.reference.label}</SiteLink>
    </article>
  )
}

export function AnimationsPage() {
  const [active, setActive] = useState<WordmarkAnimation | null>(null)
  useScrollLight()

  return (
    <>
      <SiteHeaderLayout page="animations" />
      <main className="animations-page">
        <h1>Animations</h1>
        <div className="animations-grid">
          {gallery.map(name => <AnimationStudy key={name} name={name} active={active} setActive={setActive} />)}
        </div>
      </main>
    </>
  )
}
