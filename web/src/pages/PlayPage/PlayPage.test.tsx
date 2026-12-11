import { act, fireEvent, render, screen } from '@testing-library/react'
import { Chess, DEFAULT_POSITION } from 'chess.js'
import { Chessboard } from 'react-chessboard'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlayLocationState } from '../../constants/timeControls'
import { useChessEngine } from '../../hooks/useChessEngine'
import { useModels } from '../../hooks/useModels'
import { makeModel } from '../../test/fixtures'
import type { NNModel } from '../../types/model'
import { PlayPage } from './PlayPage'

// jsdom cannot drag pieces, so the board is a stub and tests call its handlers directly
vi.mock('react-chessboard', () => ({ Chessboard: vi.fn(() => null) }))
vi.mock('../../hooks/useChessEngine', () => ({ useChessEngine: vi.fn() }))
vi.mock('../../hooks/useModels', () => ({ useModels: vi.fn() }))

type Engine = ReturnType<typeof useChessEngine>

let requestMove: ReturnType<typeof vi.fn<Engine['requestMove']>>
let cancelPendingMove: ReturnType<typeof vi.fn<Engine['cancelPendingMove']>>

interface RenderOptions {
  state?: PlayLocationState
  models?: NNModel[]
  isLoadingModels?: boolean
  engine?: Partial<Pick<Engine, 'status' | 'isThinking'>>
}

function renderPage({ state, models = [], isLoadingModels = false, engine }: RenderOptions = {}) {
  vi.mocked(useChessEngine).mockReturnValue({
    status: 'connected',
    isThinking: false,
    requestMove,
    cancelPendingMove,
    ...engine,
  })
  vi.mocked(useModels).mockReturnValue({ models, isLoading: isLoadingModels, error: null })
  render(
    <MemoryRouter initialEntries={[{ pathname: '/play', state }]}>
      <PlayPage />
    </MemoryRouter>,
  )
}

function boardOptions() {
  const options = vi.mocked(Chessboard).mock.lastCall?.[0].options
  if (!options) throw new Error('Chessboard was not rendered')
  return options
}

function engineOptions() {
  const options = vi.mocked(useChessEngine).mock.lastCall?.[0]
  if (!options) throw new Error('useChessEngine was not called')
  return options
}

/** Drops a piece the way react-chessboard would; returns whether the move was accepted. */
function drop(from: string, to: string, pieceType: string): boolean {
  let accepted = false
  act(() => {
    accepted =
      boardOptions().onPieceDrop?.({
        piece: { pieceType, isSparePiece: false, position: from },
        sourceSquare: from,
        targetSquare: to,
      }) ?? false
  })
  return accepted
}

function canDrag(pieceType: string): boolean | undefined {
  return boardOptions().canDragPiece?.({ piece: { pieceType }, isSparePiece: false, square: null })
}

