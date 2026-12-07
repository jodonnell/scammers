import { useEffect } from 'react'
import { siteIconDataUrl, type SiteInfo } from './registry'

const DEFAULT_TITLE = 'Scammers'
const DEFAULT_ICON = siteIconDataUrl({ color: '#6366f1', onColor: '#ffffff', iconLetter: '$' })

/** Sets the browser tab's title and icon, so each site looks like its own website. */
export function useTabChrome(site: SiteInfo | undefined, subtitle?: string) {
  useEffect(() => {
    const base = site?.name ?? DEFAULT_TITLE
    document.title = subtitle ? `${subtitle} - ${base}` : base
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.type = 'image/svg+xml'
    link.href = site ? siteIconDataUrl(site) : DEFAULT_ICON
  }, [site, subtitle])
}
