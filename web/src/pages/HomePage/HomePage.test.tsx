import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { HOME_TIME_PRESETS } from '../../constants/timeControls'
import { readLocation, renderWithRouter } from '../../test/router'
import { HomePage } from './HomePage'

describe('HomePage', () => {
  it('shows a button for every time preset', () => {
    renderWithRouter(<HomePage />)
    for (const preset of HOME_TIME_PRESETS) {
      const name = new RegExp(`^${preset.id.replace('+', '\\+')}`)
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
  })

  it('opens the play page with the chosen time control', async () => {
    renderWithRouter(<HomePage />)

    await userEvent.click(screen.getByRole('button', { name: /^3\+2/ }))

    expect(readLocation()).toEqual({
      pathname: '/play',
      state: { baseSeconds: 180, incrementSeconds: 2 },
    })
  })
})
