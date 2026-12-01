import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { EmptyState, Modal } from './ui.jsx'

const money = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dateOf = iso => new Date(iso).toLocaleDateString('pt-BR')
const dateTime = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const isToday = iso => new Date(iso).toDateString() === new Date().toDateString()
const fmtCpf = c => { const d = (c || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : c || 'não informado' }
const LABEL = { solicitada: 'Solicitada', enviada: 'Enviada à contabilidade', emitida: 'NF emitida', cancelada: 'Cancelada' }

function pacoteTexto(p, d) {
  return [
    `SOLICITAÇÃO DE NOTA FISCAL DE SERVIÇO`,
    ``,
    `Paciente: ${d.paciente.nome}`,
    `CPF: ${fmtCpf(d.paciente.cpf)}`,
    `Endereço: ${d.paciente.endereco || 'não informado'}`,
    `Data de nascimento: ${d.paciente.nascimento ? dateOf(d.paciente.nascimento + 'T00:00:00') : 'não informada'}`,
    ``,
    `Procedimento: ${d.procedimento.nome}`,
    d.procedimento.dentes ? `Dentes: ${d.procedimento.dentes.split(',').join(', ')}` : null,
    `Data da realização: ${dateTime(d.procedimento.data)}`,
    `Profissional: ${d.procedimento.profissional || 'não informado'}`,
    `Valor: ${money(d.procedimento.valor)}`,
    d.observacao ? `Observação: ${d.observacao}` : null,
  ].filter(x => x !== null).join('\n')
}

function mailtoLink(email, d) {
  const subject = `Solicitação de NF - ${d.paciente.nome} - ${dateOf(d.procedimento.data)}`
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(pacoteTexto(null, d))}`
}

export default function NotasFiscais({ patient }) {
  const [procs, setProcs] = useState(null)
  const [reqs, setReqs] = useState([])
  const [contab, setContab] = useState('')
  const [modal, setModal] = useState(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('clinical_entries').select('id, performed_at, amount, tooth, procedures(name), professionals(name)')
        .eq('patient_id', patient.id).eq('status', 'ativo').order('performed_at', { ascending: false }),
      supabase.from('solicitacoes_nota').select('*').eq('patient_id', patient.id).order('solicitado_em', { ascending: false }),
      supabase.from('settings').select('value').eq('key', 'contabilidade').maybeSingle(),
    ])
    if (a.error || b.error) { setErr('Não foi possível carregar as notas fiscais.'); return }
    setErr('')
    setProcs(a.data)
    setReqs(b.data)
    if (c.data?.value?.email) setContab(c.data.value.email)
  }, [patient.id])

  useEffect(() => { load() }, [load])

  // Solicitação ativa por procedimento (uma por vez)
  const ativaPor = useMemo(() => {
    const m = {}
    reqs.forEach(r => { if (r.status !== 'cancelada' && !m[r.entry_id]) m[r.entry_id] = r })
    return m
  }, [reqs])

  const pendentesHoje = (procs || []).filter(p => isToday(p.performed_at) && !ativaPor[p.id]).length

  async function atualizar(req, patch) {
    const { error } = await supabase.from('solicitacoes_nota').update(patch).eq('id', req.id)
    if (error) { setErr('Não foi possível atualizar: ' + error.message); return false }
    setErr(''); await load(); return true
  }

  function montarDados(p, observacao) {
    return {
      paciente: { nome: patient.full_name, cpf: patient.cpf || null, endereco: patient.address?.texto || '', nascimento: patient.birth_date || null },
      procedimento: { nome: p.procedures?.name || 'Procedimento', dentes: p.tooth || null, data: p.performed_at, valor: p.amount ?? 0, profissional: p.professionals?.name || null },
      observacao: observacao || null,
    }
  }

  return (
    <>
      <p className="muted small" style={{ marginTop: 0 }}>
        Cada procedimento gera uma solicitação própria, no mesmo dia da realização. A emissão é feita pela contabilidade.
      </p>
      {pendentesHoje > 0 && (
        <div className="nf-alert" role="status">
          {pendentesHoje} procedimento{pendentesHoje > 1 ? 's' : ''} de hoje sem solicitação de nota.
        </div>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="ok" role="status">{msg}</p>}

      {procs === null ? <p className="muted">Carregando…</p>
        : procs.length === 0 ? <EmptyState title="Nenhum procedimento" text="Os procedimentos ativos aparecem aqui para solicitar a nota." />
        : (
          <section className="card">
            {procs.map(p => {
              const r = ativaPor[p.id]
              return (
                <div key={p.id} className="list-row nf-row">
                  <span className="grow">
                    {p.procedures?.name || 'Procedimento'}{p.tooth ? ` · dente ${p.tooth.split(',').join(', ')}` : ''}
                    <small>{dateTime(p.performed_at)} · {money(p.amount)}</small>
                    {r && <small>{LABEL[r.status]}{r.nf_numero ? ` · NF ${r.nf_numero}` : ''}{r.status === 'cancelada' ? '' : ''}</small>}
                  </span>
                  {!r ? (
                    <button className="btn sm" onClick={() => setModal({ type: 'solicitar', proc: p })}>Solicitar nota</button>
                  ) : (
                    <span className="nf-actions">
                      {r.status === 'solicitada' && <>
                        <button className="btn sm ghost" onClick={() => setModal({ type: 'reenviar', req: r })}>Reenviar e-mail</button>
                        <button className="btn sm ghost" onClick={async () => { if (await atualizar(r, { status: 'enviada', enviado_em: new Date().toISOString() })) setMsg('Marcada como enviada.') }}>Marcar enviada</button>
                      </>}
                      {(r.status === 'solicitada' || r.status === 'enviada') && <button className="btn sm ghost" onClick={() => setModal({ type: 'emitida', req: r })}>NF emitida</button>}
                      {(r.status === 'solicitada' || r.status === 'enviada' || r.status === 'emitida') && <button className="btn sm danger" onClick={() => setModal({ type: 'cancelar', req: r })}>Cancelar</button>}
                    </span>
                  )}
                </div>
              )
            })}
          </section>
        )}

      {reqs.length > 0 && (
        <section className="card">
          <h2 className="sec">Histórico de solicitações</h2>
          {reqs.map(r => (
            <div key={r.id} className="list-row">
              <span className="grow">
                {r.dados.procedimento.nome} · {money(r.dados.procedimento.valor)}
                <small>Solicitada em {dateTime(r.solicitado_em)}{r.enviado_em ? ` · enviada em ${dateTime(r.enviado_em)}` : ''}</small>
                {r.nf_numero && <small>NF {r.nf_numero} · emitida em {dateOf(r.nf_emitida_em + 'T00:00:00')}</small>}
                {r.cancelado_motivo && <small>Cancelada: {r.cancelado_motivo}</small>}
              </span>
              <span className={`hist-kind ${r.status === 'emitida' ? 'proc' : r.status === 'cancelada' ? 'anulado' : 'odon'}`}>{LABEL[r.status]}</span>
            </div>
          ))}
        </section>
      )}

      {modal?.type === 'solicitar' && (
        <SolicitarModal proc={modal.proc} patientId={patient.id} contab={contab} montar={montarDados}
          onClose={() => setModal(null)}
          onDone={async (req, email, dados) => {
            setModal(null); await load(); setMsg('Solicitação registrada. Confirme o envio no seu e-mail e marque como enviada.')
            if (email) location.href = mailtoLink(email, dados)
          }} />
      )}
      {modal?.type === 'reenviar' && (
        <ReenviarModal req={modal.req} contab={contab} onClose={() => setModal(null)} />
      )}
      {modal?.type === 'emitida' && (
        <EmitidaModal req={modal.req} onClose={() => setModal(null)}
          onDone={async patch => { if (await atualizar(modal.req, patch)) { setModal(null); setMsg('NF emitida registrada.') } }} />
      )}
      {modal?.type === 'cancelar' && (
        <CancelarModal req={modal.req} onClose={() => setModal(null)}
          onDone={async motivo => { if (await atualizar(modal.req, { status: 'cancelada', cancelado_motivo: motivo })) { setModal(null); setMsg('Solicitação cancelada.') } }} />
      )}
    </>
  )
}

function SolicitarModal({ proc, patientId, contab, montar, onClose, onDone }) {
  const [email, setEmail] = useState(contab)
  const [obs, setObs] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const dados = montar(proc, obs)

  async function confirmar(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    const { data, error } = await supabase.from('solicitacoes_nota').insert({
      entry_id: proc.id, patient_id: patientId, dados, observacao: obs.trim() || null,
    }).select('id').single()
    if (error) { setErr('Não foi possível registrar: ' + error.message); return setBusy(false) }
    onDone({ id: data.id }, email.trim(), dados)
  }

  return (
    <Modal title="Solicitar nota fiscal" onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Cancelar</button>
        <button type="submit" form="nf-form" className="btn" disabled={busy}>{busy ? 'Registrando…' : 'Registrar e preparar e-mail'}</button>
      </>}>
      <form id="nf-form" onSubmit={confirmar}>
        <div className="nf-pack">
          <pre>{pacoteTexto(null, dados)}</pre>
        </div>
        <label>E-mail da contabilidade{contab ? '' : ' *'}<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="contabilidade@exemplo.com" /></label>
        <label>Observação (opcional)<input value={obs} maxLength={300} onChange={e => setObs(e.target.value)} /></label>
        <p className="muted small">Ao registrar, o aplicativo de e-mail abre com os dados prontos. Os dados ficam fixos nesta solicitação.</p>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}

function ReenviarModal({ req, contab, onClose }) {
  const [email, setEmail] = useState(contab)
  return (
    <Modal title="Reenviar e-mail" onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        <button type="button" className="btn" disabled={!email.trim()} onClick={() => { location.href = mailtoLink(email.trim(), req.dados); onClose() }}>Abrir e-mail</button>
      </>}>
      <label>E-mail da contabilidade<input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
      <p className="muted small">Os dados são os mesmos da solicitação original.</p>
    </Modal>
  )
}

function EmitidaModal({ req, onClose, onDone }) {
  const [numero, setNumero] = useState('')
  const [data, setData] = useState(new Date().toISOString().slice(0, 10))
  const [err, setErr] = useState('')
  function confirmar(e) {
    e.preventDefault()
    if (!numero.trim()) return setErr('Informe o número da nota.')
    onDone({ status: 'emitida', nf_numero: numero.trim(), nf_emitida_em: data })
  }
  return (
    <Modal title="Registrar NF emitida" onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Voltar</button>
        <button type="submit" form="emit-form" className="btn">Salvar</button>
      </>}>
      <form id="emit-form" onSubmit={confirmar}>
        <label>Número da NFS-e *<input value={numero} maxLength={30} onChange={e => setNumero(e.target.value)} /></label>
        <label>Data de emissão<input type="date" value={data} onChange={e => setData(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}

function CancelarModal({ req, onClose, onDone }) {
  const [motivo, setMotivo] = useState('')
  const [err, setErr] = useState('')
  function confirmar(e) {
    e.preventDefault()
    if (!motivo.trim()) return setErr('Informe o motivo do cancelamento.')
    onDone(motivo.trim())
  }
  return (
    <Modal title="Cancelar solicitação" onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Voltar</button>
        <button type="submit" form="cancel-form" className="btn danger-btn">Cancelar solicitação</button>
      </>}>
      <form id="cancel-form" onSubmit={confirmar}>
        <p className="muted small">Se a nota já tiver sido emitida, o cancelamento deve ser feito também na prefeitura, pela contabilidade.</p>
        <label>Motivo *<input value={motivo} maxLength={200} onChange={e => setMotivo(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}
