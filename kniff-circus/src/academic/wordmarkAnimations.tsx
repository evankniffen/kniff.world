import type { ReactNode } from 'react'
import { braid } from './braidStudy'
import { createCornuSpiral, createZetaPath, eulerIdentity } from './complexWordmarkStudies'
import { dihedralGroups } from './dihedralWordmarkStudy'
import { heisenbergGroup } from './finiteGroupStudy'
import { createLorenzAttractor } from './flowWordmarkStudies'
import { apollonianGasket, hilbertCurve, pascalGasket } from './fractalWordmarkStudies'
import { createGravityBasins } from './gravityBasins'
import { createGameOfLife } from './lifeWordmarkStudy'
import { createThreeBody, keplerLaws } from './orbitalWordmarkStudies'
import { paintWalks, sampleWalks, walkLimit, walkSteps } from './randomWalk'
import { createPyranim } from './pyranimStudy'
import { createShearEddies } from './shearEddies'
import { mobiusStrip, oloidRotation, rhombicDodecahedron } from './surfaceWordmarkStudies'
import { tutteEmbedding } from './tutteEmbeddingStudy'
import { wilsonTree } from './wilsonTreeStudy'
import { createMonteCarlo, mirrorBilliards, neuralNetwork } from './wordmarkExperiments'
import { dyckPath, euclideanCuts, pipeDream } from './wordmarkStructures'
import type { WordmarkStudy } from './wordmarkDrawing'

function createRandomWalk(): WordmarkStudy {
  const walks = sampleWalks()
  const limit = walkLimit(walks)
  return ({ ink, width, height, spread, colors }, position) => paintWalks(ink, walks, position * walkSteps, {
    left: width * .08, right: width * .92, top: 3, bottom: height - 3, limit,
  }, spread, colors)
}

