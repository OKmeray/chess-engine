import { describe, expect, it } from 'vitest'
import { formatTime } from './formatTime'

describe('formatTime', () => {
  it.each([
    [180_000, '3:00'],
    [61_000, '1:01'],
    [10_000, '0:10'],
    [9_500, '9.5'],
    [50, '0.0'],
    [0, '0:00'],
    [-500, '0:00'],
  ])('formatTime(%i) = %s', (ms, want) => {
    expect(formatTime(ms)).toBe(want)
  })

  it('renders infinity for unlimited time', () => {
    expect(formatTime(180_000, true)).toBe('∞')
  })
})
