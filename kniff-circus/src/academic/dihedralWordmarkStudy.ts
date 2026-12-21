import { between, circle, clamp, ease, line, plotOffset, polygon, type Point, type WordmarkStudy } from './wordmarkDrawing'

const groups = [3, 4, 5]

export const dihedralGroups: WordmarkStudy = (frame, progress) => {
  const { width, height, colors } = frame
  const radius = Math.min(height * .37, width * .13)
  const spacing = Math.min(width * .28, height * 1.49)
  const stage = progress * groups.length
  const active = Math.min(groups.length - 1, Math.floor(stage))
  const going = stage - active

  const offset = plotOffset(frame, width / 2 - spacing - radius)
  const centers = groups.map((_, index) => ({ x: width / 2 + offset + (index - 1) * spacing, y: height * .53 }))
  const marks = groups.map((sides, index) => {
    const center = centers[index]
    const phase = clamp((stage - index) / (index === groups.length - 1 ? 1 : .78))
    const rotation = 2 * Math.PI / sides * ease(clamp(phase / .49))
    const mirror = Math.cos(Math.PI * ease(clamp((phase - .53) / .47)))
    const vertex = (id: number, turn: number, reflection: number) => {
      const angle = 2 * Math.PI * id / sides - Math.PI / 2 + turn
      return { x: center.x + radius * Math.cos(angle) * reflection, y: center.y + radius * Math.sin(angle) }
    }

    const outline = Array.from({ length: sides + 1 }, (_, id) => vertex(id, rotation, mirror))
    const guide = Array.from({ length: sides + 1 }, (_, id) => vertex(id, 0, 1))
    const current = index === active
    const accent = current ? colors.accent : colors.ink
    const mark = outline[0]

    line(frame, [{ x: center.x, y: center.y - radius * 1.2 }, { x: center.x, y: center.y + radius * 1.13 }], current && phase > .5 ? .55 : .19)
    if (current) line(frame, guide, .22)
    line(frame, outline, current ? .83 : .47, colors.ink, 1.15)
    polygon(frame, [center, mark, outline[1]], current ? .23 : .08, accent)
    line(frame, [center, mark, outline[1]], current ? .88 : .38, accent, 1.25)
    circle(frame, center, Math.min(1.6, height * .059), .56, true)
    if (!current) circle(frame, mark, Math.min(2, height * .078), .48, false)
    return mark
  })

  if (active === groups.length - 1 || going <= .78) return marks[active]
  // Hand the marked position to the next polygon between group actions.
  const travel = ease((going - .78) / .22)
  const courier = (t: number): Point => {
    const point = between(marks[active], marks[active + 1], t)
    return { x: point.x, y: point.y - radius * .33 * Math.sin(Math.PI * t) }
  }
  line(frame, Array.from({ length: 13 }, (_, index) => courier(travel * index / 12)), .43, colors.accent)
  return courier(travel)
}
