import { useEffect, useState } from 'react'
import { supabase, configured } from '../supabase'
import { AreaChart, Donut, HBars } from './Charts.jsx'

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const brl = v => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })
const brlK = v => 'R$ ' + (v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(v))
const COLORS = { confirmado: '#12a150', pendente: '#f59e0b', concluido: '#4c8790', cancelado: '#8a9aa3' }

// Dados de demonstração: só aparecem com o aviso no topo do painel.
const DEMO = {
  months: ['Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov'],
  revenue: [24000, 29000, 27000, 33000, 35000, 38400],
  status: [{ label: 'Confirmadas', value: 46, color: COLORS.confirmado }, { label: 'Pendentes', value: 21, color: COLORS.pendente },
    { label: 'Concluídas', value: 24, color: COLORS.concluido }, { label: 'Canceladas', value: 9, color: COLORS.cancelado }],
  procs: [{ label: 'Limpeza', value: 14 }, { label: 'Clareamento', value: 9 }, { label: 'Restauração', value: 8 },
    { label: 'Manutenção ortodôntica', value: 6 }, { label: 'Implante', value: 3 }],
}

function monthBuckets(n = 6) {
  const out = []
  const now = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    out.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: MESES[d.getMonth()], start: d })
  }
  return out
}

export default function Analytics({ demo }) {
  const [data, setData] = useState(demo ? DEMO : null)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (demo || !configured) { setData(DEMO); return }
    let alive = true
    const buckets = monthBuckets(6)
    const since = buckets[0].start
    const last30 = new Date(Date.now() - 30 * 86400000)
    Promise.all([
      supabase.from('payments').select('amount_paid, paid_at').not('paid_at', 'is', null).gte('paid_at', since.toISOString()),
      supabase.from('appointments').select('status, starts_at').gte('starts_at', last30.toISOString()),
      supabase.from('clinical_entries').select('performed_at, procedures(name)').eq('status', 'ativo').gte('performed_at', since.toISOString()),
    ]).then(([pay, appt, proc]) => {
      if (!alive) return
      const failed = [pay, appt, proc].find(r => r.error)
      if (failed) { setErr('Não foi possível carregar os indicadores.'); return }
      const rev = buckets.map(b => pay.data.filter(p => { const d = new Date(p.paid_at); return d.getFullYear() === b.start.getFullYear() && d.getMonth() === b.start.getMonth() }).reduce((s, p) => s + Number(p.amount_paid || 0), 0))
      const cnt = { confirmado: 0, pendente: 0, concluido: 0, cancelado: 0 }
      appt.data.forEach(a => {
        if (a.status === 'confirmada') cnt.confirmado++
        else if (a.status === 'agendada') cnt.pendente++
        else if (a.status === 'concluida') cnt.concluido++
        else if (a.status === 'cancelada' || a.status === 'faltou') cnt.cancelado++
      })
      const pm = {}
      proc.data.forEach(r => { const n = r.procedures?.name || 'Outros'; pm[n] = (pm[n] || 0) + 1 })
      const procs = Object.entries(pm).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 6)
      setData({
        months: buckets.map(b => b.label), revenue: rev,
        status: [{ label: 'Confirmadas', value: cnt.confirmado, color: COLORS.confirmado }, { label: 'Pendentes', value: cnt.pendente, color: COLORS.pendente },
          { label: 'Concluídas', value: cnt.concluido, color: COLORS.concluido }, { label: 'Canceladas', value: cnt.cancelado, color: COLORS.cancelado }],
        procs,
      })
    })
    return () => { alive = false }
  }, [demo])

  if (!data) return <p className="muted">Carregando indicadores…</p>

  const total = data.revenue[data.revenue.length - 1] || 0
  const prev = data.revenue[data.revenue.length - 2] || 0
  const delta = prev ? ((total - prev) / prev) * 100 : 0
  const totalAppt = data.status.reduce((s, x) => s + x.value, 0)

  return (
    <section className="an-panel" aria-label="Indicadores">
      {demo && <div className="an-demo">Dados de demonstração</div>}
      {err && <p className="an-err" role="alert">{err}</p>}
      <div className="an-head">
        <div>
          <span className="an-kicker">Faturamento recebido</span>
          <strong className="an-big">{brl(total)}</strong>
          <span className={`an-delta ${delta >= 0 ? 'up' : 'down'}`}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}% vs. mês anterior</span>
        </div>
      </div>
      <div className="an-card an-wide">
        <AreaChart values={data.revenue} labels={data.months} format={brlK} />
      </div>
      <div className="an-grid2">
        <div className="an-card">
          <span className="an-kicker">Consultas (últimos 30 dias)</span>
          <Donut slices={data.status} total={totalAppt} label="consultas" />
        </div>
        <div className="an-card">
          <span className="an-kicker">Procedimentos mais realizados (6 meses)</span>
          {data.procs.length ? <HBars rows={data.procs} /> : <p className="muted small">Nenhum procedimento registrado ainda.</p>}
        </div>
      </div>
    </section>
  )
}