export const wordmarkAnimations = {
  braid: {
    label: 'Braid', create: () => braid,
    description: 'Two sequences of adjacent crossings produce the same reversal of three strands.',
    reference: { label: 'Braid groups', href: 'https://mathworld.wolfram.com/BraidGroup.html' },
  },
  randomWalk: {
    label: 'Random walk', create: createRandomWalk,
    description: 'Independent steps build paths that drift apart from a common starting point.',
    reference: { label: 'Random walks', href: 'https://mathworld.wolfram.com/RandomWalk.html' },
  },
  pyranim: {
    label: 'Pyranim', create: createPyranim,
    description: 'Removing a chip can leave other chips unsupported, causing them to fall in turn.',
    reference: { label: 'Enumerating Pyranim Isomorphisms', href: 'https://arxiv.org/abs/2611.16153' },
  },
  neuralNetwork: {
    label: 'Neural network · ReLU folds', create: () => neuralNetwork,
    description: 'Composing ReLU layers folds the input, doubling the number of linear pieces in this example.',
    reference: { label: 'Linear regions of deep networks', href: 'https://arxiv.org/abs/1402.1869' },
  },
  monteCarlo: {
    label: 'Monte Carlo · Buffon’s needle', create: createMonteCarlo,
    description: 'Randomly dropped needles estimate the probability of crossing a ruled line.',
    reference: { label: 'Buffon’s needle problem', href: 'https://mathworld.wolfram.com/BuffonsNeedleProblem.html' },
  },
  dyckPath: {
    label: 'Dyck path', create: () => dyckPath,
    description: 'The path takes equally many up and down steps, staying at or above its starting height.',
    reference: { label: 'Dyck language and paths', href: 'https://en.wikipedia.org/wiki/Dyck_language' },
  },
  euclideanCuts: {
    label: 'Euclidean cuts', create: () => euclideanCuts,
    description: 'Cutting the largest square from each remainder finds the greatest common divisor of the sides.',
    reference: { label: 'Euclidean algorithm', href: 'https://en.wikipedia.org/wiki/Euclidean_algorithm' },
  },
  pipeDream: {
    label: 'Pipe dream', create: () => pipeDream,
    description: 'Crossings and elbows route the pipes through a grid. Their exit order records a permutation.',
    reference: { label: 'Pipe dreams in the Symmetric Functions Catalog', href: 'https://www.symmetricfunctions.com/schubert.htm#schubertPipeDream' },
  },
  mirrorBilliards: {
    label: 'Mirror billiards', create: () => mirrorBilliards,
    description: 'Reflecting the table at each wall turns the bouncing path into one straight line.',
    reference: { label: 'Dynamical billiards', href: 'https://en.wikipedia.org/wiki/Dynamical_billiards' },
  },
  keplerLaws: {
    label: 'Kepler’s laws', create: () => keplerLaws,
    description: 'Elliptical orbits share a focus. Equal-time sectors have equal area, and the larger orbit takes longer.',
    reference: { label: 'Kepler’s laws interactive simulation', href: 'https://phet.colorado.edu/en/simulations/keplers-laws' },
  },
  threeBody: {
    label: 'Three-body problem', create: createThreeBody,
    description: 'Three equal masses pull on one another while sharing a periodic figure-eight orbit.',
    reference: { label: 'The figure-eight solution', href: 'https://arxiv.org/abs/math/0011268' },
  },
  gravityBasins: {
    label: 'Gravity basins', create: createGravityBasins,
    description: 'Particles start with the same velocity. Each shade marks which of three fixed masses captures them under gravity and drag.',
    reference: { label: 'Gravity Basins by 2swap', href: 'https://www.youtube.com/watch?v=LavXSS5Xtbg' },
  },
  shearEddies: {
    label: 'Navier–Stokes · Shear-layer eddy', create: createShearEddies,
    description: 'A ripple between two opposing currents rolls into a single eddy, winding up the dye lines and carrying the red tracer around its core.',
    reference: { label: 'Kelvin–Helmholtz instability', href: 'https://en.wikipedia.org/wiki/Kelvin%E2%80%93Helmholtz_instability' },
  },
  zetaPath: {
    label: 'Riemann zeta · Critical line', create: createZetaPath,
    description: 'The dot traces ζ(½ + it) from t = 0 to t = 34 at a steady screen speed. Each pass through the marked origin is a zero.',
    reference: { label: 'Zeros of the zeta function', href: 'https://dlmf.nist.gov/25.10' },
  },
  dihedralGroups: {
    label: 'Dihedral groups', create: () => dihedralGroups,
    description: 'The dot marks one vertex of a triangle, square, and pentagon. A one-step rotation and a mirror flip generate the symmetries of each polygon.',
    reference: { label: 'Dihedral groups', href: 'https://mathworld.wolfram.com/DihedralGroup.html' },
  },
  eulerIdentity: {
    label: 'Euler’s identity', create: () => eulerIdentity,
    description: <>The dot follows <i>e</i><sup>iθ</sup> halfway around the unit circle to −1. Adding 1 moves it to the origin, giving <i>e</i><sup>iπ</sup> + 1 = 0.</>,
    reference: { label: 'Euler’s identity', href: 'https://en.wikipedia.org/wiki/Euler%27s_identity' },
  },
  cornuSpiral: {
    label: 'Cornu spiral', create: createCornuSpiral,
    description: 'The dot traces the two Fresnel integrals. The spiral tightens because its curvature changes linearly with signed arc length.',
    reference: { label: 'Fresnel integrals', href: 'https://dlmf.nist.gov/7.2#iii' },
  },
  lorenzAttractor: {
    label: 'Lorenz attractor', create: createLorenzAttractor,
    description: 'The dot follows a trajectory of the Lorenz equations. In this view it winds around two unstable equilibria and switches between the two lobes.',
    reference: { label: 'Lorenz attractor', href: 'https://mathworld.wolfram.com/LorenzAttractor.html' },
  },
  mobiusStrip: {
    label: 'Möbius strip', create: () => mobiusStrip,
    description: 'The dot follows a path off the centerline of the ribbon. One lap lands it across the strip from its start, and a second lap brings it home.',
    reference: { label: 'Möbius strip', href: 'https://mathworld.wolfram.com/MoebiusStrip.html' },
  },
  oloidRotation: {
    label: 'Oloid rotation', create: () => oloidRotation,
    description: 'Two equal circles sit in perpendicular planes, with each center on the other circle. Straight segments between points of common tangency sweep out their convex hull.',
    reference: { label: 'Oloid', href: 'https://en.wikipedia.org/wiki/Oloid' },
  },
  heisenbergGroup: {
    label: 'Heisenberg 3-group', create: () => heisenbergGroup,
    description: <>Follow <i>XY</i> in red and <i>YX</i> in gray. They land at the same lattice position on different layers. The red dot completes the commutator three times, advancing <i>z</i> by one each time until it returns to its start.</>,
    reference: { label: 'Heisenberg group', href: 'https://en.wikipedia.org/wiki/Heisenberg_group' },
  },
  hilbertCurve: {
    label: 'Hilbert curve', create: () => hilbertCurve,
    description: 'Four rotated or reflected copies make each refinement. The dot visits all 256 cells in the fourth approximation, moving only between neighbors.',
    reference: { label: 'Hilbert curve', href: 'https://mathworld.wolfram.com/HilbertCurve.html' },
  },
  apollonianGasket: {
    label: 'Apollonian gasket', create: () => apollonianGasket,
    description: 'Each gap between three tangent circles admits another circle tangent to all three. Descartes’ theorem gives the radius for each insertion.',
    reference: { label: 'Apollonian gasket', href: 'https://mathworld.wolfram.com/ApollonianGasket.html' },
  },
  pascalGasket: {
    label: 'Pascal’s triangle mod 2', create: () => pascalGasket,
    description: 'Every doubling adds two shifted copies of the odd entries from the previous stage. The dot rides the lower copy as the Sierpiński triangle grows from one entry to 243.',
    reference: { label: 'Sierpiński triangle', href: 'https://en.wikipedia.org/wiki/Sierpi%C5%84ski_triangle' },
  },
  gameOfLife: {
    label: 'Game of Life · Gosper glider gun', create: createGameOfLife,
    description: 'Births and deaths follow Conway’s neighbor counts. The gun repeats its cycle every 30 generations, releasing gliders, and the dot follows the first one away.',
    reference: { label: 'Gosper glider gun', href: 'https://conwaylife.com/wiki/Gosper_glider_gun' },
  },
  wilsonTree: {
    label: 'Wilson’s loop-erased tree', create: () => wilsonTree,
    description: 'The red dot takes a random walk. Returning to a vertex erases the intervening loop. Reaching the tree adds the remaining path as a branch, until every vertex belongs to the tree.',
    reference: { label: 'Wilson’s algorithm', href: 'https://en.wikipedia.org/wiki/Uniform_spanning_tree' },
  },
  tutteEmbedding: {
    label: 'Tutte’s spring embedding', create: () => tutteEmbedding,
    description: 'The outer pentagon stays fixed as each of the other vertices moves toward the average of its neighbors. The red dot marks one vertex as the dodecahedral graph settles into a drawing with no crossings.',
    reference: { label: 'Tutte embedding', href: 'https://en.wikipedia.org/wiki/Tutte_embedding' },
  },
  rhombicDodecahedron: {
    label: 'Rhombic dodecahedron', create: () => rhombicDodecahedron,
    description: 'As pyramids grow from the cube, the red dot crosses the seam between two triangles. At full height they meet in one plane, and the dot traces the rim of the resulting rhombus.',
    reference: { label: 'Rhombic dodecahedron', href: 'https://mathworld.wolfram.com/RhombicDodecahedron.html' },
  },
} satisfies Record<string, {
  label: string
  create: () => WordmarkStudy
  description: ReactNode
  reference: { label: string; href: string }
}>

