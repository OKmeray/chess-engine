import { useEffect, useState } from 'react'
import type { ModelsResponse, NNModel } from '../types/model'

/** How often the list is refreshed while some model files are still downloading. */
export const MODELS_POLL_INTERVAL_MS = 10_000

interface UseModelsResult {
  models: NNModel[]
  isLoading: boolean
  error: string | null
}

/**
 * Fetches neural network models from the REST API with AbortController cleanup.
 * Refetches periodically while any model is not yet available.
 */
export function useModels(limit = 100): UseModelsResult {
  const [models, setModels] = useState<NNModel[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const apiBase = import.meta.env.VITE_API_BASE_URL || '/api'

    fetch(`${apiBase}/models?limit=${limit}&skip=0`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: Не вдалося завантажити моделі`)
        }
        return res.json() as Promise<ModelsResponse>
      })
      .then((data) => {
        setModels(data.data)
        setError(null)
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return
        }
        setError(err instanceof Error ? err.message : 'Не вдалося завантажити моделі')
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => {
      controller.abort()
    }
  }, [limit, reloadKey])

  useEffect(() => {
    if (models.every((m) => m.available)) {
      return
    }
    const timer = setTimeout(() => {
      setReloadKey((key) => key + 1)
    }, MODELS_POLL_INTERVAL_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [models])

  return { models, isLoading, error }
}
