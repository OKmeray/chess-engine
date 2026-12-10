import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from './App'

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('App', () => {
  it('redirects an unknown URL to the home page', () => {
    window.history.replaceState(null, '', '/no-such-page')

    render(<App />)

    expect(screen.getByRole('heading', { name: 'Кинь виклик шаховому рушію!' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })
})
