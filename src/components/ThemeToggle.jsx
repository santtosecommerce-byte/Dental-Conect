import { useState } from 'react'
import { applyTheme, getTheme } from '../theme.js'

const SUN = 'M12 4V2M12 22v-2M4.9 4.9 3.5 3.5M20.5 20.5l-1.4-1.4M4 12H2M22 12h-2M4.9 19.1 3.5 20.5M20.5 3.5l-1.4 1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z'
const MOON = 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'

export default function ThemeToggle({ className = '' }) {
  const [t, setT] = useState(getTheme())
  const next = t === 'dark' ? 'light' : 'dark'
  return (
    <button type="button" className={`theme-toggle ${className}`}
      aria-label={next === 'dark' ? 'Ativar tema escuro' : 'Ativar tema claro'}
      onClick={() => { applyTheme(next); setT(next) }}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d={t === 'dark' ? SUN : MOON} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{t === 'dark' ? 'Claro' : 'Escuro'}</span>
    </button>
  )
}
