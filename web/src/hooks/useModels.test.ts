import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeModel } from '../test/fixtures'
import { MODELS_POLL_INTERVAL_MS, useModels } from './useModels'

function stubFetch(impl: (url: string, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(impl)
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useModels', () => {
  it('loads models with the requested limit', async () => {
    const models = [makeModel(1), makeModel(2)]
    const fetchMock = stubFetch(() =>
      Promise.resolve(jsonResponse({ data: models, total: 2, limit: 5, skip: 0 })),
    )

    const { result } = renderHook(() => useModels(5))
    expect(result.current.isLoading).toBe(true)

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false)
    })
    expect(result.current.models).toEqual(models)
    expect(result.current.error).toBeNull()
    expect(fetchMock).toHaveBeenCalledWith('/api/models?limit=5&skip=0', expect.anything())
  })

  it('reports an HTTP error status', async () => {
    stubFetch(() => Promise.resolve(jsonResponse({}, 500)))

    const { result } = renderHook(() => useModels())

    await waitFor(() => {
      expect(result.current.error).toBe('HTTP 500: Не вдалося завантажити моделі')
    })
    expect(result.current.models).toEqual([])
    expect(result.current.isLoading).toBe(false)
  })

  it('reports a network failure', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')))

    const { result } = renderHook(() => useModels())

    await waitFor(() => {
      expect(result.current.error).toBe('Failed to fetch')
    })
  })

  it('falls back to a generic message for non-Error failures', async () => {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the hook must handle any rejection value
    stubFetch(() => Promise.reject('boom'))

    const { result } = renderHook(() => useModels())

    await waitFor(() => {
      expect(result.current.error).toBe('Не вдалося завантажити моделі')
    })
  })

  it('aborts the request on unmount without reporting an error', async () => {
    const fetchMock = stubFetch(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'))
          })
        }),
    )

    const { result, unmount } = renderHook(() => useModels())
    const signal = fetchMock.mock.calls[0]?.[1]?.signal
    unmount()
    await Promise.resolve()

    expect(signal?.aborted).toBe(true)
    expect(result.current.error).toBeNull()
  })

  it('refetches while a model is downloading and stops once all are available', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let calls = 0
    const fetchMock = stubFetch(() => {
      calls++
      const model = makeModel(1, {}, { available: calls > 1 })
      return Promise.resolve(jsonResponse({ data: [model], total: 1, limit: 100, skip: 0 }))
    })

    const { result } = renderHook(() => useModels())
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(result.current.models[0]?.available).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await act(() => vi.advanceTimersByTimeAsync(MODELS_POLL_INTERVAL_MS))
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current.models[0]?.available).toBe(true)
    expect(result.current.isLoading).toBe(false)

    await act(() => vi.advanceTimersByTimeAsync(MODELS_POLL_INTERVAL_MS * 3))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
