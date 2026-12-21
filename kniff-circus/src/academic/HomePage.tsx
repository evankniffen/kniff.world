import { useState } from 'react'
import { useScrollLight } from '../useScrollLight'
import { academicSections, researchInterests } from './research'
import { CitationEntry } from './CitationEntry'
import { EmailContact } from './EmailContact'
import { EntryLinks } from './EntryLinks'
import { LightStudy } from './LightStudy'
import { SiteHeader } from './SiteHeader'
import { SiteLink } from './SiteLink'

export function HomePage() {
  useScrollLight()
  const [openCitation, setOpenCitation] = useState<string | null>(null)

  return (
    <>
      <SiteHeader page="home" />
      <main className="layout">
        <section className="identity" aria-labelledby="name">
          <h1 id="name">Evan Kniffen</h1>
          <p>Graduate teaching assistant and Avilés–Johnson Fellow at Texas A&amp;M University.</p>
          <div className="contact">
            <EmailContact />
            <SiteLink href="https://github.com/evankniffen">GitHub</SiteLink>
            <SiteLink href="https://www.linkedin.com/in/kniffen/">LinkedIn</SiteLink>
          </div>
          <LightStudy />
          <details className="research-interests">
            <summary>Research interests</summary>
            <p>I want to study the symmetries of randomness at the intersection of algebra, probability, and machine learning.</p>
            <p>{researchInterests}</p>
          </details>
        </section>

        <div className="content">
          {academicSections.map(({ id, title, entries }) => (
            <section key={id} aria-labelledby={id} data-scroll-mark>
              <h2 id={id}>{title}</h2>
              <ul className="entries">
                {entries.map((entry, index) => {
                  if (id === 'papers' || id === 'talks') {
                    return (
                      <CitationEntry
                        key={entry.href ?? entry.title}
                        entry={entry}
                        openCitation={openCitation}
                        setOpenCitation={setOpenCitation}
                      />
                    )
                  }

                  const detailId = entry.detail ? `${id}-detail-${index}` : undefined
                  const source = entry.source ?? entry.location

                  return (
                    <li key={entry.href ?? entry.title}>
                      <span className="entry-label">
                        {entry.href ? (
                          <SiteLink className="entry-title" href={entry.href} aria-describedby={detailId}>{entry.title}</SiteLink>
                        ) : entry.title}
                        {source && <span className="entry-location"> · {source}</span>}
                      </span>
                      {entry.relatedLinks && <EntryLinks relatedLinks={entry.relatedLinks} />}
                      {entry.detail && <span className="venue" id={detailId}>{entry.detail}</span>}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      </main>
    </>
  )
}
