import { between, circle, clamp, ease, line, plotOffset, sampledPoint, square, type Point, type WordmarkStudy } from './wordmarkDrawing'

function hilbertCell(index: number, size: number): Point {
  let x = 0
  let y = 0
  for (let side = 1; side < size; side *= 2) {
    const column = (index >> 1) & 1
    const row = (index ^ column) & 1
    if (row === 0) {
      if (column === 1) {
        x = side - 1 - x
        y = side - 1 - y
      }
      const horizontal = x
      x = y
      y = horizontal
    }
    x += column * side
    y += row * side
    index >>= 2
  }
  return { x, y }
}

const [smallHilbert, largeHilbert, galleryHilbert] = [4, 8, 16].map(size => ({
  size, cells: Array.from({ length: size ** 2 }, (_, index) => hilbertCell(index, size)),
}))

export const hilbertCurve: WordmarkStudy = (frame, progress) => {
  const { width, height, colors } = frame
  const header = frame.align === 'start'
  const span = Math.min(height * (header ? .94 : .82), width * .8)
  const headerCurve = span < 34 ? smallHilbert : largeHilbert
  const { size, cells } = header ? headerCurve : galleryHilbert
  const centered = (width - span) / 2
  const left = centered + plotOffset(frame, centered)
  const top = (height - span) / 2
  const pitch = span / size
  const path = cells.map(({ x, y }) => ({ x: left + (x + .5) * pitch, y: top + (y + .5) * pitch }))
  const head = sampledPoint(path, progress)
  const index = Math.floor(progress * (path.length - 1))
  if (!header) {
    const middleX = left + span / 2
    const middleY = top + span / 2
    line(frame, [{ x: middleX, y: top }, { x: middleX, y: top + span }], .23)
    line(frame, [{ x: left, y: middleY }, { x: left + span, y: middleY }], .23)
  }
  line(frame, path, header ? .31 : .25, colors.ink, header ? .85 : .65)
  line(frame, [...path.slice(0, index + 1), head], header ? .86 : .69, colors.ink, header ? 1.12 : .8)
  const tail = header ? (size === 4 ? 3 : 5) : 12
  line(frame, [...path.slice(Math.max(0, index - tail), index + 1), head], .94, colors.accent, header ? 1.45 : 1.2)
  return head
}

interface PackedCircle extends Point { bend: number }

const seeds: PackedCircle[] = [
  { x: 0, y: 0, bend: -1 }, { x: -.5, y: 0, bend: 2 },
  { x: .5, y: 0, bend: 2 }, { x: 0, y: 2 / 3, bend: 3 },
]

function apollonianPacking() {
  const packing = [...seeds]
  let layer = [{ circles: seeds, replaced: -1 }]
  for (let depth = 0; depth < 3; depth++) {
    layer = layer.flatMap(({ circles, replaced }) => circles.flatMap((old, index) => {
      if (index === replaced) return []
      const rest = circles.filter((_, slot) => slot !== index)
      const bend = 2 * rest.reduce((sum, circle) => sum + circle.bend, 0) - old.bend
      // The same Descartes reflection acts on the bend and the bend-weighted center.
      const coordinate = (axis: 'x' | 'y') => (2 * rest.reduce((sum, circle) => sum + circle.bend * circle[axis], 0) - old.bend * old[axis]) / bend
      const next = { x: coordinate('x'), y: coordinate('y'), bend }
      packing.push(next)
      return [{ circles: circles.map((circle, slot) => slot === index ? next : circle), replaced: index }]
    }))
  }
  return packing.sort((a, b) => a.bend - b.bend || a.x - b.x || b.y - a.y)
}

const packing = apollonianPacking()
const largeCircles = packing.filter(({ bend }) => bend <= 6)

export const apollonianGasket: WordmarkStudy = (frame, progress) => {
  const { width, height, colors } = frame
  const radius = Math.min(width * .41, height * (frame.align === 'start' ? .48 : .43))
  const center = width / 2 + plotOffset(frame, width / 2 - radius)
  const project = ({ x, y }: Point) => ({ x: center + x * radius, y: height / 2 - y * radius })
  const time = progress * largeCircles.length
  const current = Math.min(largeCircles.length - 1, Math.floor(time))
  const phase = time - current
  packing.forEach((entry, index) => {
    const size = radius / Math.abs(entry.bend)
    if (size < .6) return
    const detail = ease(clamp((progress - .46) / .54))
    const opacity = index < current ? .64 : index < largeCircles.length ? .29 : detail * .42
    circle(frame, project(entry), size, opacity, false)
  })

  const edge = (entry: PackedCircle, angle: number) => {
    const size = 1 / Math.abs(entry.bend)
    return project({ x: entry.x - size * Math.cos(angle), y: entry.y + size * Math.sin(angle) })
  }
  const entry = largeCircles[current]
  const previous = largeCircles[current - 1] ?? entry
  const arcStart = current === 0 ? 0 : .18
  if (phase < arcStart) return between(edge(previous, 0), edge(entry, 0), ease(phase / arcStart))
  const angle = 2 * Math.PI * (phase - arcStart) / (1 - arcStart)
  line(frame, Array.from({ length: 49 }, (_, index) => edge(entry, angle * index / 48)), .88, colors.accent, 1.22)
  return edge(entry, angle)
}

const pascalDepth = 5
const oddCoefficients = Array.from({ length: 2 ** pascalDepth }, (_, row) => (
  Array.from({ length: row + 1 }, (_, column) => column).filter(column => (row & column) === column)
))

export const pascalGasket: WordmarkStudy = (frame, progress) => {
  const { width, height, colors } = frame
  const length = Math.min(width * .81, height * 1.66)
  const centered = (width - length) / 2
  const left = centered + plotOffset(frame, centered)
  const time = progress * pascalDepth
  const level = Math.min(pascalDepth - 1, Math.floor(time))
  const phase = time - level
  const rows = 2 ** level
  const zoom = ease(clamp(phase / .58))
  const split = ease(clamp((phase - .12) / .78))
  const cameraRows = Math.max(1, rows * (1 + zoom) - 1)
  const rowStep = length / cameraRows
  const heightStep = height * .80 / cameraRows
  const cell = Math.min(height * .072, Math.min(rowStep, heightStep) * .81)
  const project = (row: number, column: number) => ({
    x: left + rowStep * row,
    y: height / 2 + heightStep * (column - row / 2),
  })

  function copy(rowOffset: number, columnOffset: number, opacity: number) {
    for (let row = 0; row < rows; row++) {
      for (const column of oddCoefficients[row]) {
        square(frame, project(row + rowOffset, column + columnOffset), cell, opacity)
      }
    }
  }

  // For a power of two n, the next 2n rows add copies shifted by (n, 0) and (n, n).
  const translation = split * rows
  const end = rows - 1
  const parentTip = project(end, end)
  const lowerTip = project(end + translation, end + translation)
  const upperTip = project(end + translation, 0)
  const separation = Math.sin(Math.PI * split)

  copy(0, 0, .76)
  if (split > 0) {
    copy(translation, 0, .76 * ease(clamp(split * 4)))
    copy(translation, translation, .76 * ease(clamp(split * 4)))
    line(frame, [project(end, 0), upperTip], .55 * separation, colors.ink, .85)
    line(frame, [parentTip, lowerTip], .70 * separation, colors.accent, 1)
    circle(frame, upperTip, Math.min(2.6, height * .056), .64 * separation, false)
  }
  return lowerTip
}
