import { describe, expect, it } from 'vitest'
import {
  formatDecimalMetric,
  formatPercentMetric,
  parseModelDetails,
  toPercentValue,
} from './modelFormat'

describe('parseModelDetails', () => {
  it('returns an empty object for missing details', () => {
    expect(parseModelDetails('')).toEqual({})
  })
  it('parses details serialized as a JSON string', () => {
    expect(parseModelDetails('{"epochs":3}')).toEqual({ epochs: 3 })
  })
  it('returns an empty object for malformed JSON', () => {
    expect(parseModelDetails('{not json')).toEqual({})
  })
})

describe('toPercentValue', () => {
  it.each([
    [0.523, 52.3],
    [52.3, 52.3],
  ])('converts %s to %s percent', (input, want) => {
    expect(toPercentValue(input)).toBeCloseTo(want)
  })
  it.each([0, -1, Number.NaN, undefined])('returns null for %s', (input) => {
    expect(toPercentValue(input)).toBeNull()
  })
})

describe('formatters', () => {
  it('formats percent metrics with one decimal', () => {
    expect(formatPercentMetric(0.5234)).toBe('52.3%')
  })
  it('renders a dash for missing metrics', () => {
    expect(formatPercentMetric(undefined)).toBe('—')
    expect(formatDecimalMetric(undefined)).toBe('—')
  })
  it('formats decimal metrics with the requested precision', () => {
    expect(formatDecimalMetric(0.123456, 2)).toBe('0.12')
  })
})
