import { line, mix, plotOffset, sampledPoint, type Point, type WordmarkStudy } from './wordmarkDrawing'

const resolution = 64
const period = 2 * Math.PI
const spacing = period / resolution
const dt = .06
const steps = 84
const viscosity = .0018

const reverseBits = Array.from({ length: resolution }, (_, index) => {
  let reversed = 0
  for (let bit = 1; bit < resolution; bit *= 2) {
    reversed = 2 * reversed + Number((index & bit) !== 0)
  }
  return reversed
})
const cosines = Array.from({ length: resolution / 2 }, (_, index) => Math.cos(period * index / resolution))
const sines = Array.from({ length: resolution / 2 }, (_, index) => Math.sin(period * index / resolution))

function transform(real: Float64Array, imaginary: Float64Array, inverse: boolean) {
  function sweep(offset: number, stride: number) {
    for (let index = 0; index < resolution; index++) {
      if (index >= reverseBits[index]) continue
      const left = offset + stride * index
      const right = offset + stride * reverseBits[index]
      const re = real[left]
      const im = imaginary[left]
      real[left] = real[right]
      imaginary[left] = imaginary[right]
      real[right] = re
      imaginary[right] = im
    }

    for (let length = 2; length <= resolution; length *= 2) {
      const half = length / 2
      for (let start = 0; start < resolution; start += length) {
        for (let index = 0; index < half; index++) {
          const frequency = index * resolution / length
          const c = cosines[frequency]
          const s = inverse ? sines[frequency] : -sines[frequency]
          const left = offset + stride * (start + index)
          const right = left + stride * half
          const re = c * real[right] - s * imaginary[right]
          const im = s * real[right] + c * imaginary[right]
          real[right] = real[left] - re
          imaginary[right] = imaginary[left] - im
          real[left] += re
          imaginary[left] += im
        }
      }
    }
  }

  for (let index = 0; index < resolution; index++) sweep(index * resolution, 1)
  for (let index = 0; index < resolution; index++) sweep(index, resolution)
}

function sample(grid: Float64Array, x: number, y: number) {
  const column = Math.floor(x)
  const row = Math.floor(y)
  const left = wrap(column)
  const right = wrap(column + 1)
  const lower = wrap(row) * resolution
  const upper = wrap(row + 1) * resolution
  return mix(mix(grid[lower + left], grid[lower + right], x - column),
    mix(grid[upper + left], grid[upper + right], x - column), y - row)
}

const wrap = (index: number) => index & (resolution - 1)
const bandOffsets = [-.72, -.39, -.18, -.065, .065, .18, .39, .72]
const bandInk = [.20, .32, .51, .71, .64, .44, .31, .21]
const samples = 570
const view = { left: .30, right: period - .30, halfHeight: 1.45 }

