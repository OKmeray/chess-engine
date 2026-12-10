import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { Navbar } from './Navbar'

describe('Navbar', () => {
  it.each([
    ['/', 'Головна'],
    ['/play', 'Грати'],
    ['/models', 'Моделі'],
  ])('marks only the link for %s as current', (path, activeLabel) => {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Navbar />
      </MemoryRouter>,
    )

    for (const label of ['Головна', 'Грати', 'Моделі']) {
      const link = screen.getByRole('link', { name: label })
      if (label === activeLabel) {
        expect(link).toHaveAttribute('aria-current', 'page')
      } else {
        expect(link).not.toHaveAttribute('aria-current')
      }
    }
  })
})
