// Photos live in public/photos/<name>.jpg. They may be missing (real images arrive later), so
// each one also describes the placeholder the Photo component draws instead.

export const PHOTO_NAMES = [
  'derek-profile',
  'derek-headshot',
  'derek-cat',
  'derek-keyboard',
  'derek-house',
  'derek-boardgame',
  'mila-profile',
  'mila-hiking',
  'mila-dog',
  'mila-cozy',
] as const

export type PhotoName = (typeof PHOTO_NAMES)[number]

export type PlaceholderIcon = 'cat' | 'keyboard' | 'house' | 'dice' | 'mountain' | 'dog' | 'mug'

export interface PhotoInfo {
  alt: string
  /** Background color of the placeholder. */
  color: string
  /** Drawn icon, or initials when absent. */
  icon?: PlaceholderIcon
  initials?: string
}

export const PHOTOS: Record<PhotoName, PhotoInfo> = {
  'derek-profile': { alt: 'Derek Pollard', color: '#4a6fa5', initials: 'DP' },
  'derek-headshot': {
    alt: 'Derek Pollard, professional headshot',
    color: '#2f4858',
    initials: 'DP',
  },
  'derek-cat': {
    alt: 'Derek grinning, holding up a grumpy grey tabby cat',
    color: '#7d8597',
    icon: 'cat',
  },
  'derek-keyboard': {
    alt: 'A custom mechanical keyboard on a cluttered desk',
    color: '#3d405b',
    icon: 'keyboard',
  },
  'derek-house': {
    alt: 'A living room full of half-unpacked boxes',
    color: '#a3826c',
    icon: 'house',
  },
  'derek-boardgame': {
    alt: 'Derek at a sprawling board game, deep in thought',
    color: '#6a994e',
    icon: 'dice',
  },
  'mila-profile': { alt: 'Mila Reyes', color: '#e07a5f', initials: 'MR' },
  'mila-hiking': {
    alt: 'Mila on a forest trail with a big orange backpack',
    color: '#588157',
    icon: 'mountain',
  },
  'mila-dog': { alt: 'Mila hugging a golden retriever', color: '#dda15e', icon: 'dog' },
  'mila-cozy': { alt: 'Mila under a blanket with a mug, lamp on', color: '#9c6644', icon: 'mug' },
}

/** Base-relative, so it works from a GitHub Pages subpath (Vite base is ./). */
export function photoUrl(name: PhotoName): string {
  return `${import.meta.env.BASE_URL}photos/${name}.jpg`
}

/** "Derek Pollard" → "DP". */
export function initialsOf(label: string): string {
  const words = label.trim().split(/\s+/).filter(Boolean)
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}

const PLACEHOLDER_COLORS = ['#4a6fa5', '#e07a5f', '#588157', '#9c6644', '#6d597a', '#3d405b']

/** A stable color for a label, for people with no photo. */
export function colorFor(label: string): string {
  let hash = 0
  for (const ch of label) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return PLACEHOLDER_COLORS[Math.abs(hash) % PLACEHOLDER_COLORS.length]!
}
