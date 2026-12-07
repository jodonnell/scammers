// Every fake website in the game. The id is also its route: #/<id>/...

export interface SiteInfo {
  id: string
  name: string
  /** What it's a parody of, shown on the home screen. */
  parodyOf: string
  tagline: string
  /** What players use it for. */
  purpose: string
  /** Brand color, also used for the tab icon. */
  color: string
  /** Text color on top of `color`. */
  onColor: string
  /** Letter shown in the tab icon. */
  iconLetter: string
}

export const SITES: SiteInfo[] = [
  {
    id: 'geemale',
    name: 'GeeMale',
    parodyOf: 'Gmail',
    tagline: 'Email, but make it manly.',
    purpose: 'Shared inbox, customer emails, notifications',
    color: '#d93025',
    onColor: '#ffffff',
    iconLetter: 'G',
  },
  {
    id: 'snoogle',
    name: 'Snoogle',
    parodyOf: 'Google',
    tagline: "Search everyone's business.",
    purpose: 'Look people up',
    color: '#4285f4',
    onColor: '#ffffff',
    iconLetter: 'S',
  },
  {
    id: 'commotion',
    name: 'Commotion',
    parodyOf: 'Notion',
    tagline: 'Your second brain, but louder.',
    purpose: 'Customer dossiers and persona sheets',
    color: '#191919',
    onColor: '#ffffff',
    iconLetter: 'C',
  },
  {
    id: 'instabrag',
    name: 'InstaBrag',
    parodyOf: 'Instagram',
    tagline: 'Look at me. No, really.',
    purpose: 'Photos, posts and persona DMs',
    color: '#c13584',
    onColor: '#ffffff',
    iconLetter: 'I',
  },
  {
    id: 'workedup',
    name: 'WorkedUP',
    parodyOf: 'LinkedIn',
    tagline: 'Thrilled to announce my professional network.',
    purpose: 'Professional profiles',
    color: '#0a66c2',
    onColor: '#ffffff',
    iconLetter: 'W',
  },
  {
    id: 'threddit',
    name: 'Threddit',
    parodyOf: 'Reddit',
    tagline: 'The front page of the internet, hanging by a thread.',
    purpose: 'Forum posts',
    color: '#ff4500',
    onColor: '#ffffff',
    iconLetter: 'T',
  },
  {
    id: 'creepcheck',
    name: 'CreepCheck',
    parodyOf: 'Whitepages / BeenVerified',
    tagline: 'Find anyone. Feel weird about it.',
    purpose: 'Public records (free tier and paid account)',
    color: '#1b8a5a',
    onColor: '#ffffff',
    iconLetter: 'C',
  },
  {
    id: 'fakebook',
    name: 'Fakebook',
    parodyOf: 'Facebook',
    tagline: 'Connect with people who are definitely real.',
    purpose: 'Status updates and friends',
    color: '#1877f2',
    onColor: '#ffffff',
    iconLetter: 'f',
  },
  {
    id: 'wellsfargone',
    name: 'Wells Fargone',
    parodyOf: 'Wells Fargo',
    tagline: 'Your money: gone.',
    purpose: 'Balances, transactions, payouts',
    color: '#b31e1e',
    onColor: '#ffcd41',
    iconLetter: 'W',
  },
  {
    id: 'salesfarce',
    name: 'SalesFarce',
    parodyOf: 'Salesforce',
    tagline: 'The #1 CRM for crimes.',
    purpose: 'Goals, stats and earnings',
    color: '#00a1e0',
    onColor: '#ffffff',
    iconLetter: 'S',
  },
]

export function findSite(id: string | undefined): SiteInfo | undefined {
  return SITES.find((s) => s.id === id)
}

/** A rounded-square SVG tab icon with the site's letter. */
export function siteIconDataUrl(site: Pick<SiteInfo, 'color' | 'onColor' | 'iconLetter'>): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${site.color}"/><text x="16" y="23" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="20" fill="${site.onColor}">${site.iconLetter}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
