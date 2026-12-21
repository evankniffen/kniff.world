export const walkSteps = 48

export function sampleWalks() {
  return Array.from({ length: 6 }, () => {
    const path = [0]
    for (let step = 0; step < walkSteps; step++) {
      path.push(path[step] + (Math.random() < .5 ? -1 : 1))
    }
    return path
  })
}

export function walkLimit(paths: number[][]) {
  return Math.ceil(Math.max(12, ...paths.flat().map(Math.abs)) / 4) * 4
}

interface Plot {
  left: number
  right: number
  top: number
  bottom: number
  limit: number
}

export function paintWalks(
  ink: CanvasRenderingContext2D,
  paths: number[][],
  time: number,
  plot: Plot,
  opacity: number,
  colors: { ink: string; accent: string },
) {
  const step = Math.min(walkSteps - 1, Math.floor(time))
  const fraction = time - step
  const x = (index: number) => plot.left + (plot.right - plot.left) * index / walkSteps
  const y = (position: number) => (plot.top + plot.bottom) / 2 - (plot.bottom - plot.top) * position / (2 * plot.limit)
  const endX = x(time)
  let endY = y(0)

  ink.save()
  ink.lineJoin = 'round'
  ink.lineCap = 'round'
  // Paint the highlighted sample last so the other draws sit behind it.
  for (let index = paths.length - 1; index >= 0; index--) {
    const path = paths[index]
    endY = y(path[step] + (path[step + 1] - path[step]) * fraction)
    if (time === 0) continue
    ink.beginPath()
    ink.moveTo(x(0), y(0))
    for (let point = 1; point <= step; point++) ink.lineTo(x(point), y(path[point]))
    ink.lineTo(endX, endY)
    ink.strokeStyle = index === 0 ? colors.accent : colors.ink
    ink.globalAlpha = opacity * (index === 0 ? 1 : .25)
    ink.lineWidth = index === 0 ? 1.5 : 1
    ink.stroke()
  }
  ink.restore()
  return { x: endX, y: endY }
}
