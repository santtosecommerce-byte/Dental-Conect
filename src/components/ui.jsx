import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'

export const Icon = ({ d, size = 20 }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} />
  </svg>
)

export function Card({ children, className = '', as: Tag = 'section', ...rest }) {
  return <Tag className={`card ${className}`} {...rest}>{children}</Tag>
}

export function CardTitle({ children, action }) {
  return (
    <header className="card-title">
      <h2>{children}</h2>
      {action}
    </header>
  )
}

export function Kpi({ icon, label, value, tone = 'teal', hint }) {
  return (
    <Card className={`kpi kpi-${tone}`}>
      <span className="kpi-icon">{icon}</span>
      <strong className="kpi-value">{value}</strong>
      <span className="kpi-label">{label}</span>
      {hint && <span className="kpi-hint">{hint}</span>}
    </Card>
  )
}

export function Pill({ tone = 'neutral', children }) {
  return <span className={`pill pill-${tone}`}>{children}</span>
}

export function EmptyState({ title, text }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  )
}

export function Modal({ title, onClose, children, footer }) {
  const panel = useRef(null)
  const titleId = useId()
  const overlayRef = useRef(null)
  // Só a área de rolagem da janela pode rolar. Qualquer outro toque é bloqueado, para não mover a página de trás.
  useEffect(() => {
    const el = overlayRef.current
    if (!el) return
    const bloquear = e => {
      const dentroDaJanela = e.target.closest && e.target.closest('.sheet-body')
      if (!dentroDaJanela) e.preventDefault()
    }
    el.addEventListener('touchmove', bloquear, { passive: false })
    return () => el.removeEventListener('touchmove', bloquear)
  }, [])
  // Trava a página de trás enquanto a janela está aberta (a rolagem fica só dentro da janela)
  useEffect(() => {
    const y = window.scrollY
    const b = document.body
    const antes = { position: b.style.position, top: b.style.top, width: b.style.width, overflow: b.style.overflow }
    b.style.position = 'fixed'; b.style.top = `-${y}px`; b.style.width = '100%'; b.style.overflow = 'hidden'
    b.classList.add('lock')
    return () => {
      b.style.position = antes.position; b.style.top = antes.top; b.style.width = antes.width; b.style.overflow = antes.overflow
      b.classList.remove('lock')
      window.scrollTo(0, y)
    }
  }, [])

  // Foco: só ao abrir a janela (não a cada digitação, que redesenha o formulário)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    const first = panel.current?.querySelector('input, select, textarea, button')
    first?.focus()
    const onKey = e => e.key === 'Escape' && onCloseRef.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return createPortal(
    <div ref={overlayRef} className="overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <section ref={panel} className="sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="sheet-grip" aria-hidden="true" />
        <h2 id={titleId}>{title}</h2>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </section>
    </div>,
    document.body
  )
}

export function BarChart({ data, label }) {
  const max = Math.max(1, ...data.map(d => d.confirmed + d.canceled))
  return (
    <figure className="chart" aria-label={label}>
      <div className="bars">
        {data.map(d => (
          <div key={d.label} className="bar-col" title={`${d.label}: ${d.confirmed} confirmadas, ${d.canceled} canceladas`}>
            <div className="bar-stack" style={{ height: `${((d.confirmed + d.canceled) / max) * 100}%` }}>
              {d.canceled > 0 && <i className="bar-cancel" style={{ flexGrow: d.canceled }} />}
              <i className="bar-ok" style={{ flexGrow: d.confirmed || 0.001 }} />
            </div>
            <span className="axis">{d.label}</span>
          </div>
        ))}
      </div>
      <figcaption className="legend"><span><i className="dot ok" />Confirmadas</span><span><i className="dot cancel" />Canceladas</span></figcaption>
    </figure>
  )
}

export function LineChart({ data, format }) {
  const max = Math.max(1, ...data.map(d => d.value))
  const pts = data.map((d, i) => [(i / (data.length - 1)) * 300 + 10, 110 - (d.value / max) * 90])
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')
  const last = data[data.length - 1]
  return (
    <figure className="chart" aria-label="Faturamento mensal">
      <svg viewBox="0 0 320 140" className="line" role="img">
        <defs>
          <linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4c8790" stopOpacity=".3" />
            <stop offset="1" stopColor="#4c8790" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${path} L310 120 L10 120 Z`} fill="url(#lineFill)" />
        <path d={path} fill="none" stroke="#4c8790" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="5" fill="#c5a36b" />
        {data.map((d, i) => (
          <text key={d.label} x={pts[i][0]} y="136" textAnchor="middle" className="axis-svg">{d.label}</text>
        ))}
      </svg>
      <figcaption className="line-total">{format(last.value)}<span> no mês atual</span></figcaption>
    </figure>
  )
}

export function Skeleton({ rows = 3 }) {
  return (
    <div className="skeleton" role="status" aria-label="Carregando">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="sk-row"><i className="sk-dot" /><span><i className="sk-line w1" /><i className="sk-line w2" /></span></div>
      ))}
    </div>
  )
}
