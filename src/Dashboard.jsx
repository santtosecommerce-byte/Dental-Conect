import { useEffect, useMemo, useState } from 'react'
import { supabase, configured } from './supabase'
import { loadDay } from './agenda.js'
import Analytics from './components/Analytics.jsx'
import Aniversariantes from './components/Aniversariantes.jsx'
import { Card, CardTitle, Kpi, Pill, EmptyState, BarChart, LineChart, Icon, Skeleton } from './components/ui.jsx'
import { Header, PATHS } from './components/Shell.jsx'


// Dados de demonstração: aparecem só com o aviso "Demonstração" no topo.
const DEMO = {
  today: [
    { time: '08:30', name: 'Marina Albuquerque', proc: 'Limpeza', status: 'confirmada' },
    { time: '10:00', name: 'Paulo Nogueira', proc: 'Clareamento', status: 'confirmada' },
    { time: '11:30', name: 'Beatriz Matos', proc: 'Manutenção ortodôntica', status: 'pendente' },
    { time: '14:00', name: 'Camila Duarte', proc: 'Implante', status: 'confirmada' },
  ],
  returns: [
    { name: 'Camila Duarte', reason: 'Retorno de implante', due: 'Atrasado', tone: 'warn' },
    { name: 'Roberto Tavares', reason: 'Manutenção ortodôntica', due: 'Em 3 dias', tone: 'ok' },
    { name: 'Marina Albuquerque', reason: 'Limpeza semestral', due: 'Em 12 dias', tone: 'neutral' },
  ],
  weekly: [
    { label: 'Seg', confirmed: 8, canceled: 1 }, { label: 'Ter', confirmed: 6, canceled: 0 },
    { label: 'Qua', confirmed: 9, canceled: 2 }, { label: 'Qui', confirmed: 7, canceled: 1 },
    { label: 'Sex', confirmed: 5, canceled: 0 }, { label: 'Sáb', confirmed: 3, canceled: 0 },
  ],
  revenue: [
    { label: 'Jun', value: 24 }, { label: 'Jul', value: 29 }, { label: 'Ago', value: 27 },
    { label: 'Set', value: 33 }, { label: 'Out', value: 35 }, { label: 'Nov', value: 38.4 },
  ],
  activity: [
    'Maria Clara confirmou a consulta de amanhã',
    'Novo paciente cadastrado: Roberto Tavares',
    'Pagamento recebido: R$ 450,00',
    'Lembretes de limpeza enviados a 12 pacientes',
  ],
  alerts: [
    { label: 'Limpezas a vencer', value: 7, pct: 58 },
    { label: 'Manutenções ortodônticas', value: 4, pct: 33 },
  ],
  stats: { todayCount: 4, activePatients: 312, returnsPending: 18, monthRevenue: 'R$ 38,4 mil' },
}

const EMPTY = {
  today: [], returns: [], weekly: [], revenue: [], activity: [], alerts: [],
  stats: { todayCount: 0, activePatients: 0, returnsPending: 0, monthRevenue: '–' },
}

