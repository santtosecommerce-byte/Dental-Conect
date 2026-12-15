import { CATEGORIAS_PROCEDIMENTO, ordenar } from '../categorias.js'
import { useCallback, useEffect, useState } from 'react'
import FotoPaciente from './FotoPaciente.jsx'
import FormaPagamento from './FormaPagamento.jsx'
import { EditarCobranca, AnularCobranca, EstornarRecebimento } from './PagamentoAcoes.jsx'
import { supabase } from '../supabase'
import { Card, EmptyState, Modal } from './ui.jsx'
import Odontograma from './Odontograma.jsx'
import Historico from './Historico.jsx'
import NotasFiscais from './NotasFiscais.jsx'

const TEETH_UP = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const TEETH_LO = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]

const money = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const toNum = s => { const n = parseFloat(String(s).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : NaN }
const dateTime = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const fmtDate = d => (d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '–')
const ageOf = b => {
  if (!b) return null
  const d = new Date(b + 'T00:00:00'), n = new Date()
  let a = n.getFullYear() - d.getFullYear()
  if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--
  return a
}
const fmtCpf = c => { const d = (c || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : c || '' }

export default function Ficha({ patient, role, userId, onBack }) {
  const canClinic = role === 'admin' || role === 'dentista'
  const canFinance = role === 'admin' || role === 'recepcionista'
  const tabs = [['dados', 'Dados'], ['hist', 'Histórico'], ...(canClinic ? [['odon', 'Odontograma'], ['proc', 'Procedimentos']] : []), ...(canFinance ? [['pag', 'Pagamentos']] : []), ...(role === 'admin' ? [['nf', 'Notas fiscais']] : [])]
  const [tab, setTab] = useState('dados')
  const a = patient.address || {}
  const endereco = a.texto || [a.street, a.number, a.district, a.city].filter(Boolean).join(', ')
  const idade = ageOf(patient.birth_date)

  return (
    <div>
      <header className="page-head">
        <div>
          <button className="link" onClick={onBack}>‹ Pacientes</button>
          <h1>{patient.full_name}</h1>
          <small className="muted">{fmtCpf(patient.cpf) || 'CPF não informado'}{idade != null ? ` · ${idade} anos` : ''}</small>
        </div>
      </header>

      <FotoPaciente patient={patient} role={role} />
      <div className="chips" role="tablist" aria-label="Seções da ficha">
        {tabs.map(([k, l]) => (
          <button key={k} role="tab" className="chip" aria-selected={tab === k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'dados' && (
        <Card>
          <div className="row"><span>Nascimento</span><b>{fmtDate(patient.birth_date)}</b></div>
          <div className="row"><span>WhatsApp</span><b>{patient.whatsapp || '–'}</b></div>
          <div className="row"><span>Telefone</span><b>{patient.phone || '–'}</b></div>
          <div className="row"><span>Endereço</span><b className="right">{endereco || '–'}</b></div>
          <div className="row"><span>Dentista</span><b>{patient.professionals?.name || '–'}</b></div>
          {patient.notes && <div className="row"><span>Observações</span><b className="right">{patient.notes}</b></div>}
          <p className="muted small">Para alterar dados cadastrais, use Editar na lista de pacientes.</p>
        </Card>
      )}

      {tab === 'hist' && <Historico patient={patient} role={role} />}
      {tab === 'nf' && role === 'admin' && <NotasFiscais patient={patient} userId={userId} />}
      {tab === 'odon' && canClinic && <Odontograma patient={patient} userId={userId} />}
      {tab === 'proc' && canClinic && <Procedimentos patient={patient} userId={userId} />}
      {tab === 'pag' && canFinance && <Pagamentos patient={patient} role={role} />}
    </div>
  )
}

// Verso da ficha: procedimentos. Nada é apagado: corrige (substitui) ou anula com motivo.
function Procedimentos({ patient, userId }) {
  const [rows, setRows] = useState(null)
  const [procs, setProcs] = useState([])
  const [profs, setProfs] = useState([])
  const [form, setForm] = useState(null)
  const [cancel, setCancel] = useState(null)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('clinical_entries')
      .select('id, performed_at, evolution, amount, tooth, status, motivo, alterado_em, categoria_proc, procedure_id, professional_id, procedures(name), professionals(name)')
      .eq('patient_id', patient.id).order('performed_at', { ascending: false })
    if (error) { setErr('Não foi possível carregar os procedimentos.'); setRows([]) }
    else setRows(data)
  }, [patient.id])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    supabase.from('procedures').select('id, name, default_price, categoria_proc').eq('active', true).order('name').then(({ data }) => setProcs(data || []))
    supabase.from('professionals').select('id, name').eq('active', true).order('name').then(({ data }) => setProfs(data || []))
  }, [])

  const ativos = (rows || []).filter(r => r.status === 'ativo')
  const alterados = (rows || []).filter(r => r.status !== 'ativo')

  return (
    <>
      <div className="row-end"><button className="btn" onClick={() => setForm({})}>Registrar procedimento</button></div>
      {err && <p className="err" role="alert">{err}</p>}
      <Card>
        {rows === null ? <p className="muted">Carregando…</p>
          : ativos.length === 0 ? <EmptyState title="Nenhum procedimento registrado" text="Cada atendimento fica registrado aqui." />
          : ativos.map(r => (
            <div key={r.id} className="list-row">
              <span className="grow">
                {r.procedures?.name || 'Procedimento'}{r.tooth ? ` · dente ${r.tooth.split(',').join(', ')}` : ''}
                <small>{dateTime(r.performed_at)} · {r.professionals?.name || '—'}</small>
                {r.categoria_proc && <small>Categoria: {r.categoria_proc}</small>}
                {r.evolution && <small>{r.evolution}</small>}
              </span>
              {r.amount != null && <b>{money(r.amount)}</b>}
              <span className="row-actions">
                <button className="btn sm ghost" onClick={() => setForm(r)}>Editar</button>
                <button className="btn sm danger" onClick={() => setCancel(r)}>Anular</button>
              </span>
            </div>
          ))}
      </Card>
      {alterados.length > 0 && (
        <Card>
          <h2 className="sec">Alterações registradas</h2>
          {alterados.map(r => (
            <div key={r.id} className="list-row muted-row">
              <span className="grow">
                {r.procedures?.name || 'Procedimento'}{r.tooth ? ` · dente ${r.tooth.split(',').join(', ')}` : ''}
                <small>{dateTime(r.performed_at)} · {r.professionals?.name || '—'}</small>
                <small>Motivo: {r.motivo || '—'} · {r.alterado_em ? dateTime(r.alterado_em) : ''}</small>
              </span>
              <span className={`hist-kind ${r.status === 'anulado' ? 'anulado' : 'subst'}`}>{r.status === 'anulado' ? 'Anulado' : 'Substituído'}</span>
            </div>
          ))}
        </Card>
      )}
      <p className="muted small">Os registros não são apagados. Correções e anulações ficam guardadas com motivo, data e responsável.</p>
      {form && <ProcForm patient={patient} userId={userId} procs={procs} profs={profs} initial={form.id ? form : null}
                         onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />}
      {cancel && <AnularForm row={cancel} onClose={() => setCancel(null)} onDone={() => { setCancel(null); load() }} />}
    </>
  )
}

function ProcForm({ patient, userId, procs, profs, initial, onClose, onSaved }) {
  const pad = n => String(n).padStart(2, '0')
  const base = initial?.performed_at ? new Date(initial.performed_at) : new Date()
  base.setSeconds(0, 0)
  const [proc, setProc] = useState(initial?.procedure_id || '')
  const [when, setWhen] = useState(`${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}T${pad(base.getHours())}:${pad(base.getMinutes())}`)
  const [teeth, setTeeth] = useState(new Set(initial?.tooth ? initial.tooth.split(',').map(Number) : []))
  const [prof, setProf] = useState(initial?.professional_id || patient.professional_id || profs[0]?.id || '')
  const [amount, setAmount] = useState(initial?.amount != null ? String(initial.amount).replace('.', ',') : '')
  const [evo, setEvo] = useState(initial?.evolution || '')
  const [forma, setForma] = useState('')
  const [situacao, setSituacao] = useState('recebido') // 'recebido' | 'pendente'
  const [parcelas, setParcelas] = useState(1)
  const [taxaTipo, setTaxaTipo] = useState('pct')
  const [taxaValor, setTaxaValor] = useState('')
  const valorNum = amount.trim() ? (toNum(amount) || 0) : 0
  const taxaNum = taxaValor.trim() ? (toNum(taxaValor) || 0) : 0
  const taxaReais = taxaTipo === 'pct' ? valorNum * taxaNum / 100 : taxaNum
  const liquido = Math.max(0, valorNum - taxaReais)
  const valorParcela = parcelas ? valorNum / parcelas : 0
  const [motivo, setMotivo] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const pickProc = id => {
    setProc(id)
    const p = procs.find(x => x.id === id)
    if (p && !amount && Number(p.default_price) > 0) setAmount(String(p.default_price).replace('.', ','))
  }
  const toggleTooth = n => setTeeth(s => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x })

  async function submit(e) {
    e.preventDefault(); setErr('')
    if (!proc) return setErr('Escolha o procedimento.')
    const pObj = procs.find(x => x.id === proc)
    const cat = pObj?.categoria_proc || (CATEGORIAS_PROCEDIMENTO.includes(pObj?.name) ? pObj.name : null)
    if (!cat) return setErr('Este procedimento não tem categoria. Ajuste o cadastro.')
    if (!prof) return setErr('Escolha o dentista.')
    const val = amount.trim() ? toNum(amount) : null
    if (val !== null && !(val >= 0)) return setErr('Valor inválido.')
    if (initial && !motivo.trim()) return setErr('Informe o motivo da correção.')
    if (val > 0 && situacao === 'recebido' && !forma) return setErr('Escolha a forma de pagamento.')
    const tooth = teeth.size ? [...teeth].sort((a, b) => a - b).map(n => String(n)).join(',') : null
    setBusy(true)
    const performed = new Date(when).toISOString()
    const pct = taxaTipo === 'pct' ? taxaNum : 0
    const fixo = taxaTipo === 'pct' ? 0 : taxaNum
    let novoId = null, aviso = ''
    if (initial) {
      const r1 = await supabase.rpc('corrigir_procedimento', { p_id: initial.id, p_procedure: proc, p_categoria: cat, p_performed: performed, p_tooth: tooth,
        p_amount: val, p_evolution: evo, p_professional: prof, p_motivo: motivo.trim() })
      if (r1.error) { setErr('Não foi possível salvar: ' + r1.error.message); return setBusy(false) }
      novoId = r1.data
      const c = await supabase.rpc('cancelar_cobranca_procedimento', { p_entry: initial.id })
      if (c.error) { setErr('Procedimento corrigido, mas o financeiro não foi atualizado: ' + c.error.message); return setBusy(false) }
      if (c.data === 'recebido') { novoId = null; aviso = 'O lançamento anterior já tem recebimento no financeiro. Ele foi mantido para não duplicar; ajuste pelo Financeiro.' }
    } else {
      const r1 = await supabase.from('clinical_entries').insert({ patient_id: patient.id, professional_id: prof, procedure_id: proc, categoria_proc: cat,
        performed_at: performed, evolution: evo.trim() || null, amount: val, tooth, created_by: userId }).select('id').single()
      if (r1.error) { setErr('Não foi possível salvar: ' + r1.error.message); return setBusy(false) }
      novoId = r1.data.id
    }
    if (novoId && val > 0) {
      const g = await supabase.rpc('gravar_cobranca_procedimento', { p_entry: novoId, p_amount: val, p_method: forma || null,
        p_parcelas: forma === 'Crédito' ? parcelas : 1, p_taxa_pct: pct, p_taxa_valor: fixo, p_recebido: situacao === 'recebido' })
      if (g.error) { setErr('Procedimento salvo, mas o lançamento no financeiro falhou: ' + g.error.message); return setBusy(false) }
    }
    if (aviso) window.alert(aviso)
    onSaved()
  }

  const teethBtn = n => (
    <button type="button" key={n} className="tooth" aria-pressed={teeth.has(n)} onClick={() => toggleTooth(n)}>{n}</button>
  )

  return (
    <Modal title={initial ? 'Corrigir procedimento' : 'Registrar procedimento'} onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        <button type="submit" form="proc-form" className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </>}>
      <form id="proc-form" onSubmit={submit}>
        {initial && <p className="muted small">A versão anterior fica guardada no histórico, marcada como substituída.</p>}
        <label>Procedimento *<select value={proc} onChange={e => pickProc(e.target.value)}>
          <option value="">Escolha…</option>{ordenar(procs).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
        <div className="field-row">
          <label>Data e hora *<input type="datetime-local" value={when} onChange={e => setWhen(e.target.value)} required /></label>
          <label>Dentista *<select value={prof} onChange={e => setProf(e.target.value)}>
            {profs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        </div>
        <fieldset>
          <legend>Dentes (opcional)</legend>
          <div className="tooth-grid" aria-label="Arcada superior">{TEETH_UP.map(teethBtn)}</div>
          <div className="tooth-grid" aria-label="Arcada inferior">{TEETH_LO.map(teethBtn)}</div>
        </fieldset>
        <label>Valor cobrado (opcional)<input inputMode="decimal" placeholder="0,00" value={amount} onChange={e => setAmount(e.target.value)} /></label>
        {valorNum > 0 && <>
          <label>Situação do pagamento
            <select value={situacao} onChange={e => setSituacao(e.target.value)}>
              <option value="recebido">Pago agora (recebido)</option>
              <option value="pendente">Ainda não pago (pendente)</option>
            </select>
          </label>
          <FormaPagamento value={forma} onChange={setForma} obrigatorio={situacao === 'recebido'} id="forma-proc" />
          {forma === 'Crédito' && <>
            <div className="field-row">
              <label>Parcelas *<select value={parcelas} onChange={e => setParcelas(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}x</option>)}
              </select></label>
              <label>Valor de cada parcela<input readOnly value={money(valorParcela)} /></label>
            </div>
            <div className="field-row">
              <label>Taxa da maquininha<select value={taxaTipo} onChange={e => setTaxaTipo(e.target.value)}>
                <option value="pct">Percentual (%)</option>
                <option value="valor">Valor (R$)</option>
              </select></label>
              <label>{taxaTipo === 'pct' ? 'Taxa (%)' : 'Taxa (R$)'}<input inputMode="decimal" placeholder="0" value={taxaValor} onChange={e => setTaxaValor(e.target.value)} /></label>
            </div>
            <label>Valor líquido estimado a receber<input readOnly value={money(liquido)} /></label>
          </>}
        </>}
        <label>Evolução / observações<textarea rows={3} value={evo} onChange={e => setEvo(e.target.value)} /></label>
        {initial && <label>Motivo da correção *<input value={motivo} maxLength={200} onChange={e => setMotivo(e.target.value)} placeholder="Ex.: dente digitado errado" /></label>}
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}

function AnularForm({ row, onClose, onDone }) {
  const [motivo, setMotivo] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function confirm(e) {
    e.preventDefault(); setErr('')
    if (!motivo.trim()) return setErr('Informe o motivo da anulação.')
    setBusy(true)
    const { error } = await supabase.rpc('anular_procedimento', { p_id: row.id, p_motivo: motivo.trim() })
    if (error) { setErr('Não foi possível anular: ' + error.message); return setBusy(false) }
    onDone()
  }
  return (
    <Modal title="Anular procedimento" onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Voltar</button>
        <button type="submit" form="anular-form" className="btn danger-btn" disabled={busy}>{busy ? 'Anulando…' : 'Anular'}</button>
      </>}>
      <form id="anular-form" onSubmit={confirm}>
        <p><b>{row.procedures?.name || 'Procedimento'}</b> · {dateTime(row.performed_at)}</p>
        <p className="muted small">O registro continua no histórico como anulado, com o motivo. Ele deixa de contar nos totais e no odontograma.</p>
        <label>Motivo da anulação *<input value={motivo} maxLength={200} onChange={e => setMotivo(e.target.value)} placeholder="Ex.: lançado no paciente errado" autoFocus /></label>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}

// Frente da ficha: valores pagos e saldo. Cobranças e recebimentos ficam como registros.
function Pagamentos({ patient, role }) {
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const [charge, setCharge] = useState(false)
  const [payingId, setPayingId] = useState(null)
  const [acao, setAcao] = useState(null) // { tipo: 'editar'|'anular'|'estornar', charge }
  const podeAjustar = role === 'admin' || role === 'recepcionista'

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('payments')
      .select('id, amount_due, amount_paid, method, status, due_date, paid_at, created_at')
      .eq('patient_id', patient.id).neq('status', 'cancelado').order('created_at', { ascending: false })
    if (error) { setErr('Não foi possível carregar os pagamentos.'); setRows([]) } else setRows(data)
  }, [patient.id])
  useEffect(() => { load() }, [load])

  const due = (rows || []).reduce((s, r) => s + Number(r.amount_due), 0)
  const paid = (rows || []).reduce((s, r) => s + Number(r.amount_paid), 0)

  return (
    <>
      <div className="kpi-grid">
        <Card className="kpi"><span className="kpi-label">Total cobrado</span><strong className="kpi-value">{money(due)}</strong></Card>
        <Card className="kpi"><span className="kpi-label">Já pago</span><strong className="kpi-value">{money(paid)}</strong></Card>
        <Card className="kpi kpi-gold"><span className="kpi-label">Saldo pendente</span><strong className="kpi-value">{money(due - paid)}</strong></Card>
      </div>
      <div className="row-end"><button className="btn" onClick={() => setCharge(true)}>Nova cobrança</button></div>
      {err && <p className="err" role="alert">{err}</p>}
      <Card>
        {rows === null ? <p className="muted">Carregando…</p>
          : rows.length === 0 ? <EmptyState title="Nenhuma cobrança" text="Registre o valor do tratamento para acompanhar os pagamentos." />
          : rows.map(r => {
            const saldo = Number(r.amount_due) - Number(r.amount_paid)
            return (
              <div key={r.id} className="list-row">
                <span className="grow">
                  {money(r.amount_due)} · pago {money(r.amount_paid)}
                  <small>Vencimento {fmtDate(r.due_date)}{r.method ? ` · ${r.method}` : ''}</small>
                </span>
                {saldo > 0
                  ? <button className="btn sm" onClick={() => setPayingId(r)}>Receber</button>
                  : <span className="pill pill-ok">Recebido</span>}
                {podeAjustar && (Number(r.amount_paid) > 0
                  ? <button className="btn-ghost sm" onClick={() => setAcao({ tipo: 'estornar', charge: r })}>Estornar</button>
                  : <>
                      <button className="btn-ghost sm" onClick={() => setAcao({ tipo: 'editar', charge: r })}>Editar</button>
                      <button className="btn-ghost sm danger-text" onClick={() => setAcao({ tipo: 'anular', charge: r })}>Anular</button>
                    </>)}
              </div>
            )
          })}
      </Card>
      {charge && <ChargeForm patient={patient} onClose={() => setCharge(false)} onSaved={() => { setCharge(false); load() }} />}
      {payingId && <PayForm charge={payingId} onClose={() => setPayingId(null)} onSaved={() => { setPayingId(null); load() }} />}
      {acao?.tipo === 'editar' && <EditarCobranca charge={acao.charge} onClose={() => setAcao(null)} onSaved={() => { setAcao(null); load() }} />}
      {acao?.tipo === 'anular' && <AnularCobranca charge={acao.charge} onClose={() => setAcao(null)} onSaved={() => { setAcao(null); load() }} />}
      {acao?.tipo === 'estornar' && <EstornarRecebimento charge={acao.charge} onClose={() => setAcao(null)} onSaved={() => { setAcao(null); load() }} />}
    </>
  )
}

