// The one place that decides what a player may see of the world. Every site renders world
// content through these helpers instead of filtering pages itself, so access rules live in one
// spot. viewGame decides each player's access levels; these turn levels into pages and facts.

import type { Access, Fact, Page } from './types'

/** What the public sites (Snoogle, WorkedUP, Threddit) show: public pages only, for everyone. */
export const PUBLIC_ACCESS: readonly Access[] = ['public']

/** True if someone with these access levels can see the page. */
export function canSeePage(page: Pick<Page, 'access'>, access: readonly Access[]): boolean {
  return access.includes(page.access)
}

/** The pages someone with these access levels can see, in the same order. */
export function visiblePages<T extends Pick<Page, 'access'>>(
  pages: readonly T[],
  access: readonly Access[]
): T[] {
  return pages.filter((p) => canSeePage(p, access))
}

/** True if someone with these access levels can see the fact somewhere. */
export function canSeeFact(fact: Pick<Fact, 'access'>, access: readonly Access[]): boolean {
  return fact.access.some((a) => access.includes(a))
}
