import { useLayoutEffect, useRef, useState } from 'react'
import { useTheme } from '../theme'
import type { Theme } from '../themePreference'

export interface CourseworkTerm {
  id: string
  label: string
  total: number
  matches: number
}

function dyckIntervals(terms: CourseworkTerm[]) {
  const starts: number[] = []
  const ends: number[] = []
  let step = 0

  // Each term contributes an up-step and a down-step. Keep at least as many
  // up-steps as down-steps at every prefix, then pair the ith up with the ith down
  // as in the Pyranim paper's Dyck-word to interval-graph construction.
  terms.forEach(({ total }, index) => {
    const openThrough = Math.min(terms.length, index + 1 + total % 3)
    while (starts.length < openThrough) starts.push(step++)
    ends.push(step++)
  })

  return starts.map((start, index) => ({ start, end: ends[index] }))
}

type Point = [number, number]

const palettes = {
  daylight: {
    wall: ['#191e20', '#293437', '#11191c'],
    shade: '#0d171a66',
    upper: ['#e5ede2', '#a5baa9', '#4d6b68', '#303e40'],
    side: ['#809d92', '#416068', '#1e3036'],
    litUpper: ['#fff1cf', '#d6a18a', '#8a5c57', '#303e40'],
    litSide: ['#ae7966', '#654c51', '#1e3036'],
    layers: ['#12262932', '#f4eee525'],
  },
  dusk: {
    wall: ['#251816', '#402820', '#1a1112'],
    shade: '#2d141666',
    upper: ['#ffe4bb', '#ec9e63', '#9f4c31', '#4a2925'],
    side: ['#d67949', '#8c3e2a', '#362126'],
    litUpper: ['#fff3d3', '#ffc285', '#bd5832', '#573125'],
    litSide: ['#ee9051', '#aa4f30', '#48241f'],
    layers: ['#3e1c243b', '#ffe0ac2d'],
  },
} as const

function paintLight(context: CanvasRenderingContext2D, terms: CourseworkTerm[], active: string | null, theme: Theme) {
  const { width, height } = context.canvas
  const intervals = dyckIntervals(terms)
  const row = height / terms.length
  const lastStep = terms.length * 2 - 1
  const palette = palettes[theme]

  function plane(points: Point[], fill: CanvasGradient | string) {
    context.beginPath()
    context.moveTo(...points[0])
    points.slice(1).forEach(point => context.lineTo(...point))
    context.closePath()
    context.fillStyle = fill
    context.fill()
  }

  const wall = context.createLinearGradient(0, height, width, 0)
  palette.wall.forEach((color, index) => wall.addColorStop([0, .64, 1][index], color))
  context.fillStyle = wall
  context.fillRect(0, 0, width, height)
  plane([[width * .82, 0], [width, 0], [width, height], [width * .56, height]], palette.shade)

  function edgeAt(index: number, offset: number): [Point, Point, Point] {
    const step = intervals[index]?.start ?? lastStep
    const progress = step / lastStep
    const y = index * row + offset + 7
    return [
      [width * (.055 + .10 * progress), y + row * .22],
      [width * (.69 - .13 * progress), y - row * .19],
      [width * (.96 - .05 * progress), y],
    ]
  }

  function mix(from: Point, to: Point, progress: number): Point {
    return [from[0] + (to[0] - from[0]) * progress, from[1] + (to[1] - from[1]) * progress]
  }

  // Overlapping intervals share an edge; disjoint intervals leave a gap.
  // The search results control how strongly each face catches the light.
  intervals.forEach(({ start, end }, index) => {
    const term = terms[index]
    const prev = intervals[index - 1]
    const next = intervals[index + 1]
    const lap = next ? Math.max(0, end - next.start) : 0
    const gapBefore = prev && prev.end < start ? row * .075 : 0
    const gapAfter = next && end < next.start ? row * .075 : 0
    const selected = active === term.id
    const energy = term.matches ? .32 + .68 * Math.sqrt(term.matches / term.total) : .085

    const [left, crest, right] = edgeAt(index, gapBefore)
    const [lowerLeft, lowerCrest, lowerRight] = edgeAt(index + 1, -gapAfter)
    const upper = context.createLinearGradient(...crest, ...lowerLeft)
    const upperColors = selected ? palette.litUpper : palette.upper
    upperColors.forEach((color, index) => upper.addColorStop([0, .29, .78, 1][index], color))

    const side = context.createLinearGradient(...crest, ...lowerRight)
    const sideColors = selected ? palette.litSide : palette.side
    sideColors.forEach((color, index) => side.addColorStop([0, .49, 1][index], color))

    context.save()
    context.globalAlpha = energy
    plane([left, crest, lowerCrest, lowerLeft], upper)
    plane([crest, right, lowerRight, lowerCrest], side)

    // Translucent layers follow the same crease on both faces.
    const layers = 2 + lap
    for (let layer = 1; layer <= layers; layer++) {
      const t = layer / (layers + 1)
      const nextT = Math.min(1, t + .10)
      plane([
        mix(left, lowerLeft, t), mix(crest, lowerCrest, t), mix(right, lowerRight, t),
        mix(right, lowerRight, nextT), mix(crest, lowerCrest, nextT), mix(left, lowerLeft, nextT),
      ], palette.layers[layer % 2])
    }
    context.restore()
  })

}

export function CourseworkLight({ terms }: { terms: CourseworkTerm[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [active, setActive] = useState<string | null>(null)
  const theme = useTheme()

  useLayoutEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (context) paintLight(context, terms, active, theme)
  }, [terms, active, theme])

  return (
    <nav className="coursework-light" aria-label="Jump to a coursework term">
      <canvas ref={canvas} width={196} height={560} aria-hidden="true" />
      <ul>
        {terms.map(({ id, label, matches }) => (
          <li key={id}>
            {matches > 0 ? (
              <a
                href={`#${id}`}
                aria-label={`${label}, ${matches} ${matches === 1 ? 'course' : 'courses'}`}
                onPointerEnter={() => setActive(id)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(id)}
                onBlur={() => setActive(null)}
              >
                <span>{label}</span>
              </a>
            ) : <span className="empty-term" aria-label={`${label}, no matches`}>{label}</span>}
          </li>
        ))}
      </ul>
    </nav>
  )
}
