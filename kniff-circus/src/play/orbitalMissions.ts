export interface Point {
  x: number
  y: number
}

type PlanetFace = Point & { radius: number }

export interface OrbitPalette {
  orbit: string
  shadow: string
  halfLight: string
  light: string
  rim: string
  signal: string
  paper: string
}

export type MissionKind = 'ship' | 'impact'

export interface Mission {
  kind: MissionKind
  destination: number
  departedAt: number
}

export const flightTime = 1120
export const arrivalTime = 880

function landingSite(body: PlanetFace, sun: Point): Point {
  const angle = Math.atan2(sun.y - body.y, sun.x - body.x) - .27
  return {
    x: body.x + Math.cos(angle) * body.radius * .46,
    y: body.y + Math.sin(angle) * body.radius * .46,
  }
}

export function paintOutpost(ink: CanvasRenderingContext2D, body: PlanetFace, sun: Point, palette: OrbitPalette) {
  const site = landingSite(body, sun)
  const unit = Math.max(.75, body.radius * .14)

  ink.save()
  ink.translate(site.x, site.y)
  ink.fillStyle = palette.shadow
  ink.fillRect(-2.35 * unit, -1.2 * unit, 4.7 * unit, 2.1 * unit)
  ink.fillStyle = palette.light
  ink.fillRect(-2 * unit, -.45 * unit, unit, unit)
  ink.fillRect(-.63 * unit, -1.4 * unit, 1.2 * unit, 1.95 * unit)
  ink.fillRect(unit, -.3 * unit, unit, .85 * unit)
  ink.fillRect(-.24 * unit, -2.85 * unit, .42 * unit, 1.45 * unit)
  ink.fillStyle = palette.signal
  ink.fillRect(.18 * unit, -2.85 * unit, 1.25 * unit, .63 * unit)
  ink.restore()
}

export function paintFlight(
  ink: CanvasRenderingContext2D, kind: MissionKind, sun: Point, body: PlanetFace,
  progress: number, height: number, palette: OrbitPalette,
) {
  const target = kind === 'ship' ? landingSite(body, sun) : body
  const dx = target.x - sun.x
  const dy = target.y - sun.y
  const bend = Math.min(21, height * .2) * (dx < 0 ? -.75 : 1)
  const u = progress * progress * (3 - 2 * progress)
  const lift = 4 * bend * u * (1 - u)
  const heading = Math.atan2(dy + 4 * bend * (1 - 2 * u), dx)

  ink.save()
  ink.translate(sun.x + dx * u, sun.y + dy * u + lift)
  ink.rotate(heading)
  if (kind === 'ship') {
    ink.fillStyle = palette.light
    ink.strokeStyle = palette.shadow
    ink.lineWidth = .8
    ink.beginPath()
    ink.moveTo(9, 0)
    ink.lineTo(.5, 3.4)
    ink.lineTo(-6, 3.4)
    ink.lineTo(-4.5, 0)
    ink.lineTo(-6, -3.4)
    ink.lineTo(.5, -3.4)
    ink.closePath()
    ink.fill()
    ink.stroke()
    ink.fillStyle = palette.signal
    ink.fillRect(1, -1, 2.8, 2)
  } else {
    ink.fillStyle = palette.signal
    ink.strokeStyle = palette.paper
    ink.lineWidth = 1
    ink.beginPath()
    ink.moveTo(5.5, 0)
    ink.lineTo(1, 3.7)
    ink.lineTo(-4.5, 2.7)
    ink.lineTo(-4.5, -2.7)
    ink.lineTo(1, -3.7)
    ink.closePath()
    ink.fill()
    ink.stroke()
  }
  ink.restore()
}

export function paintFragments(ink: CanvasRenderingContext2D, body: PlanetFace, progress: number, palette: OrbitPalette) {
  ink.save()
  const colors = [palette.shadow, palette.halfLight, palette.light, palette.rim, palette.light, palette.halfLight]
  const separation = 1 - (1 - progress) ** 2
  const shardRadius = body.radius * (1 - progress * .68)
  ink.globalAlpha = (1 - progress) ** .8
  for (let index = 0; index < colors.length; index++) {
    const start = index * Math.PI / 3 + .13
    const end = start + Math.PI / 3
    const direction = (start + end) / 2
    const distance = body.radius * (.16 + separation * (1.1 + index * .1))
    ink.save()
    ink.translate(body.x + Math.cos(direction) * distance, body.y + Math.sin(direction) * distance * .6)
    ink.rotate(separation * (index - 2.5) * .19)
    ink.fillStyle = colors[index]
    ink.beginPath()
    ink.moveTo(0, 0)
    ink.arc(0, 0, shardRadius, start, end - .05)
    ink.closePath()
    ink.fill()
    ink.restore()
  }
  ink.restore()
}

export function paintArrival(
  ink: CanvasRenderingContext2D, kind: MissionKind, body: PlanetFace, sun: Point,
  progress: number, palette: OrbitPalette,
) {
  ink.save()
  if (kind === 'ship') {
    const site = landingSite(body, sun)
    ink.globalAlpha = .82 * (1 - progress)
    ink.strokeStyle = palette.light
    ink.lineWidth = 1.2
    ink.beginPath()
    ink.arc(site.x, site.y, 1 + body.radius * (.15 + progress * .94), 0, Math.PI * 2)
    ink.stroke()
  } else {
    paintFragments(ink, body, progress, palette)
    ink.globalAlpha = (1 - progress) ** 4
    ink.fillStyle = palette.signal
    const core = body.radius * (.22 + progress * .5)
    ink.fillRect(body.x - core, body.y - core, core * 2, core * 2)
  }
  ink.restore()
}
