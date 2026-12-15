import { useState } from 'react'
import { supabase } from '../supabase'
import { Modal } from './ui.jsx'

const money = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const toNum = s => Number(String(s).replace(/\./g, '').replace(',', '.'))

// Mensagem de erro vinda do banco, sem o prefixo técnico
const erroBanco = e => (e?.message || 'Falha de conexão.').replace(/^.*?:\s*(?=[A-ZÀ-Ú])/, '')

export function EditarCobranca({ charge, onClose, onSaved }) {
  const [valor, setValor] = useState(String(Number(charge.amount_due).toFixed(2)).replace('.', ','))
  const [venc, setVenc] = useState(charge.due_date || '')
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)

  async function salvar(e) {
    e.preventDefault(); setErr('')
    const n = toNum(valor)
    if (!(n > 0)) return setErr('Informe um valor maior que zero.')
    setBusy(true)
    const { error } = await supabase.rpc('editar_cobranca', { p_id: charge.id, p_valor: n, p_vencimento: venc || null })
    setBusy(false)
    if (error) return setErr('Não foi possível salvar: ' + erroBanco(error))
    onSaved()
  }

  return (
    <Modal title="Editar cobrança" onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
        <button type="submit" form="editar-cobranca-form" className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Salvar alterações'}</button></>}>
      <form id="editar-cobranca-form" onSubmit={salvar} className="wp-form">
        <p className="muted small">Ajusta a cobrança existente. Nenhum lançamento novo é criado.</p>
        <label>Valor da cobrança *<input inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} required /></label>
        <label>Vencimento<input type="date" value={venc} onChange={e => setVenc(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}

export function AnularCobranca({ charge, onClose, onSaved }) {
  const [motivo, setMotivo] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)

  async function confirmar(e) {
    e.preventDefault(); setErr('')
    if (motivo.trim().length < 3) return setErr('Informe o motivo da anulação.')
    setBusy(true)
    const { error } = await supabase.rpc('anular_cobranca', { p_id: charge.id, p_motivo: motivo.trim() })
    setBusy(false)
    if (error) return setErr('Não foi possível anular: ' + erroBanco(error))
    onSaved()
  }

  return (
    <Modal title="Anular cobrança" onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Voltar</button>
        <button type="submit" form="anular-cobranca-form" className="btn danger-btn" disabled={busy}>{busy ? 'Anulando…' : 'Anular cobrança'}</button></>}>
      <form id="anular-cobranca-form" onSubmit={confirmar} className="wp-form">
        <p>Tem certeza de que deseja anular esta cobrança? Essa ação alterará o status do lançamento, mas manterá seu histórico no sistema.</p>
        <p className="muted small">Valor: {money(charge.amount_due)}</p>
        <label>Motivo *<textarea rows="3" value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={300} /></label>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}

export function EstornarRecebimento({ charge, onClose, onSaved }) {
  const [motivo, setMotivo] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)

  async function confirmar(e) {
    e.preventDefault(); setErr('')
    if (motivo.trim().length < 3) return setErr('Informe o motivo do estorno.')
    setBusy(true)
    const { error } = await supabase.rpc('estornar_recebimento', { p_id: charge.id, p_motivo: motivo.trim() })
    setBusy(false)
    if (error) return setErr('Não foi possível estornar: ' + erroBanco(error))
    onSaved()
  }

  return (
    <Modal title="Estornar recebimento" onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Voltar</button>
        <button type="submit" form="estornar-form" className="btn danger-btn" disabled={busy}>{busy ? 'Estornando…' : 'Confirmar estorno'}</button></>}>
      <form id="estornar-form" onSubmit={confirmar} className="wp-form">
        <p>O valor recebido de {money(charge.amount_paid)} sairá dos totais recebidos e a cobrança voltará a pendente. O histórico é mantido.</p>
        <label>Motivo *<textarea rows="3" value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={300} /></label>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}
