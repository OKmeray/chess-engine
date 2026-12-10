import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

function LocationProbe() {
  const location = useLocation()
  const state: unknown = location.state
  return <pre data-testid="location">{JSON.stringify({ pathname: location.pathname, state })}</pre>
}

/** Renders ui at path; any navigation away shows a probe with the new location. */
export function renderWithRouter(ui: ReactElement, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={path} element={ui} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

/** Returns the pathname and state the probe shows after navigation. */
export function readLocation(): unknown {
  return JSON.parse(screen.getByTestId('location').textContent)
}
