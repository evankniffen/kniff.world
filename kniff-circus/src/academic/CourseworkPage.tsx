import { useState } from 'react'
import { useScrollLight } from '../useScrollLight'
import { courseSections } from './coursework'
import { courseSearchWords, indexCourse, matchesCourse } from './courseSearch'
import { CourseworkLight } from './CourseworkLight'
import { SiteHeader } from './SiteHeader'

const sections = courseSections.map(section => ({
  ...section,
  groups: section.groups.map(group => ({
    ...group,
    id: group.term ? `${section.id}-${group.term.toLowerCase().replaceAll(' ', '-')}` : section.id,
    courses: group.courses.map(course => ({ ...course, searchIndex: indexCourse(course, section.title, group.term) })),
  })),
}))

export function CourseworkPage() {
  useScrollLight()
  const [query, setQuery] = useState('')
  const searchTerms = courseSearchWords(query)
  const matchingSections = sections.map(section => ({
    ...section,
    groups: section.groups.map(group => ({
      ...group,
      courses: group.courses.filter(course => matchesCourse(course.searchIndex, searchTerms)),
    })).filter(group => group.courses.length > 0),
  })).filter(section => section.groups.length > 0)
  const resultCount = matchingSections.reduce(
    (total, section) => total + section.groups.reduce((count, group) => count + group.courses.length, 0),
    0,
  )
  const matchCounts = new Map(matchingSections.flatMap(section =>
    section.groups.map(group => [group.id, group.courses.length] as const)
  ))
  const terms = sections.flatMap(section => section.groups.map(group => ({
    id: group.id,
    label: group.term ?? section.title,
    total: group.courses.length,
    matches: matchCounts.get(group.id) ?? 0,
  })))

  return (
    <>
      <SiteHeader page="coursework" />
      <main className="layout">
        <section className="identity coursework-sidebar" aria-labelledby="page-title">
          <h1 id="page-title">Coursework</h1>
          <div className="course-search" role="search" aria-label="Coursework">
            <label htmlFor="course-search">Find a course</label>
            <input
              id="course-search"
              type="search"
              placeholder="Title, code, or topic"
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
            <p className="search-status" role="status">
              {searchTerms.length > 0 && `${resultCount} ${resultCount === 1 ? 'course' : 'courses'} found`}
            </p>
          </div>
          <CourseworkLight terms={terms} />
        </section>
        <div className="coursework">
          {matchingSections.map(section => (
            <section key={section.id} aria-labelledby={section.id}>
              <h2 id={section.id} data-scroll-mark>{section.title}</h2>
              {section.groups.map(group => (
                <div className="course-group" key={group.id}>
                  {group.term && <h3 id={group.id} data-scroll-mark>{group.term}</h3>}
                  <ul className="courses">
                    {group.courses.map(course => (
                      <li key={course.code}>
                        <span className="code">{course.code}</span>
                        <span className="course-title">
                          {course.title}
                          {course.honors && <> <span className="course-honors">Honors</span></>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </div>
      </main>
    </>
  )
}
