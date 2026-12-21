import { circle, line, trace, type Point, type WordmarkStudy } from './wordmarkDrawing'

const wells = [{ x: -.72, y: .38 }, { x: .72, y: .38 }, { x: 0, y: -.73 }]
const columns = 116
const rows = 68
const domain = { left: -1.46, top: -1.07, width: 2.92, height: 2.14 }
const dt = .031
const drag = Math.exp(-dt * .2)

function capture(start: Point, trajectory?: Point[]) {
  let { x, y } = start
  let vx = .6
  let vy = .16
  for (let step = 0; step < 560; step++) {
    if (trajectory && step % 3 === 0) trajectory.push({ x, y })
    let ax = 0
    let ay = 0
    for (let well = 0; well < wells.length; well++) {
      const dx = wells[well].x - x
      const dy = wells[well].y - y
      const radiusSquared = dx * dx + dy * dy
      if (radiusSquared < .056 ** 2) {
        trajectory?.push({ x, y })
        return well
      }
      const strength = .63 * (radiusSquared + .048) ** -1.5
      ax += dx * strength
      ay += dy * strength
    }
    vx = (vx + ax * dt) * drag
    vy = (vy + ay * dt) * drag
    x += vx * dt
    y += vy * dt
  }
  return -1
}

let captures: Int8Array | undefined

function sampleBasins() {
  const result = new Int8Array(columns * rows)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      result[row * columns + column] = capture({
        x: domain.left + (column + .5) * domain.width / columns,
        y: domain.top + (row + .5) * domain.height / rows,
      })
    }
  }
  return result
}

export function createGravityBasins(): WordmarkStudy {
  const tracks = [{ x: -1.29, y: -.52 }, { x: .24, y: 1.01 }, { x: -1.18, y: .05 }].map(start => {
    const points: Point[] = []
    capture(start, points)
    return points
  })
  const map = document.createElement('canvas')
  map.width = columns
  map.height = rows
  const ink = map.getContext('2d')
  let lastInk = ''
  let lastAccent = ''

  return (frame, progress) => {
    const { width, height, colors } = frame
    if (ink && (colors.ink !== lastInk || colors.accent !== lastAccent)) {
      const basin = captures ??= sampleBasins()
      ink.clearRect(0, 0, columns, rows)
      basin.forEach((well, index) => {
        if (well < 0) return
        ink.fillStyle = well === 2 ? colors.accent : colors.ink
        ink.globalAlpha = [.13, .28, .31][well]
        ink.fillRect(index % columns, Math.floor(index / columns), 1, 1)
      })
      lastInk = colors.ink
      lastAccent = colors.accent
    }

    const left = width * .12
    const top = height * .065
    const plotWidth = width * .76
    const plotHeight = height - 2 * top
    const project = ({ x, y }: Point): Point => ({
      x: left + plotWidth * (x - domain.left) / domain.width,
      y: top + plotHeight * (y - domain.top) / domain.height,
    })
    frame.ink.save()
    frame.ink.imageSmoothingEnabled = false
    frame.ink.globalAlpha = frame.spread
    frame.ink.drawImage(map, left, top, plotWidth, plotHeight)
    frame.ink.restore()

    const run = progress * tracks.length
    const index = Math.min(tracks.length - 1, Math.floor(run))
    const { head, traveled } = trace(tracks[index].map(project), run - index)
    line(frame, traveled, .9, colors.accent, 1.45)
    wells.forEach(well => circle(frame, project(well), Math.min(3.3, height * .095), .83, true))
    return head
  }
}
