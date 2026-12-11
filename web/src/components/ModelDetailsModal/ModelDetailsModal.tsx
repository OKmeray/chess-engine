import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import type { NNModel } from '../../types/model'
import {
  formatDecimalMetric,
  formatPercentMetric,
  parseModelDetails,
} from '../../utils/modelFormat'
import styles from './ModelDetailsModal.module.css'

interface ModelDetailsModalProps {
  model: NNModel | null
  onClose: () => void
}

interface SpecRow {
  label: string
  value: string | number
}

const MOVE_SPACE_SIZE = 4864

export function ModelDetailsModal({ model, onClose }: ModelDetailsModalProps) {
  useEffect(() => {
    if (!model) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [model, onClose])

  if (!model) return null

  const details = parseModelDetails(model.details)
  const tr = details.transformer
  const cnn = details.cnn
  const meta = details.training_meta

  const archTitle = cnn
    ? 'Архітектура згорткової мережі'
    : tr
      ? 'Архітектура трансформера'
      : 'Параметри моделі'

  const archRows: SpecRow[] = [{ label: 'Ідентифікатор', value: model.name || `model_${model.id}` }]

  if (tr) {
    archRows.push(
      { label: 'D-Model', value: tr.d_model },
      { label: 'Кількість голів', value: tr.nhead },
      { label: 'Кількість шарів', value: tr.num_layers },
      { label: 'Множник FF', value: tr.feedforward_mult },
      { label: 'Вхідний вимір', value: tr.input_dim },
      { label: 'Простір ходів', value: MOVE_SPACE_SIZE },
    )
  } else if (cnn) {
    archRows.push(
      { label: 'Фільтри', value: cnn.filters },
      { label: 'Залишкові блоки', value: cnn.res_blocks },
      { label: 'SE-блоки', value: cnn.se_blocks ? 'Так' : 'Ні' },
      { label: 'Простір ходів', value: MOVE_SPACE_SIZE },
    )
  }

  if (meta) {
    archRows.push(
      { label: 'Розмір пакетів', value: meta.batch_size },
      { label: 'Епохи', value: meta.epochs },
      { label: 'Базовий LR', value: meta.max_lr },
      { label: 'Мін. LR', value: meta.min_lr },
      { label: 'Розмір вибірки', value: meta.dataset_size.toLocaleString('uk-UA') },
    )
  }

  if (tr) {
    archRows.push({ label: 'Рівень dropout', value: tr.dropout })
  }

  const metricRows: SpecRow[] = [
    { label: 'Втрати Policy', value: formatDecimalMetric(details.test_policy, 4) },
    { label: 'Втрати Value', value: formatDecimalMetric(details.test_value, 4) },
    { label: 'Значення MAE', value: formatDecimalMetric(details.mae, 4) },
    { label: 'Точність Top-1', value: formatPercentMetric(details.test_top1) },
    { label: 'Точність Top-3', value: formatPercentMetric(details.test_top3) },
    { label: 'Точність Top-5', value: formatPercentMetric(details.test_top5) },
  ]

  return (
    <div className={styles.backdrop} onClick={onClose} role="presentation">
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="model-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <h2 id="model-modal-title" className={styles.modalTitle}>
            Модель #{model.id}
          </h2>
          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Закрити"
          >
            ×
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.column}>
            <h3 className={styles.columnTitle}>{archTitle}</h3>
            <SpecList rows={archRows} />
          </div>

          <div className={styles.column}>
            <h3 className={styles.columnTitle}>Показники ефективності</h3>
            <SpecList rows={metricRows} />
          </div>
        </div>

        <div className={styles.modalFooter}>
          {model.available ? (
            <Link
              to="/play"
              state={{ engineType: 'mcts', modelId: model.id }}
              className={styles.playButton}
            >
              Грати з моделлю
            </Link>
          ) : (
            <button type="button" className={styles.playButton} disabled>
              Модель завантажується
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function SpecList({ rows }: { rows: SpecRow[] }) {
  return (
    <div className={styles.specList}>
      {rows.map((row) => (
        <div key={row.label} className={styles.specRow}>
          <span className={styles.specLabel}>
            <span className={styles.infoIcon} aria-hidden="true">
              i
            </span>
            {row.label}:
          </span>
          <span className={styles.specValue}>{row.value}</span>
        </div>
      ))}
    </div>
  )
}
