import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ModelDetailsModal } from '../../components/ModelDetailsModal/ModelDetailsModal'
import { useModels } from '../../hooks/useModels'
import type { NNModel } from '../../types/model'
import {
  formatDecimalMetric,
  formatPercentMetric,
  parseModelDetails,
  toPercentValue,
} from '../../utils/modelFormat'
import { cx } from '../../utils/cx'
import styles from './ModelsPage.module.css'

type SortField = 'none' | 'top1' | 'mae'

const SORT_OPTIONS = [
  { field: 'top1', label: 'Точністю Top-1' },
  { field: 'mae', label: 'Значенням MAE' },
] as const

export function ModelsPage() {
  const { models, isLoading, error } = useModels(100)

  const [minTop1, setMinTop1] = useState<string>('0')
  const [maxMae, setMaxMae] = useState<string>('1')
  const [sortBy, setSortBy] = useState<SortField>('none')
  const [page, setPage] = useState(1)
  const [selectedModel, setSelectedModel] = useState<NNModel | null>(null)

  const pageSize = 6

  const entries = useMemo(
    () => models.map((model) => ({ model, details: parseModelDetails(model.details) })),
    [models],
  )

  const filteredModels = useMemo(() => {
    const minPct = Number(minTop1)
    const maxMaeVal = Number(maxMae)
    const enforceMinTop1 = minTop1.trim() !== '' && !Number.isNaN(minPct) && minPct > 0
    const isMaxMaeSet = maxMae.trim() !== '' && !Number.isNaN(maxMaeVal)

    const items = entries.filter(({ details }) => {
      const top1Pct = toPercentValue(details.test_top1)
      if (enforceMinTop1 && (top1Pct === null || top1Pct < minPct)) {
        return false
      }
      if (!isMaxMaeSet) return true
      const { mae } = details
      // With MAE: keep if within the limit. Without MAE: keep only when the filter is off (max >= 1)
      return typeof mae === 'number' && mae > 0 ? mae <= maxMaeVal : maxMaeVal >= 1
    })

    if (sortBy === 'top1') {
      items.sort((a, b) => {
        const av = toPercentValue(a.details.test_top1) ?? -1
        const bv = toPercentValue(b.details.test_top1) ?? -1
        return bv - av
      })
    } else if (sortBy === 'mae') {
      items.sort((a, b) => {
        const am = a.details.mae
        const bm = b.details.mae
        const av = typeof am === 'number' && am > 0 ? am : Number.POSITIVE_INFINITY
        const bv = typeof bm === 'number' && bm > 0 ? bm : Number.POSITIVE_INFINITY
        return av - bv
      })
    }

    return items
  }, [entries, maxMae, minTop1, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredModels.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const paginatedModels = filteredModels.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const handleResetFilters = () => {
    setMinTop1('0')
    setMaxMae('1')
    setSortBy('none')
    setPage(1)
  }

  const closeModal = useCallback(() => setSelectedModel(null), [])

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>Моделі нейронних мереж</h1>
        <p className={styles.subtitle}>
          Фільтруйте моделі за метриками якості, переглядайте архітектуру та обирайте суперника для
          гри.
        </p>
      </div>

      {/* Filter & Sort Panel (Figure 5.8) */}
      <div className={styles.filterPanel}>
        <div className={styles.filterControls}>
          <label className={styles.filterField}>
            <span className={styles.filterLabel}>Мін. точність Top-1 (%):</span>
            <input
              type="number"
              min={0}
              max={100}
              step="0.1"
              className={styles.filterInput}
              value={minTop1}
              onChange={(e) => {
                setMinTop1(e.target.value)
                setPage(1)
              }}
            />
          </label>

          <label className={styles.filterField}>
            <span className={styles.filterLabel}>Макс. значення MAE:</span>
            <input
              type="number"
              min={0}
              max={10}
              step="0.01"
              className={styles.filterInput}
              value={maxMae}
              onChange={(e) => {
                setMaxMae(e.target.value)
                setPage(1)
              }}
            />
          </label>

          <div className={styles.sortGroup}>
            <span className={styles.filterLabel}>Сортувати за:</span>
            {SORT_OPTIONS.map(({ field, label }) => (
              <button
                key={field}
                type="button"
                className={cx(styles.sortButton, sortBy === field && styles.sortButtonActive)}
                onClick={() => {
                  setSortBy((s) => (s === field ? 'none' : field))
                  setPage(1)
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button type="button" className={styles.resetButton} onClick={handleResetFilters}>
          Скинути фільтри
        </button>
      </div>

      {isLoading ? (
        <div className={styles.stateMessage}>Завантаження моделей із сервера...</div>
      ) : error ? (
        <div className={cx(styles.stateMessage, styles.errorMessage)}>
          {error}
          <div className={styles.stateHint}>
            Переконайтеся, що Go-сервер запущено на порту 8080.
          </div>
        </div>
      ) : filteredModels.length === 0 ? (
        <div className={styles.stateMessage}>Моделей за вибраними критеріями не знайдено.</div>
      ) : (
        <>
          <div className={styles.grid}>
            {paginatedModels.map(({ model: m, details }) => {
              const tr = details.transformer
              const cnn = details.cnn

              const archSummary = tr
                ? `D-Model: ${tr.d_model} | Шари: ${tr.num_layers} | К-сть голів: ${tr.nhead}`
                : cnn
                  ? `Фільтри: ${cnn.filters} | Залиш. блоки: ${cnn.res_blocks} | SE-блоки: ${cnn.se_blocks ? 'Так' : 'Ні'}`
                  : 'Натренована нейромережева модель для оцінки позицій у MCTS.'

              return (
                <article key={m.id} className={styles.card}>
                  <button
                    type="button"
                    className={styles.cardSummaryButton}
                    onClick={() => setSelectedModel(m)}
                  >
                    <div className={styles.cardTitle}>
                      <span>Модель #{m.id}</span>
                      <span className={styles.cardBadge}>{m.name || `ID: ${m.id}`}</span>
                    </div>

                    {!m.available && <span className={styles.pendingBadge}>Завантажується…</span>}

                    <div className={styles.metricsGrid}>
                      <div className={styles.metricItem}>
                        <span className={styles.metricLabel}>Точність Top-1</span>
                        <span className={styles.metricValue}>
                          {formatPercentMetric(details.test_top1)}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricLabel}>Точність Top-5</span>
                        <span className={styles.metricValue}>
                          {formatPercentMetric(details.test_top5)}
                        </span>
                      </div>
                      <div className={styles.metricItem}>
                        <span className={styles.metricLabel}>Значення MAE</span>
                        <span className={styles.metricValue}>
                          {formatDecimalMetric(details.mae, 4)}
                        </span>
                      </div>
                    </div>

                    <div className={styles.cardDetails}>{archSummary}</div>
                  </button>

                  <div className={styles.cardActions}>
                    {m.available ? (
                      <Link
                        to="/play"
                        state={{ engineType: 'mcts', modelId: m.id }}
                        className={styles.playButton}
                      >
                        Грати з моделлю
                      </Link>
                    ) : (
                      <button type="button" className={styles.playButton} disabled>
                        Модель завантажується
                      </button>
                    )}
                    <button
                      type="button"
                      className={styles.detailsButton}
                      onClick={() => setSelectedModel(m)}
                    >
                      Деталі
                    </button>
                  </div>
                </article>
              )
            })}
          </div>

          {filteredModels.length > pageSize && (
            <div className={styles.pagination}>
              <button
                type="button"
                className={styles.pageButton}
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Попередня
              </button>
              <span className={styles.pageInfo}>
                Сторінка {currentPage} з {totalPages} (знайдено моделей: {filteredModels.length})
              </span>
              <button
                type="button"
                className={styles.pageButton}
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Наступна
              </button>
            </div>
          )}
        </>
      )}

      <ModelDetailsModal model={selectedModel} onClose={closeModal} />
    </div>
  )
}
