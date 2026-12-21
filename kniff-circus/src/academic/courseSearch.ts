import type { Course } from './coursework'

const subjects: Record<string, string> = {
  ARTS: 'art visual arts humanities',
  CHEM: 'chemistry chemical science',
  COMM: 'communication speech',
  CSCE: 'computer science computing CS',
  ECEN: 'electrical and computer engineering ECE',
  ECON: 'economics social science',
  ENGL: 'English language arts humanities',
  ENGR: 'engineering',
  FYEX: 'first year experience',
  GEOG: 'geography social science',
  GEOL: 'geology geoscience earth science',
  HIST: 'history humanities',
  ISEN: 'industrial and systems engineering',
  MATH: 'mathematics',
  PHYS: 'physics physical science',
  POLS: 'political science politics government civics',
  SOCI: 'sociology social science',
  STAT: 'statistics data science',
}

const synonymGroups = [
  ['algorithm', 'algorithms', 'algorithmic'],
  ['analysis', 'analyses'],
  ['calculus', 'calc'],
  ['coding', 'code', 'coder'],
  ['combinatorics', 'combinatorial', 'enumeration', 'counting'],
  ['electromagnetism', 'electromagnetic', 'em'],
  ['geology', 'geoscience', 'geosciences', 'geological'],
  ['government', 'gov', 'civics'],
  ['graduate', 'grad'],
  ['honor', 'honors', 'honour', 'honours'],
  ['lab', 'labs', 'laboratory', 'laboratories'],
  ['math', 'maths', 'mathematical', 'mathematics'],
  ['matrix', 'matrices'],
  ['model', 'models', 'modeling', 'modelling'],
  ['optimization', 'optimisation', 'optimize', 'optimise'],
  ['probability', 'probabilities', 'probabilistic', 'chance'],
  ['random', 'randomness', 'stochastic'],
  ['speech', 'speaking', 'oratory', 'talk'],
  ['statistics', 'statistical', 'statistic', 'stats'],
  ['undergraduate', 'undergrad'],
]
const synonyms = new Map(synonymGroups.flatMap(group => group.map(word => [word, group] as const)))
const filler = new Set([
  'a', 'about', 'an', 'and', 'at', 'class', 'classes', 'course', 'courses',
  'for', 'in', 'of', 'on', 'the', 'to', 'with',
])

export function courseSearchWords(text: string) {
  const normalized = text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/\bpre[\s-]+college\b/g, 'precollege')
    .replace(/\bc(?:\+\+|\s+plus\s+plus)/g, 'cpp')
  return (normalized.match(/[a-z]+|\d+/g) ?? []).filter(word => !filler.has(word))
}

function singular(word: string) {
  if (word.length < 5) return word
  if (/(?:ss|sh|ch|x|z)es$/.test(word)) return word.slice(0, -2)
  return word.replace(/ies$/, 'y').replace(/([^siu])s$/, '$1')
}

export function indexCourse(course: Course, section: string, term?: string) {
  const [prefix, number] = course.code.split(/\s+/)
  const level = /^[67]\d{2}$/.test(number) ? 'graduate' : ''
  const text = [course.code, course.title, subjects[prefix], course.topics, course.honors ? 'honors' : '', level, section, term].join(' ')
  const index = new Set<string>()
  for (const word of courseSearchWords(text)) {
    for (const variant of synonyms.get(word) ?? [word]) {
      index.add(variant)
      index.add(singular(variant))
    }
  }
  return [...index]
}

export function matchesCourse(index: string[], query: string[]) {
  return query.every(word => {
    const base = singular(word)
    const allowPrefix = word.length > 1 && !/^(?:ii|iii|iv)$/.test(word)
    return index.some(term => term === base || term === word || (allowPrefix && term.startsWith(word)))
  })
}
