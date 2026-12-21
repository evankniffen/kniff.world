import { between, circle, ease, line, plotOffset, polygon, type Point, type WordmarkStudy } from './wordmarkDrawing'

type Edge = [number, number]

const ring = 10
const vertices = Array.from({ length: 2 * ring }, (_, vertex) => vertex)
// The generalized Petersen graph G(10, 2) is the dodecahedral graph.
const edges = vertices.slice(0, ring).flatMap<Edge>(vertex => [
  [vertex, (vertex + 1) % ring], [vertex, ring + vertex], [ring + vertex, ring + (vertex + 2) % ring],
])
const adjacency = vertices.map(vertex => edges.flatMap(([a, b]) => a === vertex ? [b] : b === vertex ? [a] : []))
const boundary = [10, 12, 14, 16, 18]
const innerFace = [11, 13, 15, 17, 19]
const tracked = 0
const passes = 160
const turn = 2 * Math.PI

function relax() {
  const interior = vertices.filter(vertex => !boundary.includes(vertex))
  const seed = vertices.map(vertex => {
    const fixed = boundary.indexOf(vertex)
    const inside = interior.indexOf(vertex)
    const angle = Math.PI + turn * (fixed >= 0 ? fixed / boundary.length : (7 * inside % interior.length) / interior.length)
    const radius = fixed >= 0 ? 1 : .75 - .13 * (inside % 3)
    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) }
  })
  const layouts = [seed]
  for (let pass = 0; pass < passes; pass++) {
    const current = layouts[pass]
    // Relax every movable vertex toward the average of its three neighbors in parallel.
    layouts.push(current.map((point, vertex) => boundary.includes(vertex) ? point : mean(adjacency[vertex].map(neighbor => current[neighbor]))))
  }
  return layouts
}

function mean(points: Point[]): Point {
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  }
}

const layouts = relax()
const independentPairs = edges.flatMap(([a, b], index) => edges.slice(index + 1)
  .filter(([c, d]) => a !== c && a !== d && b !== c && b !== d)
  .map(([c, d]) => [a, b, c, d]))

function crossing(a: Point, b: Point, c: Point, d: Point) {
  const bx = b.x - a.x
  const by = b.y - a.y
  const dx = d.x - c.x
  const dy = d.y - c.y
  const determinant = bx * dy - by * dx
  if (Math.abs(determinant) < 1e-8) return
  const x = c.x - a.x
  const y = c.y - a.y
  const t = (x * dy - y * dx) / determinant
  const s = (x * by - y * bx) / determinant
  if (t > .06 && t < .94 && s > .06 && s < .94) return between(a, b, t)
}

export const tutteEmbedding: WordmarkStudy = (frame, progress) => {
  const { width, height, colors } = frame
  const scaleX = Math.min(width * .42, height * .70)
  const scaleY = height * .42
  const center = width / 2 + plotOffset(frame, width / 2 - scaleX)
  const time = passes * Math.expm1(4.8 * progress) / Math.expm1(4.8)
  const index = Math.min(passes - 1, Math.floor(time))
  const points = layouts[index].map((point, vertex) => {
    const { x, y } = between(point, layouts[index + 1][vertex], time - index)
    return { x: center + x * scaleX, y: height / 2 + y * scaleY }
  })
  const fixed = boundary.map(vertex => points[vertex])
  const head = points[tracked]

  polygon(frame, fixed, .046)
  polygon(frame, innerFace.map(vertex => points[vertex]), .115 * ease(Math.max(0, (progress - .58) / .42)))
  for (const [a, b] of edges) line(frame, [points[a], points[b]], .55, colors.ink, .87)
  line(frame, [...fixed, fixed[0]], .54, colors.ink, 1.05)

  for (const [a, b, c, d] of independentPairs) {
    const hit = crossing(points[a], points[b], points[c], points[d])
    if (hit) circle(frame, hit, Math.min(1.65, height * .032), .35, false)
  }

  const springs = adjacency[tracked].map(vertex => points[vertex])
  for (const point of springs) line(frame, [head, point], .76, colors.accent, 1.1)
  for (const vertex of vertices) circle(frame, points[vertex], Math.min(2.4, height * .031), .67, true)

  const target = mean(springs)
  if (Math.hypot(head.x - target.x, head.y - target.y) > 2.4) {
    line(frame, [head, target], .42, colors.accent, .75)
    circle(frame, target, Math.min(3.2, height * .061), .79, false, colors.accent)
  }
  return head
}
