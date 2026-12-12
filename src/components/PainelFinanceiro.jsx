import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { AreaChart, HBars } from './Charts.jsx'

// Painel de gestão financeira. Usa só dados reais do banco (payments, appointments, clinical_entries).
const PRESETS = [
  { id: 'diario', label: 'Diário', dias: 30, gran: 'dia' },
  { id: 'semanal', label: 'Semanal', dias: 84, gran: 'semana' },
  { id: 'mensal', label: 'Mensal', dias: 365, gran: 'mes' },
  { id: 'anual', label: 'Anual', dias: 1825, gran: 'ano' },
]
const FORMAS = ['Crédito', 'Pix', 'Débito', 'Dinheiro', 'Não informado']
const COR_FORMA = { 'Crédito': '#3b82f6', 'Pix': '#d9a94a', 'Débito': '#22c55e', 'Dinheiro': '#a78bfa' }
const CORES = ['#f472b6', '#38bdf8', '#fb923c', '#64748b']
const money = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const moneyK = v => 'R$ ' + (v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(v))
const pad = n => String(n).padStart(2, '0')
const chaveDia = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const inicioSemana = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }
const chaveBucket = (d, gran) => gran === 'dia' ? chaveDia(d) : gran === 'semana' ? chaveDia(inicioSemana(d))
  : gran === 'mes' ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}` : String(d.getFullYear())
const rotulo = (dt, gran) => gran === 'ano' ? String(dt.getFullYear())
  : gran === 'mes' ? dt.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
  : `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}`
const rotuloLongo = (dt, gran) => gran === 'dia' ? dt.toLocaleDateString('pt-BR')
  : gran === 'semana' ? 'Semana de ' + dt.toLocaleDateString('pt-BR')
  : gran === 'mes' ? dt.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : String(dt.getFullYear())
const dentro = (iso, a, b) => { if (!iso) return false; const d = new Date(iso); return d >= a && d <= b }

function baldes(a, b, gran) {
  const out = []
  let cur = gran === 'semana' ? inicioSemana(a)
    : gran === 'mes' ? new Date(a.getFullYear(), a.getMonth(), 1)
    : gran === 'ano' ? new Date(a.getFullYear(), 0, 1)
    : new Date(a.getFullYear(), a.getMonth(), a.getDate())
  let n = 0
  while (cur <= b && n++ < 2000) {
    out.push({ key: chaveBucket(cur, gran), dt: new Date(cur), label: rotulo(cur, gran) })
    if (gran === 'dia') cur.setDate(cur.getDate() + 1)
    else if (gran === 'semana') cur.setDate(cur.getDate() + 7)
    else if (gran === 'mes') cur.setMonth(cur.getMonth() + 1)
    else cur.setFullYear(cur.getFullYear() + 1)
  }
  return out
}

function Rosca({ fatias, total }) {
  const soma = fatias.reduce((s, f) => s + f.value, 0) || 1
  const R = 58, C = 2 * Math.PI * R
  let acc = 0
  return (
    <div className="an-donut">
      <svg viewBox="0 0 160 160" role="img" aria-label="Formas de pagamento">
        <circle cx="80" cy="80" r={R} fill="none" stroke="#1b3442" strokeWidth="18" />
        {fatias.map((f, i) => {
          const len = (f.value / soma) * C
          const el = <circle key={i} cx="80" cy="80" r={R} fill="none" stroke={f.cor} strokeWidth="18"
            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)" />
          acc += len
          return el
        })}
        <text x="80" y="76" textAnchor="middle" className="an-donut-n">{total}</text>
        <text x="80" y="96" textAnchor="middle" className="an-donut-l">transações</text>
      </svg>
      <ul className="an-legend">
        {fatias.map((f, i) => (
          <li key={i}><i style={{ background: f.cor }} />{f.label} · {f.pct}%<b>{money(f.value)}</b></li>
        ))}
      </ul>
    </div>
  )
}

export default function PainelFinanceiro() {
  const [dados, setDados] = useState({ pagamentos: [], consultas: [], profissionais: [], procedimentos: [] })
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [presetId, setPresetId] = useState('mensal')
  const [personalizado, setPersonalizado] = useState(false)
  const [ini, setIni] = useState('')
  const [fim, setFim] = useState('')
  const [profId, setProfId] = useState('')
  const [procId, setProcId] = useState('')
  const [forma, setForma] = useState('')
  const [comparar, setComparar] = useState('6')

  useEffect(() => {
    let vivo = true
    const desde = new Date(); desde.setFullYear(desde.getFullYear() - 6)
    const corte = desde.toISOString()
    Promise.all([
      supabase.from('payments')
        .select('id, amount_due, amount_paid, method, status, due_date, paid_at, created_at, valor_liquido, clinical_entries(procedure_id, professional_id, procedures(name), professionals(name))')
        .neq('status', 'cancelado').gte('created_at', corte),
      supabase.from('appointments').select('id, starts_at, status, professional_id, procedure_id')
        .eq('status', 'concluida').gte('starts_at', corte),
      supabase.from('professionals').select('id, name').eq('active', true).order('name'),
      supabase.from('procedures').select('id, name').eq('active', true).order('name'),
    ]).then(([p, c, pr, pc]) => {
      if (!vivo) return
      const falha = [p, c, pr, pc].find(x => x.error)
      if (falha) setErro('Não foi possível carregar o painel: ' + falha.error.message)
      setDados({ pagamentos: p.data || [], consultas: c.data || [], profissionais: pr.data || [], procedimentos: pc.data || [] })
      setCarregando(false)
    })
    return () => { vivo = false }
  }, [])

  const intervalo = useMemo(() => {
    const fimD = new Date(); fimD.setHours(23, 59, 59, 999)
    if (personalizado && ini && fim) {
      const a = new Date(ini + 'T00:00:00'), b = new Date(fim + 'T23:59:59')
      const span = Math.round((b - a) / 86400000)
      const gran = span <= 62 ? 'dia' : span <= 400 ? 'mes' : 'ano'
      return { a, b, gran, titulo: `${a.toLocaleDateString('pt-BR')} a ${b.toLocaleDateString('pt-BR')}` }
    }
    const p = PRESETS.find(x => x.id === presetId) || PRESETS[2]
    const a = new Date(); a.setDate(a.getDate() - p.dias + 1); a.setHours(0, 0, 0, 0)
    return { a, b: fimD, gran: p.gran, titulo: p.label }
  }, [presetId, personalizado, ini, fim])
  const { a, b, gran } = intervalo

  const pagamentos = useMemo(() => dados.pagamentos.filter(r => {
    const ce = r.clinical_entries
    if (profId && ce?.professional_id !== profId) return false
    if (procId && ce?.procedure_id !== procId) return false
    if (forma && (r.method || 'Não informado') !== forma) return false
    return true
  }), [dados.pagamentos, profId, procId, forma])

  const cobrancas = useMemo(() => pagamentos.filter(r => dentro(r.created_at, a, b)), [pagamentos, a, b])
  const recebidos = useMemo(() => pagamentos.filter(r => dentro(r.paid_at, a, b)), [pagamentos, a, b])

  const bruto = cobrancas.reduce((s, r) => s + Number(r.amount_due || 0), 0)
  const totalRecebido = recebidos.reduce((s, r) => s + Number(r.amount_paid || 0), 0)
  const pendente = cobrancas.filter(r => r.status === 'pendente' || r.status === 'parcial')
    .reduce((s, r) => s + Math.max(0, Number(r.amount_due) - Number(r.amount_paid)), 0)
  const liquida = cobrancas.reduce((s, r) => s + Number(r.valor_liquido ?? r.amount_due ?? 0), 0)
  const consultas = dados.consultas.filter(c => {
    const d = new Date(c.starts_at)
    return d >= a && d <= b && (!profId || c.professional_id === profId) && (!procId || c.procedure_id === procId)
  }).length
  const ticket = consultas ? bruto / consultas : 0

  const serie = useMemo(() => {
    const soma = {}
    recebidos.forEach(r => { const k = chaveBucket(new Date(r.paid_at), gran); soma[k] = (soma[k] || 0) + Number(r.amount_paid || 0) })
    return baldes(a, b, gran).map(x => ({ ...x, v: soma[x.key] || 0 }))
  }, [recebidos, a, b, gran])
  const pico = serie.reduce((m, x) => (x.v > (m?.v || 0) ? x : m), null)
  const passo = Math.max(1, Math.ceil(serie.length / 8))

  const rosca = useMemo(() => {
    const m = {}
    recebidos.forEach(r => {
      const k = r.method || 'Não informado'
      if (!m[k]) m[k] = { label: k, value: 0, count: 0 }
      m[k].value += Number(r.amount_paid || 0); m[k].count += 1
    })
    const lista = Object.values(m).sort((x, y) => y.value - x.value)
    const soma = lista.reduce((s, x) => s + x.value, 0) || 1
    const total = lista.reduce((s, x) => s + x.count, 0)
    return { total, fatias: lista.map((x, i) => ({ ...x, cor: COR_FORMA[x.label] || CORES[i % CORES.length], pct: Math.round((x.value / soma) * 100) })) }
  }, [recebidos])

  const porProcedimento = useMemo(() => {
    const m = {}
    cobrancas.forEach(r => {
      const k = r.clinical_entries?.procedures?.name || 'Sem procedimento'
      if (!m[k]) m[k] = { label: k, value: 0, count: 0 }
      m[k].value += Number(r.amount_due || 0); m[k].count += 1
    })
    return Object.values(m).sort((x, y) => y.value - x.value).map(x => ({ ...x, pct: bruto ? Math.round((x.value / bruto) * 100) : 0 }))
  }, [cobrancas, bruto])

  const comparacao = useMemo(() => {
    const hoje = new Date()
    const n = Number(comparar) || 1
    const offsets = comparar === 'atual' ? [0] : comparar === 'anterior' ? [1] : Array.from({ length: n }, (_, i) => n - 1 - i)
    return offsets.map(k => {
      const i2 = new Date(hoje.getFullYear(), hoje.getMonth() - k, 1)
      const f2 = new Date(hoje.getFullYear(), hoje.getMonth() - k + 1, 0, 23, 59, 59, 999)
      const v = pagamentos.filter(r => dentro(r.created_at, i2, f2)).reduce((s, r) => s + Number(r.amount_due || 0), 0)
      return { label: i2.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }), value: v }
    })
  }, [pagamentos, comparar])
  const varPct = comparacao.length >= 2 && comparacao[comparacao.length - 2].value
    ? Math.round(((comparacao[comparacao.length - 1].value - comparacao[comparacao.length - 2].value) / comparacao[comparacao.length - 2].value) * 100)
    : null

  function exportar() {
    const linhas = pagamentos.filter(r => dentro(r.created_at, a, b) || dentro(r.paid_at, a, b))
    const cab = ['Data da cobrança', 'Data do pagamento', 'Procedimento', 'Profissional', 'Forma', 'Situação', 'Valor devido', 'Valor pago']
    const corpo = linhas.map(r => [
      new Date(r.created_at).toLocaleDateString('pt-BR'),
      r.paid_at ? new Date(r.paid_at).toLocaleDateString('pt-BR') : '',
      r.clinical_entries?.procedures?.name || 'Sem procedimento',
      r.clinical_entries?.professionals?.name || '',
      r.method || 'Não informado', r.status,
      String(r.amount_due).replace('.', ','), String(r.amount_paid).replace('.', ','),
    ])
    const resumo = [
      ['Clínica', 'Dental Connect'], ['Período', intervalo.titulo],
      ['Faturamento bruto', money(bruto)], ['Total recebido', money(totalRecebido)],
      ['Total pendente', money(pendente)], ['Consultas realizadas', String(consultas)],
      ['Ticket médio', money(ticket)], [],
    ]
    const csv = [...resumo, cab, ...corpo].map(l => l.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `financeiro-painel-${chaveDia(new Date())}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }

  if (carregando) return <section className="card" style={{ marginBottom: 12 }}><p className="muted">Carregando painel…</p></section>

  return (
    <section className="pf" aria-label="Painel financeiro">
      <div className="card" style={{ marginBottom: 12 }}>
        <h2 className="sec">Painel financeiro · {intervalo.titulo}</h2>
        <div className="pf-chips" role="group" aria-label="Período">
          {PRESETS.map(p => (
            <button key={p.id} type="button" className="chip" aria-pressed={!personalizado && presetId === p.id}
              onClick={() => { setPersonalizado(false); setPresetId(p.id) }}>{p.label}</button>
          ))}
          <button type="button" className="chip" aria-pressed={personalizado} onClick={() => setPersonalizado(true)}>Personalizado</button>
        </div>
        <div className="pf-filtros" style={{ marginTop: 12 }}>
          {personalizado && <>
            <label>De<input type="date" value={ini} onChange={e => setIni(e.target.value)} /></label>
            <label>Até<input type="date" value={fim} onChange={e => setFim(e.target.value)} /></label>
          </>}
          <label>Profissional<select value={profId} onChange={e => setProfId(e.target.value)}>
            <option value="">Todos</option>{dados.profissionais.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Procedimento<select value={procId} onChange={e => setProcId(e.target.value)}>
            <option value="">Todos</option>{dados.procedimentos.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Forma de pagamento<select value={forma} onChange={e => setForma(e.target.value)}>
            <option value="">Todas</option>{FORMAS.map(f => <option key={f}>{f}</option>)}</select></label>
          <button type="button" className="btn-ghost sm" onClick={exportar}>Exportar CSV</button>
        </div>
        {erro && <p className="err" role="alert">{erro}</p>}
      </div>

      <div className="pf-kpis">
        <div className="kpi"><span className="kpi-label">Faturamento bruto</span><strong className="kpi-value">{money(bruto)}</strong></div>
        <div className="kpi"><span className="kpi-label">Receita líquida</span><strong className="kpi-value">{money(liquida)}</strong><small className="muted">descontadas as taxas</small></div>
        <div className="kpi"><span className="kpi-label">Total recebido</span><strong className="kpi-value">{money(totalRecebido)}</strong></div>
        <div className="kpi kpi-gold"><span className="kpi-label">Total pendente</span><strong className="kpi-value">{money(pendente)}</strong></div>
        <div className="kpi"><span className="kpi-label">Consultas realizadas</span><strong className="kpi-value">{consultas}</strong></div>
        <div className="kpi"><span className="kpi-label">Ticket médio</span><strong className="kpi-value">{money(ticket)}</strong></div>
      </div>

      <section className="card" style={{ marginTop: 12 }}>
        <h2 className="sec">Valores arrecadados</h2>
        {serie.length > 1
          ? <AreaChart values={serie.map(x => x.v)} labels={serie.map((x, i) => (i % passo === 0 ? x.label : ''))}
              tips={serie.map(x => `${rotuloLongo(x.dt, gran)}: ${money(x.v)}`)} format={moneyK} />
          : <p className="muted small">Sem pontos suficientes para o gráfico neste período.</p>}
        {pico && pico.v > 0 && <p className="pf-destaque">Maior receita: {rotuloLongo(pico.dt, gran)} · {money(pico.v)}</p>}
      </section>

      <div className="pf-grid" style={{ marginTop: 12 }}>
        <section className="card">
          <h2 className="sec">Formas de pagamento</h2>
          {rosca.fatias.length ? <Rosca fatias={rosca.fatias} total={rosca.total} /> : <p className="muted small">Nenhum recebimento no período.</p>}
        </section>
        <section className="card">
          <h2 className="sec">Receita por procedimento</h2>
          {porProcedimento.length ? (
            <ul className="an-hbars">
              {porProcedimento.map(x => (
                <li key={x.label}>
                  <div><span>{x.label} · {x.count} atend. · {x.pct}%</span><b>{money(x.value)}</b></div>
                  <div className="an-bar"><i style={{ width: `${(x.value / (porProcedimento[0].value || 1)) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <p className="muted small">Nenhuma cobrança no período.</p>}
        </section>
      </div>

      <section className="card" style={{ marginTop: 12 }}>
        <h2 className="sec">Desempenho mensal (faturamento bruto)</h2>
        <div className="pf-chips" role="group" aria-label="Comparação">
          {[['atual', 'Mês atual'], ['anterior', 'Mês anterior'], ['6', 'Últimos 6 meses'], ['12', 'Últimos 12 meses']].map(([k, l]) => (
            <button key={k} type="button" className="chip" aria-pressed={comparar === k} onClick={() => setComparar(k)}>{l}</button>
          ))}
        </div>
        <div style={{ marginTop: 12 }}><HBars rows={comparacao} format={money} /></div>
        {varPct !== null && <p className="pf-destaque">Último mês em relação ao anterior: {varPct >= 0 ? '+' : ''}{varPct}%</p>}
      </section>

      <p className="muted small" style={{ marginTop: 12 }}>
        Faturamento e pendentes usam a data da cobrança; recebidos usam a data do pagamento. Consultas e ticket médio não são filtrados por forma de pagamento. Pagamentos sem registro clínico não entram nos filtros de profissional e procedimento.
      </p>
    </section>
  )
}
