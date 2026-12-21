import { mix, type Point } from './wordmarkDrawing'

type Vec3 = { x: number; y: number; z: number }
type Color = [number, number, number]

const turn = 2 * Math.PI
const elevation = .67
const azimuth = -.42
const eye = { x: Math.sin(azimuth) * Math.cos(elevation), y: Math.cos(azimuth) * Math.cos(elevation), z: Math.sin(elevation) }
const floor = -.55
const sections = 112
const strips = 6

const dawn = { patina: [135, 120, 103], lit: [200, 182, 156], glint: [249, 231, 201], shadow: [105, 80, 58], accent: [245, 55, 33] } satisfies Record<string, Color>
const dusk = { patina: [84, 64, 57], lit: [152, 97, 73], glint: [239, 174, 119], shadow: [16, 10, 7], accent: [255, 96, 72] } satisfies Record<string, Color>

const blend = (a: Color, b: Color, balance: number): Color => [mix(a[0], b[0], balance), mix(a[1], b[1], balance), mix(a[2], b[2], balance)]
const rgb = (color: Color) => `rgb(${color.map(Math.round).join(' ')})`

function surface(angle: number, across: number): Vec3 {
  const radius = 1.08 + .105 * Math.cos(3 * angle + .18) + .066 * Math.sin(2 * angle - .4)
  const twist = angle / 2 - .59 + .15 * Math.sin(angle)
  const halfWidth = .34 + .056 * Math.cos(2 * angle - .57)
  const offset = across * halfWidth
  const distance = radius + offset * Math.cos(twist)
  return {
    x: distance * Math.cos(angle),
    y: distance * Math.sin(angle),
    z: .13 * Math.sin(angle + .78) + .055 * Math.sin(2 * angle + .1) + offset * Math.sin(twist),
  }
}

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const subtract = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })

function normalOf(v: Vec3, w: Vec3): Vec3 {
  const x = v.y * w.z - v.z * w.y
  const y = v.z * w.x - v.x * w.z
  const z = v.x * w.y - v.y * w.x
  const direction = dot({ x, y, z }, eye) < 0 ? -1 : 1
  const scale = direction / Math.hypot(x, y, z)
  return { x: x * scale, y: y * scale, z: z * scale }
}

// Half a twist joins each side to the opposite side at the end of the strip.
const mesh = Array.from({ length: sections + 1 }, (_, section) =>
  Array.from({ length: strips + 1 }, (_, strip) => surface(turn * section / sections, 2 * strip / strips - 1)),
)

const faces = mesh.slice(0, -1).flatMap((row, section) => row.slice(0, -1).map((point, strip) => {
  const next = mesh[section + 1]
  const vertices = [point, row[strip + 1], next[strip + 1], next[strip]]
  const normal = normalOf(subtract(next[strip + 1], point), subtract(next[strip], row[strip + 1]))
  const depth = vertices.reduce((sum, vertex) => sum + dot(vertex, eye), 0) / vertices.length
  const edge = strip === 0 ? [0, 3] : strip === strips - 1 ? [1, 2] : []
  // The apparent inner and outer edges join to make one four-pi circuit.
  const edgeAngle = turn * ((section + .5) / sections + (strip === 0 ? 1 : 0))
  return { vertices, normal, depth, edge, edgeAngle }
})).sort((a, b) => a.depth - b.depth)

function patch(path: Path2D, points: Point[]) {
  path.moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) path.lineTo(points[i].x, points[i].y)
  path.closePath()
}

function material(patina: Color, lit: Color, glint: Color, facing: number, specular: number) {
  return rgb(blend(blend(patina, lit, facing), glint, specular))
}

