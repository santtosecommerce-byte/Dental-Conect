import { useEffect, useMemo, useState } from 'react'
import { supabase, configured } from '../supabase'
import { AreaChart, Donut, HBars } from './Charts.jsx'

const DIA = 86400000
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MESES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const COLORS = { confirmado: '#12a150', pendente: '#f59e0b', concluido: '#4c8790', cancelado: '#8a9aa3' }
const pad = n => String(n).padStart(2, '0')
const inicioDia = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x }
const brl = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })
const brlK = v => 'R$ ' + (v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(v))
const chaveDia = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
const chaveMes = d => `${d.getFullYear()}-${d.getMonth() + 1}`
const chaveAno = d => `${d.getFullYear()}`
const dataLonga = d => `${['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'][d.getDay()]}, ${d.getDate()} de ${MESES_LONGO[d.getMonth()]} de ${d.getFullYear()}`

// Demonstração: valores fictícios e determinísticos, só para o layout.
function valorDemo(d) {
  const h = (d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) % 97
  return d.getDay() === 0 ? 0 : 500 + h * 14
}

export default function Analytics({ demo }) {
  const [pagos, setPagos] = useState(null)
  const [appt, setAppt] = useState([])
  const [procs, setProcs] = useState([])
  const [err, setErr] = useState('')
  const [periodo, setPeriodo] = useState('dia')
  const [ancora, setAncora] = useState(() => inicioDia(new Date()))

  useEffect(() => {
    if (demo || !configured) {
      const hoje = inicioDia(new Date())
      const lista = []
      for (let i = 0; i < 365 * 5; i++) { const d = new Date(hoje.getTime() - i * DIA); lista.push({ data: d, valor: valorDemo(d) }) }
      setPagos(lista)
      setAppt([{ status: 'confirmada' }, { status: 'confirmada' }, { status: 'agendada' }, { status: 'concluida' }, { status: 'concluida' }, { status: 'cancelada' }])
      setProcs([{ label: 'Limpeza', value: 14 }, { label: 'Clareamento', value: 9 }, { label: 'Restauração', value: 8 }, { label: 'Manutenção ortodôntica', value: 6 }, { label: 'Implante', value: 3 }])
      return
    }
    let vivo = true
    const cincoAnos = new Date(); cincoAnos.setFullYear(cincoAnos.getFullYear() - 5)
    const seisMeses = new Date(); seisMeses.setMonth(seisMeses.getMonth() - 6)
    const ultimos30 = new Date(Date.now() - 30 * DIA)
    Promise.all([
      supabase.from('payments').select('amount_paid, paid_at').not('paid_at', 'is', null).gte('paid_at', cincoAnos.toISOString()),
      supabase.from('appointments').select('status, starts_at').gte('starts_at', ultimos30.toISOString()),
      supabase.from('clinical_entries').select('performed_at, procedures(name)').eq('status', 'ativo').gte('performed_at', seisMeses.toISOString()),
    ]).then(([pay, ap, pr]) => {
      if (!vivo) return
      const falhou = [pay, ap, pr].find(r => r.error)
      if (falhou) { setErr('Não foi possível carregar os indicadores.'); return }
      setPagos(pay.data.map(p => ({ data: new Date(p.paid_at), valor: Number(p.amount_paid || 0) })))
      setAppt(ap.data || [])
      const pm = {}
      pr.data.forEach(r => { const n = r.procedures?.name || 'Outros'; pm[n] = (pm[n] || 0) + 1 })
      setProcs(Object.entries(pm).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 6))
    })
    return () => { vivo = false }
  }, [demo])

  // Somas por dia, mês e ano (uma vez só, para navegar sem consultar de novo)
  const mapas = useMemo(() => {
    if (!pagos) return null
    const dia = {}, mes = {}, ano = {}
    pagos.forEach(p => {
      dia[chaveDia(p.data)] = (dia[chaveDia(p.data)] || 0) + p.valor
      mes[chaveMes(p.data)] = (mes[chaveMes(p.data)] || 0) + p.valor
      ano[chaveAno(p.data)] = (ano[chaveAno(p.data)] || 0) + p.valor
    })
    return { dia, mes, ano }
  }, [pagos])

  // Série do período escolhido, ancorada na data selecionada
  const serie = useMemo(() => {
    if (!mapas) return []
    const A = ancora
    if (periodo === 'dia') {
      return Array.from({ length: 30 }, (_, k) => {
        const d = new Date(A); d.setDate(A.getDate() - (29 - k))
        return { v: mapas.dia[chaveDia(d)] || 0, label: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`, tip: dataLonga(d) }
      })
    }
    if (periodo === 'mes') {
      return Array.from({ length: 12 }, (_, m) => ({
        v: mapas.mes[`${A.getFullYear()}-${m + 1}`] || 0,
        label: MESES[m], tip: `${MESES_LONGO[m]} de ${A.getFullYear()}`,
      }))
    }
    return Array.from({ length: 5 }, (_, j) => {
      const y = A.getFullYear() - 4 + j
      return { v: mapas.ano[String(y)] || 0, label: String(y), tip: String(y) }
    })
  }, [mapas, periodo, ancora])

  const rotulo = useMemo(() => {
    const A = ancora
    if (periodo === 'dia') {
      const ini = new Date(A); ini.setDate(A.getDate() - 29)
      return `${pad(ini.getDate())}/${pad(ini.getMonth() + 1)}/${ini.getFullYear()} a ${pad(A.getDate())}/${pad(A.getMonth() + 1)}/${A.getFullYear()}`
    }
    if (periodo === 'mes') return String(A.getFullYear())
    return `${A.getFullYear() - 4} a ${A.getFullYear()}`
  }, [periodo, ancora])

  const total = serie.reduce((s, x) => s + x.v, 0)
  const melhor = serie.reduce((m, x) => (x.v > (m?.v || 0) ? x : m), null)
  const media = serie.length ? total / serie.length : 0

  // Indicador do mês atual, com comparação com o mês anterior
  const mesAtual = mapas ? mapas.mes[chaveMes(new Date())] || 0 : 0
  const ant = new Date(); ant.setMonth(ant.getMonth() - 1)
  const mesAnterior = mapas ? mapas.mes[chaveMes(ant)] || 0 : 0
  const delta = mesAnterior ? ((mesAtual - mesAnterior) / mesAnterior) * 100 : 0

  const hoje = inicioDia(new Date())
  const podeAvancar = ancora < hoje

  function mover(sentido) {
    const d = new Date(ancora)
    if (periodo === 'dia') d.setDate(d.getDate() + sentido * 30)
    else if (periodo === 'mes') d.setFullYear(d.getFullYear() + sentido)
    else d.setFullYear(d.getFullYear() + sentido * 5)
    if (sentido > 0 && d > hoje) return setAncora(hoje)
    setAncora(inicioDia(d))
  }

  const statusCont = useMemo(() => {
    const c = { confirmado: 0, pendente: 0, concluido: 0, cancelado: 0 }
    appt.forEach(a => {
      if (a.status === 'confirmada') c.confirmado++
      else if (a.status === 'agendada') c.pendente++
      else if (a.status === 'concluida') c.concluido++
      else if (a.status === 'cancelada' || a.status === 'faltou') c.cancelado++
    })
    return [
      { label: 'Confirmadas', value: c.confirmado, color: COLORS.confirmado },
      { label: 'Pendentes', value: c.pendente, color: COLORS.pendente },
      { label: 'Concluídas', value: c.concluido, color: COLORS.concluido },
      { label: 'Canceladas', value: c.cancelado, color: COLORS.cancelado },
    ]
  }, [appt])

  if (!mapas) return <p className="muted">Carregando indicadores…</p>

  return (
    <section className="an-panel" aria-label="Indicadores">
      {demo && <div className="an-demo">Dados de demonstração</div>}
      {err && <p className="an-err" role="alert">{err}</p>}

      <div className="an-head">
        <div>
          <span className="an-kicker">Faturamento recebido no mês</span>
          <strong className="an-big">{brl(mesAtual)}</strong>
          <span className={`an-delta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}% vs. mês anterior</span>
        </div>
      </div>

      <div className="an-card an-wide">
        <div className="an-controles">
          <div className="an-toggle" role="group" aria-label="Período">
            <button type="button" aria-pressed={periodo === 'dia'} onClick={() => setPeriodo('dia')}>Dia</button>
            <button type="button" aria-pressed={periodo === 'mes'} onClick={() => setPeriodo('mes')}>Mês</button>
            <button type="button" aria-pressed={periodo === 'ano'} onClick={() => setPeriodo('ano')}>Ano</button>
          </div>
          <div className="an-nav">
            <button type="button" className="an-navbtn" aria-label="Anterior" onClick={() => mover(-1)}>‹</button>
            <span className="an-rotulo">{rotulo}</span>
            <button type="button" className="an-navbtn" aria-label="Próximo" onClick={() => mover(1)} disabled={!podeAvancar}>›</button>
            <button type="button" className="an-hoje" onClick={() => setAncora(hoje)}>Hoje</button>
          </div>
        </div>

        <div className="an-resumo">
          <div><small>Total no período</small><b>{brl(total)}</b></div>
          <div><small>Média por {periodo === 'dia' ? 'dia' : periodo === 'mes' ? 'mês' : 'ano'}</small><b>{brl(media)}</b></div>
          <div><small>Melhor {periodo === 'dia' ? 'dia' : periodo === 'mes' ? 'mês' : 'ano'}</small><b>{melhor && melhor.v > 0 ? `${melhor.tip} · ${brl(melhor.v)}` : '–'}</b></div>
        </div>

        <AreaChart values={serie.map(x => x.v)} labels={serie.map(x => x.label)} tipLabels={serie.map(x => x.tip)} format={brlK} />
        <p className="an-dica">Passe o cursor ou o dedo sobre o gráfico para ver o valor de cada ponto.</p>
      </div>

      <div className="an-grid2">
        <div className="an-card">
          <span className="an-kicker">Consultas (últimos 30 dias)</span>
          <Donut slices={statusCont} total={statusCont.reduce((s, x) => s + x.value, 0)} label="consultas" />
        </div>
        <div className="an-card">
          <span className="an-kicker">Procedimentos mais realizados (6 meses)</span>
          {procs.length ? <HBars rows={procs} /> : <p className="muted small">Nenhum procedimento registrado ainda.</p>}
        </div>
      </div>
    </section>
  )
}
