import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChessEngine } from './useChessEngine'

/** In-memory WebSocket that lets tests open, drop and push messages explicitly. */
class FakeWebSocket {
  static readonly CONNECTING = 0
  static readonly OPEN = 1
  static readonly CLOSING = 2
  static readonly CLOSED = 3
  static instances: FakeWebSocket[] = []

  readyState = FakeWebSocket.CONNECTING
  sent: Record<string, unknown>[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((event: MessageEvent<string>) => void) | null = null

  readonly url: string

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>)
  }

  close() {
    this.readyState = FakeWebSocket.CLOSED
  }

  serverOpen() {
    this.readyState = FakeWebSocket.OPEN
    this.onopen?.()
  }

  serverSend(message: Record<string, unknown>) {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }))
  }

  serverDrop() {
    this.readyState = FakeWebSocket.CLOSED
    this.onclose?.()
  }
}

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4_FEN = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'

/** Returns the most recently created socket. */
function latestSocket(): FakeWebSocket {
  const socket = FakeWebSocket.instances.at(-1)
  if (!socket) throw new Error('no WebSocket was created')
  return socket
}

/** Runs pending timers, including the deferred initial dial and reconnect backoff. */
function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function renderEngine() {
  const onEngineMove = vi.fn<(move: string) => void>()
  const onError = vi.fn<(message: string) => void>()
  const hook = renderHook(() =>
    useChessEngine({ engineType: 'mcts', modelId: 7, onEngineMove, onError }),
  )
  return { ...hook, onEngineMove, onError }
}

/** Renders the hook and completes the open → init_game → ready handshake. */
function renderReadyEngine() {
  const engine = renderEngine()
  advance(0)
  const socket = latestSocket()
  act(() => {
    socket.serverOpen()
    socket.serverSend({ type: 'ready' })
  })
  return { ...engine, socket }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', FakeWebSocket)
  FakeWebSocket.instances = []
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('useChessEngine', () => {
  it('sends init_game with the selected engine and model once connected', () => {
    const { result } = renderEngine()
    expect(result.current.status).toBe('connecting')

    advance(0)
    const socket = latestSocket()
    expect(socket.url).toMatch(/\/ws\/game$/)

    act(() => {
      socket.serverOpen()
    })
    expect(result.current.status).toBe('connected')
    expect(socket.sent).toEqual([{ type: 'init_game', engine_type: 'mcts', model_id: 7 }])
  })

  it('queues a move requested before the server is ready', () => {
    const { result } = renderEngine()
    advance(0)
    const socket = latestSocket()
    act(() => {
      socket.serverOpen()
      result.current.requestMove(START_FEN, 30_000, 2_000)
    })
    expect(socket.sent.map((m) => m.type)).toEqual(['init_game'])
    expect(result.current.isThinking).toBe(true)

    act(() => {
      socket.serverSend({ type: 'ready' })
    })
    expect(socket.sent.at(-1)).toEqual({
      type: 'calculate_move',
      fen: START_FEN,
      remaining_time: 30_000,
      increment: 2_000,
    })
  })

  it('delivers the best move and stops thinking', () => {
    const { result, socket, onEngineMove } = renderReadyEngine()
    act(() => {
      result.current.requestMove(AFTER_E4_FEN, 30_000, 0)
    })
    act(() => {
      socket.serverSend({ type: 'best_move', best_move: 'c7c5' })
    })
    expect(onEngineMove).toHaveBeenCalledWith('c7c5')
    expect(result.current.isThinking).toBe(false)
  })

  it('reports server errors through onError', () => {
    const { result, socket, onError } = renderReadyEngine()
    act(() => {
      result.current.requestMove(AFTER_E4_FEN, 30_000, 0)
    })
    act(() => {
      socket.serverSend({ type: 'error', error: 'model not found' })
    })
    expect(onError).toHaveBeenCalledWith('model not found')
    expect(result.current.isThinking).toBe(false)
  })

  it('ignores a response to a cancelled move', () => {
    const { result, socket, onEngineMove } = renderReadyEngine()
    act(() => {
      result.current.requestMove(AFTER_E4_FEN, 30_000, 0)
    })
    act(() => {
      result.current.cancelPendingMove()
    })
    act(() => {
      socket.serverSend({ type: 'best_move', best_move: 'c7c5' })
    })
    expect(onEngineMove).not.toHaveBeenCalled()
    expect(result.current.isThinking).toBe(false)
  })

  it('ignores an error from a cancelled move', () => {
    const { result, socket, onError } = renderReadyEngine()
    act(() => {
      result.current.requestMove(AFTER_E4_FEN, 30_000, 0)
    })
    act(() => {
      result.current.cancelPendingMove()
    })
    act(() => {
      socket.serverSend({ type: 'error', error: 'search aborted' })
    })
    expect(onError).not.toHaveBeenCalled()
    expect(result.current.isThinking).toBe(false)
  })

  it('resends an in-flight move to a new server after the connection drops', () => {
    const { result, socket: first, onEngineMove, onError } = renderReadyEngine()
    act(() => {
      result.current.requestMove(AFTER_E4_FEN, 30_000, 2_000)
    })
    expect(first.sent.at(-1)).toMatchObject({ type: 'calculate_move', remaining_time: 30_000 })

    // The server dies 1 s into the search
    advance(1_000)
    act(() => {
      first.serverDrop()
    })
    expect(result.current.status).toBe('connecting')
    expect(result.current.isThinking).toBe(true)

    // First reconnect fires after 150 ms backoff plus up to 100 ms jitter
    advance(250)
    const second = latestSocket()
    expect(second).not.toBe(first)

    act(() => {
      second.serverOpen()
    })
    expect(second.sent).toEqual([{ type: 'init_game', engine_type: 'mcts', model_id: 7 }])

    act(() => {
      second.serverSend({ type: 'ready' })
    })
    const resent = second.sent.at(-1)
    expect(resent).toMatchObject({ type: 'calculate_move', fen: AFTER_E4_FEN, increment: 2_000 })
    // The remaining time is reduced by the time already spent before and during the reconnect
    expect(resent?.remaining_time).toBeLessThanOrEqual(30_000 - 1_000 - 150)
    expect(resent?.remaining_time).toBeGreaterThanOrEqual(30_000 - 1_000 - 250)

    act(() => {
      second.serverSend({ type: 'best_move', best_move: 'c7c5' })
    })
    expect(onEngineMove).toHaveBeenCalledWith('c7c5')
    expect(onError).not.toHaveBeenCalled()
  })

  it('gives up after five failed reconnect attempts', () => {
    const { result, socket, onError } = renderReadyEngine()
    act(() => {
      result.current.requestMove(AFTER_E4_FEN, 30_000, 0)
    })

    act(() => {
      socket.serverDrop()
    })
    for (let attempt = 1; attempt <= 5; attempt++) {
      // Backoff is capped at 2.5 s plus jitter
      advance(3_000)
      act(() => {
        latestSocket().serverDrop()
      })
    }

    expect(FakeWebSocket.instances).toHaveLength(6)
    expect(result.current.status).toBe('disconnected')
    expect(result.current.isThinking).toBe(false)
    expect(onError).toHaveBeenCalledWith('WebSocket connection error')

    advance(10_000)
    expect(FakeWebSocket.instances).toHaveLength(6)
  })

  it('closes the socket on unmount and does not reconnect', () => {
    const { unmount, socket } = renderReadyEngine()
    unmount()
    expect(socket.readyState).toBe(FakeWebSocket.CLOSED)

    advance(10_000)
    expect(FakeWebSocket.instances).toHaveLength(1)
  })
})
