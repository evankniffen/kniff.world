import { useEffect, useId, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { AcademicEntry } from './research'
import { EntryLinks } from './EntryLinks'
import { SiteLink } from './SiteLink'

function TypedCitation({ text }: { text: string }) {
  const [length, setLength] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let nextLength = 0
    const timer = window.setInterval(() => {
      nextLength = Math.min(nextLength + 2, text.length)
      setLength(nextLength)
      if (nextLength === text.length) window.clearInterval(timer)
    }, 22)

    return () => window.clearInterval(timer)
  }, [text])

  return (
    <span className="typed-citation">
      <span className="citation-full">{text}</span>
      <span className="citation-typed" aria-hidden="true">{text.slice(0, length)}</span>
    </span>
  )
}

interface CitationEntryProps {
  entry: AcademicEntry
  openCitation: string | null
  setOpenCitation: Dispatch<SetStateAction<string | null>>
}

export function CitationEntry({ entry, openCitation, setOpenCitation }: CitationEntryProps) {
  const id = useId()
  const isOpen = openCitation === id
  const shortDate = entry.detail?.replace(/^([A-Za-z]{3})[a-z]*(?: \d{1,2},)? (\d{4})$/, '$1 $2')
  const citation = [entry.detail, entry.authors?.join(', '), entry.source ?? entry.location, entry.session]
    .filter(Boolean)
    .join(' · ')

  function closeCitation() {
    setOpenCitation(current => current === id ? null : current)
  }

  return (
    <li
      className="citation-entry"
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) closeCitation()
      }}
      onBlur={event => {
        if (!event.currentTarget.matches(':hover')) closeCitation()
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') closeCitation()
      }}
    >
      <SiteLink
        href={entry.href}
        className="entry-title citation-title"
        aria-describedby={isOpen ? id : undefined}
        onPointerEnter={event => {
          if (event.pointerType === 'mouse') setOpenCitation(id)
        }}
        onFocus={() => setOpenCitation(id)}
      >
        {entry.title}
      </SiteLink>
      {entry.relatedLinks && <EntryLinks relatedLinks={entry.relatedLinks} />}
      {shortDate && <span className="venue">{shortDate}</span>}
      <div id={id} className="citation-details" hidden={!isOpen}>
        {isOpen && <TypedCitation text={citation} />}
      </div>
    </li>
  )
}
