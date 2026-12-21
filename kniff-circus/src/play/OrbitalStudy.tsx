import { useLayoutEffect, useRef, useState } from 'react'
import { useTheme } from '../theme'
import {
  arrivalTime, flightTime, paintArrival, paintFlight, paintFragments, paintOutpost,
  type Mission, type MissionKind, type OrbitPalette,
} from './orbitalMissions'

const turn = Math.PI * 2

const orbits = [
  { axis: .112, eccentricity: .14, phase: 3.3, radius: 7 },
  { axis: .19, eccentricity: .09, phase: .6, radius: 13 },
  { axis: .27, eccentricity: .08, phase: 3.59, radius: 25, moon: true },
  { axis: .34, eccentricity: .15, phase: .41, radius: 18 },
  { axis: .43, eccentricity: .10, phase: 3.42, radius: 9 },
]

const launchOrder = [2, 3, 1, 4, 0]

interface Scene {
  mission: Mission | null
  outcomes: Partial<Record<number, MissionKind>>
  recentDestinations: number[]
  launches: number
  status: string
}

function paintPlanet(
  ink: CanvasRenderingContext2D, x: number, y: number, radius: number,
  angleToSun: number, terminator: number, palette: OrbitPalette,
) {
  ink.save()
  ink.translate(x, y)
  ink.rotate(angleToSun)

  ink.fillStyle = palette.shadow
  ink.beginPath()
  ink.arc(0, 0, radius, 0, turn)
  ink.fill()

  // The two curved cuts are the projected boundary of the lit face and its inner band.
  const bands = [
    { edge: terminator, color: palette.halfLight },
    { edge: terminator + (.98 - terminator) * .46, color: palette.light },
  ]
  for (const { edge, color } of bands) {
    ink.fillStyle = color
    ink.beginPath()
    ink.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2)
    ink.ellipse(0, 0, radius * Math.abs(edge), radius, 0, Math.PI / 2, 3 * Math.PI / 2, edge >= 0)
    ink.fill()
  }

  ink.strokeStyle = palette.rim
  ink.lineWidth = .65
  ink.beginPath()
  ink.arc(0, 0, radius, 0, turn)
  ink.stroke()
  ink.restore()
}

function paintSystem(canvas: HTMLCanvasElement, time: number, palette: OrbitPalette, scene: Scene, elapsed: number) {
  const width = canvas.clientWidth
  const height = canvas.clientHeight
  if (!width || !height) return

  const density = window.devicePixelRatio
  const pixelWidth = Math.round(width * density)
  const pixelHeight = Math.round(height * density)
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight

  const ink = canvas.getContext('2d')
  if (!ink) return
  ink.setTransform(density, 0, 0, density, 0, 0)
  ink.clearRect(0, 0, width, height)

  const sun = { x: width * .525, y: height * .505 }
  const flattening = Math.min(.215, height / width * .76)
  const tilt = -Math.min(.083, height / width * .5)
  const cosTilt = Math.cos(tilt)
  const sinTilt = Math.sin(tilt)
  const scale = Math.min(1.12, height / 91, Math.max(.6, width / 840))

  const bodies = orbits.map((orbit, id) => {
    const axis = orbit.axis * width
    const minor = axis * Math.sqrt(1 - orbit.eccentricity ** 2)
    // Kepler's equation locates each body on the ellipse.
    const mean = orbit.phase + time * .24 * (.18 / orbit.axis) ** 1.5
    let anomaly = mean
    for (let i = 0; i < 4; i++) {
      anomaly -= (anomaly - orbit.eccentricity * Math.sin(anomaly) - mean) /
        (1 - orbit.eccentricity * Math.cos(anomaly))
    }

    const horizontal = axis * (Math.cos(anomaly) - orbit.eccentricity)
    const depth = minor * Math.sin(anomaly)
    const vertical = depth * flattening
    return {
      ...orbit, id, axis, minor, depth,
      x: sun.x + horizontal * cosTilt - vertical * sinTilt,
      y: sun.y + horizontal * sinTilt + vertical * cosTilt,
      radius: orbit.radius * scale,
      terminator: .85 * Math.sin(anomaly),
    }
  })

  ink.save()
  ink.translate(sun.x, sun.y)
  ink.rotate(tilt)
  ink.strokeStyle = palette.orbit
  ink.lineWidth = .8
  ink.beginPath()
  for (const { axis, minor, eccentricity } of bodies) {
    const center = -axis * eccentricity
    ink.moveTo(center + axis, 0)
    ink.ellipse(center, 0, axis, minor * flattening, 0, 0, turn)
  }
  ink.stroke()
  ink.restore()

  const { mission, outcomes } = scene
  const arrival = mission && elapsed >= flightTime ? mission : null
  const reassembly = (elapsed / flightTime - .22) / .66
  for (const body of bodies.slice().sort((a, b) => a.depth - b.depth)) {
    const { id, x, y, radius, moon, terminator } = body
    const landing = arrival?.destination === id ? arrival.kind : outcomes[id]
    const rebuilding = mission?.kind === 'ship' && mission.destination === id
    if (landing === 'impact' && (!rebuilding || reassembly < 1)) {
      if (rebuilding && reassembly > 0) paintFragments(ink, body, 1 - reassembly, palette)
      continue
    }

    const sunAngle = Math.atan2(sun.y - y, sun.x - x)
    if (moon) {
      const phase = 1.07 + time * .94
      const nearSide = Math.sin(phase) >= 0
      const moonX = x + Math.cos(phase) * radius * 1.75
      const moonY = y + Math.sin(phase) * radius * .48
      const paintMoon = () => paintPlanet(ink, moonX, moonY, radius * .25, sunAngle, .45, palette)
      if (!nearSide) paintMoon()
      paintPlanet(ink, x, y, radius, sunAngle, terminator, palette)
      if (nearSide) paintMoon()
    } else {
      paintPlanet(ink, x, y, radius, sunAngle, terminator, palette)
    }

    if (landing === 'ship') paintOutpost(ink, body, sun, palette)
  }

  if (!mission) return
  const destination = bodies[mission.destination]
  if (arrival) {
    paintArrival(ink, arrival.kind, destination, sun, Math.min(1, (elapsed - flightTime) / arrivalTime), palette)
  } else {
    paintFlight(ink, mission.kind, sun, destination, elapsed / flightTime, height, palette)
  }
}

