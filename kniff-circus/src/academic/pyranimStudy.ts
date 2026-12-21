import { between, ease, plotOffset, square, type Point, type WordmarkStudy } from './wordmarkDrawing'

export function createPyranim(): WordmarkStudy {
  const rows = 5
  const chips = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: row + 1 }, (_, column) => ({ row, column })),
  ).flat()
  const key = (row: number, column: number) => `${row}:${column}`
  const occupied = new Set(chips.map(({ row, column }) => key(row, column)))
  const removed: typeof chips = []

  // Edge chips support at most one chip above them. Each successive move
  // lifts the edge of the remaining position, alternating sides.
  for (const column of [0, 4, 1, 3, 2]) {
    const falling = [{ row: rows - 1, column }]
    for (const chip of falling) {
      const { row, column } = chip
      if (!occupied.delete(key(row, column))) continue
      removed.push(chip)
      for (const above of [column - 1, column]) {
        const supported = occupied.has(key(row, above)) && occupied.has(key(row, above + 1))
        if (occupied.has(key(row - 1, above)) && !supported) falling.push({ row: row - 1, column: above })
      }
    }
  }

  return (frame, progress) => {
    const vertical = (frame.height - 9) / (rows - 1)
    const horizontal = Math.min(21, frame.width / 7)
    const size = Math.min(5.5, vertical * .7)
    const middle = frame.width / 2
    const halfWidth = (rows - 1) / 2 * horizontal + size / 2
    const center = middle + plotOffset(frame, middle - halfWidth)
    const at = ({ row, column }: typeof chips[number]): Point => ({
      x: center + (column - row / 2) * horizontal,
      y: 4 + row * vertical,
    })
    const time = Math.max(0, (progress - .09) / .91) * removed.length
    const index = Math.min(removed.length - 1, Math.floor(time))
    const phase = ease(time - index)

    removed.forEach((chip, order) => {
      const point = at(chip)
      const fall = ease(Math.max(0, Math.min(1, (time - order) / .9)))
      square(frame, point, size, .10)
      square(frame, { x: point.x, y: point.y + fall * 7 }, size * (1 - fall * .38), .74 * (1 - fall),
        order === index ? frame.colors.accent : frame.colors.ink)
    })

    const entryX = frame.align === 'start' ? Math.max(4, at(removed[0]).x - 7) : frame.width * .12
    const from = progress < .09 ? { x: entryX, y: frame.height / 2 } : at(removed[index])
    const to = at(removed[progress < .09 ? 0 : Math.min(index + 1, removed.length - 1)])
    return between(from, to, progress < .09 ? ease(progress / .09) : phase)
  }
}
