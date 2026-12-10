import { useNavigate } from 'react-router-dom'
import { HOME_TIME_PRESETS, type HomeTimePreset } from '../../constants/timeControls'
import styles from './HomePage.module.css'

export function HomePage() {
  const navigate = useNavigate()

  const handleSelectPreset = (preset: HomeTimePreset) => {
    void navigate('/play', {
      state: {
        baseSeconds: preset.baseSeconds,
        incrementSeconds: preset.incrementSeconds,
      },
    })
  }

  return (
    <div className={styles.container}>
      <section className={styles.card}>
        <h1 className={styles.heroTitle}>Кинь виклик шаховому рушію!</h1>
        <p className={styles.heroSubtitle}>
          Киньте собі виклик та перевірте свої вміння проти шахового рушія на основі дерева пошуку
          Монте-Карло та нейромережевих моделей.
        </p>
      </section>

      <section className={styles.card}>
        <h2 className={styles.sectionTitle}>Виберіть контроль часу</h2>
        <div className={styles.presetsGrid}>
          {HOME_TIME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={styles.presetCard}
              onClick={() => handleSelectPreset(preset)}
            >
              <span className={styles.presetTime}>{preset.id}</span>
              <span className={styles.presetCategory}>{preset.category}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