export function OrbitalStudy({ step }: { step: number }) {
  const surface = useRef<HTMLCanvasElement>(null)
  const orbitTime = useRef(step)
  const [scene, setScene] = useState<Scene>({
    mission: null, outcomes: {}, recentDestinations: [], launches: 0, status: '',
  })
  const theme = useTheme()

  useLayoutEffect(() => {
    const canvas = surface.current
    if (!canvas) return

    const styles = getComputedStyle(canvas)
    const palette = {
      orbit: styles.getPropertyValue('--orbit-line'),
      shadow: styles.getPropertyValue('--orbit-shadow'),
      halfLight: styles.getPropertyValue('--orbit-half-light'),
      light: styles.getPropertyValue('--orbit-light'),
      rim: styles.getPropertyValue('--orbit-rim'),
      signal: styles.getPropertyValue('--play-dot'),
      paper: styles.getPropertyValue('--play-paper'),
    }
    const startingPhase = orbitTime.current
    const startTime = performance.now()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const { mission } = scene
    const totalTime = flightTime + arrivalTime
    let request = 0

    const missionElapsed = (now: number) => {
      if (!mission) return 0
      return reduce.matches ? totalTime : Math.max(0, now - mission.departedAt)
    }

    const render = (now: number) => {
      const progress = reduce.matches ? 1 : Math.min(1, Math.max(0, (now - startTime) / 720))
      const eased = progress * progress * (3 - 2 * progress)
      orbitTime.current = startingPhase + (step - startingPhase) * eased

      const elapsed = missionElapsed(now)
      paintSystem(canvas, orbitTime.current, palette, scene, elapsed)
      if (mission && elapsed >= totalTime) {
        setScene(current => current.mission === mission ? {
          ...current,
          mission: null,
          outcomes: { ...current.outcomes, [mission.destination]: mission.kind },
          status: mission.kind === 'impact' ? 'Planet shattered'
            : current.outcomes[mission.destination] === 'impact' ? 'Planet restored. Outpost established.' : 'Outpost established',
        } : current)
        return
      }
      if (mission || (startingPhase !== step && progress < 1)) request = requestAnimationFrame(render)
    }

    request = requestAnimationFrame(render)
    const resize = new ResizeObserver(() => paintSystem(canvas, orbitTime.current, palette, scene, missionElapsed(performance.now())))
    resize.observe(canvas)
    return () => {
      resize.disconnect()
      cancelAnimationFrame(request)
    }
  }, [step, scene, theme])

  const nextKind = scene.launches % 2 === 0 ? 'ship' : 'impact'
  const action = nextKind === 'ship' ? 'Launch a visiting ship' : 'Launch a bomb'

  function launch() {
    const departedAt = performance.now()
    setScene(current => {
      if (current.mission) return current
      const kind = current.launches % 2 === 0 ? 'ship' : 'impact'
      const offset = current.launches % launchOrder.length
      const destinations = [...launchOrder.slice(offset), ...launchOrder.slice(0, offset)]
        .filter(id => !current.recentDestinations.includes(id))
      const unvisited = destinations.find(id => current.outcomes[id] === undefined)
      const destination = kind === 'ship'
        ? destinations.find(id => current.outcomes[id] === 'impact') ?? unvisited ?? destinations[0]
        : unvisited ?? destinations.find(id => current.outcomes[id] !== 'impact')
      if (destination === undefined) return current
      return {
        ...current,
        mission: { kind, destination, departedAt },
        recentDestinations: [...current.recentDestinations.slice(-1), destination],
        launches: current.launches + 1,
        status: kind === 'ship' ? 'Ship outbound' : 'Bomb outbound',
      }
    })
  }

  return (
    <figure
      className="play-orrery"
      aria-label="Five planets orbit the red kniff.world square. Select the square to launch toward another planet."
      data-scroll-mark
    >
      <canvas ref={surface} aria-hidden="true" />
      <button
        className="orbit-sun"
        type="button"
        aria-label={scene.mission ? 'Launch in progress' : action}
        aria-disabled={!!scene.mission}
        onClick={launch}
      >
        <span className="orbit-label" aria-hidden="true">kniff<span />world</span>
        <span className="orbit-dot" aria-hidden="true" />
      </button>
      <p className="play-sr-only" role="status">{scene.status}</p>
    </figure>
  )
}
