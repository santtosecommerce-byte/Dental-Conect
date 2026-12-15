import { useEffect, useMemo, useState } from 'react'
import { tocarConfirmacao } from '../sound.js'
import { supabase } from '../supabase'
import { EmptyState } from './ui.jsx'
import { AreaChart, HBars } from './Charts.jsx'
import PainelFinanceiro from './PainelFinanceiro.jsx'
import FormaPagamento from './FormaPagamento.jsx'
import { EditarCobranca, AnularCobranca } from './PagamentoAcoes.jsx'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const money = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const moneyK = v => 'R$ ' + (v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(v))
const fmtDate = d => (d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('pt-BR') : '–')
const noMes = (iso, ano, mes) => { if (!iso) return false; const d = new Date(iso); return d.getFullYear() === ano && d.getMonth() === mes }
const diasAtraso = due => { if (!due) return 0; const h = new Date(); h.setHours(0, 0, 0, 0); const v = new Date(String(due).slice(0, 10) + 'T00:00:00'); return Math.max(0, Math.round((h - v) / 86400000)) }

export default function Financeiro({ role }) {
  const hoje = new Date()
  const [ano, setAno] = useState(hoje.getFullYear())
  const [mes, setMes] = useState(hoje.getMonth())
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [pagando, setPagando] = useState(null) // id da cobrança em edição
  const [valor, setValor] = useState('')
  const [forma, setForma] = useState('Pix')
  const [parcelas, setParcelas] = useState(1)
  const [busy, setBusy] = useState(false)
  const [acao, setAcao] = useState(null) // { tipo: 'editar'|'anular', charge }

  const podeAcessar = role === 'admin' || role === 'recepcionista'

  async function carregar() {
    setLoading(true); setErr('')
    const seisMeses = new Date(hoje.getFullYear(), hoje.getMonth() - 6, 1).toISOString()
    const colunas = 'id, patient_id, amount_due, amount_paid, method, status, due_date, paid_at, created_at, patients(full_name)'
    const [a, b] = await Promise.all([
      supabase.from('payments').select(colunas).in('status', ['pendente', 'parcial']).order('due_date', { ascending: true }),
      supabase.from('payments').select(colunas).neq('status', 'cancelado').gte('created_at', seisMeses),
    ])
    if (a.error || b.error) { setErr('Não foi possível carregar o financeiro.'); setLoading(false); return }
    const mapa = new Map()
    ;[...a.data, ...b.data].forEach(r => mapa.set(r.id, r))
    setRows([...mapa.values()])
    setLoading(false)
  }

  useEffect(() => { if (podeAcessar) carregar() }, [podeAcessar])

  const calc = useMemo(() => {
    const recebidoMes = rows.filter(r => noMes(r.paid_at, ano, mes)).reduce((s, r) => s + Number(r.amount_paid || 0), 0)
    const cobradoMes = rows.filter(r => noMes(r.created_at, ano, mes)).reduce((s, r) => s + Number(r.amount_due || 0), 0)
    const pendentes = rows.filter(r => r.status === 'pendente' || r.status === 'parcial')
    const aReceber = pendentes.reduce((s, r) => s + Math.max(0, Number(r.amount_due) - Number(r.amount_paid)), 0)
    const emAtraso = pendentes.filter(r => diasAtraso(r.due_date) > 0).reduce((s, r) => s + Math.max(0, Number(r.amount_due) - Number(r.amount_paid)), 0)
    const meses = []
    for (let i = 5; i >= 0; i--) {
      const d = new Date(ano, mes - i, 1)
      meses.push({ label: MESES[d.getMonth()], v: rows.filter(r => noMes(r.paid_at, d.getFullYear(), d.getMonth())).reduce((s, r) => s + Number(r.amount_paid || 0), 0) })
    }
    const porForma = {}
    rows.filter(r => noMes(r.paid_at, ano, mes)).forEach(r => { const k = r.method || 'Não informado'; porForma[k] = (porForma[k] || 0) + Number(r.amount_paid || 0) })
    const formas = Object.entries(porForma).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value)
    return { recebidoMes, cobradoMes, aReceber, emAtraso, meses, formas, pendentes }
  }, [rows, ano, mes])

  function mudarMes(delta) {
    const d = new Date(ano, mes + delta, 1)
    setAno(d.getFullYear()); setMes(d.getMonth())
  }
  const tituloMes = new Date(ano, mes, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  async function registrarRecebimento(r) {
    const v = Number(String(valor).replace(',', '.'))
    const restante = Math.max(0, Number(r.amount_due) - Number(r.amount_paid))
    if (!v || v <= 0) return setErr('Informe um valor maior que zero.')
    if (!forma) return setErr('Escolha a forma de pagamento.')
    if (v > restante + 0.001) return setErr(`O valor passa do saldo (${money(restante)}).`)
    setBusy(true); setErr('')
    const novoPago = Number(r.amount_paid) + v
    const status = novoPago >= Number(r.amount_due) - 0.001 ? 'pago' : 'parcial'
    const extra = forma === 'Crédito' ? { parcelas, valor_parcela: Number(r.amount_due) / parcelas } : {}
    const { error } = await supabase.from('payments')
      .update({ amount_paid: novoPago, method: forma, status, paid_at: new Date().toISOString(), ...extra })
      .eq('id', r.id)
    setBusy(false)
    if (error) return setErr('Não foi possível registrar: ' + error.message)
    setPagando(null); setValor('')
    tocarConfirmacao()
    setMsg(`Recebimento de ${money(v)} registrado para ${r.patients?.full_name || 'paciente'}.`)
    setTimeout(() => setMsg(''), 3500)
    carregar()
  }

  function exportarCsv() {
    const linhas = rows.filter(r => noMes(r.created_at, ano, mes) || noMes(r.paid_at, ano, mes))
    const cab = ['Paciente', 'Cobrança', 'Vencimento', 'Valor devido', 'Valor pago', 'Forma', 'Situação']
    const corpo = linhas.map(r => [
      r.patients?.full_name || '', fmtDate(r.created_at), fmtDate(r.due_date),
      String(r.amount_due).replace('.', ','), String(r.amount_paid).replace('.', ','),
      r.method || '', r.status,
    ])
    const csv = [cab, ...corpo].map(l => l.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `financeiro-${ano}-${String(mes + 1).padStart(2, '0')}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (!podeAcessar) return <EmptyState title="Acesso restrito" text="O financeiro é liberado para administrador e recepção." />

  return (
    <>
      <header className="page-head">
        <div><h1>Financeiro</h1><p className="muted small">Recebimentos, saldos e cobranças do consultório.</p></div>
        <button className="btn-ghost sm" onClick={exportarCsv}>Exportar CSV</button>
      </header>

      <PainelFinanceiro />

      <div className="fin-mes" role="group" aria-label="Mês">
        <button className="btn-ghost sm" aria-label="Mês anterior" onClick={() => mudarMes(-1)}>‹</button>
        <strong className="fin-mes-t">{tituloMes}</strong>
        <button className="btn-ghost sm" aria-label="Próximo mês" onClick={() => mudarMes(1)}>›</button>
      </div>

      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="ok" role="status">{msg}</p>}

      <div className="fin-kpis">
        <div className="kpi"><span className="kpi-label">Recebido no mês</span><strong className="kpi-value">{money(calc.recebidoMes)}</strong></div>
        <div className="kpi"><span className="kpi-label">Cobrado no mês</span><strong className="kpi-value">{money(calc.cobradoMes)}</strong></div>
        <div className="kpi kpi-gold"><span className="kpi-label">A receber</span><strong className="kpi-value">{money(calc.aReceber)}</strong></div>
        <div className="kpi"><span className="kpi-label">Em atraso</span><strong className="kpi-value" style={{ color: calc.emAtraso > 0 ? 'var(--err)' : undefined }}>{money(calc.emAtraso)}</strong></div>
      </div>

      <section className="card">
        <h2 className="sec">Recebido nos últimos 6 meses</h2>
        {loading ? <p className="muted">Carregando…</p> : <AreaChart values={calc.meses.map(m => m.v)} labels={calc.meses.map(m => m.label)} format={moneyK} />}
      </section>

      <div className="fin-grid">
        <section className="card">
          <h2 className="sec">Formas de pagamento no mês</h2>
          {calc.formas.length ? <HBars rows={calc.formas} format={money} /> : <p className="muted small">Nenhum recebimento neste mês.</p>}
        </section>

        <section className="card">
          <h2 className="sec">A receber</h2>
          {calc.pendentes.length === 0 ? <EmptyState title="Nada a receber" text="Todas as cobranças estão quitadas." /> : calc.pendentes.map(r => {
            const restante = Math.max(0, Number(r.amount_due) - Number(r.amount_paid))
            const atraso = diasAtraso(r.due_date)
            const aberto = pagando === r.id
            return (
              <div key={r.id} className="fin-row">
                <div className="fin-row-top">
                  <div><b>{r.patients?.full_name || 'Paciente'}</b><small>Vence {fmtDate(r.due_date)}{atraso > 0 ? ` · ${atraso} dia(s) em atraso` : ''}</small></div>
                  <div className="fin-valor"><b>{money(restante)}</b>{Number(r.amount_paid) > 0 && <small>já pago {money(r.amount_paid)}</small>}</div>
                </div>
                {!aberto ? (
                  <div className="fin-acoes">
                    <button className="btn-ghost sm" onClick={() => { setPagando(r.id); setValor(String(restante).replace('.', ',')); setForma('Pix'); setParcelas(1) }}>Registrar recebimento</button>
                    {Number(r.amount_paid) === 0 && <>
                      <button className="btn-ghost sm" onClick={() => setAcao({ tipo: 'editar', charge: r })}>Editar</button>
                      <button className="btn-ghost sm danger-text" onClick={() => setAcao({ tipo: 'anular', charge: r })}>Anular</button>
                    </>}
                  </div>
                ) : (
                  <div className="fin-form">
                    <label>Valor<input inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} /></label>
                    <FormaPagamento value={forma} onChange={setForma} parcelas={parcelas} onParcelas={setParcelas} obrigatorio id={`forma-${r.id}`} />
                    <div className="fin-acoes">
                      <button className="btn" disabled={busy} onClick={() => registrarRecebimento(r)}>{busy ? 'Salvando…' : 'Confirmar'}</button>
                      <button className="btn-ghost" onClick={() => setPagando(null)}>Cancelar</button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </section>
      </div>
      {acao?.tipo === 'editar' && <EditarCobranca charge={acao.charge} onClose={() => setAcao(null)} onSaved={() => { setAcao(null); setMsg('Cobrança atualizada.'); setTimeout(() => setMsg(''), 3000); carregar() }} />}
      {acao?.tipo === 'anular' && <AnularCobranca charge={acao.charge} onClose={() => setAcao(null)} onSaved={() => { setAcao(null); setMsg('Cobrança anulada.'); setTimeout(() => setMsg(''), 3000); carregar() }} />}
    </>
  )
}
