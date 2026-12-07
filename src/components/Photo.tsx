import { useState, type CSSProperties, type ReactNode } from 'react'
import {
  PHOTOS,
  colorFor,
  initialsOf,
  photoUrl,
  type PhotoName,
  type PlaceholderIcon,
} from '../world/photos'
import './photo.css'

interface PhotoProps {
  /** A photo from public/photos. Leave out for people with no photo: draws initials. */
  name?: PhotoName
  /** Overrides the photo's alt text. Required in practice when `name` is absent. */
  alt?: string
  /** Text to take initials from when there's no photo (defaults to `alt`). */
  label?: string
  /** Width and height in px (square). Leave out to size with CSS. */
  size?: number
  round?: boolean
  className?: string
}

/**
 * Shows public/photos/<name>.jpg, or a drawn placeholder (icon or initials on a color) when
 * there's no photo or the file fails to load. Always render world photos through this.
 */
export function Photo({ name, alt, label, size, round, className }: PhotoProps) {
  const info = name ? PHOTOS[name] : undefined
  const altText = alt ?? info?.alt ?? label ?? ''
  const src = name ? photoUrl(name) : undefined
  // Remember which src failed, so a new `name` gets a fresh try without an effect.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  const classes = ['photo', round ? 'photo-round' : '', className ?? ''].filter(Boolean).join(' ')
  const style: CSSProperties | undefined = size ? { width: size, height: size } : undefined

  if (src && failedSrc !== src) {
    return (
      <img
        className={classes}
        style={style}
        src={src}
        alt={altText}
        onError={() => setFailedSrc(src)}
      />
    )
  }

  const initials = info?.initials ?? initialsOf(label ?? altText)
  return (
    <div
      className={`${classes} photo-placeholder`}
      style={{ ...style, background: info?.color ?? colorFor(label ?? altText) }}
      role="img"
      aria-label={altText}
      data-testid="photo-placeholder"
    >
      {info?.icon ? (
        <PlaceholderGlyph icon={info.icon} />
      ) : (
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <text x="50" y="50" dy="0.35em" textAnchor="middle">
            {initials}
          </text>
        </svg>
      )}
    </div>
  )
}

/** Simple line drawings, 24x24, drawn in currentColor. */
function PlaceholderGlyph({ icon }: { icon: PlaceholderIcon }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[icon]}
    </svg>
  )
}

const ICONS: Record<PlaceholderIcon, ReactNode> = {
  cat: (
    <>
      <path d="M5 20v-8l-1-6 4 3h8l4-3-1 6v8z" />
      <circle cx="9.5" cy="13" r="0.8" />
      <circle cx="14.5" cy="13" r="0.8" />
      <path d="M11 16h2l-1 1z" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2" y="7" width="20" height="10" rx="1.5" />
      <path d="M5 10h1M8 10h1M11 10h1M14 10h1M17 10h2M5 13h1M8 13h1M11 13h1M14 13h1M17 13h2M7 15.5h10" />
    </>
  ),
  house: (
    <>
      <path d="M3 11l9-7 9 7" />
      <path d="M5 10v10h14V10" />
      <path d="M10 20v-6h4v6" />
    </>
  ),
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2.5" />
      <circle cx="8.5" cy="8.5" r="0.8" />
      <circle cx="15.5" cy="8.5" r="0.8" />
      <circle cx="12" cy="12" r="0.8" />
      <circle cx="8.5" cy="15.5" r="0.8" />
      <circle cx="15.5" cy="15.5" r="0.8" />
    </>
  ),
  mountain: (
    <>
      <path d="M2 20l7-12 4 6 3-4 6 10z" />
      <path d="M7.5 10.5l1.5 1 1.5-1" />
    </>
  ),
  dog: (
    <>
      <path d="M7 6c-2 0-3 3-3 6l3-1M17 6c2 0 3 3 3 6l-3-1" />
      <path d="M7 6h10l1 8c0 3-3 5-6 5s-6-2-6-5z" />
      <circle cx="10" cy="11" r="0.8" />
      <circle cx="14" cy="11" r="0.8" />
      <path d="M11 14.5h2l-1 1z" />
    </>
  ),
  mug: (
    <>
      <path d="M5 9h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" />
      <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" />
      <path d="M9 3c-1 1 1 2 0 3M12 3c-1 1 1 2 0 3" />
    </>
  ),
}
