import type { ComponentPropsWithoutRef } from 'react'

function isExternalPage(href: string | undefined): boolean {
  if (!href) return false

  try {
    const url = new URL(href, document.baseURI)
    return (url.protocol === 'https:' || url.protocol === 'http:')
      && url.origin !== window.location.origin
      && url.hostname !== 'kniff.world'
      && url.hostname !== 'www.kniff.world'
  } catch {
    return false
  }
}

export function SiteLink({ href, target, rel, ...props }: ComponentPropsWithoutRef<'a'>) {
  const external = (props.download === undefined || props.download === false) && isExternalPage(href)
  return (
    <a {...props} href={href} target={external ? '_blank' : target}
      rel={external ? [rel, 'noopener'].filter(Boolean).join(' ') : rel} />
  )
}
