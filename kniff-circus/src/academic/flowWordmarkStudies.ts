import { circle, line, plotOffset, sampledPoint, type Point, type WordmarkStudy } from './wordmarkDrawing'

interface Vector extends Point {
  z: number
}

const lorenzDerivative = ({ x, y, z }: Vector): Vector => ({
  x: 10 * (y - x),
  y: x * (28 - z) - y,
  z: x * y - 8 * z / 3,
})

const advance = (point: Vector, velocity: Vector, dt: number): Vector => ({
  x: point.x + velocity.x * dt,
  y: point.y + velocity.y * dt,
  z: point.z + velocity.z * dt,
})

function integrateLorenz() {
  const dt = .006
  const discard = 2400
  const samples = 2700
  let point = { x: 1, y: 1, z: 1 }
  const path: Point[] = []
  for (let step = 0; step <= discard + samples; step++) {
    if (step >= discard) path.push({ x: point.x, y: point.z })
    const a = lorenzDerivative(point)
    const b = lorenzDerivative(advance(point, a, dt / 2))
    const c = lorenzDerivative(advance(point, b, dt / 2))
    const d = lorenzDerivative(advance(point, c, dt))
    point = advance(point, {
      x: a.x + 2 * (b.x + c.x) + d.x,
      y: a.y + 2 * (b.y + c.y) + d.y,
      z: a.z + 2 * (b.z + c.z) + d.z,
    }, dt / 6)
  }
  return path
}

let lorenzPath: Point[] | undefined

export function createLorenzAttractor(): WordmarkStudy {
  const path = lorenzPath ??= integrateLorenz()
  const outline = path.filter((_, index) => index % 3 === 0)
  const left = Math.min(...path.map(point => point.x))
  return (frame, progress) => {
    const { width, height, colors } = frame
    const scaleX = Math.min(width * .021, height * (frame.align === 'start' ? .074 : .090))
    const offset = plotOffset(frame, width * .5 + left * scaleX)
    const project = (point: Point) => ({ x: width * .5 + offset + point.x * scaleX, y: height * (.98 - point.y * .0185) })
    const axis = project({ x: 0, y: 27 })
    line(frame, [{ x: axis.x, y: height * .09 }, { x: axis.x, y: height * .91 }], .16)
    line(frame, outline.map(project), .32)
    for (const x of [-Math.sqrt(72), Math.sqrt(72)]) {
      circle(frame, project({ x, y: 27 }), Math.min(2.1, height * .077), .55, false)
    }

    const tail = Array.from({ length: 66 }, (_, index) => project(sampledPoint(path, progress - (65 - index) * .0016)))
    line(frame, tail.slice(0, 36), .23, colors.accent)
    line(frame, tail.slice(35, 53), .49, colors.accent, 1.25)
    line(frame, tail.slice(52), .91, colors.accent, 1.55)
    return tail[65]
  }
}
