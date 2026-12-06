import Logo from './Logo.jsx'
import { Icon } from './ui.jsx'
import ThemeToggle from './ThemeToggle.jsx'

export const PATHS = {
  marketing: 'M3 10v4a1 1 0 0 0 1 1h2l5 4V5L6 9H4a1 1 0 0 0-1 1zM15 9.5a3.5 3.5 0 0 1 0 5M18.5 6.5a8 8 0 0 1 0 11',
  inicio: 'M3 12l9-8 9 8M5 10v10h14V10',
  pacientes: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5M17 5a3.5 3.5 0 010 6.5M19 15c2 .7 3 2.3 3 5',
  agenda: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  whatsapp: 'M4 20l1.5-4.5A8 8 0 1112 20a8 8 0 01-3.5-.8z',
  financeiro: 'M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2',
  bell: 'M6 16V11a6 6 0 1112 0v5l1.5 2h-15zM10 20a2 2 0 004 0',
}

export const NAV = [
  { id: 'inicio', label: 'Início' },
  { id: 'pacientes', label: 'Pacientes' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'whatsapp', label: 'WhatsApp', soon: true },
  { id: 'financeiro', label: 'Financeiro', soon: true },
]

export function Sidebar({ current, onNavigate }) {
  return (
    <aside className="sidebar" aria-label="Menu principal">
      <div className="brand">
        <Logo size={58} />
        <div><b>Dra. Ananda Faria</b><small>ODONTOLOGIA</small></div>
      </div>
      <nav>
        {NAV.map(n => (
          <a key={n.id} href={`#${n.id}`} aria-current={current === n.id ? 'page' : undefined}
             className={current === n.id ? 'on' : ''} data-soon={n.soon ? 'em breve' : undefined}>
            <Icon d={PATHS[n.id]} />{n.label}
          </a>
        ))}
      </nav>
      <div className="sidebar-foot"><span>Dental Connect</span><ThemeToggle className="theme-side" /></div>
    </aside>
  )
}

export function BottomNav({ current }) {
  return (
    <nav className="bottom-nav" aria-label="Navegação">
      {NAV.map(n => (
        <a key={n.id} href={`#${n.id}`} aria-current={current === n.id ? 'page' : undefined}
           className={current === n.id ? 'on' : ''}>
          <Icon d={PATHS[n.id]} />
          <span>{n.label}</span>
        </a>
      ))}
    </nav>
  )
}

export function Header({ name, date, greeting, onBell, badge, children }) {
  return (
    <header className="page-head">
      <div>
        <small className="date">{date}</small>
        <h1>{greeting}{name ? `, ${name}` : ''}</h1>
      </div>
      <div className="head-actions">
        <ThemeToggle className="theme-head" />
        <button className="icon-btn" aria-label="Notificações" onClick={onBell}>
          <Icon d={PATHS.bell} />{badge && <span className="badge" />}
        </button>
        {children}
      </div>
    </header>
  )
}