export function paintLightRibbon(ink: CanvasRenderingContext2D, width: number, height: number, phase: number) {
  const scale = Math.min(width * .258, height * .405)
  const lightAzimuth = mix(-.95, 1.01, phase)
  const lightElevation = mix(1.04, .68, phase)
  const light = {
    x: Math.sin(lightAzimuth) * Math.cos(lightElevation),
    y: -Math.cos(lightAzimuth) * Math.cos(lightElevation),
    z: Math.sin(lightElevation),
  }
  const halfway = { x: light.x + eye.x, y: light.y + eye.y, z: light.z + eye.z }
  const halfLength = Math.hypot(halfway.x, halfway.y, halfway.z)
  const project = ({ x, y, z }: Vec3): Point => ({
    x: width / 2 + scale * (x * Math.cos(azimuth) - y * Math.sin(azimuth)),
    y: height * .44 + scale * ((x * Math.sin(azimuth) + y * Math.cos(azimuth)) * Math.sin(elevation) - z * Math.cos(elevation)),
  })
  const patina = blend(dawn.patina, dusk.patina, phase)
  const lit = blend(dawn.lit, dusk.lit, phase)
  const glint = blend(dawn.glint, dusk.glint, phase)
  const accent = rgb(blend(dawn.accent, dusk.accent, phase))

  // Project each patch along the light ray onto the same plane, then fill their union.
  const shadow = new Path2D()
  for (const { vertices } of faces) {
    const points = vertices.map(({ x, y, z }) => {
      const distance = (z - floor) / light.z
      return project({ x: x - distance * light.x, y: y - distance * light.y, z: floor })
    })
    const area = points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length]
      return sum + point.x * next.y - point.y * next.x
    }, 0)
    patch(shadow, area < 0 ? points.reverse() : points)
  }
  ink.save()
  ink.fillStyle = rgb(blend(dawn.shadow, dusk.shadow, phase))
  ink.globalAlpha = mix(.22, .32, phase)
  ink.filter = `blur(${scale * .073}px)`
  ink.fill(shadow)
  ink.globalAlpha = mix(.16, .39, phase)
  ink.filter = `blur(${scale * .022}px)`
  ink.fill(shadow)
  ink.filter = 'none'
  ink.globalAlpha = 1
  ink.globalCompositeOperation = 'destination-in'
  const fade = ink.createLinearGradient(0, height * .76, 0, height)
  fade.addColorStop(0, '#000')
  fade.addColorStop(1, '#0000')
  ink.fillStyle = fade
  ink.fillRect(0, 0, width, height)
  const sides = ink.createLinearGradient(0, 0, width, 0)
  sides.addColorStop(0, '#0000')
  sides.addColorStop(.11, '#000')
  sides.addColorStop(.89, '#000')
  sides.addColorStop(1, '#0000')
  ink.fillStyle = sides
  ink.fillRect(0, 0, width, height)
  ink.restore()

  const markerAngle = (phase + .3) * turn + .27
  const ember = surface(markerAngle, 1)
  const emberDepth = dot(ember, eye) + .04
  let emberDrawn = false
  const paintEmber = () => {
    const { x, y } = project(ember)
    ink.beginPath()
    ink.arc(x, y, 2.55, 0, turn)
    ink.fillStyle = accent
    ink.fill()
    emberDrawn = true
  }

  ink.lineJoin = 'round'
  for (const { vertices, normal, depth, edge, edgeAngle } of faces) {
    if (!emberDrawn && depth > emberDepth) paintEmber()
    const points = vertices.map(project)
    const facing = Math.max(0, dot(normal, light))
    const specular = Math.max(0, dot(normal, halfway) / halfLength) ** 19
    const faceColor = material(patina, lit, glint, .18 + .77 * facing, .74 * specular)
    const path = new Path2D()
    patch(path, points)
    ink.fillStyle = faceColor
    ink.strokeStyle = faceColor
    ink.lineWidth = .57
    ink.fill(path)
    ink.stroke(path)
    if (edge.length) {
      const wake = (markerAngle - edgeAngle + 2 * turn) % (2 * turn)
      ink.beginPath()
      ink.moveTo(points[edge[0]].x, points[edge[0]].y)
      ink.lineTo(points[edge[1]].x, points[edge[1]].y)
      ink.strokeStyle = wake < .32
        ? accent
        : material(patina, lit, glint, .36 + .56 * facing, .24 + .7 * specular)
      ink.lineWidth = wake < .32 ? .96 : .72
      ink.stroke()
    }
  }
  if (!emberDrawn) paintEmber()
}