function engineMoves(uci: string) {
  act(() => {
    engineOptions().onEngineMove?.(uci)
  })
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

function clock(color: 'w' | 'b') {
  return screen.getByText(color === 'w' ? 'ЧАС БІЛИХ' : 'ЧАС ЧОРНИХ').nextElementSibling
    ?.textContent
}

const clockOrder = () => screen.getAllByText(/^ЧАС (БІЛИХ|ЧОРНИХ)$/).map((el) => el.textContent)
const barOrder = () => screen.getAllByText(/^(⚪ Білі|⚫ Чорні)$/).map((el) => el.textContent)

/** Returns the SAN moves in the history table, without move numbers. */
function movesPlayed(): string[] {
  return screen
    .queryAllByRole('cell')
    .map((cell) => cell.textContent)
    .filter((text) => text !== '' && !/^\d+\.$/.test(text))
}

function fenAfter(...moves: string[]): string {
  const game = new Chess()
  for (const move of moves) game.move(move)
  return game.fen()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  requestMove = vi.fn<Engine['requestMove']>()
  cancelPendingMove = vi.fn<Engine['cancelPendingMove']>()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('PlayPage', () => {
  describe('setup', () => {
    it('defaults to 3+2 with full clocks and no moves', () => {
      renderPage()

      expect(clock('w')).toBe('3:00')
      expect(clock('b')).toBe('3:00')
      expect(screen.getByText(/Оберіть параметри гри/)).toBeInTheDocument()
      expect(screen.getByText(/Ходів ще немає/)).toBeInTheDocument()
      expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    })

    it('opens custom settings for a time control without a quick preset', () => {
      renderPage({ state: { baseSeconds: 600, incrementSeconds: 0 } })

      expect(clock('w')).toBe('10:00')
      expect(screen.getByRole('radio', { name: 'Стандартний' })).toBeChecked()
      expect(screen.getByLabelText('Додавання (в сек.)')).toBeDisabled()
    })

    it('applies a quick preset to both clocks', () => {
      renderPage()
      click('(1+1) Куля')
      expect(clock('w')).toBe('1:00')
      expect(clock('b')).toBe('1:00')
    })

    it('applies custom base time, clamped to at least 10 seconds', () => {
      renderPage()
      click('Індивідуальне налаштування')
      const baseInput = screen.getByLabelText('Час (в секундах)')

      fireEvent.change(baseInput, { target: { value: '30' } })
      expect(clock('w')).toBe('0:30')

      fireEvent.change(baseInput, { target: { value: '5' } })
      expect(clock('w')).toBe('0:10')
    })

    it('zeroes the increment in standard mode', () => {
      renderPage()
      click('Індивідуальне налаштування')
      const incrementInput = screen.getByLabelText('Додавання (в сек.)')

      fireEvent.change(incrementInput, { target: { value: '7' } })
      expect(incrementInput).toHaveValue(7)

      fireEvent.click(screen.getByRole('radio', { name: 'Стандартний' }))
      expect(incrementInput).toHaveValue(0)
      expect(incrementInput).toBeDisabled()

      fireEvent.click(screen.getByRole('radio', { name: 'Фішера (з додаванням)' }))
      expect(incrementInput).toBeEnabled()
    })

    it('uses the active model and passes the chosen one to the engine', () => {
      const models = [
        makeModel(3, {}, { name: 'cnn-small', is_active: true }),
        makeModel(4, {}, { name: 'transformer' }),
      ]
      renderPage({ models })

      expect(engineOptions().modelId).toBe(3)
      expect(screen.getByText('Шаховий рушій (cnn-small)')).toBeInTheDocument()

      fireEvent.change(screen.getByLabelText('Модель нейронної мережі'), {
        target: { value: '4' },
      })
      expect(engineOptions().modelId).toBe(4)
    })

    it('keeps the model chosen on the models page', () => {
      renderPage({
        state: { engineType: 'mcts', modelId: 4 },
        models: [makeModel(3, {}, { is_active: true }), makeModel(4)],
      })
      expect(engineOptions().modelId).toBe(4)
    })

    it('disables models that are still downloading', () => {
      renderPage({
        models: [makeModel(3, {}, { is_active: true }), makeModel(4, {}, { available: false })],
      })

      expect(screen.getByRole('option', { name: /model_3/ })).toBeEnabled()
      expect(
        screen.getByRole('option', { name: 'Модель №4 (model_4) — завантажується' }),
      ).toBeDisabled()
    })

    it('shows a loading option while models load', () => {
      renderPage({ isLoadingModels: true })
      expect(screen.getByRole('option', { name: 'Завантаження моделей...' })).toBeInTheDocument()
    })

    it('hides model choice for minimax', () => {
      renderPage()
      fireEvent.change(screen.getByLabelText('Алгоритм'), { target: { value: 'minimax' } })

      expect(engineOptions().engineType).toBe('minimax')
      expect(screen.queryByLabelText('Модель нейронної мережі')).not.toBeInTheDocument()
      expect(screen.getByText('Мінімакс', { selector: 'div' })).toBeInTheDocument()
    })

    it('warns when the engine server is unreachable', () => {
      renderPage({ engine: { status: 'disconnected' } })
      expect(screen.getByText(/Немає з’єднання з сервером рушія/)).toBeInTheDocument()
      expect(screen.queryByText(/Оберіть параметри гри/)).not.toBeInTheDocument()
    })
  })

  describe('board orientation', () => {
    it('puts the player’s clock and bar at the bottom', () => {
      renderPage()
      expect(clockOrder()).toEqual(['ЧАС ЧОРНИХ', 'ЧАС БІЛИХ'])
      expect(barOrder()).toEqual(['⚫ Чорні', '⚪ Білі'])

      click('Грати за чорних')
      expect(boardOptions().boardOrientation).toBe('black')
      expect(clockOrder()).toEqual(['ЧАС БІЛИХ', 'ЧАС ЧОРНИХ'])
      expect(barOrder()).toEqual(['⚪ Білі', '⚫ Чорні'])
    })

    it('flips clocks and bars together with the board', () => {
      renderPage()
      click('Перевернути дошку')
      expect(boardOptions().boardOrientation).toBe('black')
      expect(clockOrder()).toEqual(['ЧАС БІЛИХ', 'ЧАС ЧОРНИХ'])
      expect(barOrder()).toEqual(['⚪ Білі', '⚫ Чорні'])
    })
  })

  describe('moves', () => {
    it('rejects moves before the game starts', () => {
      renderPage()
      expect(canDrag('wP')).toBe(false)
      expect(drop('e2', 'e4', 'wP')).toBe(false)
    })

    it('lets the player drag only their own pieces on their turn', () => {
      renderPage()
      click('Почати гру')
      expect(canDrag('wP')).toBe(true)
      expect(canDrag('bP')).toBe(false)

      drop('e2', 'e4', 'wP')
      expect(canDrag('wP')).toBe(false)
    })

    it('blocks dragging while the engine is thinking', () => {
      renderPage({ engine: { isThinking: true } })
      click('Почати гру')
      expect(canDrag('wP')).toBe(false)
    })

    it('sends the position to the engine after a legal move and applies its reply', () => {
      renderPage()
      click('Почати гру')

      expect(drop('e2', 'e4', 'wP')).toBe(true)
      expect(requestMove).toHaveBeenCalledWith(fenAfter('e4'), 180_000, 2_000)

      engineMoves('e7e5')
      expect(boardOptions().position).toBe(fenAfter('e4', 'e5'))
      expect(movesPlayed()).toEqual(['e4', 'e5'])
    })

    it('snaps back an illegal move', () => {
      renderPage()
      click('Почати гру')

      expect(drop('e2', 'e5', 'wP')).toBe(false)
      expect(drop('e2', '', 'wP')).toBe(false)
      expect(requestMove).not.toHaveBeenCalled()
    })

    it('ignores an illegal engine move', () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      renderPage()
      click('Почати гру')
      drop('e2', 'e4', 'wP')

      engineMoves('e2e4')

      expect(movesPlayed()).toEqual(['e4'])
      expect(consoleError).toHaveBeenCalled()
    })

    it('lets the engine move first when the player is black', () => {
      renderPage({ engine: { isThinking: true } })
      click('Грати за чорних')
      click('Почати гру')

      expect(requestMove).toHaveBeenCalledWith(DEFAULT_POSITION, 180_000, 2_000)
      expect(screen.getByText('Думає...')).toBeInTheDocument()
    })

    it('ignores engine moves after the game ended', () => {
      renderPage()
      click('Почати гру')
      drop('e2', 'e4', 'wP')
      click('Здатися')

      engineMoves('e7e5')

      expect(movesPlayed()).toEqual(['e4'])
    })
  })

  describe('clocks', () => {
    it('runs the clock of the side to move and adds the increment after each move', () => {
      renderPage()
      click('Почати гру')

      advance(1_000)
      expect(clock('w')).toBe('2:59')
      expect(clock('b')).toBe('3:00')

      drop('e2', 'e4', 'wP')
      expect(clock('w')).toBe('3:01')

      advance(500)
      expect(clock('b')).toBe('2:59')

      engineMoves('e7e5')
      expect(clock('b')).toBe('3:01')
    })

    it('catches up when the tab becomes visible again', () => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
      renderPage()
      click('Почати гру')

      // Moves the clock without firing the 100 ms interval, as in a throttled background tab
      vi.setSystemTime(Date.now() + 5_000)
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'))
      })

      expect(clock('w')).toBe('2:55')
    })

    it('ends the game as a loss when the player runs out of time', () => {
      renderPage({ state: { baseSeconds: 10, incrementSeconds: 0 } })
      click('Почати гру')

      advance(10_000)

      expect(screen.getByText('Час вичерпано! Рушій переміг.')).toBeInTheDocument()
      expect(clock('w')).toBe('0:00')
      expect(screen.getByRole('button', { name: 'Почати гру' })).toBeInTheDocument()
    })

    it('ends the game as a win when the engine runs out of time', () => {
      renderPage({ state: { baseSeconds: 10, incrementSeconds: 0 } })
      click('Почати гру')
      drop('e2', 'e4', 'wP')

      advance(10_000)

      expect(screen.getByText('Час вичерпано! Ви перемогли! 🎉')).toBeInTheDocument()
    })

    it('shows infinite clocks and gives the engine a fixed budget without a time limit', () => {
      renderPage()
      click('Індивідуальне налаштування')
      fireEvent.click(screen.getByRole('checkbox', { name: 'Без обмеження часу' }))
      expect(clock('w')).toBe('∞')

      click('Почати гру')
      advance(5_000)
      drop('e2', 'e4', 'wP')

      expect(clock('w')).toBe('∞')
      expect(requestMove).toHaveBeenCalledWith(fenAfter('e4'), 60_000, 0)
    })
  })

  describe('game end', () => {
    it('announces a win by checkmate and stops asking the engine', () => {
      renderPage()
      click('Почати гру')
      drop('e2', 'e4', 'wP')
      engineMoves('e7e5')
      drop('f1', 'c4', 'wB')
      engineMoves('b8c6')
      drop('d1', 'h5', 'wQ')
      engineMoves('g8f6')
      drop('h5', 'f7', 'wQ')

      expect(screen.getByText('Мат! Ви перемогли! 🎉')).toBeInTheDocument()
      expect(requestMove).toHaveBeenCalledTimes(3)
    })

    it('announces a loss when the engine checkmates', () => {
      renderPage()
      click('Почати гру')
      drop('f2', 'f3', 'wP')
      engineMoves('e7e5')
      drop('g2', 'g4', 'wP')
      engineMoves('d8h4')

      expect(screen.getByText('Мат! Рушій переміг.')).toBeInTheDocument()
    })

    it('ends the game when the player resigns', () => {
      renderPage()
      click('Почати гру')
      click('Здатися')

      expect(screen.getByText('Ви здалися. Рушій переміг.')).toBeInTheDocument()
      expect(cancelPendingMove).toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Здатися' })).toBeDisabled()
    })

    it('ends the game on an engine error, but only during a game', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      renderPage()

      act(() => {
        engineOptions().onError?.('model failed')
      })
      expect(screen.queryByText(/Помилка рушія/)).not.toBeInTheDocument()

      click('Почати гру')
      act(() => {
        engineOptions().onError?.('model failed')
      })
      expect(screen.getByText('Помилка рушія: model failed')).toBeInTheDocument()
    })

    it('resets the board, history and clocks for a new game', () => {
      renderPage()
      click('Почати гру')
      advance(2_000)
      drop('e2', 'e4', 'wP')

      click('Нова гра')

      expect(boardOptions().position).toBe(DEFAULT_POSITION)
      expect(movesPlayed()).toEqual([])
      expect(clock('w')).toBe('3:00')
      expect(cancelPendingMove).toHaveBeenCalled()
      expect(screen.getByRole('button', { name: 'Почати гру' })).toBeInTheDocument()
    })
  })
})
