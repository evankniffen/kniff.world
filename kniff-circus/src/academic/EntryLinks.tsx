import type { AcademicEntry } from './research'
import { SiteLink } from './SiteLink'

export function EntryLinks({ relatedLinks }: { relatedLinks: NonNullable<AcademicEntry['relatedLinks']> }) {
  return (
    <div className="citation-links">
      <span className="citation-link-label" aria-hidden="true">{relatedLinks.label}</span>
      {relatedLinks.links.map(link => (
        <SiteLink key={link.href} href={link.href} aria-label={`${relatedLinks.label} ${link.title}`}>{link.title}</SiteLink>
      ))}
    </div>
  )
}
