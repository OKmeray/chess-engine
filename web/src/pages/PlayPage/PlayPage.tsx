import { Chess, DEFAULT_POSITION, type Color } from 'chess.js'
import { Chessboard, type PieceDropHandlerArgs, type PieceHandlerArgs } from 'react-chessboard'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  QUICK_TIME_PRESETS,
  type PlayLocationState,
  type QuickTimePreset,
} from '../../constants/timeControls'
import { useChessEngine } from '../../hooks/useChessEngine'
import { useModels } from '../../hooks/useModels'
import { cx } from '../../utils/cx'
import { formatTime } from '../../utils/formatTime'
import styles from './PlayPage.module.css'

type TimeMode = 'standard' | 'fischer'
type Side = 'player' | 'engine'
type GameResult = 'win' | 'loss' | 'draw'

/** Time budget sent to the engine when the game has no clock. */
const UNLIMITED_ENGINE_TIME_MS = 60_000

const COLOR_OPTIONS = [
  { color: 'w', label: 'Грати за білих' },
  { color: 'b', label: 'Грати за чорних' },
] as const

const DARK_SQUARE_STYLE = {
  backgroundColor: '#b58863',
  backgroundImage:
    'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.03) 0%, rgba(0, 0, 0, 0.05) 100%)',
}

const LIGHT_SQUARE_STYLE = {
  backgroundColor: '#f0d9b5',
  backgroundImage:
    'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.06) 0%, rgba(0, 0, 0, 0.02) 100%)',
}

const DARK_NOTATION_STYLE = { color: '#f0d9b5', fontWeight: 600 }
const LIGHT_NOTATION_STYLE = { color: '#b58863', fontWeight: 600 }

const DROP_SQUARE_STYLE = {
  boxShadow: 'inset 0 0 0 0.1875rem rgba(181, 136, 99, 0.9)',
  backgroundColor: 'rgba(217, 119, 6, 0.25)',
}

const DRAGGING_PIECE_STYLE = { transform: 'none' }

function drawReason(game: Chess): string {
  if (game.isStalemate()) return 'Нічия через пат!'
  if (game.isThreefoldRepetition()) return 'Нічия через трикратне повторення позиції!'
  if (game.isInsufficientMaterial()) return 'Нічия через недостатність матеріалу!'
  return 'Нічия!'
}

