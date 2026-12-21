import { between, circle, clamp, ease, line, plotOffset, type WordmarkStudy } from './wordmarkDrawing'

type Edge = [number, number]
type Step = { tree: Edge[]; walk: number[]; end: number } & (
  | { kind: 'walk'; next: number }
  | { kind: 'erase'; loopStart: number }
  | { kind: 'graft' }
  | { kind: 'restart'; from: number; next: number }
  | { kind: 'rest'; at: number }
)

const columns = 5
const rows = 3
const vertices = Array.from({ length: rows * columns }, (_, vertex) => vertex)
const root = 2 * columns - 1
const first = columns
const row = (vertex: number) => Math.floor(vertex / columns)
const adjacency = vertices.map(vertex => [vertex - columns, vertex - 1, vertex + 1, vertex + columns]
  .filter(next => next >= 0 && next < vertices.length && (row(vertex) === row(next) || Math.abs(vertex - next) === columns)))
const edges = vertices.flatMap(vertex => adjacency[vertex].filter(next => vertex < next).map<Edge>(next => [vertex, next]))

function buildWalk() {
  // Replay one seeded realization of Wilson's uniform-neighbor walks.
  let seed = 230
  let elapsed = 0
  let tree: Edge[] = []
  let at = first
  const inTree = new Set([root])
  const steps: Step[] = []
  const order = [first, ...vertices.filter(vertex => vertex !== first)]

  for (const start of order) {
    if (inTree.has(start)) continue
    let walk = [start]
    if (at !== start) steps.push({ kind: 'restart', from: at, next: start, tree, walk: [], end: elapsed += .72 })
    while (!inTree.has(walk[walk.length - 1])) {
      const neighbors = adjacency[walk[walk.length - 1]]
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const next = neighbors[Math.floor(seed / 2 ** 32 * neighbors.length)]
      steps.push({ kind: 'walk', next, tree, walk, end: elapsed += .56 })
      const loopStart = walk.indexOf(next)
      walk = [...walk, next]
      if (loopStart >= 0) {
        const size = walk.length - 1 - loopStart
        steps.push({ kind: 'erase', loopStart, tree, walk, end: elapsed += size > 2 ? 1.45 : .55 })
        walk = walk.slice(0, loopStart + 1)
      }
    }
    steps.push({ kind: 'graft', tree, walk, end: elapsed += .72 })
    tree = [...tree, ...walk.slice(1).map<Edge>((vertex, index) => [walk[index], vertex])]
    for (const vertex of walk) inTree.add(vertex)
    at = walk[walk.length - 1]
  }
  steps.push({ kind: 'rest', at, tree, walk: [], end: elapsed += 1.25 })
  return { steps, duration: elapsed }
}

const { steps, duration } = buildWalk()

export const wilsonTree: WordmarkStudy = (frame, progress) => {
  const { width, height, colors } = frame
  const span = Math.min(width * .81, height * 3.18)
  const centered = (width - span) / 2
  const left = centered + plotOffset(frame, centered)
  const project = (vertex: number) => ({
    x: left + span * (vertex % columns + .18 * row(vertex)) / (columns - 1 + .18 * (rows - 1)),
    y: height * (.22 + .28 * row(vertex)),
  })

  const time = progress * duration
  const index = Math.min(steps.length - 1, steps.filter(step => step.end <= time).length)
  const step = steps[index]
  const start = steps[index - 1]?.end ?? 0
  const phase = ease(clamp((time - start) / (step.end - start)))
  const active = step.walk.map(project)
  const tree = new Set([root, ...step.tree.flat()])

  for (const edge of edges) line(frame, edge.map(project), .22, colors.ink, .75)
  for (const edge of step.tree) line(frame, edge.map(project), .80, colors.ink, 1.28)
  for (const vertex of vertices) circle(frame, project(vertex), Math.min(2.5, height * .034), tree.has(vertex) ? .83 : .32, true)
  circle(frame, project(root), Math.min(4.6, height * .082), .63, false)

  if (step.kind === 'restart') {
    const head = between(project(step.from), project(step.next), phase)
    return { ...head, y: head.y - height * .17 * Math.sin(Math.PI * phase) }
  }
  if (step.kind === 'rest') return project(step.at)

  const tip = active[active.length - 1]
  if (step.kind === 'erase') {
    const anchor = active[step.loopStart]
    const loop = active.slice(step.loopStart).map(point => between(point, anchor, phase * .83))
    line(frame, active.slice(0, step.loopStart + 1), .86, colors.accent, 1.26)
    line(frame, loop, .91 * (1 - phase), colors.accent, 1.4)
    circle(frame, anchor, Math.min(6, height * (.07 + .08 * phase)), .51 * (1 - phase), false, colors.accent)
    return tip
  }
  if (step.kind === 'graft') {
    line(frame, active, .80 * phase, colors.ink, 1.28)
    line(frame, active, .86 * (1 - phase), colors.accent, 1.26)
    return tip
  }
  const head = between(tip, project(step.next), phase)
  line(frame, [...active, head], .86, colors.accent, 1.26)
  return head
}
