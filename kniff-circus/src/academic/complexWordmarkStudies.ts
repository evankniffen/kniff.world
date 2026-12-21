import { between, circle, clamp, ease, line, plotOffset, polygon, sampledPoint, trace, type Point, type StudyFrame, type WordmarkStudy } from './wordmarkDrawing'

const origin = { x: 0, y: 0 }

// Euler–Maclaurin at N = 48, with corrections B_(2k)/(2k)! for k = 1,…,4.
const cutoff = 48
const logarithms = Array.from({ length: cutoff }, (_, index) => Math.log(index + 1))
const corrections = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600]

function criticalLine(t: number): Point {
  let x = 0
  let y = 0
  for (let n = 1; n < cutoff; n++) {
    const phase = -t * logarithms[n - 1]
    x += Math.cos(phase) / Math.sqrt(n)
    y += Math.sin(phase) / Math.sqrt(n)
  }

  const real = Math.cos(-t * logarithms[cutoff - 1]) / Math.sqrt(cutoff)
  const imaginary = Math.sin(-t * logarithms[cutoff - 1]) / Math.sqrt(cutoff)
  // The tail starts with N^(1−s)/(s−1) + N^(−s)/2, where s = 1/2 + it.
  const denominator = .25 + t * t
  x += cutoff * (-.5 * real + t * imaginary) / denominator + real / 2
  y += cutoff * (-.5 * imaginary - t * real) / denominator + imaginary / 2

  let factor = { x: real, y: imaginary }
  corrections.forEach((coefficient, index) => {
    const first = index === 0 ? 0 : 2 * index - 1
    for (let offset = first; offset <= 2 * index; offset++) {
      factor = {
        x: ((.5 + offset) * factor.x - t * factor.y) / cutoff,
        y: (t * factor.x + (.5 + offset) * factor.y) / cutoff,
      }
    }
    x += coefficient * factor.x
    y += coefficient * factor.y
  })
  return { x, y }
}

let zetaPath: Point[] | undefined

export function createZetaPath(): WordmarkStudy {
  const path = zetaPath ??= Array.from({ length: 1001 }, (_, index) => criticalLine(34 * index / 1000))
  const left = Math.min(0, ...path.map(point => point.x))
  const right = Math.max(0, ...path.map(point => point.x))
  const bottom = Math.min(0, ...path.map(point => point.y))
  const top = Math.max(0, ...path.map(point => point.y))
  let width = 0
  let height = 0
  let align: StudyFrame['align']
  let zero = origin
  let outline = path
  let axisStart = 0
  let axisEnd = 0
  return (frame, progress) => {
    const { colors } = frame
    if (width !== frame.width || height !== frame.height || align !== frame.align) {
      width = frame.width
      height = frame.height
      align = frame.align
      const scaleY = height * .73 / (top - bottom)
      const stretch = 1 + .55 * clamp((width / height - 2.28) / 4)
      const scaleX = Math.min(width * .79 / (right - left), scaleY * stretch)
      const plotWidth = scaleX * (right - left)
      const leftEdge = (width - plotWidth) / 2
      const offset = plotOffset(frame, leftEdge)
      const project = ({ x, y }: Point) => ({
        x: leftEdge + offset + scaleX * (x - left),
        y: height / 2 - scaleY * (y - (top + bottom) / 2),
      })
      zero = project(origin)
      outline = path.map(project)
      axisStart = align === 'start' ? leftEdge + offset - 3 : width * .10
      axisEnd = align === 'start' ? leftEdge + offset + plotWidth + 3 : width * .90
    }
    line(frame, [{ x: axisStart, y: zero.y }, { x: axisEnd, y: zero.y }], .15)
    line(frame, [{ x: zero.x, y: height * .08 }, { x: zero.x, y: height * .92 }], .18)
    line(frame, outline, .24)
    circle(frame, zero, Math.min(2.6, height * .082), .55, false)

    // Arc length in the actual viewport controls the dot and its wake.
    const { head, traveled } = trace(outline, progress)
    const tail = trace(outline, Math.max(0, progress - .04))
    line(frame, tail.traveled, .67)
    line(frame, [tail.head, ...traveled.slice(tail.traveled.length - 1)], .92, colors.accent, 1.35)
    return head
  }
}

