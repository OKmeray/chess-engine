import { useCallback, useEffect, useRef, useState } from 'react'

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'

interface UseChessEngineOptions {
  engineType: string
  modelId: number
  onEngineMove?: (moveUci: string) => void
  onError?: (errorMessage: string) => void
}

interface ServerMessage {
  type: 'ready' | 'best_move' | 'error'
  best_move?: string
  error?: string
}

interface PendingMove {
  fen: string
  remainingTimeMs: number
  incrementMs: number
  sentAt: number
}

const MAX_RECONNECT_ATTEMPTS = 5
const BASE_RECONNECT_DELAY_MS = 150
const MAX_RECONNECT_DELAY_MS = 2500

export function useChessEngine({
  engineType,
  modelId,
  onEngineMove,
  onError,
}: UseChessEngineOptions) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting')
  const [isThinking, setIsThinking] = useState(false)
  const wsRef = useRef<WebSocket | null>(null)
  const isReadyRef = useRef(false)
  const serverBusyRef = useRef(false)
  const discardResponseRef = useRef(false)
  const inFlightMoveRef = useRef<PendingMove | null>(null)
  const pendingMoveRef = useRef<PendingMove | null>(null)
  const callbacksRef = useRef({ onEngineMove, onError })
  const latestConfigRef = useRef({ engineType, modelId })

  useEffect(() => {
    callbacksRef.current = { onEngineMove, onError }
  }, [onEngineMove, onError])

  useEffect(() => {
    latestConfigRef.current = { engineType, modelId }
  }, [engineType, modelId])

  const sendInitGame = useCallback((socket: WebSocket, engine: string, model: number) => {
    if (socket.readyState !== WebSocket.OPEN) return
    isReadyRef.current = false
    socket.send(
      JSON.stringify({
        type: 'init_game',
        engine_type: engine,
        model_id: model,
      }),
    )
  }, [])

  const sendCalculateMove = useCallback((socket: WebSocket, move: PendingMove) => {
    if (socket.readyState !== WebSocket.OPEN) return false
    serverBusyRef.current = true
    discardResponseRef.current = false
    inFlightMoveRef.current = move
    socket.send(
      JSON.stringify({
        type: 'calculate_move',
        fen: move.fen,
        remaining_time: move.remainingTimeMs,
        increment: move.incrementMs,
      }),
    )
    return true
  }, [])

  const flushPendingMove = useCallback(
    (socket: WebSocket | null) => {
      if (
        !socket ||
        socket.readyState !== WebSocket.OPEN ||
        !isReadyRef.current ||
        serverBusyRef.current
      ) {
        return
      }
      const pending = pendingMoveRef.current
      if (!pending) return

      const elapsedMs = Date.now() - pending.sentAt
      const adjustedRemaining =
        pending.remainingTimeMs > 0 ? Math.max(100, pending.remainingTimeMs - elapsedMs) : 0
      const dispatched: PendingMove = {
        ...pending,
        remainingTimeMs: adjustedRemaining,
        sentAt: Date.now(),
      }
      pendingMoveRef.current = null
      sendCalculateMove(socket, dispatched)
    },
    [sendCalculateMove],
  )

  useEffect(() => {
    let isCleanedUp = false
    let socket: WebSocket | null = null
    let reconnectAttempt = 0
    let reconnectTimerId: number | null = null

    const connect = () => {
      if (isCleanedUp) return

      setStatus('connecting')

      // Relative to the page by default, so the Vite proxy (dev) or nginx (Docker) handles routing
      const url = new URL(import.meta.env.VITE_WS_URL || '/ws/game', window.location.href)
      url.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'

      const ws = new WebSocket(url.toString())
      socket = ws
      wsRef.current = ws

      ws.onopen = () => {
        if (isCleanedUp) {
          ws.close()
          return
        }
        setStatus('connected')
        const { engineType: currEngine, modelId: currModel } = latestConfigRef.current
        sendInitGame(ws, currEngine, currModel)
      }

      ws.onclose = () => {
        if (isCleanedUp) return
        if (!discardResponseRef.current && inFlightMoveRef.current && !pendingMoveRef.current) {
          pendingMoveRef.current = inFlightMoveRef.current
        }
        inFlightMoveRef.current = null
        isReadyRef.current = false
        serverBusyRef.current = false
        discardResponseRef.current = false
        wsRef.current = null

        if (reconnectAttempt < MAX_RECONNECT_ATTEMPTS) {
          reconnectAttempt += 1
          const expDelay = Math.min(
            MAX_RECONNECT_DELAY_MS,
            BASE_RECONNECT_DELAY_MS * 2 ** (reconnectAttempt - 1),
          )
          const jitter = Math.floor(Math.random() * 100)
          setStatus('connecting')
          reconnectTimerId = window.setTimeout(connect, expDelay + jitter)
          return
        }

        pendingMoveRef.current = null
        setStatus('disconnected')
        setIsThinking(false)
        callbacksRef.current.onError?.('WebSocket connection error')
      }

      // Settles the finished search; returns false if its response was stale and dropped.
      const settleSearch = (): boolean => {
        serverBusyRef.current = false
        inFlightMoveRef.current = null
        if (discardResponseRef.current) {
          discardResponseRef.current = false
          if (pendingMoveRef.current) flushPendingMove(ws)
          else setIsThinking(false)
          return false
        }
        setIsThinking(false)
        return true
      }

      ws.onmessage = (event: MessageEvent<string>) => {
        try {
          const message = JSON.parse(event.data) as ServerMessage

          if (message.type === 'ready') {
            reconnectAttempt = 0
            isReadyRef.current = true
            flushPendingMove(ws)
          } else if (message.type === 'best_move' && message.best_move) {
            if (settleSearch()) callbacksRef.current.onEngineMove?.(message.best_move)
          } else if (message.type === 'error' && message.error) {
            if (settleSearch()) callbacksRef.current.onError?.(message.error)
          }
        } catch (err) {
          console.error('Failed to parse WebSocket message:', err)
        }
      }
    }

    // Defer dialing so React StrictMode's immediate dev unmount cancels before opening a socket
    const connectTimerId = window.setTimeout(connect, 0)

    return () => {
      isCleanedUp = true
      isReadyRef.current = false
      serverBusyRef.current = false
      discardResponseRef.current = false
      inFlightMoveRef.current = null
      pendingMoveRef.current = null
      window.clearTimeout(connectTimerId)
      if (reconnectTimerId !== null) {
        window.clearTimeout(reconnectTimerId)
      }
      if (socket) {
        socket.close()
      }
      wsRef.current = null
    }
  }, [flushPendingMove, sendInitGame])

  useEffect(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      sendInitGame(wsRef.current, engineType, modelId)
    }
  }, [engineType, modelId, sendInitGame])

  const cancelPendingMove = useCallback(() => {
    pendingMoveRef.current = null
    inFlightMoveRef.current = null
    if (serverBusyRef.current) {
      discardResponseRef.current = true
    }
    setIsThinking(false)
  }, [])

  const requestMove = useCallback(
    (fen: string, remainingTimeMs: number = 60000, incrementMs: number = 0) => {
      const move: PendingMove = {
        fen,
        remainingTimeMs,
        incrementMs,
        sentAt: Date.now(),
      }
      pendingMoveRef.current = move
      setIsThinking(true)
      flushPendingMove(wsRef.current)
    },
    [flushPendingMove],
  )

  return {
    status,
    isThinking,
    requestMove,
    cancelPendingMove,
  }
}