export type WordmarkAnimation = keyof typeof wordmarkAnimations

export const wordmarkAnimationNames = Object.keys(wordmarkAnimations) as WordmarkAnimation[]

const lastAnimationKey = 'kniff-last-wordmark-animation'
let lastAnimation: WordmarkAnimation | null = null

export function rememberWordmarkAnimation(animation: WordmarkAnimation): WordmarkAnimation {
  lastAnimation = animation
  try {
    sessionStorage.setItem(lastAnimationKey, animation)
  } catch { /* Keep the choice in memory if this document cannot access storage. */ }
  return animation
}

export function selectWordmarkAnimation(value: string | null): WordmarkAnimation {
  if (value === 'dyckArches') return rememberWordmarkAnimation('dyckPath')
  if (value === 'taylorGreen') return rememberWordmarkAnimation('shearEddies')
  if (value && Object.hasOwn(wordmarkAnimations, value)) return rememberWordmarkAnimation(value as WordmarkAnimation)

  let previous: string | null = lastAnimation
  try {
    previous = sessionStorage.getItem(lastAnimationKey) ?? previous
  } catch { /* The in-memory choice still applies to this document. */ }
  const choices = wordmarkAnimationNames.filter(name => name !== previous)
  return rememberWordmarkAnimation(choices[Math.floor(Math.random() * choices.length)])
}
