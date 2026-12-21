import { between, clamp, ease, line, mix, polygon, square, trace, type Point, type WordmarkStudy } from './wordmarkDrawing'

const dyckWord = '((()())(()))(()(()))'
const level = [0]
const openSteps: number[] = []
const matches: [number, number][] = []
Array.from(dyckWord).forEach((step, index) => {
  level.push(level[index] + (step === '(' ? 1 : -1))
  if (step === '(') {
    openSteps.push(index)
  } else {
    const start = openSteps.pop()
    if (start !== undefined) matches.push([start, index])
  }
})

export const dyckPath: WordmarkStudy = (frame, progress) => {
  const baseline = frame.height * .72
  const stepX = (index: number) => frame.width * (.07 + .86 * index / dyckWord.length)
  const stepY = (height: number) => baseline - (baseline - 4) * height / Math.max(...level)
  const path = level.map((height, index) => ({ x: stepX(index), y: stepY(height) }))
  const time = progress * dyckWord.length
  const last = Math.min(dyckWord.length - 1, Math.floor(time))
  const head = between(path[last], path[last + 1], time - last)

  line(frame, [{ x: stepX(0), y: baseline }, { x: stepX(dyckWord.length), y: baseline }], .34)
  line(frame, path, .20, frame.colors.ink, .8)
  for (const [start, stop] of matches) {
    if (time < stop) continue
    const open = stepX(start + .5)
    const close = stepX(stop + .5)
    const rise = (frame.height - baseline - 3) * Math.sqrt((stop - start) / dyckWord.length)
    const arch = Array.from({ length: 17 }, (_, index) => ({
      x: mix(open, close, index / 16),
      y: baseline + Math.sin(Math.PI * index / 16) * rise,
    }))
    line(frame, arch, .48 * clamp(time - stop), frame.colors.ink, .85)
  }

  const traveled = [...path.slice(0, last + 1), head]
  polygon(frame, [...traveled, { x: head.x, y: baseline }, path[0]], .10, frame.colors.accent)
  line(frame, traveled, .94, frame.colors.accent, 1.5)
  return head
}

const pipeGrid = ['..xx..', '......', '.x....', 'xx....', '......', '......']
const pipeCount = pipeGrid.length

// Cross tiles continue straight. Elbows turn north from the west and east from the south.
const pipes = pipeGrid.map((_, startRow) => {
  const route: Point[] = [{ x: 0, y: startRow + .5 }]
  let row = startRow
  let column = 0
  let east = true
  while (row >= 0 && column < pipeCount) {
    const start = route[route.length - 1]
    const cross = pipeGrid[row][column] === 'x'
    if (!cross) east = !east
    const end = { x: column + (east ? 1 : .5), y: row + (east ? .5 : 0) }
    if (!cross) {
      const corner = { x: start.x + (east ? 0 : .5), y: start.y - (east ? .5 : 0) }
      for (let index = 1; index < 8; index++) {
        const t = index / 8
        route.push(between(between(start, corner, t), between(corner, end, t), t))
      }
    }
    route.push(end)
    if (east) column++
    else row--
  }
  return route
})

export const pipeDream: WordmarkStudy = (frame, progress) => {
  const at = ({ x, y }: Point): Point => ({
    x: frame.width * (.1 + .8 * x / pipeCount),
    y: 3 + (frame.height - 6) * y / pipeCount,
  })
  const highlighted = 3
  for (let index = 0; index <= pipeCount; index++) {
    line(frame, [at({ x: index, y: 0 }), at({ x: index, y: pipeCount })], .09)
    line(frame, [at({ x: 0, y: index }), at({ x: pipeCount, y: index })], .09)
  }
  pipeGrid.forEach((row, y) => Array.from(row).forEach((tile, x) => {
    if (tile === 'x') square(frame, at({ x: x + .5, y: y + .5 }), 2.6, .26)
  }))
  pipes.forEach((route, index) => line(frame, route.map(at), index === highlighted ? .28 : .48))
  const { head, traveled } = trace(pipes[highlighted].map(at), progress)
  line(frame, traveled, .96, frame.colors.accent, 1.55)
  return head
}

interface Rectangle extends Point { width: number; height: number }
interface Cut { view: Rectangle; tile: Rectangle; start: Point; end: Point }
const paper = { x: 0, y: 0, width: 31, height: 12 }
const cuts: Cut[] = []
let remainder = paper
while (remainder.width && remainder.height) {
  const { x, y, width, height } = remainder
  const edge = Math.min(width, height)
  const vertical = width >= height
  cuts.push({
    view: remainder,
    tile: { x, y, width: edge, height: edge },
    start: vertical ? { x: x + edge, y } : { x, y: y + edge },
    end: { x: x + edge, y: y + edge },
  })
  remainder = vertical
    ? { x: x + edge, y, width: width - edge, height }
    : { x, y: y + edge, width, height: height - edge }
}

function corners(rectangle: Rectangle) {
  const { x, y, width, height } = rectangle
  return [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }, { x, y }]
}

export const euclideanCuts: WordmarkStudy = (frame, progress) => {
  const time = progress * cuts.length
  const index = Math.min(cuts.length - 1, Math.floor(time))
  const phase = time - index
  const cut = cuts[index]
  const next = cuts[index + 1]?.view ?? cut.view
  const zoom = ease(clamp((phase - .74) / .26))
  const cutting = ease(clamp((phase - .16) / .56))
  const arrived = ease(clamp(phase / .16))
  const prior = cuts[index - 1]?.end ?? cut.start
  const cursor = phase < .16 ? between(prior, cut.start, arrived) : between(cut.start, cut.end, cutting)

  const scale = Math.min(frame.width * .185 / paper.width, (frame.height - 9) / paper.height)
  const miniature = ({ x, y }: Point) => ({
    x: frame.width * .08 + x * scale,
    y: (frame.height - paper.height * scale) / 2 + y * scale,
  })
  polygon(frame, corners(cut.view).map(miniature), .14, frame.colors.accent)
  line(frame, corners(paper).map(miniature), .44)
  cuts.slice(0, index).forEach(piece => line(frame, [miniature(piece.start), miniature(piece.end)], .46))
  if (phase >= .16) line(frame, [miniature(cut.start), miniature(cursor)], .74, frame.colors.accent)

  const cameraScale = (rect: Rectangle) => Math.min(frame.width * .60 / rect.width, (frame.height - 8) / rect.height)
  const magnification = mix(cameraScale(cut.view), cameraScale(next), zoom)
  const focusX = mix(cut.view.x + cut.view.width / 2, next.x + next.width / 2, zoom)
  const focusY = mix(cut.view.y + cut.view.height / 2, next.y + next.height / 2, zoom)
  const at = ({ x, y }: Point) => ({
    x: frame.width * .65 + (x - focusX) * magnification,
    y: frame.height / 2 + (y - focusY) * magnification,
  })
  const { ink } = frame
  ink.save()
  ink.beginPath()
  ink.rect(frame.width * .32, 2, frame.width * .65, frame.height - 4)
  ink.clip()
  cuts.slice(0, index).forEach((piece, order) => {
    polygon(frame, corners(piece.tile).map(at), order % 2 ? .11 : .055)
    line(frame, corners(piece.tile).map(at), .25)
  })
  line(frame, corners(cut.view).map(at), .54)
  if (phase >= .16) {
    polygon(frame, corners(cut.tile).map(at), .15 * cutting, frame.colors.accent)
    line(frame, [at(cut.start), at(cursor)], .92, frame.colors.accent, 1.35)
  }
  ink.restore()
  return frame.align === 'start' ? miniature(cursor) : at(cursor)
}
