import type { NNModel, NNModelDetails } from '../types/model'

/** Parses model details safely whether serialized as JSON object or string. */
export function parseModelDetails(raw: NNModel['details']): NNModelDetails {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as NNModelDetails
    } catch {
      return {}
    }
  }
  return raw
}

/** Converts Top-k metrics (stored either as 0..1 fraction or 0..100 percent) into percent. */
export function toPercentValue(value?: number): number | null {
  if (typeof value !== 'number' || Number.isNaN(value) || value <= 0) {
    return null
  }
  return value <= 1 ? value * 100 : value
}

export function formatPercentMetric(value?: number): string {
  const pct = toPercentValue(value)
  return pct === null ? '—' : `${pct.toFixed(1)}%`
}

export function formatDecimalMetric(value?: number, digits = 4): string {
  if (typeof value !== 'number' || Number.isNaN(value) || value <= 0) {
    return '—'
  }
  return value.toFixed(digits)
}
