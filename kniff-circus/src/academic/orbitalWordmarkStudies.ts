import { between, circle, line, polygon, type Point, type WordmarkStudy } from './wordmarkDrawing'

const turn = 2 * Math.PI

function ellipticalPosition(semimajor: number, eccentricity: number, mean: number): Point {
  let anomaly = mean
  for (let iteration = 0; iteration < 5; iteration++) {
    anomaly -= (anomaly - eccentricity * Math.sin(anomaly) - mean) / (1 - eccentricity * Math.cos(anomaly))
  }
  return {
    x: semimajor * (Math.cos(anomaly) - eccentricity),
    y: semimajor * Math.sqrt(1 - eccentricity ** 2) * Math.sin(anomaly),
  }
}

export const keplerLaws: WordmarkStudy = (frame, progress) => {
  const sun = { x: frame.width * .56, y: frame.height * .52 }
  const project = (point: Point) => ({
    x: sun.x + point.x * frame.width * .26,
    y: sun.y + point.y * frame.height * .31,
  })
  const inner = (mean: number) => project(ellipticalPosition(1, .59, mean))
  const outer = (mean: number) => project(ellipticalPosition(1.48, .23, mean))
  const sampleArc = (orbit: (mean: number) => Point, from: number, to: number, steps: number) =>
    Array.from({ length: steps + 1 }, (_, index) => orbit(from + (to - from) * index / steps))
  const mean = progress * turn + (frame.align === 'start' ? Math.PI : 0)

  // Equal intervals of mean anomaly sweep equal areas about the focus.
  const elapsed = turn / 11
  const recent = sampleArc(inner, mean - elapsed, mean, 18)
  const opposite = sampleArc(inner, mean + Math.PI - elapsed, mean + Math.PI, 18)
  polygon(frame, [sun, ...opposite], .12, frame.colors.ink)
  polygon(frame, [sun, ...recent], .29, frame.colors.accent)
  line(frame, [recent[0], sun, recent.at(-1)!], .57, frame.colors.accent)
  line(frame, sampleArc(outer, 0, turn, 68), .27)
  line(frame, sampleArc(inner, 0, turn, 64), .62)
  line(frame, recent, .91, frame.colors.accent, 1.35)
  circle(frame, sun, Math.min(3.3, frame.height * .105), .88, true)
  circle(frame, outer(mean / 1.48 ** 1.5 + 2.2), Math.min(2.4, frame.height * .11), .75, false)
  return inner(mean)
}

interface Body extends Point {
  vx: number
  vy: number
}

const period = 6.32591398
const steps = 768

function acceleration(bodies: Body[], index: number): Point {
  const body = bodies[index]
  let x = 0
  let y = 0
  bodies.forEach((other, otherIndex) => {
    if (otherIndex === index) return
    const dx = other.x - body.x
    const dy = other.y - body.y
    const inverseCube = (dx * dx + dy * dy) ** -1.5
    x += dx * inverseCube
    y += dy * inverseCube
  })
  return { x, y }
}

let figureEight: Point[][] | undefined

function computeFigureEight() {
  // Chenciner–Montgomery equal-mass choreography, advanced by velocity Verlet.
  const bodies: Body[] = [
    { x: -.97000436, y: .24308753, vx: .466203685, vy: .43236573 },
    { x: .97000436, y: -.24308753, vx: .466203685, vy: .43236573 },
    { x: 0, y: 0, vx: -.93240737, vy: -.86473146 },
  ]
  const paths = bodies.map(({ x, y }) => [{ x, y }])
  const delta = period / steps
  let forces = bodies.map((_, index) => acceleration(bodies, index))
  for (let step = 0; step < steps; step++) {
    bodies.forEach((body, index) => {
      body.vx += forces[index].x * delta / 2
      body.vy += forces[index].y * delta / 2
      body.x += body.vx * delta
      body.y += body.vy * delta
    })
    forces = bodies.map((_, index) => acceleration(bodies, index))
    bodies.forEach((body, index) => {
      body.vx += forces[index].x * delta / 2
      body.vy += forces[index].y * delta / 2
      paths[index].push({ x: body.x, y: body.y })
    })
  }
  return paths
}

export function createThreeBody(): WordmarkStudy {
  const paths = figureEight ??= computeFigureEight()
  const outline = paths[0].filter((_, index) => index % 6 === 0)
  const horizontal = Math.max(...paths[0].map(point => Math.abs(point.x)))
  const vertical = Math.max(...paths[0].map(point => Math.abs(point.y)))
  return (frame, progress) => {
    const project = (point: Point) => ({
      x: frame.width * (.5 + .42 * point.x / horizontal),
      y: frame.height * (.5 - .41 * point.y / vertical),
    })
    const time = progress * steps
    const sample = Math.min(steps - 1, Math.floor(time))
    const bodies = paths.map(path => project(between(path[sample], path[sample + 1], time - sample)))
    const radius = Math.min(3.4, frame.height * .115)

    line(frame, outline.map(project), .52, frame.colors.ink, 1.1)
    polygon(frame, bodies, .10, frame.colors.accent)
    line(frame, [...bodies, bodies[0]], .33)
    circle(frame, bodies[1], radius, .86, true)
    circle(frame, bodies[2], radius, .86, false)
    return bodies[0]
  }
}
