import { between, circle, clamp, ease, line, mix, square, type Point, type StudyFrame, type WordmarkStudy } from './wordmarkDrawing'

type Board = Map<string, Point>

// Gosper's gun, with the two still-life blocks at either end.
const gun = [
  [24], [22, 24], [12, 13, 20, 21, 34, 35], [11, 15, 20, 21, 34, 35],
  [0, 1, 10, 16, 20, 21], [0, 1, 10, 14, 16, 17, 22, 24],
  [10, 16, 24], [11, 15], [12, 13],
]
const generations = 108
const key = ({ x, y }: Point) => `${x},${y}`
const neighbors = [-1, 0, 1].flatMap(x => [-1, 0, 1].map(y => ({ x, y }))).filter(({ x, y }) => x || y)

function advance(cells: Board) {
  const counts = new Map<string, { point: Point; count: number }>()
  for (const cell of cells.values()) {
    for (const offset of neighbors) {
      const point = { x: cell.x + offset.x, y: cell.y + offset.y }
      const id = key(point)
      const prior = counts.get(id)
      if (prior) prior.count++
      else counts.set(id, { point, count: 1 })
    }
  }
  const next = new Map<string, Point>()
  for (const [id, { point, count }] of counts) {
    if (count === 3 || (count === 2 && cells.has(id))) next.set(id, point)
  }
  return next
}

function leadingGlider(cells: Board) {
  let bottom: Point | undefined
  for (const cell of cells.values()) {
    if (cell.y >= 11 && (!bottom || cell.y > bottom.y)) bottom = cell
  }
  if (!bottom) return

  const group = [bottom]
  const seen = new Set([key(bottom)])
  for (const cell of group) {
    for (const offset of neighbors) {
      const id = key({ x: cell.x + offset.x, y: cell.y + offset.y })
      const adjacent = cells.get(id)
      if (!adjacent || seen.has(id)) continue
      group.push(adjacent)
      seen.add(id)
    }
    if (group.length > 5) return
  }
  if (group.length !== 5) return
  return {
    cells: seen,
    center: {
      x: group.reduce((sum, cell) => sum + cell.x, 0) / 5,
      y: group.reduce((sum, cell) => sum + cell.y, 0) / 5,
    },
  }
}

function simulateGun() {
  const seed = gun.flatMap((columns, y) => columns.map(x => ({ x, y })))
  const states = [new Map(seed.map(point => [key(point), point]))]
  for (let generation = 0; generation < generations; generation++) states.push(advance(states[generation]))
  const gliders = states.map(leadingGlider)
  const first = gliders.findIndex(Boolean)
  const start = { x: .5, y: 4.5 }
  const target = gliders[first]?.center ?? start
  const tracer = gliders.map((glider, index) => glider?.center ?? (
    index < first ? between(start, target, ease(index / first)) : target
  ))
  const cells = states.flatMap(state => [...state.values()])
  return {
    states, tracer, gliders, first,
    left: Math.min(...cells.map(point => point.x)) - 1,
    right: Math.max(...cells.map(point => point.x)) + 1,
    top: Math.min(...cells.map(point => point.y)) - 1,
    bottom: Math.max(...cells.map(point => point.y)) + 1,
  }
}

let simulation: ReturnType<typeof simulateGun> | undefined

function paintCells(before: Board, after: Board, phase: number, draw: (point: Point, opacity: number, id: string, incoming: boolean) => void) {
  for (const [id, cell] of before) draw(cell, after.has(id) ? 1 : 1 - phase, id, false)
  for (const [id, cell] of after) {
    if (!before.has(id)) draw(cell, phase, id, true)
  }
}

