import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { makeModel } from '../../test/fixtures'
import type { NNModel } from '../../types/model'
import { ModelDetailsModal } from './ModelDetailsModal'

const TRANSFORMER_MODEL = makeModel(1, {
  test_top1: 0.612,
  mae: 0.1234,
  transformer: {
    input_dim: 20,
    d_model: 256,
    nhead: 8,
    num_layers: 6,
    feedforward_mult: 4,
    dropout: 0.1,
  },
  training_meta: {
    batch_size: 512,
    epochs: 10,
    max_lr: 0.001,
    min_lr: 0.00001,
    dataset_size: 1_000_000,
    validation_split: 0.1,
    weight_decay: 0.01,
  },
})

function renderModal(model: NNModel | null, onClose = vi.fn()) {
  const view = render(
    <MemoryRouter>
      <ModelDetailsModal model={model} onClose={onClose} />
    </MemoryRouter>,
  )
  return { ...view, onClose }
}

/** Returns the value shown next to a spec label, such as "D-Model". */
function specValue(label: string): string | null | undefined {
  return screen.getByText(`${label}:`).nextElementSibling?.textContent
}

describe('ModelDetailsModal', () => {
  it('renders nothing without a model', () => {
    renderModal(null)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows transformer architecture, training settings and metrics', () => {
    renderModal(TRANSFORMER_MODEL)

    expect(screen.getByRole('heading', { name: 'Модель #1' })).toBeInTheDocument()
    expect(screen.getByText('Архітектура трансформера')).toBeInTheDocument()
    expect(specValue('D-Model')).toBe('256')
    expect(specValue('Рівень dropout')).toBe('0.1')
    expect(specValue('Епохи')).toBe('10')
    expect(specValue('Точність Top-1')).toBe('61.2%')
    expect(specValue('Значення MAE')).toBe('0.1234')
    expect(specValue('Втрати Policy')).toBe('—')
  })

  it('shows CNN architecture', () => {
    renderModal(makeModel(2, { cnn: { filters: 128, res_blocks: 10, se_blocks: false } }))

    expect(screen.getByText('Архітектура згорткової мережі')).toBeInTheDocument()
    expect(specValue('Фільтри')).toBe('128')
    expect(specValue('SE-блоки')).toBe('Ні')
  })

  it('falls back to generic parameters and an id-based name', () => {
    renderModal(makeModel(5, {}, { name: '' }))

    expect(screen.getByText('Параметри моделі')).toBeInTheDocument()
    expect(specValue('Ідентифікатор')).toBe('model_5')
  })

  it.each([
    ['Escape', async () => userEvent.keyboard('{Escape}')],
    [
      'the close button',
      async () => userEvent.click(screen.getByRole('button', { name: 'Закрити' })),
    ],
    [
      'the backdrop',
      async () => {
        const backdrop = screen.getByRole('dialog').parentElement
        if (!backdrop) throw new Error('dialog has no backdrop')
        await userEvent.click(backdrop)
      },
    ],
  ])('closes on %s', async (_name, close) => {
    const { onClose } = renderModal(TRANSFORMER_MODEL)
    await close()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('stays open when clicking inside the dialog', async () => {
    const { onClose } = renderModal(TRANSFORMER_MODEL)
    await userEvent.click(screen.getByRole('heading', { name: 'Модель #1' }))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('locks page scroll while open and restores it after closing', async () => {
    document.body.style.overflow = 'auto'
    const onClose = vi.fn()
    const { rerender } = renderModal(TRANSFORMER_MODEL, onClose)
    expect(document.body.style.overflow).toBe('hidden')

    rerender(
      <MemoryRouter>
        <ModelDetailsModal model={null} onClose={onClose} />
      </MemoryRouter>,
    )
    expect(document.body.style.overflow).toBe('auto')

    await userEvent.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('blocks playing a model that is still downloading', () => {
    renderModal(makeModel(1, {}, { available: false }))

    expect(screen.getByRole('button', { name: 'Модель завантажується' })).toBeDisabled()
    expect(screen.queryByRole('link', { name: 'Грати з моделлю' })).not.toBeInTheDocument()
  })
})
