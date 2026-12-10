import { NavLink } from 'react-router-dom'
import { cx } from '../../utils/cx'
import styles from './Navbar.module.css'

const NAV_LINKS = [
  { to: '/', label: 'Головна', end: true },
  { to: '/play', label: 'Грати' },
  { to: '/models', label: 'Моделі' },
]

export function Navbar() {
  return (
    <nav className={styles.navbar}>
      <NavLink to="/" className={styles.brand}>
        <span className={styles.brandIcon}>♟</span>
        <span>Шаховий рушій</span>
      </NavLink>

      <ul className={styles.navLinks}>
        {NAV_LINKS.map(({ to, label, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) => cx(styles.navLink, isActive && styles.activeNavLink)}
            >
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
