import type { NNModel, NNModelDetails } from '../types/model'

/** Builds a model with test defaults; pass only the fields a test cares about. */
export function makeModel(
  id: number,
  details: NNModelDetails | string = {},
  overrides: Partial<NNModel> = {},
): NNModel {
  return {
    id,
    name: `model_${id}`,
    path: `models/model_${id}.onnx`,
    details,
    is_active: false,
    available: true,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}
