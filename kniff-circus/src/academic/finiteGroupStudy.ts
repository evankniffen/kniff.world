import { between, circle, clamp, ease, line, plotOffset, polygon, type WordmarkStudy } from './wordmarkDrawing'

type Element = readonly [x: number, y: number, z: number]

const field = [0, 1, 2]
const mod3 = (n: number) => (n % 3 + 3) % 3

function multiply([x, y, z]: Element, [a, b, c]: Element): Element {
  return [mod3(x + a), mod3(y + b), mod3(z + c + x * b)]
}

const generators: Element[] = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]]

function walk(start: Element, steps: Element[]) {
  const path = [start]
  for (const step of steps) path.push(multiply(path[path.length - 1], step))
  return path
}

const commutators = field.map(z => walk([0, 0, z], generators))
const reversedOrders = field.map(z => walk([0, 0, z], [generators[1], generators[0]]))

export const heisenbergGroup: WordmarkStudy = (frame, progress) => {
  const { width, height, colors } = frame
  const span = Math.min(width * .82, height * 2.78)
  const centered = (width - span) / 2
  const left = centered + plotOffset(frame, centered)
  const project = ([x, y, z]: Element) => ({
    x: left + span * (z * .36 + x * .106 + y * .032),
    y: height * (.34 + y * .21 - x * .10),
  })
  const time = progress * field.length
  const layer = Math.min(field.length - 1, Math.floor(time))
  const phase = time - layer

  // The three grids share the same x and y coordinates and differ by their central coordinate z.
  const centers = field.map(z => project([0, 0, z]))
  line(frame, centers, .22)
  field.forEach(z => {
    const pane = ([a, b]: [number, number]) => project([a, b, z])
    const corners: [number, number][] = [[0, 0], [2, 0], [2, 2], [0, 2]]
    const outline = corners.map(pane)
    polygon(frame, outline, z === layer ? .095 : .045)
    line(frame, [...outline, outline[0]], z === layer ? .49 : .24)
    field.forEach(index => {
      line(frame, [pane([index, 0]), pane([index, 2])], .23)
      line(frame, [pane([0, index]), pane([2, index])], .23)
    })
    field.forEach(x => field.forEach(y => circle(frame, pane([x, y]), Math.min(2, height * .027), .53, true)))
    circle(frame, centers[z], Math.min(3.5, height * .058), .53, false)
  })

  function edge(from: Element, to: Element, portion: number) {
    const start = project(from)
    const end = project(to)
    const lift = from[2] === to[2] ? 0 : height * (from[2] > to[2] ? .27 : .21)
    return Array.from({ length: 19 }, (_, index) => {
      const t = portion * index / 18
      const point = between(start, end, t)
      return { x: point.x, y: point.y - lift * Math.sin(Math.PI * t) }
    })
  }

  function traceOrder(order: Element[], position: number, opacity: number, color: string, stroke: number) {
    let head = project(order[0])
    for (let step = 0; step < order.length - 1 && step < position; step++) {
      const points = edge(order[step], order[step + 1], ease(clamp(position - step)))
      line(frame, points, opacity, color, stroke)
      head = points[points.length - 1]
    }
    return head
  }

  for (let z = 0; z < layer; z++) traceOrder(commutators[z], 4, .29, colors.accent, .85)
  const position = phase * generators.length
  const reference = traceOrder(reversedOrders[layer], position, .58, colors.ink, 1)
  if (position > 0) circle(frame, reference, Math.min(2.6, height * .057), .74, false)
  const separation = ease(clamp(position - 1)) * (1 - ease(clamp(position - 2)))
  const firstOrder = project(commutators[layer][2])
  line(frame, [firstOrder, project(reversedOrders[layer][2])], separation * .41, colors.ink, .8)
  return traceOrder(commutators[layer], position, .95, colors.accent, 1.35)
}