export function PlayPage() {
  const location = useLocation()
  const navState = (location.state as PlayLocationState | null) ?? null

  const initialBaseSeconds = navState?.baseSeconds ?? 180
  const initialIncrementSeconds = navState?.incrementSeconds ?? 2
  const matchingQuickPreset = QUICK_TIME_PRESETS.find(
    (p) => p.baseSeconds === initialBaseSeconds && p.incrementSeconds === initialIncrementSeconds,
  )

  const [engineType, setEngineType] = useState(navState?.engineType || 'mcts')
  const [selectedModelId, setSelectedModelId] = useState(navState?.modelId ?? 0)
  const { models, isLoading: isLoadingModels } = useModels(100)
  const [playerColor, setPlayerColor] = useState<Color>('w')
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white')

  const modelId = useMemo(() => {
    if (selectedModelId > 0 && models.some((m) => m.id === selectedModelId)) {
      return selectedModelId
    }
    const fallback = models.find((m) => m.is_active) ?? models[0]
    return fallback ? fallback.id : selectedModelId
  }, [models, selectedModelId])

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    matchingQuickPreset ? matchingQuickPreset.id : 'custom',
  )
  const [isCustomOpen, setIsCustomOpen] = useState<boolean>(!matchingQuickPreset)
  const [timeMode, setTimeMode] = useState<TimeMode>(
    initialIncrementSeconds > 0 ? 'fischer' : 'standard',
  )
  const [baseSeconds, setBaseSeconds] = useState<number>(initialBaseSeconds)
  const [incrementSeconds, setIncrementSeconds] = useState<number>(initialIncrementSeconds)
  const [isUnlimited, setIsUnlimited] = useState<boolean>(false)

  const [isGameStarted, setIsGameStarted] = useState(false)
  const isGameStartedRef = useRef(false)
  useEffect(() => {
    isGameStartedRef.current = isGameStarted
  }, [isGameStarted])

  const effectiveIncrementSeconds = isUnlimited || timeMode === 'standard' ? 0 : incrementSeconds

  const gameRef = useRef<Chess | null>(null)
  const getGame = useCallback(() => {
    if (!gameRef.current) {
      gameRef.current = new Chess()
    }
    return gameRef.current
  }, [])
  const [fen, setFen] = useState(DEFAULT_POSITION)
  const [turn, setTurn] = useState<Color>('w')
  const [history, setHistory] = useState<string[]>([])
  const [gameOverMessage, setGameOverMessage] = useState<string | null>(null)
  const gameOverMessageRef = useRef<string | null>(null)
  useEffect(() => {
    gameOverMessageRef.current = gameOverMessage
  }, [gameOverMessage])

  const [gameResult, setGameResult] = useState<GameResult | null>(null)

  const initialClock = { player: initialBaseSeconds * 1000, engine: initialBaseSeconds * 1000 }
  const [clockMs, setClockMs] = useState(initialClock)
  const clockMsRef = useRef(initialClock)
  // Last rendered label per side, so the 100 ms tick re-renders only when the display changes
  const clockLabelRef = useRef({
    player: formatTime(initialClock.player),
    engine: formatTime(initialClock.engine),
  })
  const lastTickAtRef = useRef<number | null>(null)

  const setClock = useCallback((side: Side, ms: number) => {
    clockMsRef.current[side] = ms
    const label = formatTime(ms)
    if (label === clockLabelRef.current[side]) return
    clockLabelRef.current[side] = label
    setClockMs((prev) => ({ ...prev, [side]: ms }))
  }, [])

  const applyClockBaseline = (secs: number, unlimited = false) => {
    const ms = unlimited ? 0 : secs * 1000
    setClock('player', ms)
    setClock('engine', ms)
  }

  const addIncrement = useCallback(
    (side: Side) => {
      if (effectiveIncrementSeconds > 0) {
        setClock(side, clockMsRef.current[side] + effectiveIncrementSeconds * 1000)
      }
    },
    [effectiveIncrementSeconds, setClock],
  )

  const endGame = useCallback((message: string, result: GameResult) => {
    setGameOverMessage(message)
    gameOverMessageRef.current = message
    setGameResult(result)
    setIsGameStarted(false)
    isGameStartedRef.current = false
    lastTickAtRef.current = null
  }, [])

  const syncBoard = useCallback((game: Chess) => {
    setFen(game.fen())
    setTurn(game.turn())
    setHistory(game.history())
  }, [])

  const syncActiveClock = useCallback(() => {
    if (!isGameStartedRef.current || gameOverMessageRef.current !== null || isUnlimited) {
      lastTickAtRef.current = null
      return
    }

    const now = Date.now()
    if (lastTickAtRef.current === null) {
      lastTickAtRef.current = now
      return
    }

    const elapsed = now - lastTickAtRef.current
    lastTickAtRef.current = now
    if (elapsed <= 0) return

    const side: Side = getGame().turn() === playerColor ? 'player' : 'engine'
    const next = Math.max(0, clockMsRef.current[side] - elapsed)
    setClock(side, next)
    if (next === 0) {
      if (side === 'player') endGame('Час вичерпано! Рушій переміг.', 'loss')
      else endGame('Час вичерпано! Ви перемогли! 🎉', 'win')
    }
  }, [endGame, getGame, isUnlimited, playerColor, setClock])

  const checkGameOver = useCallback(
    (currentGame: Chess) => {
      if (currentGame.isCheckmate()) {
        // The side to move is the one checkmated
        if (currentGame.turn() !== playerColor) endGame('Мат! Ви перемогли! 🎉', 'win')
        else endGame('Мат! Рушій переміг.', 'loss')
        return true
      }
      if (currentGame.isDraw()) {
        endGame(drawReason(currentGame), 'draw')
        return true
      }
      return false
    },
    [endGame, playerColor],
  )

  const handleEngineMove = useCallback(
    (uciMove: string) => {
      syncActiveClock()

      if (!isGameStartedRef.current || gameOverMessageRef.current !== null) {
        return
      }

      const currentGame = getGame()
      if (currentGame.isGameOver()) return

      const from = uciMove.slice(0, 2)
      const to = uciMove.slice(2, 4)
      const promotion = uciMove.length > 4 ? uciMove[4] : undefined

      try {
        currentGame.move({ from, to, promotion })
      } catch (err) {
        console.error('Рушій надіслав недопустимий хід:', uciMove, err)
        return
      }

      addIncrement('engine')
      syncBoard(currentGame)
      checkGameOver(currentGame)
    },
    [addIncrement, checkGameOver, getGame, syncActiveClock, syncBoard],
  )

  const handleEngineError = useCallback(
    (errMsg: string) => {
      console.error('Помилка рушія:', errMsg)
      if (isGameStartedRef.current && gameOverMessageRef.current === null) {
        endGame(`Помилка рушія: ${errMsg}`, 'loss')
      }
    },
    [endGame],
  )

  const {
    status: connectionStatus,
    isThinking,
    requestMove,
    cancelPendingMove,
  } = useChessEngine({
    engineType,
    modelId,
    onEngineMove: handleEngineMove,
    onError: handleEngineError,
  })

  const requestEngineMove = useCallback(
    (fen: string) => {
      const remainingMs = isUnlimited ? UNLIMITED_ENGINE_TIME_MS : clockMsRef.current.engine
      requestMove(fen, remainingMs, effectiveIncrementSeconds * 1000)
    },
    [effectiveIncrementSeconds, isUnlimited, requestMove],
  )

  useEffect(() => {
    if (!isGameStarted || gameOverMessage || isUnlimited) {
      lastTickAtRef.current = null
      return
    }

    lastTickAtRef.current = Date.now()
    const interval = setInterval(syncActiveClock, 100)
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncActiveClock()
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [gameOverMessage, isGameStarted, isUnlimited, syncActiveClock])

  const canDragPiece = useCallback(
    ({ piece }: PieceHandlerArgs): boolean => {
      if (!isGameStarted || gameOverMessage || isThinking) return false
      if (turn !== playerColor) return false
      return piece.pieceType[0] === playerColor
    },
    [gameOverMessage, isGameStarted, isThinking, playerColor, turn],
  )

  const onDrop = useCallback(
    ({ sourceSquare, targetSquare, piece }: PieceDropHandlerArgs): boolean => {
      if (!targetSquare) return false
      syncActiveClock()
      const currentGame = getGame()
      if (
        !isGameStarted ||
        currentGame.turn() !== playerColor ||
        isThinking ||
        gameOverMessage ||
        gameOverMessageRef.current !== null
      ) {
        return false
      }

      try {
        const isWhitePawn =
          piece.pieceType === 'wP' && sourceSquare[1] === '7' && targetSquare[1] === '8'
        const isBlackPawn =
          piece.pieceType === 'bP' && sourceSquare[1] === '2' && targetSquare[1] === '1'
        const isPromotion = isWhitePawn || isBlackPawn

        currentGame.move({
          from: sourceSquare,
          to: targetSquare,
          promotion: isPromotion ? 'q' : undefined,
        })

        addIncrement('player')
        syncBoard(currentGame)

        if (!checkGameOver(currentGame)) {
          requestEngineMove(currentGame.fen())
        }

        return true
      } catch {
        return false
      }
    },
    [
      addIncrement,
      checkGameOver,
      gameOverMessage,
      getGame,
      isGameStarted,
      isThinking,
      playerColor,
      requestEngineMove,
      syncActiveClock,
      syncBoard,
    ],
  )

  const boardOptions = useMemo(
    () => ({
      position: fen,
      onPieceDrop: onDrop,
      canDragPiece,
      boardOrientation,
      darkSquareStyle: DARK_SQUARE_STYLE,
      lightSquareStyle: LIGHT_SQUARE_STYLE,
      darkSquareNotationStyle: DARK_NOTATION_STYLE,
      lightSquareNotationStyle: LIGHT_NOTATION_STYLE,
      dropSquareStyle: DROP_SQUARE_STYLE,
      animationDurationInMs: 200,
      draggingPieceStyle: DRAGGING_PIECE_STYLE,
    }),
    [boardOrientation, canDragPiece, fen, onDrop],
  )

  const resetBoard = (started: boolean) => {
    cancelPendingMove()
    const newGame = new Chess()
    gameRef.current = newGame
    syncBoard(newGame)
    setGameOverMessage(null)
    gameOverMessageRef.current = null
    setGameResult(null)
    applyClockBaseline(baseSeconds, isUnlimited)
    lastTickAtRef.current = null
    setIsGameStarted(started)
    isGameStartedRef.current = started
    return newGame
  }

  const handleStartGame = () => {
    const newGame = resetBoard(true)
    if (playerColor === 'b') {
      requestEngineMove(newGame.fen())
    }
  }

  const handleResetGame = () => {
    resetBoard(false)
  }

  const handleQuickPresetSelect = (preset: QuickTimePreset) => {
    setSelectedPresetId(preset.id)
    setIsUnlimited(false)
    setBaseSeconds(preset.baseSeconds)
    setIncrementSeconds(preset.incrementSeconds)
    setTimeMode(preset.incrementSeconds > 0 ? 'fischer' : 'standard')
    applyClockBaseline(preset.baseSeconds, false)
  }

  const handleToggleCustom = () => {
    setSelectedPresetId('custom')
    setIsCustomOpen((open) => !open)
  }

  const handleTimeModeChange = (mode: TimeMode) => {
    setTimeMode(mode)
    setSelectedPresetId('custom')
    setIsUnlimited(false)
    if (mode === 'standard') {
      setIncrementSeconds(0)
    }
  }

  const handleBaseSecondsChange = (secs: number) => {
    const clamped = Math.max(10, Math.min(10800, secs))
    setBaseSeconds(clamped)
    setSelectedPresetId('custom')
    setIsUnlimited(false)
    applyClockBaseline(clamped, false)
  }

  const handleIncrementSecondsChange = (secs: number) => {
    const clamped = Math.max(0, Math.min(120, secs))
    setIncrementSeconds(clamped)
    setSelectedPresetId('custom')
    if (clamped > 0 && timeMode === 'standard') {
      setTimeMode('fischer')
    }
  }

  const handleResign = () => {
    if (gameOverMessageRef.current || !isGameStartedRef.current) return
    cancelPendingMove()
    endGame('Ви здалися. Рушій переміг.', 'loss')
  }

  const toggleBoardFlip = () => {
    setBoardOrientation((o) => (o === 'white' ? 'black' : 'white'))
  }

  const handleColorChange = (color: Color) => {
    setPlayerColor(color)
    setBoardOrientation(color === 'w' ? 'white' : 'black')
  }

  const movePairs = useMemo(() => {
    const pairs: { num: number; white: string; black?: string }[] = []
    for (let i = 0; i < history.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        white: history[i] ?? '',
        black: history[i + 1],
      })
    }
    return pairs
  }, [history])

  const selectedModel = models.find((m) => m.id === modelId)
  const engineName =
    engineType === 'minimax'
      ? 'Мінімакс'
      : selectedModel?.name
        ? `Шаховий рушій (${selectedModel.name})`
        : 'Шаховий рушій'

  const isActiveTurn = (color: Color) => isGameStarted && turn === color && !gameOverMessage
  const clockOf = (color: Color) => (color === playerColor ? clockMs.player : clockMs.engine)
  const topColor: Color = boardOrientation === 'white' ? 'b' : 'w'
  const bottomColor: Color = topColor === 'w' ? 'b' : 'w'

  const renderPlayerBar = (color: Color) => {
    const isHuman = color === playerColor
    return (
      <PlayerBar
        color={color}
        name={isHuman ? 'Гість' : engineName}
        isHuman={isHuman}
        isThinking={!isHuman && isThinking && isActiveTurn(color)}
      />
    )
  }

  return (
    <div className={styles.container}>
      {/* Left Sidebar: Settings (Figure 5.7) */}
      <aside className={styles.leftColumn}>
        <div className={styles.panel}>
          <div className={styles.sectionCaps}>НАЛАШТУВАННЯ ЧАСУ</div>

          <div className={styles.quickPresetsGrid}>
            {QUICK_TIME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isGameStarted}
                className={cx(
                  styles.presetButton,
                  selectedPresetId === preset.id && !isUnlimited && styles.presetButtonActive,
                )}
                onClick={() => handleQuickPresetSelect(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isGameStarted}
            className={cx(
              styles.button,
              isCustomOpen || selectedPresetId === 'custom'
                ? styles.primaryButton
                : styles.secondaryButton,
            )}
            onClick={handleToggleCustom}
          >
            Індивідуальне налаштування
          </button>

          {(isCustomOpen || selectedPresetId === 'custom') && (
            <div className={styles.customBox}>
              <div className={styles.radioRow}>
                <label className={styles.radioLabel}>
                  <input
                    type="radio"
                    name="time-mode"
                    checked={!isUnlimited && timeMode === 'standard'}
                    disabled={isGameStarted}
                    onChange={() => handleTimeModeChange('standard')}
                  />
                  <span>Стандартний</span>
                </label>
                <label className={styles.radioLabel}>
                  <input
                    type="radio"
                    name="time-mode"
                    checked={!isUnlimited && timeMode === 'fischer'}
                    disabled={isGameStarted}
                    onChange={() => handleTimeModeChange('fischer')}
                  />
                  <span>Фішера (з додаванням)</span>
                </label>
              </div>

              <div className={styles.customTimeRow}>
                <div className={styles.formGroup}>
                  <label htmlFor="custom-seconds-input" className={styles.formLabel}>
                    Час (в секундах)
                  </label>
                  <input
                    id="custom-seconds-input"
                    type="number"
                    min={10}
                    max={10800}
                    className={styles.formInput}
                    value={baseSeconds}
                    disabled={isGameStarted || isUnlimited}
                    onChange={(e) => handleBaseSecondsChange(Number(e.target.value) || 10)}
                  />
                </div>
                <div className={styles.formGroup}>
                  <label htmlFor="custom-increment-input" className={styles.formLabel}>
                    Додавання (в сек.)
                  </label>
                  <input
                    id="custom-increment-input"
                    type="number"
                    min={0}
                    max={120}
                    className={styles.formInput}
                    value={timeMode === 'standard' ? 0 : incrementSeconds}
                    disabled={isGameStarted || isUnlimited || timeMode === 'standard'}
                    onChange={(e) => handleIncrementSecondsChange(Number(e.target.value) || 0)}
                  />
                </div>
              </div>

              <label className={styles.radioLabel}>
                <input
                  type="checkbox"
                  checked={isUnlimited}
                  disabled={isGameStarted}
                  onChange={(e) => {
                    const checked = e.target.checked
                    setIsUnlimited(checked)
                    applyClockBaseline(baseSeconds, checked)
                  }}
                />
                <span>Без обмеження часу</span>
              </label>
            </div>
          )}

          <div className={styles.sectionCaps}>ВИБЕРІТЬ КОЛІР:</div>
          <div className={styles.colorButtonsGrid}>
            {COLOR_OPTIONS.map(({ color, label }) => (
              <button
                key={color}
                type="button"
                disabled={isGameStarted}
                className={cx(
                  styles.presetButton,
                  playerColor === color && styles.presetButtonActive,
                )}
                onClick={() => handleColorChange(color)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="engine-type-select" className={styles.formLabel}>
              Алгоритм
            </label>
            <select
              id="engine-type-select"
              className={styles.formSelect}
              value={engineType}
              disabled={isGameStarted}
              onChange={(e) => setEngineType(e.target.value)}
            >
              <option value="minimax">Мінімакс</option>
              <option value="mcts">Дерево пошуку Монте-Карло (нейромережа)</option>
            </select>
          </div>

          {engineType === 'mcts' && (
            <div className={styles.formGroup}>
              <label htmlFor="model-id-select" className={styles.formLabel}>
                Модель нейронної мережі
              </label>
              <select
                id="model-id-select"
                className={styles.formSelect}
                value={modelId}
                disabled={isGameStarted}
                onChange={(e) => setSelectedModelId(Number(e.target.value))}
              >
                {models.length === 0 ? (
                  <option value={modelId}>
                    {isLoadingModels ? 'Завантаження моделей...' : `Модель №${modelId}`}
                  </option>
                ) : (
                  models.map((m) => (
                    <option key={m.id} value={m.id} disabled={!m.available}>
                      Модель №{m.id} {m.name ? `(${m.name})` : ''}
                      {m.available ? '' : ' — завантажується'}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <button
            type="button"
            className={cx(styles.button, styles.secondaryButton)}
            onClick={handleResetGame}
          >
            Початкова позиція
          </button>

          {!isGameStarted ? (
            <button
              type="button"
              className={cx(styles.button, styles.primaryButton, styles.startButton)}
              onClick={handleStartGame}
            >
              Почати гру
            </button>
          ) : (
            <button
              type="button"
              className={cx(styles.button, styles.primaryButton)}
              onClick={handleResetGame}
            >
              Нова гра
            </button>
          )}
        </div>
      </aside>

      {/* Center Column: Board + Player Bars */}
      <section className={styles.boardColumn}>
        {connectionStatus === 'disconnected' && (
          <div className={cx(styles.gameStatusAlert, styles.alertLoss)}>
            Немає з’єднання з сервером рушія (WebSocket). Перевірте, що Go-сервер запущено.
          </div>
        )}

        {!isGameStarted && !gameOverMessage && connectionStatus !== 'disconnected' && (
          <div className={styles.gameNotice}>
            Оберіть параметри гри та натисніть <strong>«Почати гру»</strong>, щоб запустити таймер і
            розпочати партію.
          </div>
        )}

        {gameOverMessage && (
          <div
            className={cx(
              styles.gameStatusAlert,
              gameResult === 'win'
                ? styles.alertWin
                : gameResult === 'loss'
                  ? styles.alertLoss
                  : styles.alertDraw,
            )}
          >
            {gameOverMessage}
          </div>
        )}

        {renderPlayerBar(topColor)}

        <div className={styles.boardWrapper}>
          <Chessboard options={boardOptions} />
        </div>

        {renderPlayerBar(bottomColor)}
      </section>

      {/* Right Column: Clocks, Resign, Move History (Figure 5.7) */}
      <aside className={styles.rightColumn}>
        <div className={styles.panel}>
          {[topColor, bottomColor].map((color) => (
            <div
              key={color}
              className={cx(styles.clockCard, isActiveTurn(color) && styles.activeClock)}
            >
              <span className={styles.clockCardLabel}>
                {color === 'w' ? 'ЧАС БІЛИХ' : 'ЧАС ЧОРНИХ'}
              </span>
              <span className={styles.clockCardValue}>
                {formatTime(clockOf(color), isUnlimited)}
              </span>
            </div>
          ))}

          <button
            type="button"
            className={cx(styles.button, styles.dangerButton)}
            onClick={handleResign}
            disabled={!isGameStarted || !!gameOverMessage}
          >
            Здатися
          </button>

          <button
            type="button"
            className={cx(styles.button, styles.secondaryButton)}
            onClick={toggleBoardFlip}
          >
            Перевернути дошку
          </button>
        </div>

        <div className={styles.panel}>
          <div className={styles.panelTitle}>Історія ходів</div>
          <div className={styles.historyContainer}>
            {movePairs.length === 0 ? (
              <div className={styles.emptyHistory}>Ходів ще немає. Натисніть «Почати гру»!</div>
            ) : (
              <table className={styles.historyTable}>
                <tbody>
                  {movePairs.map((pair) => (
                    <tr key={pair.num} className={styles.historyRow}>
                      <td className={styles.moveNumber}>{pair.num}.</td>
                      <td className={styles.moveCell}>{pair.white}</td>
                      <td className={styles.moveCell}>{pair.black || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}

interface PlayerBarProps {
  color: Color
  name: string
  isHuman: boolean
  isThinking: boolean
}

function PlayerBar({ color, name, isHuman, isThinking }: PlayerBarProps) {
  return (
    <div className={styles.playerBar}>
      <div className={styles.playerInfo}>
        <div className={styles.playerAvatar}>{isHuman ? '👤' : '🤖'}</div>
        <div>
          <div className={styles.playerName}>{name}</div>
          <div className={styles.playerSubtext}>
            <span className={styles.colorBadge}>{color === 'w' ? '⚪ Білі' : '⚫ Чорні'}</span>
            {isThinking && (
              <span className={styles.thinkingIndicator}>
                <span className={styles.thinkingDot} />
                Думає...
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