function ChargeForm({ patient, onClose, onSaved }) {
  const [v, setV] = useState(''), [due, setDue] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setErr('')
    const n = toNum(v)
    if (!(n > 0)) return setErr('Informe um valor maior que zero.')
    setBusy(true)
    const { error } = await supabase.from('payments').insert({
      patient_id: patient.id, amount_due: n, amount_paid: 0, status: 'pendente', due_date: due || null,
    })
    if (error) { setErr('Não foi possível salvar: ' + error.message); return setBusy(false) }
    onSaved()
  }
  return (
    <Modal title="Nova cobrança" onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        <button type="submit" form="charge-form" className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></>}>
      <form id="charge-form" onSubmit={submit}>
        <label>Valor *<input inputMode="decimal" placeholder="0,00" value={v} onChange={e => setV(e.target.value)} required /></label>
        <label>Vencimento (opcional)<input type="date" value={due} onChange={e => setDue(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}

function PayForm({ charge, onClose, onSaved }) {
  const saldo = Number(charge.amount_due) - Number(charge.amount_paid)
  const [v, setV] = useState(String(saldo.toFixed(2)).replace('.', ','))
  const [method, setMethod] = useState('')
  const [parcelas, setParcelas] = useState(1)
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setErr('')
    const n = toNum(v)
    if (!(n > 0) || n > saldo + 0.001) return setErr(`Informe um valor entre R$ 0,01 e ${money(saldo)}.`)
    if (!method) return setErr('Escolha a forma de pagamento.')
    const novoPago = Number(charge.amount_paid) + n
    const status = novoPago >= Number(charge.amount_due) - 0.001 ? 'pago' : 'parcial'
    setBusy(true)
    const extra = method === 'Crédito'
      ? { parcelas, valor_parcela: Number(charge.amount_due) / parcelas } : {}
    const { error } = await supabase.from('payments').update({
      amount_paid: novoPago, method, status, paid_at: new Date().toISOString(), ...extra,
    }).eq('id', charge.id)
    if (error) { setErr('Não foi possível registrar: ' + error.message); return setBusy(false) }
    onSaved()
  }
  return (
    <Modal title="Registrar pagamento" onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        <button type="submit" form="pay-form" className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Confirmar'}</button></>}>
      <form id="pay-form" onSubmit={submit}>
        <p className="muted small">Saldo: {money(saldo)}</p>
        <label>Valor recebido *<input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} required /></label>
        <FormaPagamento value={method} onChange={setMethod} parcelas={parcelas} onParcelas={setParcelas} obrigatorio id="forma-recebimento" />
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}
