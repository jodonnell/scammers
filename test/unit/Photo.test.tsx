import { fireEvent, render, screen } from '@testing-library/react'
import { Photo } from '../../src/components/Photo'
import { PHOTO_NAMES, photoUrl } from '../../src/world/photos'

describe('Photo', () => {
  it('uses a base-relative .jpg URL for every photo', () => {
    for (const name of PHOTO_NAMES) {
      expect(photoUrl(name)).toBe(`${import.meta.env.BASE_URL}photos/${name}.jpg`)
    }
  })

  it('shows the image, then a placeholder if it fails to load', () => {
    render(<Photo name="derek-cat" />)
    const img = screen.getByRole('img') as HTMLImageElement
    expect(img.tagName).toBe('IMG')
    expect(img.getAttribute('src')).toBe(photoUrl('derek-cat'))
    expect(img.alt).toMatch(/cat/i)

    fireEvent.error(img)
    const placeholder = screen.getByTestId('photo-placeholder')
    expect(placeholder).toHaveAttribute('aria-label', img.alt)
    expect(placeholder.querySelector('svg')).not.toBeNull()
  })

  it('draws initials for a failed profile photo', () => {
    render(<Photo name="mila-profile" />)
    fireEvent.error(screen.getByRole('img'))
    expect(screen.getByTestId('photo-placeholder')).toHaveTextContent('MR')
  })

  it('tries again when the photo changes', () => {
    const { rerender } = render(<Photo name="derek-cat" />)
    fireEvent.error(screen.getByRole('img'))
    expect(screen.getByTestId('photo-placeholder')).toBeInTheDocument()
    rerender(<Photo name="derek-keyboard" />)
    expect(screen.getByRole('img').tagName).toBe('IMG')
  })

  it('draws initials for people with no photo', () => {
    render(<Photo alt="Karen Pollard" size={40} round />)
    const placeholder = screen.getByTestId('photo-placeholder')
    expect(placeholder).toHaveTextContent('KP')
    expect(placeholder).toHaveClass('photo-round')
    expect(placeholder).toHaveStyle({ width: '40px' })
  })
})