function simulateShearLayer() {
  const fields = resolution ** 2
  const vorticity = new Float64Array(fields)
  const stream = new Float64Array(fields)
  const imaginary = new Float64Array(fields)
  const advected = new Float64Array(fields)
  const horizontal = new Float64Array(fields)
  const vertical = new Float64Array(fields)
  const frequencies = Array.from({ length: resolution }, (_, index) => 4 * Math.sin(Math.PI * index / resolution) ** 2)
  const poisson = Float64Array.from({ length: fields }, (_, index) => index === 0 ? 0
    : spacing ** 2 / (fields * (frequencies[index % resolution] + frequencies[Math.floor(index / resolution)])))
  const shearThickness = .16
  // One wave per period seeds a single roll-up in the visible layer.
  const perturbation = (x: number, y: number) => .32 * Math.cos(x) * Math.exp((Math.cos(y) - 1) / .60)

  for (let index = 0; index < fields; index++) {
    const x = (index % resolution) * spacing
    const y = Math.floor(index / resolution) * spacing - Math.PI
    const shear = Math.tanh(Math.sin(y) / shearThickness)
    // ω = −∂u/∂y − Δψ_perturbation. The second periodic shear layer stays out of view.
    const laplacian = (perturbation(x + spacing, y) + perturbation(x - spacing, y)
      + perturbation(x, y + spacing) + perturbation(x, y - spacing) - 4 * perturbation(x, y)) / spacing ** 2
    vorticity[index] = -(1 - shear ** 2) * Math.cos(y) / shearThickness - laplacian
  }

  const tracerIndex = bandOffsets.length * samples * 2
  const particles = new Float32Array(tracerIndex + 2)
  bandOffsets.forEach((offset, band) => {
    for (let index = 0; index < samples; index++) {
      const point = 2 * (band * samples + index)
      particles[point] = mix(view.left - period, view.right + period, index / (samples - 1))
      particles[point + 1] = Math.PI + offset
    }
  })
  particles[tracerIndex] = Math.PI + .25
  particles[tracerIndex + 1] = Math.PI + .28
  const dye = [particles.slice()]
  const tracer: Point[] = [{ x: particles[tracerIndex], y: particles[tracerIndex + 1] }]
  const gridStep = dt / spacing
  const diffusion = viscosity * dt / spacing ** 2

  for (let step = 0; step < steps; step++) {
    // Solve −Δψ = ω on a periodic grid. The inverse transform is normalized in poisson.
    stream.set(vorticity)
    imaginary.fill(0)
    transform(stream, imaginary, false)
    for (let index = 0; index < fields; index++) {
      stream[index] *= poisson[index]
      imaginary[index] *= poisson[index]
    }
    transform(stream, imaginary, true)

    for (let row = 0; row < resolution; row++) {
      for (let column = 0; column < resolution; column++) {
        const index = row * resolution + column
        horizontal[index] = (stream[wrap(row + 1) * resolution + column] - stream[wrap(row - 1) * resolution + column]) / (2 * spacing)
        vertical[index] = (stream[row * resolution + wrap(column - 1)] - stream[row * resolution + wrap(column + 1)]) / (2 * spacing)
      }
    }

    for (let index = 0; index < particles.length; index += 2) {
      const x = particles[index] / spacing
      const y = particles[index + 1] / spacing
      const midX = x + .5 * gridStep * sample(horizontal, x, y)
      const midY = y + .5 * gridStep * sample(vertical, x, y)
      particles[index] += dt * sample(horizontal, midX, midY)
      particles[index + 1] += dt * sample(vertical, midX, midY)
    }
    dye.push(particles.slice())
    tracer.push({ x: particles[tracerIndex], y: particles[tracerIndex + 1] })

    // Backtrace vorticity along the same velocity field, then diffuse it on the grid.
    for (let row = 0; row < resolution; row++) {
      for (let column = 0; column < resolution; column++) {
        const index = row * resolution + column
        const midX = column - .5 * gridStep * horizontal[index]
        const midY = row - .5 * gridStep * vertical[index]
        advected[index] = sample(vorticity, column - gridStep * sample(horizontal, midX, midY),
          row - gridStep * sample(vertical, midX, midY))
      }
    }
    for (let row = 0; row < resolution; row++) {
      const below = wrap(row - 1) * resolution
      const above = wrap(row + 1) * resolution
      const start = row * resolution
      for (let column = 0; column < resolution; column++) {
        const index = start + column
        const neighbors = advected[start + wrap(column - 1)] + advected[start + wrap(column + 1)]
          + advected[below + column] + advected[above + column]
        vorticity[index] = advected[index] + diffusion * (neighbors - 4 * advected[index])
      }
    }
  }
  return { dye, tracer }
}

let shearLayer: ReturnType<typeof simulateShearLayer> | undefined

export function createShearEddies(): WordmarkStudy {
  const { dye, tracer } = shearLayer ??= simulateShearLayer()
  return (frame, progress) => {
    const { ink, width, height, colors } = frame
    const domainWidth = view.right - view.left
    const scaleY = height * .81 / (2 * view.halfHeight)
    const scaleX = Math.min(width * .88 / domainWidth, scaleY * (frame.align === 'start' ? 1.35 : 1.95))
    const centeredLeft = (width - domainWidth * scaleX) / 2
    const left = centeredLeft + plotOffset(frame, centeredLeft)
    const xAt = (x: number) => left + (x - view.left) * scaleX
    const yAt = (y: number) => height / 2 - (y - Math.PI) * scaleY
    const time = progress * steps
    const index = Math.min(steps - 1, Math.floor(time))
    const weight = time - index
    const before = dye[index]
    const after = dye[index + 1]

    ink.save()
    ink.beginPath()
    ink.rect(left, 0, domainWidth * scaleX, height)
    ink.clip()
    bandOffsets.forEach((_, band) => {
      const first = band * samples * 2
      const last = first + 2 * samples
      ink.beginPath()
      ink.moveTo(xAt(mix(before[first], after[first], weight)), yAt(mix(before[first + 1], after[first + 1], weight)))
      for (let point = first + 2; point < last; point += 2) {
        ink.lineTo(xAt(mix(before[point], after[point], weight)), yAt(mix(before[point + 1], after[point + 1], weight)))
      }
      ink.globalAlpha = bandInk[band] * frame.spread
      ink.strokeStyle = colors.ink
      ink.lineWidth = Math.min(1.1, .57 + height * .004)
      ink.stroke()
    })
    ink.restore()

    const wake = Array.from({ length: 19 }, (_, step) => {
      const { x, y } = sampledPoint(tracer, progress - (18 - step) * .0052)
      return { x: xAt(x), y: yAt(y) }
    })
    line(frame, wake.slice(0, 11), .46, colors.accent, 1.15)
    line(frame, wake.slice(10), .92, colors.accent, 1.35)
    return wake[18]
  }
}
