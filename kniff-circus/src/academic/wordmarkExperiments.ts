import { between, circle, clamp, ease, line, mix, polygon, square, trace, type Point, type WordmarkStudy } from './wordmarkDrawing'

const relu = (x: number) => Math.max(0, x)
const fold = (x: number) => relu(2 * x - 1) + relu(1 - 2 * x)

export const neuralNetwork: WordmarkStudy = (frame, progress) => {
  // Two ReLU units implement an absolute-value fold. Composing that layer
  // doubles the number of linear regions, from one to two to four.
  const functions = [(x: number) => x, fold, (x: number) => fold(fold(x))]
  const lower = frame.height - 5
  const panels = functions.map((activation, layer) =>
    Array.from({ length: 2 ** layer + 1 }, (_, index) => {
      const t = index / 2 ** layer
      return {
        x: frame.width * (.07 + .31 * layer + .24 * t),
        y: lower - activation(t) * (frame.height - 10),
      }
    }),
  )

  panels.forEach((panel, index) => {
    const left = panel[0].x
    const right = panel[panel.length - 1].x
    for (let crease = 1; crease < panel.length - 1; crease++) {
      const x = panel[crease].x
      if (progress * 3 >= index) {
        line(frame, [{ x, y: 4 }, { x, y: lower }], .22)
        square(frame, panel[crease], 1.7, .41)
      }
    }
    polygon(frame, [...panel, { x: right, y: lower }, { x: left, y: lower }], .085)
    line(frame, panel, .52)
  })
  const { head, traveled } = trace(panels.flat(), progress)
  line(frame, traveled, .90, frame.colors.accent, 1.55)
  return head
}

export function createMonteCarlo(): WordmarkStudy {
  const count = 15
  const tosses = Array.from({ length: count }, (_, index) => ({
    x: .08 + (index + .18 + Math.random() * .56) * .84 / count,
    y: .26 + Math.random() * .48,
    angle: Math.random() * Math.PI,
  }))

  return (frame, progress) => {
    // Buffon's needle. Center locations are uniform across two full ruling
    // intervals, and the needle's length is four fifths of their spacing.
    const spacing = frame.height * .24
    const rulings = [.26, .5, .74].map(y => y * frame.height)
    const halfNeedle = spacing * .4
    const center = (point: typeof tosses[number]): Point => ({ x: point.x * frame.width, y: point.y * frame.height })
    const endpoints = (point: Point, angle: number): [Point, Point] => {
      const vector = { x: halfNeedle * Math.cos(angle), y: halfNeedle * Math.sin(angle) }
      return [{ x: point.x - vector.x, y: point.y - vector.y }, { x: point.x + vector.x, y: point.y + vector.y }]
    }
    for (const y of rulings) line(frame, [{ x: frame.width * .055, y }, { x: frame.width * .945, y }], .32)

    const time = progress * count
    const index = Math.min(count - 1, Math.floor(time))
    const phase = ease(clamp((time - index) / .65))
    const previous = tosses[Math.max(0, index - 1)]
    const next = tosses[index]
    for (const sample of tosses.slice(0, index + (progress === 1 ? 1 : 0))) {
      const [a, b] = endpoints(center(sample), sample.angle)
      const hit = rulings.find(y => y >= a.y && y <= b.y)
      line(frame, [a, b], hit === undefined ? .35 : .66)
      if (hit !== undefined && b.y > a.y) {
        circle(frame, { x: mix(a.x, b.x, (hit - a.y) / (b.y - a.y)), y: hit }, 1.25, .66, true, frame.colors.accent)
      }
    }
    const position = between(center(previous), center(next), phase)
    position.y -= Math.sin(phase * Math.PI) * Math.min(4, spacing * .4)
    const turn = next.angle - previous.angle
    const angle = previous.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * phase
    line(frame, endpoints(position, angle), .88, frame.colors.ink, 1.55)
    return position
  }
}

const rayStart = { x: .19, y: .27 }
const rayEnd = { x: 4.84, y: 2.69 }
const bounceTimes = [0, ...[1, 2, 3, 4].map(x => (x - rayStart.x) / (rayEnd.x - rayStart.x)),
  ...[1, 2].map(y => (y - rayStart.y) / (rayEnd.y - rayStart.y))].sort((a, b) => a - b)
const reflect = (position: number) => 1 - Math.abs(position % 2 - 1)

export const mirrorBilliards: WordmarkStudy = (frame, progress) => {
  const tableLeft = frame.width * .07
  const tableWidth = frame.width * .31
  const top = 4
  const height = frame.height - 8
  const physical = ({ x, y }: Point): Point => ({ x: tableLeft + reflect(x) * tableWidth, y: top + reflect(y) * height })
  const unfolded = ({ x, y }: Point): Point => ({
    x: frame.width * (.49 + .44 * x / 5),
    y: top + y * height / 3,
  })
  const outline = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 0 }]
  polygon(frame, outline.map(physical), .055)
  line(frame, outline.map(physical), .52)
  for (let x = 0; x <= 5; x++) {
    line(frame, [unfolded({ x, y: 0 }), unfolded({ x, y: 3 })], .23)
  }
  for (let y = 0; y <= 3; y++) {
    line(frame, [unfolded({ x: 0, y }), unfolded({ x: 5, y })], .23)
  }

  const point = between(rayStart, rayEnd, progress)
  const head = physical(point)
  const visited = bounceTimes.filter(time => time < progress).map(time => physical(between(rayStart, rayEnd, time)))
  line(frame, [...visited, head], .48, frame.colors.accent, 1)
  line(frame, [...visited.slice(-2), head], .9, frame.colors.accent, 1.4)
  for (const contact of visited.slice(1)) circle(frame, contact, 1.5, .66, false, frame.colors.accent)

  line(frame, [unfolded(rayStart), unfolded(rayEnd)], .25)
  line(frame, [unfolded(rayStart), unfolded(point)], .82)
  circle(frame, unfolded(point), 1.8, .66, false)
  return head
}
