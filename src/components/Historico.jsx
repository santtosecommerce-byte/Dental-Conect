import { CATEGORIAS_PROCEDIMENTO } from '../categorias.js'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { EmptyState } from './ui.jsx'

const CONDITION = {
  higido: 'Hígido', carie: 'Cárie', restauracao: 'Restauração', canal: 'Canal', coroa: 'Coroa',
  implante: 'Implante', protese: 'Prótese', fratura: 'Fratura', extraido: 'Extraído', ausente: 'Ausente',
}
const money = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dt = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const dayKey = iso => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
const yearOf = iso => String(new Date(iso).getFullYear())
const hhmm = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const NONE = { data: [], error: null }

export default function Historico({ patient, role }) {
  const canClinic = role === 'admin' || role === 'dentista'
  const canFinance = role === 'admin' || role === 'recepcionista'
  const [events, setEvents] = useState(null)
  const [err, setErr] = useState('')
  const [filter, setFilter] = useState('tudo')
  const [year, setYear] = useState('todos')
  const [categoria, setCategoria] = useState('todas')

  useEffect(() => {
    let alive = true
    const pid = patient.id
    Promise.all([
      canClinic ? supabase.from('clinical_entries').select('id, performed_at, evolution, notes, amount, tooth, categoria_proc, procedures(name), professionals(name)').eq('patient_id', pid).eq('status', 'ativo') : NONE,
      canClinic ? supabase.from('tooth_records').select('id, recorded_at, tooth, condition, note, professionals(name)').eq('patient_id', pid) : NONE,
      canFinance ? supabase.from('payments').select('id, created_at, paid_at, amount_due, amount_paid, method, status').eq('patient_id', pid).neq('status', 'cancelado') : NONE,
      supabase.from('appointments').select('id, starts_at, status, procedures(name)').eq('patient_id', pid),
    ]).then(([proc, odon, pay, appt]) => {
      if (!alive) return
      const failed = [proc, odon, pay, appt].find(r => r.error)
      if (failed) { setErr('Não foi possível carregar o histórico: ' + failed.error.message); setEvents([]); return }
      const list = [
        ...proc.data.map(r => ({ id: 'p' + r.id, at: r.performed_at, kind: 'proc', label: 'Procedimento',
          title: r.procedures?.name || 'Procedimento', tooth: r.tooth, amount: r.amount, categoria: r.categoria_proc,
          sub: [r.categoria_proc ? 'Categoria: ' + r.categoria_proc : null, r.tooth ? 'Dente ' + r.tooth.split(',').join(', ') : null, r.professionals?.name, r.evolution].filter(Boolean).join(' · ') })),
        ...odon.data.map(r => ({ id: 'o' + r.id, at: r.recorded_at, kind: 'odon', label: 'Odontograma',
          title: `Dente ${r.tooth}: ${CONDITION[r.condition] || r.condition}`,
          sub: [r.professionals?.name, r.note].filter(Boolean).join(' · ') })),
        ...pay.data.map(r => ({ id: 'g' + r.id, at: r.paid_at || r.created_at, kind: 'pag', label: 'Pagamento',
          title: r.paid_at ? `Recebido ${money(r.amount_paid)}` : `Cobrança ${money(r.amount_due)}`,
          sub: [r.method, `Status: ${r.status}`].filter(Boolean).join(' · '), amount: r.amount_paid, due: r.amount_due })),
        ...appt.data.map(r => ({ id: 'c' + r.id, at: r.starts_at, kind: 'cons', label: 'Consulta',
          title: r.procedures?.name || 'Consulta', sub: `Status: ${r.status}` })),
      ].sort((a, b) => new Date(b.at) - new Date(a.at))
      setEvents(list)
    })
    return () => { alive = false }
  }, [patient.id, canClinic, canFinance])

  const years = useMemo(() => [...new Set((events || []).map(e => yearOf(e.at)))].sort().reverse(), [events])

  const summary = useMemo(() => {
    const ev = events || []
    const procs = ev.filter(e => e.kind === 'proc')
    const teeth = new Set()
    ev.forEach(e => { if (e.kind === 'proc' && e.tooth) e.tooth.split(',').forEach(t => teeth.add(t)) })
    const dates = ev.map(e => new Date(e.at)).sort((a, b) => a - b)
    const billed = ev.filter(e => e.kind === 'pag').reduce((s, e) => s + Number(e.due || 0), 0)
    const paid = ev.filter(e => e.kind === 'pag').reduce((s, e) => s + Number(e.amount || 0), 0)
    const procTotal = procs.reduce((s, e) => s + Number(e.amount || 0), 0)
    return {
      procCount: procs.length,
      teeth: [...teeth].sort(),
      firstVisit: dates[0] || null,
      lastVisit: dates[dates.length - 1] || null,
      billed, paid, balance: billed - paid, procTotal,
    }
  }, [events])

  const porCategoria = useMemo(() => {
    const m = {}
    ;(events || []).filter(e => e.kind === 'proc').forEach(e => { const k = e.categoria || 'Sem categoria'; m[k] = (m[k] || 0) + 1 })
    const ordem = CATEGORIAS_PROCEDIMENTO.filter(c => m[c]).map(c => [c, m[c]])
    return m['Sem categoria'] ? [...ordem, ['Sem categoria', m['Sem categoria']]] : ordem
  }, [events])

  const shown = (events || []).filter(e =>
    (filter === 'tudo' || e.kind === filter) && (year === 'todos' || yearOf(e.at) === year) && (categoria === 'todas' || (e.kind === 'proc' && (e.categoria || 'Sem categoria') === categoria)))

  const groups = useMemo(() => {
    const g = {}
    shown.forEach(e => { const k = dayKey(e.at); (g[k] = g[k] || []).push(e) })
    return Object.entries(g)
  }, [shown])

  if (events === null) return <p className="muted">Carregando histórico…</p>

  const kinds = [['tudo', 'Tudo'], ...(canClinic ? [['proc', 'Procedimentos'], ['odon', 'Odontograma']] : []),
    ...(canFinance ? [['pag', 'Pagamentos']] : []), ['cons', 'Consultas']]

  return (
    <>
      {err && <p className="err" role="alert">{err}</p>}

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
        <div className="card kpi"><span className="kpi-label">Procedimentos</span><strong className="kpi-value">{summary.procCount}</strong></div>
        <div className="card kpi"><span className="kpi-label">Dentes tratados</span><strong className="kpi-value">{summary.teeth.length}</strong></div>
        {canFinance && <>
          <div className="card kpi"><span className="kpi-label">Total cobrado</span><strong className="kpi-value">{money(summary.billed)}</strong></div>
          <div className="card kpi kpi-gold"><span className="kpi-label">Saldo pendente</span><strong className="kpi-value">{money(summary.balance)}</strong></div>
        </>}
        {canClinic && summary.procTotal > 0 && <div className="card kpi"><span className="kpi-label">Valor dos procedimentos</span><strong className="kpi-value">{money(summary.procTotal)}</strong></div>}
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <p className="kpi-label" style={{ margin: '0 0 6px' }}>Primeira visita · Última visita</p>
        <p style={{ margin: 0 }}>{summary.firstVisit ? dt(summary.firstVisit) : '–'} &nbsp;·&nbsp; {summary.lastVisit ? dt(summary.lastVisit) : '–'}</p>
        {summary.teeth.length > 0 && (
          <>
            <p className="kpi-label" style={{ margin: '12px 0 6px' }}>Dentes tratados</p>
            <div className="hist-teeth">{summary.teeth.map(t => <span key={t}>{t}</span>)}</div>
          </>
        )}
      </div>

      <div className="chips" role="tablist" aria-label="Filtrar histórico">
        {kinds.map(([k, l]) => (
          <button key={k} type="button" className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      {canClinic && porCategoria.length > 0 && (
        <div className="card" style={{ marginBottom: 12 }}>
          <p className="kpi-label" style={{ margin: '0 0 8px' }}>Procedimentos por categoria</p>
          <div className="chips" aria-label="Filtrar por categoria">
            <button type="button" className="chip" aria-pressed={categoria === 'todas'} onClick={() => setCategoria('todas')}>Todas</button>
            {porCategoria.map(([c, n]) => <button key={c} type="button" className="chip" aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{c} · {n}</button>)}
          </div>
        </div>
      )}
      {years.length > 1 && (
        <div className="chips" aria-label="Filtrar por ano">
          <button type="button" className="chip" aria-pressed={year === 'todos'} onClick={() => setYear('todos')}>Todos os anos</button>
          {years.map(y => <button key={y} type="button" className="chip" aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>)}
        </div>
      )}

      {groups.length === 0 ? (
        <EmptyState title="Nenhum registro" text="O histórico aparece aqui conforme os atendimentos forem registrados." />
      ) : groups.map(([day, items]) => (
        <section key={day} className="card" style={{ marginBottom: 12 }}>
          <h2 className="hist-day">{day}</h2>
          {items.map(e => (
            <div key={e.id} className="hist-row">
              <time>{hhmm(e.at)}</time>
              <div style={{ minWidth: 0 }}>
                <strong>{e.title}</strong>
                {e.sub && <small>{e.sub}</small>}
                {e.kind === 'proc' && e.amount != null && <small>Valor: {money(e.amount)}</small>}
              </div>
              <span className={`hist-kind ${e.kind}`}>{e.label}</span>
            </div>
          ))}
        </section>
      ))}
      <p className="muted small">Registros não são apagados. Correções aparecem como novos lançamentos.</p>
    </>
  )
}
