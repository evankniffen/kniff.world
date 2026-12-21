import { circle, ease, line, type WordmarkStudy } from './wordmarkDrawing'

// The adjacent swaps 121 and 212 both reverse the order of three strands.
const orders = [
  [0, 1, 2], [1, 0, 2], [1, 2, 0], [2, 1, 0],
  [2, 0, 1], [0, 2, 1], [0, 1, 2],
]

export function braidPose(progress: number) {
  const exchanges = orders.length - 1
  const time = progress * exchanges
  const exchange = Math.min(exchanges - 1, Math.floor(time))
  const phase = ease(time - exchange)
  const crossing = Math.sin(Math.PI * phase)
  return [0, 1, 2].map(index => {
    const lane = orders[exchange].indexOf(index)
    const move = orders[exchange + 1].indexOf(index) - lane
    return {
      x: .12 + (lane + move * phase) * .38,
      rise: move * crossing,
      move,
      crossing,
      tangent: move * Math.cos(Math.PI * phase),
    }
  })
}

export const braid: WordmarkStudy = (frame, progress) => {
  const project = ({ x, rise }: ReturnType<typeof braidPose>[number]) => ({
    x: x * frame.width,
    y: frame.height * (.5 + .36 * rise),
  })
  const samples = Array.from({ length: 91 }, (_, index) => braidPose(index / 90).map(project))
  const heads = braidPose(progress).map(project)
  samples[0].forEach((_, strand) => {
    const path = samples.map(points => points[strand])
    line(frame, path, .43)
    if (strand === 0) line(frame, [...path.slice(0, Math.floor(progress * 90) + 1), heads[0]], .85, frame.colors.accent, 1.5)
    else circle(frame, heads[strand], Math.min(3.4, frame.height * .1), .7, true)
  })
  return heads[0]
}