const money = v => `R$ ${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
const hhmm = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

export default function Dashboard({ demo, name, onNewPatient, onNewAppointment, onNavigate }) {
  const [data, setData] = useState(demo ? DEMO : EMPTY)
  const [loading, setLoading] = useState(!demo && configured)
  const [error, setError] = useState('')

  useEffect(() => {
    if (demo || !configured) { setData(demo ? DEMO : EMPTY); setLoading(false); return }
    let alive = true
    const start = new Date(); start.setHours(0, 0, 0, 0)
    const end = new Date(start); end.setDate(end.getDate() + 1)
    Promise.all([
      supabase.from('patients').select('id', { count: 'exact', head: true }).eq('status', 'ativo'),
      loadDay(new Date()),
    ]).then(([pac, items]) => {
      if (!alive) return
      const agenda = items.map(i => ({ time: hhmm(i.at), name: i.title, proc: i.sub, status: i.status || 'evento' }))
      setData({ ...EMPTY, today: agenda, stats: { ...EMPTY.stats, todayCount: agenda.length, activePatients: pac.count || 0 } })
      setLoading(false)
    }).catch(e => { if (alive) { setError(e.message); setLoading(false) } })
    return () => { alive = false }
  }, [demo])

  const d = data
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite'
  const date = useMemo(() => new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), [])
  const nextUp = d.today.find(a => a.status !== 'cancelada')

  return (
    <div className="dash">
      <Header name={name} date={date} greeting={greeting} badge={demo} onBell={() => {}}>
        <button className="btn-gold" onClick={onNewAppointment}><Icon d={PATHS.agenda} size={18} />Agendar</button>
      </Header>

      {demo && <div className="demo-bar"><span>Modo demonstração: os números abaixo são fictícios.</span></div>}
      {error && <p className="err" role="alert">{error}</p>}
      <Analytics demo={demo} />

      <section className="hero" aria-label="Próxima consulta">
        <div>
          <small>Próxima consulta</small>
          {nextUp ? <><strong>{nextUp.time} · {nextUp.name}</strong><span>{nextUp.proc}</span></>
            : <><strong>Agenda livre</strong><span>Nenhuma consulta pendente hoje</span></>}
        </div>
        <button className="btn-ghost-light" onClick={onNewPatient}><Icon d={PATHS.pacientes} size={18} />Novo paciente</button>
      </section>

      <div className="kpi-grid">
        <Kpi tone="teal" icon={<Icon d={PATHS.agenda} />} label="Compromissos hoje" value={String(d.stats.todayCount).padStart(2, '0')} />
        <Kpi tone="blue" icon={<Icon d={PATHS.pacientes} />} label="Pacientes ativos" value={d.stats.activePatients} />
        <Kpi tone="gold" icon={<Icon d={PATHS.whatsapp} />} label="Retornos pendentes" value={demo ? d.stats.returnsPending : '–'} />
        <Kpi tone="gold" icon={<Icon d={PATHS.financeiro} />} label="Faturamento do mês" value={demo ? d.stats.monthRevenue : '–'} />
      </div>

      <div className="grid-2">
        <Card>
          <CardTitle action={<button className="link" onClick={() => onNavigate('agenda')}>Ver agenda</button>}>Agenda de hoje</CardTitle>
          {loading ? <Skeleton rows={3} />
            : d.today.length ? (
              <ul className="list">
                {d.today.map((a, i) => (
                  <li key={i} className="list-row">
                    <span className="time">{a.time}</span>
                    <span className="grow">{a.name}<small>{a.proc}</small></span>
                    <Pill tone={a.status === 'confirmada' ? 'ok' : 'warn'}>{a.status}</Pill>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="Nenhuma consulta hoje" text="Agende uma consulta para vê-la aqui." />}
        </Card>

        <Card>
          <CardTitle>Retornos para contatar</CardTitle>
          {d.returns.length ? (
            <ul className="list">
              {d.returns.map((r, i) => (
                <li key={i} className="list-row">
                  <span className="grow">{r.name}<small>{r.reason}</small></span>
                  <Pill tone={r.tone}>{r.due}</Pill>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="Nenhum retorno pendente" text="Os retornos aparecem conforme o histórico clínico." />}
        </Card>
      </div>

      <div className="grid-2">
        <Card>
          <CardTitle>Consultas da semana</CardTitle>
          {d.weekly.length ? <BarChart data={d.weekly} label="Consultas por dia da semana" />
            : <EmptyState title="Sem dados ainda" text="O gráfico mostra consultas confirmadas e canceladas." />}
        </Card>
        <Card>
          <CardTitle>Faturamento</CardTitle>
          {d.revenue.length ? <LineChart data={d.revenue} format={v => (demo ? `R$ ${v.toFixed(1).replace('.', ',')} mil` : money(v))} />
            : <EmptyState title="Sem dados ainda" text="Os pagamentos registrados aparecem aqui." />}
        </Card>
      </div>

      <div className="grid-3">
        <Card>
          <CardTitle>Alertas</CardTitle>
          {d.alerts.length ? d.alerts.map(a => (
            <div key={a.label} className="alert">
              <div className="alert-top"><span>{a.label}</span><b>{a.value}</b></div>
              <div className="meter"><i style={{ width: `${a.pct}%` }} /></div>
            </div>
          )) : <EmptyState title="Sem alertas" text="Limpezas e manutenções pendentes aparecem aqui." />}
        </Card>
        <Card>
          <CardTitle>Atividade recente</CardTitle>
          {d.activity.length ? (
            <ul className="list">{d.activity.map((t, i) => <li key={i} className="list-row"><span className="grow">{t}</span></li>)}</ul>
          ) : <EmptyState title="Sem atividades" text="As ações do sistema ficam registradas aqui." />}
        </Card>
        <Card>
          <CardTitle>Acesso rápido</CardTitle>
          <div className="quick">
            <button onClick={onNewPatient}><Icon d={PATHS.pacientes} />Cadastrar paciente</button>
            <button onClick={onNewAppointment}><Icon d={PATHS.agenda} />Agendar consulta</button>
            <button onClick={() => onNavigate('marketing')}><Icon d={PATHS.marketing} />Marketing</button>
            <Aniversariantes />
          </div>
        </Card>
      </div>
    </div>
  )
}
