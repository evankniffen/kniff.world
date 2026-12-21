import { useLayoutEffect, useRef, useState } from 'react'

// Keep the address out of the page and out of literal strings in the bundle.
const mailbox = [124, 127, 122, 119, 119, 81, 133, 114, 126, 134, 63, 118, 117, 134]

export function EmailContact() {
  const link = useRef<HTMLAnchorElement>(null)
  const [address, setAddress] = useState('')

  useLayoutEffect(() => {
    if (address) link.current?.focus({ preventScroll: true })
  }, [address])

  if (address) {
    const split = address.indexOf('@')
    return (
      <a ref={link} className="email-address" href={`mailto:${address}`} aria-label={`Email Evan Kniffen at ${address}`}>
        <span>{address.slice(0, split)}</span><span className="email-at"><span>@</span></span><span>{address.slice(split + 1)}</span>
      </a>
    )
  }

  return (
    <button className="email-stamp" type="button" aria-label="Email. Reveal email address"
      onClick={() => setAddress(String.fromCharCode(...mailbox.map(code => code - 17)))}>
      <span className="email-stamp-mark" aria-hidden="true" />
      Email
    </button>
  )
}
