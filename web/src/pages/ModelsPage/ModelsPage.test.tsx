import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { useModels } from '../../hooks/useModels'
import { makeModel } from '../../test/fixtures'
import { readLocation, renderWithRouter } from '../../test/router'
import type { NNModel } from '../../types/model'
import { ModelsPage } from './ModelsPage'

vi.mock('../../hooks/useModels', () => ({ useModels: vi.fn() }))

// Top-1: 60%, 40%, 50%; MAE: 0.2, 0.1, none. Model 3 arrives as a JSON string, as the API may send it.
const MODELS = [
  makeModel(1, {
    test_top1: 0.6,
    mae: 0.2,
    transformer: {
      input_dim: 20,
      d_model: 256,
      nhead: 8,
      num_layers: 6,
      feedforward_mult: 4,
      dropout: 0.1,
    },
  }),
  makeModel(2, {
    test_top1: 0.4,
    mae: 0.1,
    cnn: { filters: 128, res_blocks: 10, se_blocks: true },
  }),
  makeModel(3, '{"test_top1":0.5}'),
]

function renderPage(
  models: NNModel[] = MODELS,
  state: { isLoading?: boolean; error?: string } = {},
) {
  vi.mocked(useModels).mockReturnValue({
    models,
    isLoading: state.isLoading ?? false,
    error: state.error ?? null,
  })
  renderWithRouter(<ModelsPage />, '/models')
  return userEvent.setup()
}

/** Returns the ids of the model cards currently shown, in order. */
function visibleIds(): number[] {
  return screen.queryAllByRole('article').map((card) =>
    Number(
      within(card)
        .getByText(/^Модель #\d+$/)
        .textContent.slice('Модель #'.length),
    ),
  )
}

const minTop1Input = () => screen.getByRole('spinbutton', { name: /Мін. точність Top-1/ })
const maxMaeInput = () => screen.getByRole('spinbutton', { name: /Макс. значення MAE/ })

describe('ModelsPage', () => {
  it('shows a loading message', () => {
    renderPage([], { isLoading: true })
    expect(screen.getByText('Завантаження моделей із сервера...')).toBeInTheDocument()
  })

  it('shows the error with a hint', () => {
    renderPage([], { error: 'HTTP 500: Не вдалося завантажити моделі' })
    expect(screen.getByText(/HTTP 500/)).toBeInTheDocument()
    expect(screen.getByText(/Go-сервер запущено/)).toBeInTheDocument()
  })

  it('shows every model with its architecture summary', () => {
    renderPage()

    expect(visibleIds()).toEqual([1, 2, 3])
    expect(screen.getByText('D-Model: 256 | Шари: 6 | К-сть голів: 8')).toBeInTheDocument()
    expect(screen.getByText('Фільтри: 128 | Залиш. блоки: 10 | SE-блоки: Так')).toBeInTheDocument()
    expect(screen.getByText(/Натренована нейромережева модель/)).toBeInTheDocument()
  })

  it('filters by minimum Top-1 accuracy', async () => {
    const user = renderPage()
    await user.clear(minTop1Input())
    await user.type(minTop1Input(), '45')
    expect(visibleIds()).toEqual([1, 3])
  })

  it('filters by maximum MAE and hides models without MAE', async () => {
    const user = renderPage()
    await user.clear(maxMaeInput())
    await user.type(maxMaeInput(), '0.15')
    expect(visibleIds()).toEqual([2])
  })

  it('shows a message when no model matches', async () => {
    const user = renderPage()
    await user.clear(minTop1Input())
    await user.type(minTop1Input(), '99')
    expect(screen.getByText('Моделей за вибраними критеріями не знайдено.')).toBeInTheDocument()
  })

  it('sorts by Top-1 and turns sorting off on a second click', async () => {
    const user = renderPage()
    const sortButton = screen.getByRole('button', { name: 'Точністю Top-1' })

    await user.click(sortButton)
    expect(visibleIds()).toEqual([1, 3, 2])

    await user.click(sortButton)
    expect(visibleIds()).toEqual([1, 2, 3])
  })

  it('sorts by MAE with models without MAE last', async () => {
    const user = renderPage()
    await user.click(screen.getByRole('button', { name: 'Значенням MAE' }))
    expect(visibleIds()).toEqual([2, 1, 3])
  })

  it('resets filters and sorting', async () => {
    const user = renderPage()
    await user.clear(minTop1Input())
    await user.type(minTop1Input(), '45')
    await user.click(screen.getByRole('button', { name: 'Значенням MAE' }))

    await user.click(screen.getByRole('button', { name: 'Скинути фільтри' }))

    expect(visibleIds()).toEqual([1, 2, 3])
    expect(minTop1Input()).toHaveValue(0)
    expect(maxMaeInput()).toHaveValue(1)
  })

  it('paginates more than six models', async () => {
    const user = renderPage(Array.from({ length: 7 }, (_, i) => makeModel(i + 1)))
    const prev = screen.getByRole('button', { name: 'Попередня' })
    const next = screen.getByRole('button', { name: 'Наступна' })

    expect(visibleIds()).toEqual([1, 2, 3, 4, 5, 6])
    expect(screen.getByText('Сторінка 1 з 2 (знайдено моделей: 7)')).toBeInTheDocument()
    expect(prev).toBeDisabled()

    await user.click(next)
    expect(visibleIds()).toEqual([7])
    expect(next).toBeDisabled()

    await user.click(prev)
    expect(visibleIds()).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('hides pagination for six models or fewer', () => {
    renderPage()
    expect(screen.queryByText(/^Сторінка/)).not.toBeInTheDocument()
  })

  it('opens and closes the details modal', async () => {
    const user = renderPage()
    const [firstCard] = screen.getAllByRole('article')
    if (!firstCard) throw new Error('no model cards rendered')

    await user.click(within(firstCard).getByRole('button', { name: 'Деталі' }))
    expect(screen.getByRole('dialog', { name: 'Модель #1' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Закрити' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('starts a game against the chosen model', async () => {
    const user = renderPage()
    const [firstCard] = screen.getAllByRole('article')
    if (!firstCard) throw new Error('no model cards rendered')

    await user.click(within(firstCard).getByRole('link', { name: 'Грати з моделлю' }))

    expect(readLocation()).toEqual({ pathname: '/play', state: { engineType: 'mcts', modelId: 1 } })
  })

  it('marks a model that is still downloading and blocks playing it', () => {
    renderPage([makeModel(1), makeModel(2, {}, { available: false })])
    const [ready, pending] = screen.getAllByRole('article')
    if (!ready || !pending) throw new Error('expected two model cards')

    expect(within(ready).queryByText('Завантажується…')).not.toBeInTheDocument()
    expect(within(pending).getByText('Завантажується…')).toBeInTheDocument()
    expect(within(pending).getByRole('button', { name: 'Модель завантажується' })).toBeDisabled()
    expect(within(pending).queryByRole('link', { name: 'Грати з моделлю' })).not.toBeInTheDocument()
  })
})