function paintHeader(frame: StudyFrame, model: ReturnType<typeof simulateGun>, progress: number) {
  const { ink, width, height, colors } = frame
  const { states, tracer, gliders, first } = model
  const time = progress * Math.min(generations, first + 28)
  const index = Math.min(generations - 1, Math.floor(time))
  const phase = time - index
  const anchor = between(tracer[index], tracer[index + 1], phase)
  const zoom = ease(clamp((time - first + 10) / 16))
  const glide = clamp((time - first) / 28)

  // Show the gun at launch, then follow its first glider with a larger lattice pitch.
  const gutter = Math.min(12, width * .08)
  const available = width - 2 * gutter
  const gunPitch = Math.min(available / 37, height * .86 / 10)
  const gliderPitch = Math.min(available / 10, height * .176)
  const pitch = mix(gunPitch, gliderPitch, zoom)
  const center = between(
    { x: gutter + (anchor.x + 1) * gunPitch, y: height / 2 + (anchor.y - 4.7) * gunPitch },
    { x: gutter + available * mix(.32, .68, glide), y: height / 2 },
    zoom,
  )
  const x0 = center.x - anchor.x * pitch
  const y0 = center.y - anchor.y * pitch
  const project = ({ x, y }: Point) => ({ x: x0 + x * pitch, y: y0 + y * pitch })
  const left = mix(gutter, Math.max(gutter, center.x - 8 * pitch), zoom)
  const right = mix(gutter + 37 * gunPitch, Math.min(width - gutter, center.x + 8 * pitch), zoom)
  const top = 1
  const bottom = height - 1

  ink.save()
  ink.beginPath()
  ink.rect(left, top, right - left, bottom - top)
  ink.clip()
  for (let x = Math.ceil((left - x0) / pitch - .5); x + .5 <= (right - x0) / pitch; x++) {
    const screenX = x0 + (x + .5) * pitch
    line(frame, [{ x: screenX, y: top }, { x: screenX, y: bottom }], .14, colors.ink, .55)
  }
  for (let y = Math.ceil((top - y0) / pitch - .5); y + .5 <= (bottom - y0) / pitch; y++) {
    const screenY = y0 + (y + .5) * pitch
    line(frame, [{ x: left, y: screenY }, { x: right, y: screenY }], .14, colors.ink, .55)
  }
  const transition = ease(clamp((phase - .52) / .48))
  paintCells(states[index], states[index + 1], transition, (point, opacity, id, incoming) => {
    const tracked = gliders[index + Number(incoming)]?.cells.has(id)
    square(frame, project(point), pitch * .88, opacity * (tracked ? .92 : .81), tracked ? colors.accent : colors.ink)
  })
  ink.restore()

  // Keep the logo dot beside the close-up so all five live cells remain visible.
  const dot = { x: center.x + zoom * (pitch * 2.25 + 4), y: center.y }
  line(frame, [{ x: center.x + zoom * pitch * 1.65, y: center.y }, dot], .57 * zoom, colors.accent, .8)
  return dot
}

export function createGameOfLife(): WordmarkStudy {
  const model = simulation ??= simulateGun()
  const { states, tracer, first, left, right, top, bottom } = model
  return (frame, progress) => {
    if (frame.align === 'start' && first >= 0) return paintHeader(frame, model, progress)

    const { width, height } = frame
    const pitch = Math.min(width * .88 / (right - left), height * .88 / (bottom - top))
    const x0 = (width - pitch * (right - left)) / 2
    const y0 = (height - pitch * (bottom - top)) / 2
    const project = ({ x, y }: Point) => ({ x: x0 + (x - left) * pitch, y: y0 + (y - top) * pitch })
    for (let x = left; x <= right; x += 4) line(frame, [project({ x, y: top }), project({ x, y: bottom })], .12, frame.colors.ink, .65)
    for (let y = top; y <= bottom; y += 4) line(frame, [project({ x: left, y }), project({ x: right, y })], .12, frame.colors.ink, .65)

    const time = generations * progress
    const index = Math.min(generations - 1, Math.floor(time))
    const phase = time - index
    paintCells(states[index], states[index + 1], phase, (point, opacity) => {
      square(frame, project(point), pitch * .82, .84 * opacity)
    })
    const head = project(between(tracer[index], tracer[index + 1], phase))
    if (first >= 0 && index >= first) circle(frame, head, pitch * 1.85, .38, false, frame.colors.accent)
    return head
  }
}
