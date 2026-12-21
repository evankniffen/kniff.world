import { clamp, ease, line, plotOffset, polygon, trace, type StudyFrame, type WordmarkStudy } from './wordmarkDrawing'

interface Point3 { x: number; y: number; z: number }

const turn = 2 * Math.PI

function projection(frame: StudyFrame, yaw: number, pitch: number, radius: number, headerHeight = .44) {
  const heightFraction = frame.align === 'start' ? headerHeight : .44
  const span = Math.min(frame.width * .4, frame.height * heightFraction)
  const scale = span / radius
  const center = frame.width / 2 + plotOffset(frame, frame.width / 2 - span)
  const cosYaw = Math.cos(yaw)
  const sinYaw = Math.sin(yaw)
  const cosPitch = Math.cos(pitch)
  const sinPitch = Math.sin(pitch)
  return ({ x, y, z }: Point3) => {
    const depth = z * cosYaw - x * sinYaw
    return {
      x: center + scale * (x * cosYaw + z * sinYaw),
      y: frame.height / 2 - scale * (y * cosPitch - depth * sinPitch),
      z: y * sinPitch + depth * cosPitch,
    }
  }
}

function paintSurface(frame: StudyFrame, faces: Point3[][], project: (point: Point3) => Point3) {
  const panels = faces.map(face => {
    const points = face.map(project)
    return { points, depth: points.reduce((sum, point) => sum + point.z, 0) / points.length }
  }).sort((a, b) => a.depth - b.depth)
  for (const { points, depth } of panels) {
    const shade = Math.max(0, depth + .5) * .075
    polygon(frame, points, .08 + shade)
    line(frame, [...points, points[0]], .14 + shade, frame.colors.ink, .55)
  }
}

function ribbonPoint(angle: number, across: number): Point3 {
  const ring = 1 + across * Math.cos(angle / 2)
  return { x: ring * Math.cos(angle), y: ring * Math.sin(angle), z: across * Math.sin(angle / 2) }
}

const ribbonSteps = 72
const ribbonFaces = Array.from({ length: ribbonSteps }, (_, step) => {
  const a = turn * step / ribbonSteps
  const b = turn * (step + 1) / ribbonSteps
  return [ribbonPoint(a, -.33), ribbonPoint(b, -.33), ribbonPoint(b, .33), ribbonPoint(a, .33)]
})
const ribbonEdge = Array.from({ length: 145 }, (_, step) => ribbonPoint(2 * turn * step / 144, .33))

export const mobiusStrip: WordmarkStudy = (frame, progress) => {
  const project = projection(frame, -.2, .95, 1.34, .49)
  const angle = .82 * Math.PI + 2 * turn * progress
  const wake = Array.from({ length: 26 }, (_, index) => {
    const earlier = Math.max(.82 * Math.PI, angle - (25 - index) * .036)
    return project(ribbonPoint(earlier, .23))
  })
  paintSurface(frame, ribbonFaces, project)
  line(frame, ribbonEdge.map(project), .48)
  line(frame, wake, .84, frame.colors.accent, 1.2)
  return wake[25]
}

const circleA = (angle: number): Point3 => ({ x: -.5 + Math.cos(angle), y: Math.sin(angle), z: 0 })
const circleB = (angle: number): Point3 => ({ x: .5 + Math.cos(angle), y: 0, z: Math.sin(angle) })

function ruling(angle: number, side: number): [Point3, Point3] {
  const cosine = Math.cos(angle)
  // A common supporting plane is tangent to both generating circles.
  const otherCosine = Math.min(1, cosine / (1 - cosine))
  return [circleA(angle), circleB(side * Math.acos(otherCosine))]
}

const oloidSteps = 32
const oloidFaces = [-1, 1].flatMap(side => Array.from({ length: oloidSteps }, (_, step) => {
  const angle = (sample: number) => Math.PI / 3 + 4 * Math.PI * sample / (3 * oloidSteps)
  const [a, b] = ruling(angle(step), side)
  const [c, d] = ruling(angle(step + 1), side)
  return [a, b, d, c]
}))
const oloidCircles = [circleA, circleB].map(sample => Array.from({ length: 73 }, (_, step) => sample(turn * step / 72)))
const markedRuling = ruling(Math.PI, 1)