export const eulerIdentity: WordmarkStudy = (frame, progress) => {
  const { width, height, colors } = frame
  const radius = Math.min(height * (frame.align === 'start' ? .43 : .375), width * .28)
  const offset = plotOffset(frame, width * .5 - radius)
  const center = { x: width * .5 + offset, y: height * .53 }
  const unit = (angle: number) => ({ x: center.x + radius * Math.cos(angle), y: center.y - radius * Math.sin(angle) })
  const outline = Array.from({ length: 73 }, (_, index) => unit(Math.PI * index / 36))
  const angle = Math.PI * ease(clamp(progress / .69))
  const arc = Array.from({ length: 37 }, (_, index) => unit(angle * index / 36))
  const rotation = unit(angle)
  const addition = ease(clamp((progress - .72) / .28))
  const negativeOne = unit(Math.PI)
  const head = progress <= .72 ? rotation : between(negativeOne, center, addition)

  const axisSpan = frame.align === 'start' ? radius + 4 : width * .42
  line(frame, [{ x: center.x - axisSpan, y: center.y }, { x: center.x + axisSpan, y: center.y }], .24)
  line(frame, [center, unit(Math.PI / 2)], .18)
  line(frame, outline, .34)
  polygon(frame, [center, ...arc], .11 * (1 - addition), colors.accent)
  line(frame, arc, .85 - addition * .55, colors.accent, 1.25)
  line(frame, [center, rotation], .57 * (1 - addition))
  line(frame, [rotation, { x: rotation.x, y: center.y }], .31 * (1 - addition))
  if (addition > 0) line(frame, [negativeOne, head], .90, colors.accent, 1.35)
  for (const point of [negativeOne, center, unit(0)]) {
    line(frame, [{ x: point.x, y: point.y - height * .075 }, { x: point.x, y: point.y + height * .075 }], .59)
  }
  return head
}

let cornuPath: Point[] | undefined

function integrateFresnel() {
  const half: Point[] = [origin]
  const step = 2.85 / 360
  for (let index = 1; index <= 360; index++) {
    const t = (index - .5) * step
    const phase = Math.PI * t * t / 2
    half.push({ x: half[index - 1].x + step * Math.cos(phase), y: half[index - 1].y + step * Math.sin(phase) })
  }
  return [...half.slice(1).reverse().map(({ x, y }) => ({ x: -x, y: -y })), ...half]
}

export function createCornuSpiral(): WordmarkStudy {
  const path = cornuPath ??= integrateFresnel()
  const outline = path.filter((_, index) => index % 3 === 0)
  const left = Math.min(...path.map(({ x, y }) => x + y))
  return (frame, progress) => {
    const { width, height, colors } = frame
    // Align the two limiting points on the horizontal axis, preserving handedness.
    const scaleX = Math.min(width * .27, height * .83)
    const offset = plotOffset(frame, width * .5 + left * scaleX)
    const project = ({ x, y }: Point) => ({
      x: width * .5 + offset + (x + y) * scaleX,
      y: height * .5 + (x - y) * height * .76,
    })
    line(frame, [project({ x: -.5, y: -.5 }), project({ x: .5, y: .5 })], .16)
    line(frame, outline.map(project), .36)
    line(frame, outline.slice(0, Math.floor(progress * (outline.length - 1)) + 1).map(project), .70)
    for (const limit of [-.5, .5]) circle(frame, project({ x: limit, y: limit }), Math.min(2.3, height * .082), .60, false)

    const point = sampledPoint(path, progress)
    const head = project(point)
    const angle = Math.PI * (5.7 * (progress - .5)) ** 2 / 2
    const tangent = { x: Math.cos(angle), y: Math.sin(angle) }
    line(frame, [-.11, .11].map(offset => project({ x: point.x + tangent.x * offset, y: point.y + tangent.y * offset })), .55)
    const trail = Array.from({ length: 22 }, (_, index) => project(sampledPoint(path, progress - (21 - index) * .003)))
    line(frame, trail, .88, colors.accent, 1.35)
    return head
  }
}
