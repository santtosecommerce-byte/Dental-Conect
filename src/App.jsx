import { useEffect, useState } from 'react'
import { supabase, configured } from './supabase'
import Patients from './Patients.jsx'
import Dashboard from './Dashboard.jsx'
import AgendaGrade from './components/AgendaGrade.jsx'
import DueReminders from './components/DueReminders.jsx'
import { Sidebar, BottomNav, NAV } from './components/Shell.jsx'
import { EmptyState } from './components/ui.jsx'
import Logo from './components/Logo.jsx'
import ThemeToggle from './components/ThemeToggle.jsx'
import InstalarApp from './components/InstalarApp.jsx'
import GlobalSearch from './components/GlobalSearch.jsx'
import Marketing from './components/Marketing.jsx'
import WhatsApp from './components/WhatsApp.jsx'
import Financeiro from './components/Financeiro.jsx'
import Notificacoes from './components/Notificacoes.jsx'
import LicencaAviso from './components/LicencaAviso.jsx'
import CadastroProfissional from './components/CadastroProfissional.jsx'
import Politica from './components/Politica.jsx'
import './styles.css'

const routeFromHash = () => {
  const h = location.hash.slice(1)
  return (NAV.some(n => n.id === h) || h === 'marketing') ? h : 'inicio'
}

function Login() {
  const [email, setEmail] = useState(''), [pass, setPass] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: pass })
    if (error) setErr('E-mail ou senha incorretos.')
    setBusy(false)
  }
  return (
    <div className="login-wrap">
      <ThemeToggle className="theme-login" />
      <InstalarApp />
      <form className="login card" onSubmit={submit}>
        <Logo size={240} full />
        <p className="muted center">Entre para acessar o consultório</p>
        <label>E-mail<input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" /></label>
        <label>Senha<span className="pass-wrap"><input type={showPass ? 'text' : 'password'} required value={pass} onChange={e => setPass(e.target.value)} autoComplete="current-password" /><button type="button" className="pass-eye" aria-label={showPass ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPass} onClick={() => setShowPass(v => !v)}>{showPass ? (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A10.4 10.4 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-2.6 3.2M6.6 6.7C3.9 8.4 2.5 12 2.5 12s3.5 6 9.5 6c1.6 0 3-.4 4.3-1" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg>
          ) : (
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.7"/></svg>
          )}</button></span></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn-gold wide" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)
  const [route, setRoute] = useState(routeFromHash())
  const [newPatientSignal, setNewPatientSignal] = useState(0)

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash())
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    if (!configured) { setSession(null); return }
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    // Proteção: encerra a sessão após 20 minutos sem uso (computador compartilhado, celular perdido)
    const LIMITE_MS = 20 * 60 * 1000
    let timer
    const reiniciar = () => { clearTimeout(timer); timer = setTimeout(() => supabase.auth.signOut(), LIMITE_MS) }
    const eventos = ['pointerdown', 'keydown', 'scroll', 'touchstart']
    eventos.forEach(ev => window.addEventListener(ev, reiniciar, { passive: true }))
    reiniciar()
    const vis = () => { if (document.visibilityState === 'visible') reiniciar() }
    document.addEventListener('visibilitychange', vis)
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!configured || !session) { setProfile(null); return }
    supabase.from('profiles').select('*').eq('id', session.user.id).single()
      .then(({ data }) => setProfile(data || { active: false }))
  }, [session])

  // Sem banco configurado: prévia em modo demonstração, sem login e sem gravação.
  if (!configured) return <Shell route={route} demo name="Ananda" />

  if (session === undefined || (session && !profile)) return <div className="center-msg">Carregando…</div>
  if (!session && window.location.hash === '#cadastro') return <CadastroProfissional />
  if (!session && window.location.hash === '#politica') return <Politica />
  if (!session) return <Login />
  if (!profile.active) return (
    <div className="center-msg">
      <EmptyState title="Acesso em análise" text="Seu usuário ainda não foi ativado. Fale com o administrador." />
      <button className="btn-ghost" onClick={() => supabase.auth.signOut()}>Sair</button>
    </div>
  )

  return <Shell route={route} role={profile.role} userId={session.user.id} name={profile.full_name?.split(' ')[0]}
                onSignOut={() => supabase.auth.signOut()} newPatientSignal={newPatientSignal}
                onNewPatient={() => { location.hash = 'pacientes'; setNewPatientSignal(s => s + 1) }} />
}

function Shell({ route, demo, role, userId, name, onSignOut, onNewPatient, newPatientSignal }) {
  const go = id => { location.hash = id }
  return (
    <div className="app">
      <Sidebar current={route} onNavigate={go} />
      <main className="content" id="main" tabIndex={-1}>
        {!demo && <LicencaAviso />}
        {!demo && <div className="topbar-acoes"><GlobalSearch /><Notificacoes /></div>}
        {route === 'inicio' && (
          <Dashboard demo={demo} name={name} onNewPatient={onNewPatient || (() => go('pacientes'))}
                     onNewAppointment={() => go('agenda')} onNavigate={go} />
        )}
        {route === 'pacientes' && (demo
          ? <EmptyState title="Pacientes" text="Conecte o banco de dados para cadastrar e buscar pacientes." />
          : <Patients key={newPatientSignal} role={role} userId={userId} />)}
        {route === 'agenda' && (demo
          ? <EmptyState title="Agenda" text="Conecte o banco de dados para criar compromissos e avisos." />
          : <AgendaGrade userId={userId} />)}
        {route === 'marketing' && (demo
          ? <EmptyState title="Marketing" text="Conecte o banco de dados para criar rascunhos." />
          : <Marketing role={role} />)}
        {route === 'whatsapp' && (demo
          ? <EmptyState title="WhatsApp" text="Conecte o banco de dados para usar a aba." />
          : <WhatsApp role={role} />)}
        {route === 'financeiro' && (demo
          ? <EmptyState title="Financeiro" text="Conecte o banco de dados para ver o financeiro." />
          : <Financeiro role={role} />)}
        {onSignOut && <button className="link signout" onClick={onSignOut}>Sair</button>}
      </main>
      {userId && <DueReminders userId={userId} />}
      <BottomNav current={route} />
    </div>
  )
}
