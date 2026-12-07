import { useEffect, useState } from 'react'
import { somLigado, definirSom } from '../sound.js'

// Interruptor do sinal sonoro: desligado por padrão, guardado no aparelho.
export default function SomToggle() {
  const [on, setOn] = useState(somLigado())
  useEffect(() => {
    const h = () => setOn(somLigado())
    window.addEventListener('dc-som-mudou', h)
    return () => window.removeEventListener('dc-som-mudou', h)
  }, [])
  return (
    <button type="button" className="icon-btn som-toggle" aria-pressed={on}
      aria-label={on ? 'Desligar sinal sonoro' : 'Ligar sinal sonoro'}
      title={on ? 'Som ligado' : 'Som desligado'}
      onClick={() => definirSom(!on)}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 5L6 9H3v6h3l5 4V5z" />
        {on ? <path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" /> : <path d="M16 9l5 6M21 9l-5 6" />}
      </svg>
    </button>
  )
}
