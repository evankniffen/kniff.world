export type Point = { x: number; y: number }

export interface StudyFrame {
  ink: CanvasRenderingContext2D
  width: number
  height: number
  spread: number
  colors: { ink: string; accent: string }
  align?: 'start'
}

export type WordmarkStudy = (frame: StudyFrame, progress: number) => Point

export const clamp = (t: number) => Math.min(1, Math.max(0, t))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => t * t * (3 - 2 * t)
export const between = (a: Point, b: Point, t: number): Point => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) })

export function plotOffset(frame: StudyFrame, leftEdge: number) {
  return frame.align === 'start' ? Math.min(0, Math.min(12, frame.width * .08) - leftEdge) : 0
}

export function sampledPoint(path: Point[], progress: number): Point {
  const sample = clamp(progress) * (path.length - 1)
  const index = Math.min(Math.floor(sample), path.length - 2)
  return between(path[index], path[index + 1], sample - index)
}

export function line(frame: StudyFrame, points: Point[], opacity: number, color = frame.colors.ink, width = 1) {
  if (points.length < 2) return
  const { ink } = frame
  ink.beginPath()
  ink.moveTo(points[0].x, points[0].y)
  for (const point of points.slice(1)) ink.lineTo(point.x, point.y)
  ink.strokeStyle = color
  ink.globalAlpha = opacity * frame.spread
  ink.lineWidth = width
  ink.stroke()
}

export function polygon(frame: StudyFrame, points: Point[], opacity: number, color = frame.colors.ink) {
  const { ink } = frame
  ink.beginPath()
  ink.moveTo(points[0].x, points[0].y)
  for (const point of points.slice(1)) ink.lineTo(point.x, point.y)
  ink.closePath()
  ink.fillStyle = color
  ink.globalAlpha = opacity * frame.spread
  ink.fill()
}

export function square(frame: StudyFrame, point: Point, size: number, opacity: number, color = frame.colors.ink) {
  frame.ink.globalAlpha = opacity * frame.spread
  frame.ink.fillStyle = color
  frame.ink.fillRect(point.x - size / 2, point.y - size / 2, size, size)
}

export function circle(frame: StudyFrame, point: Point, radius: number, opacity: number, filled: boolean, color = frame.colors.ink) {
  const { ink } = frame
  ink.beginPath()
  ink.arc(point.x, point.y, radius, 0, Math.PI * 2)
  ink.globalAlpha = opacity * frame.spread
  if (filled) {
    ink.fillStyle = color
    ink.fill()
  } else {
    ink.lineWidth = .8
    ink.strokeStyle = color
    ink.stroke()
  }
}

// Geometry progresses at uniform screen speed, including through rounded tiles.
export function trace(path: Point[], progress: number) {
  const lengths = path.slice(1).map((point, index) => Math.hypot(point.x - path[index].x, point.y - path[index].y))
  let remain = lengths.reduce((sum, length) => sum + length, 0) * progress
  for (let index = 0; index < lengths.length; index++) {
    if (remain <= lengths[index] || index === lengths.length - 1) {
      const head = between(path[index], path[index + 1], lengths[index] ? clamp(remain / lengths[index]) : 0)
      return { head, traveled: [...path.slice(0, index + 1), head] }
    }
    remain -= lengths[index]
  }
  return { head: path[0], traveled: path }
}