export const oloidRotation: WordmarkStudy = (frame, progress) => {
  const project = projection(frame, turn * progress, .58 + .19 * Math.sin(turn * progress), 1.5, .49)
  paintSurface(frame, oloidFaces, project)
  for (const generatingCircle of oloidCircles) line(frame, generatingCircle.map(project), .31, frame.colors.ink, .75)
  const marked = markedRuling.map(project)
  line(frame, marked, .76, frame.colors.accent, 1.15)
  return marked[0]
}

const axes = ['x', 'y', 'z'] as const
const signs = [-1, 1]
const pointOn = (axis: keyof Point3, distance: number): Point3 => ({ x: 0, y: 0, z: 0, [axis]: distance })
const cubeEdges = axes.flatMap((along, index) => {
  const a = axes[(index + 1) % axes.length]
  const b = axes[(index + 2) % axes.length]
  return signs.flatMap(s => signs.map(t => ({ along, a, b, s, t })))
})

function normal(a: Point3, b: Point3, c: Point3): Point3 {
  const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }
  const v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z }
  return { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x }
}

export const rhombicDodecahedron: WordmarkStudy = (frame, progress) => {
  const merge = .46
  const growth = ease(clamp(progress / merge))
  const extent = 1 + growth
  const rotation = clamp((progress - merge) / (1 - merge))
  const roll = turn * ease(rotation)
  const yaw = .36 + .34 * Math.sin(Math.PI * progress)
  const scale = Math.min(frame.width * .4, frame.height * .44) / 2
  const project = projection(frame, yaw, .28, 2)
  const cos = Math.cos(roll)
  const sin = Math.sin(roll) * Math.SQRT1_2
  // Spin about the marked face's normal so its rim stays in view.
  const turnSolid = ({ x, y, z }: Point3) => {
    const axial = (z - x) * (1 - cos) / 2
    return project({ x: x * cos - y * sin - axial, y: y * cos + (x + z) * sin, z: z * cos - y * sin + axial })
  }

  function paintFace(face: Point3[], rim: Point3[]) {
    const outward = normal(face[0], face[1], face[2])
    const { x, y, z } = face[0]
    const sign = Math.sign(outward.x * x + outward.y * y + outward.z * z)
    const points = face.map(turnSolid)
    const view = points.map(point => ({ x: point.x, y: -point.y, z: point.z * scale }))
    const direction = normal(view[0], view[1], view[2])
    if (sign * direction.z <= 0) return false
    const diffuse = sign * (-.44 * direction.x + .57 * direction.y + .69 * direction.z)
      / Math.hypot(direction.x, direction.y, direction.z)
    polygon(frame, points, .48 - .32 * Math.max(0, diffuse))
    line(frame, rim.map(turnSolid), .70, frame.colors.ink, .86)
    return true
  }

  for (const { along, a, b, s, t } of cubeEdges) {
    const near = { x: 0, y: 0, z: 0, [a]: s, [b]: t, [along]: -1 }
    const far = { ...near, [along]: 1 }
    const first = pointOn(a, s * extent)
    const second = pointOn(b, t * extent)
    // Each cube edge joins two pyramid triangles. At height one they are coplanar.
    if (growth === 1) {
      const rhombus = [near, first, far, second]
      paintFace(rhombus, [...rhombus, near])
    } else {
      const firstSide = [near, first, far]
      const secondSide = [far, second, near]
      const firstVisible = paintFace(firstSide, firstSide)
      const secondVisible = paintFace(secondSide, secondSide)
      if (firstVisible || secondVisible) line(frame, [turnSolid(near), turnSolid(far)], .60 * (1 - growth), frame.colors.ink, .8)
    }
  }

  const leftApex = pointOn('x', -extent)
  const frontApex = pointOn('z', extent)
  const near = { x: -1, y: -1, z: 1 }
  const far = { x: -1, y: 1, z: 1 }
  const marking = growth === 1 ? [frontApex, far, leftApex, near, frontApex] : [leftApex, near, far, frontApex]
  const path = marking.map(turnSolid)
  const portion = growth === 1 ? rotation : clamp(progress / merge)
  const { head, traveled } = trace(path, portion)
  const tail = trace(path, Math.max(0, portion - .19))
  line(frame, path, .31, frame.colors.accent, .9)
  line(frame, traveled, .48, frame.colors.accent, 1)
  line(frame, [tail.head, ...traveled.slice(tail.traveled.length - 1)], .96, frame.colors.accent, 1.45)
  return head
}
