import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { EmptyState, Modal } from './ui.jsx'

// Modelos aprovados no texto acolhedor e objetivo. {{1}} nome, {{2}} data, {{3}} horário.
const MODELOS = {
  lembrete: { nome: 'Lembrete', texto: (n, d, h) => `Olá, ${n}! Lembrando que sua consulta com a Dra. Ananda Faria é ${d}, às ${h}. Se precisar remarcar, é só responder esta mensagem. Até lá!` },
  confirmacao: { nome: 'Confirmação', texto: (n, d, h) => `Olá, ${n}! Sua consulta com a Dra. Ananda Faria está marcada para ${d}, às ${h}. Pode confirmar sua presença respondendo esta mensagem? Obrigada!` },
  reagendamento: { nome: 'Reagendamento', texto: (n, d) => `Olá, ${n}! Precisamos remarcar sua consulta com a Dra. Ananda Faria, que estava marcada para ${d}. Pode nos dizer um dia e horário de sua preferência? Obrigada!` },
}

const CLINICA = '(11) 99424-0021'
const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dataExtenso = iso => new Date(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const primeiroNome = nome => (nome || '').trim().split(/\s+/)[0] || ''
const numeroWa = tel => { const d = (tel || '').replace(/\D/g, ''); if (!d) return null; return d.length <= 11 ? '55' + d : d }
const diaISO = offset => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset); return d }
const pad = n => String(n).padStart(2, '0')
const dataLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dataHoraBr = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const STATUS = {
  agendada: { nome: 'Agendada', cls: 'pill' },
  enviada: { nome: 'Enviada', cls: 'pill' },
  falha: { nome: 'Falha no envio', cls: 'pill' },
  cancelada: { nome: 'Cancelada', cls: 'pill' },
}
// Data sugerida: data do procedimento + prazo em meses, às 09:00
function dataSugerida(performedAt, meses) {
  const d = new Date(performedAt); d.setMonth(d.getMonth() + meses)
  return { data: dataLocal(d), horario: '09:00' }
}
function textoRetorno(nome, meses) {
  const per = meses === 1 ? 'mês' : 'meses'
  return `Olá, ${nome}! Já se passaram ${meses} ${per} desde o seu procedimento com a Dra. Ananda Faria. Que tal agendar sua avaliação de retorno? Responda esta mensagem e combinamos o melhor horário. Até breve!`
}

export default function WhatsApp({ role }) {
  const [dia, setDia] = useState(1) // 0 = hoje, 1 = amanhã
  const [consultas, setConsultas] = useState([])
  const [consentidos, setConsentidos] = useState(new Set())
  const [envios, setEnvios] = useState({})
  const [modelo, setModelo] = useState({})
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [retornos, setRetornos] = useState([])
  const [programadas, setProgramadas] = useState([])
  const [procs, setProcs] = useState([])
  const [recarga, setRecarga] = useState(0)
  const [janela, setJanela] = useState(null) // { modo: 'criar'|'editar', entry?, msg?, texto, data, horario }
  const [salvando, setSalvando] = useState(false)
  const [janelaErr, setJanelaErr] = useState('')

  const podeAcessar = role === 'admin' || role === 'recepcionista'

  useEffect(() => {
    if (!podeAcessar) return
    let vivo = true
    setLoading(true); setErr('')
    const ini = diaISO(dia), fim = diaISO(dia + 1)
    Promise.all([
      supabase.from('appointments')
        .select('id, starts_at, status, patient_id, procedures(name), patients(full_name, whatsapp, phone)')
        .gte('starts_at', ini.toISOString()).lt('starts_at', fim.toISOString())
        .neq('status', 'cancelada').order('starts_at'),
      supabase.from('consents').select('patient_id, granted, revoked_at, recorded_at')
        .eq('kind', 'whatsapp_lembrete').order('recorded_at', { ascending: false }),
    ]).then(async ([ap, cs]) => {
      if (!vivo) return
      if (ap.error || cs.error) { setErr('Não foi possível carregar as consultas.'); setLoading(false); return }
      // Para cada paciente, vale o consentimento mais recente
      const ultimo = {}
      cs.data.forEach(c => { if (!(c.patient_id in ultimo)) ultimo[c.patient_id] = c })
      const ok = new Set(Object.values(ultimo).filter(c => c.granted && !c.revoked_at).map(c => c.patient_id))
      const ids = ap.data.map(a => a.id)
      let env = []
      if (ids.length) {
        const r = await supabase.from('whatsapp_envios').select('appointment_id, modelo, enviado_em').in('appointment_id', ids)
        if (!r.error) env = r.data
      }
      if (!vivo) return
      const mapa = {}
      env.forEach(e => { mapa[`${e.appointment_id}:${e.modelo}`] = e.enviado_em })
      setConsultas(ap.data); setConsentidos(ok); setEnvios(mapa)
      setModelo(m => { const n = { ...m }; ap.data.forEach(a => { if (!n[a.id]) n[a.id] = dia === 0 ? 'confirmacao' : 'lembrete' }); return n })
      setLoading(false)
    })
    return () => { vivo = false }
  }, [dia, podeAcessar])

  useEffect(() => {
    if (!podeAcessar) return
    let vivo = true
    const desde = new Date(); desde.setDate(desde.getDate() - 400)
    Promise.all([
      supabase.from('clinical_entries')
        .select('id, patient_id, performed_at, procedures(name, prazo_retorno_meses), patients(full_name, whatsapp, phone)')
        .eq('status', 'ativo').gte('performed_at', desde.toISOString())
        .order('performed_at', { ascending: false }),
      supabase.from('mensagens_programadas')
        .select('id, entry_id, patient_id, texto, agendada_para, status, enviada_em, falha_motivo, criada_em, patients(full_name, whatsapp, phone), clinical_entries(procedures(name))')
        .order('agendada_para', { ascending: true }),
      supabase.from('procedures').select('id, name, prazo_retorno_meses').eq('active', true).order('name'),
    ]).then(([en, ms, pr]) => {
      if (!vivo) return
      if (en.error || ms.error || pr.error) { setErr('Não foi possível carregar os retornos programados.'); return }
      const comAgendamento = new Set(ms.data.filter(m => m.status === 'agendada').map(m => m.entry_id))
      setRetornos(en.data.filter(e => e.procedures?.prazo_retorno_meses && !comAgendamento.has(e.id)))
      setProgramadas(ms.data)
      setProcs(pr.data)
    })
    return () => { vivo = false }
  }, [podeAcessar, recarga])

  if (!podeAcessar) return <EmptyState title="Acesso restrito" text="A aba WhatsApp é liberada para administrador e recepção." />

  const texto = (a, m) => MODELOS[m].texto(primeiroNome(a.patients?.full_name), dataExtenso(a.starts_at), hora(a.starts_at))

  function abrirWhatsApp(a) {
    const m = modelo[a.id] || 'lembrete'
    const num = numeroWa(a.patients?.whatsapp || a.patients?.phone)
    if (!num) return setErr('Este paciente não tem WhatsApp cadastrado.')
    setErr('')
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto(a, m))}`, '_blank', 'noopener')
  }

  async function registrar(a) {
    const m = modelo[a.id] || 'lembrete'
    const { data, error } = await supabase.from('whatsapp_envios').insert({ appointment_id: a.id, modelo: m }).select('enviado_em').single()
    if (error) return setErr('Não foi possível registrar o envio: ' + error.message)
    setEnvios(e => ({ ...e, [`${a.id}:${m}`]: data.enviado_em }))
    setMsg(`Envio registrado para ${primeiroNome(a.patients?.full_name)}.`)
    setTimeout(() => setMsg(''), 3000)
  }

  function abrirCriar(e) {
    const { data, horario } = dataSugerida(e.performed_at, e.procedures.prazo_retorno_meses)
    setJanelaErr('')
    setJanela({ modo: 'criar', entry: e, texto: textoRetorno(primeiroNome(e.patients?.full_name), e.procedures.prazo_retorno_meses), data, horario })
  }
  function abrirEditar(m) {
    const d = new Date(m.agendada_para)
    setJanelaErr('')
    setJanela({ modo: 'editar', msg: m, texto: m.texto, data: dataLocal(d), horario: `${pad(d.getHours())}:${pad(d.getMinutes())}` })
  }

  async function salvarJanela() {
    const { texto, data, horario } = janela
    if (!texto.trim()) return setJanelaErr('Escreva a mensagem.')
    const quando = new Date(`${data}T${horario}:00`)
    if (!data || !horario || isNaN(quando)) return setJanelaErr('Escolha a data e o horário.')
    if (quando <= new Date()) return setJanelaErr('Escolha uma data e horário futuros.')
    setSalvando(true); setJanelaErr('')
    const agendada_para = quando.toISOString()
    const res = janela.modo === 'criar'
      ? await supabase.from('mensagens_programadas').insert({
          patient_id: janela.entry.patient_id, entry_id: janela.entry.id, texto: texto.trim(), agendada_para,
        })
      : await supabase.from('mensagens_programadas').update({ texto: texto.trim(), agendada_para }).eq('id', janela.msg.id)
    setSalvando(false)
    if (res.error) {
      return setJanelaErr(res.error.code === '23505'
        ? 'Já existe uma mensagem agendada para este procedimento.'
        : 'Não foi possível salvar: ' + res.error.message)
    }
    setJanela(null)
    setMsg(janela.modo === 'criar' ? 'Mensagem programada.' : 'Agendamento atualizado.')
    setTimeout(() => setMsg(''), 3000)
    setRecarga(r => r + 1)
  }

  async function cancelarProgramada(m) {
    if (!window.confirm(`Cancelar a mensagem programada para ${primeiroNome(m.patients?.full_name)}?`)) return
    const { error } = await supabase.from('mensagens_programadas').update({ status: 'cancelada' }).eq('id', m.id)
    if (error) return setErr('Não foi possível cancelar: ' + error.message)
    setRecarga(r => r + 1)
  }

  // Só após a data programada, e só por ação explícita da recepção
  async function marcarEnviada(m) {
    const { error } = await supabase.from('mensagens_programadas')
      .update({ status: 'enviada', canal: 'manual', enviada_em: new Date().toISOString() }).eq('id', m.id)
    if (error) return setErr('Não foi possível registrar o envio: ' + error.message)
    setRecarga(r => r + 1)
  }

  function abrirWhatsAppProgramada(m) {
    const num = numeroWa(m.patients?.whatsapp || m.patients?.phone)
    if (!num) return setErr('Este paciente não tem WhatsApp cadastrado.')
    setErr('')
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(m.texto)}`, '_blank', 'noopener')
  }

  async function salvarPrazo(p, valor) {
    const n = valor === '' ? null : Number(valor)
    if (n !== null && (!Number.isInteger(n) || n < 1 || n > 60)) return setErr('Informe de 1 a 60 meses, ou deixe vazio.')
    const { error } = await supabase.from('procedures').update({ prazo_retorno_meses: n }).eq('id', p.id)
    if (error) return setErr('Não foi possível salvar o prazo: ' + error.message)
    setErr('')
    setProcs(lista => lista.map(x => x.id === p.id ? { ...x, prazo_retorno_meses: n } : x))
    setRecarga(r => r + 1)
  }

  return (
    <>
      <header className="page-head">
        <div><h1>WhatsApp</h1><p className="muted small">A recepção abre a conversa já preenchida e envia pelo próprio WhatsApp. Nada é enviado automaticamente.</p></div>
      </header>

      <div className="chips" role="tablist" aria-label="Dia">
        <button className="chip" role="tab" aria-selected={dia === 0} aria-pressed={dia === 0} onClick={() => setDia(0)}>Hoje</button>
        <button className="chip" role="tab" aria-selected={dia === 1} aria-pressed={dia === 1} onClick={() => setDia(1)}>Amanhã</button>
      </div>

      {err && <p className="err" role="alert">{err}</p>}
      {msg && <p className="ok" role="status">{msg}</p>}

      {loading ? <p className="muted">Carregando…</p> : consultas.length === 0 ? (
        <EmptyState title="Nenhuma consulta" text={dia === 1 ? 'Não há consultas agendadas para amanhã.' : 'Não há consultas agendadas para hoje.'} />
      ) : (
        <section className="card">
          {consultas.map(a => {
            const nome = a.patients?.full_name || 'Paciente'
            const temNumero = !!(a.patients?.whatsapp || a.patients?.phone)
            const temConsent = consentidos.has(a.patient_id)
            const m = modelo[a.id] || 'lembrete'
            const enviado = envios[`${a.id}:${m}`]
            const bloqueado = !temNumero || !temConsent
            return (
              <article key={a.id} className="wa-row">
                <div className="wa-head">
                  <div><b>{hora(a.starts_at)}</b> · {nome}<small>{a.procedures?.name || 'Consulta'}</small></div>
                  {enviado && <span className="pill">enviado {hora(enviado)}</span>}
                </div>
                {!temNumero && <small className="muted">Sem WhatsApp cadastrado.</small>}
                {temNumero && !temConsent && <small className="muted">Sem autorização de WhatsApp. Não envie.</small>}
                <div className="wa-actions">
                  <select value={m} onChange={e => setModelo(x => ({ ...x, [a.id]: e.target.value }))} aria-label="Modelo de mensagem">
                    {Object.entries(MODELOS).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
                  </select>
                  <button className="btn" disabled={bloqueado} onClick={() => abrirWhatsApp(a)}>Abrir WhatsApp</button>
                  <button className="btn-ghost" disabled={bloqueado || !!enviado} onClick={() => registrar(a)}>Marcar enviado</button>
                </div>
              </article>
            )
          })}
        </section>
      )}

      <section className="card wp-bloco" aria-labelledby="wp-ret">
        <h2 id="wp-ret">Retornos a programar</h2>
        <p className="muted small">Procedimentos com prazo de retorno definido. Programe a mensagem com data e horário. Ela fica agendada até você abrir o WhatsApp e registrar o envio.</p>
        {retornos.length === 0 ? (
          <p className="muted small">Nenhum retorno pendente de programação.</p>
        ) : retornos.map(e => {
          const meses = e.procedures.prazo_retorno_meses
          const sug = dataSugerida(e.performed_at, meses)
          const temNumero = !!(e.patients?.whatsapp || e.patients?.phone)
          const temConsent = consentidos.has(e.patient_id)
          return (
            <article key={e.id} className="wa-row">
              <div className="wa-head">
                <div><b>{e.patients?.full_name || 'Paciente'}</b><small>{e.procedures.name} · realizado em {new Date(e.performed_at).toLocaleDateString('pt-BR')} · retorno em {meses} {meses === 1 ? 'mês' : 'meses'} ({sug.data.split('-').reverse().join('/')})</small></div>
              </div>
              {!temNumero && <small className="muted">Sem WhatsApp cadastrado.</small>}
              {temNumero && !temConsent && <small className="muted">Sem autorização de WhatsApp. Não programe.</small>}
              <div className="wa-actions">
                <button className="btn" disabled={!temNumero || !temConsent} onClick={() => abrirCriar(e)}>Programar mensagem</button>
              </div>
            </article>
          )
        })}
      </section>

      <section className="card wp-bloco" aria-labelledby="wp-prog">
        <h2 id="wp-prog">Mensagens programadas</h2>
        {programadas.length === 0 ? (
          <p className="muted small">Nenhuma mensagem programada.</p>
        ) : programadas.map(m => {
          const agendada = m.status === 'agendada'
          const vencida = agendada && new Date(m.agendada_para) <= new Date()
          const temNumero = !!(m.patients?.whatsapp || m.patients?.phone)
          const st = vencida ? { nome: 'Pronta para enviar' } : STATUS[m.status]
          return (
            <article key={m.id} className={`wa-row${m.status === 'cancelada' ? ' wp-cancelada' : ''}`}>
              <div className="wa-head">
                <div><b>{m.patients?.full_name || 'Paciente'}</b><small>{m.clinical_entries?.procedures?.name || 'Procedimento'} · {dataHoraBr(m.agendada_para)}</small></div>
                <span className="pill">{st?.nome}</span>
              </div>
              <p className="wp-texto">{m.texto}</p>
              {m.status === 'enviada' && m.enviada_em && <small className="muted">Envio registrado em {dataHoraBr(m.enviada_em)}.</small>}
              {m.status === 'falha' && <small className="err">Falha no envio: {m.falha_motivo || 'motivo não informado'}</small>}
              {agendada && (
                <div className="wa-actions">
                  <button className="btn" disabled={!temNumero} onClick={() => abrirWhatsAppProgramada(m)}>Abrir WhatsApp</button>
                  {vencida && <button className="btn-ghost" onClick={() => marcarEnviada(m)}>Marcar enviada</button>}
                  <button className="btn-ghost" onClick={() => abrirEditar(m)}>Editar / reagendar</button>
                  <button className="btn-ghost" onClick={() => cancelarProgramada(m)}>Cancelar</button>
                </div>
              )}
            </article>
          )
        })}
      </section>

      {role === 'admin' && (
        <details className="card wp-bloco">
          <summary><b>Prazos de retorno por procedimento</b></summary>
          <p className="muted small">Meses até o retorno sugerido. Deixe vazio para procedimentos sem retorno programado.</p>
          {procs.map(p => (
            <div key={p.id} className="wp-prazo">
              <span>{p.name}</span>
              <input type="number" min="1" max="60" defaultValue={p.prazo_retorno_meses ?? ''} aria-label={`Prazo de retorno em meses: ${p.name}`}
                onBlur={e => { if (String(p.prazo_retorno_meses ?? '') !== e.target.value) salvarPrazo(p, e.target.value) }} />
              <small className="muted">meses</small>
            </div>
          ))}
        </details>
      )}

      {janela && (
        <Modal title={janela.modo === 'criar' ? 'Programar mensagem' : 'Editar agendamento'} onClose={() => !salvando && setJanela(null)}
          footer={<>
            <button className="btn-ghost" onClick={() => setJanela(null)} disabled={salvando}>Cancelar</button>
            <button className="btn" onClick={salvarJanela} disabled={salvando}>{salvando ? 'Salvando…' : janela.modo === 'criar' ? 'Confirmar agendamento' : 'Salvar'}</button>
          </>}>
          <div className="wp-form">
            <label>Mensagem
              <textarea rows="6" value={janela.texto} onChange={e => setJanela(j => ({ ...j, texto: e.target.value }))} maxLength={1000} />
            </label>
            <div className="wp-datas">
              <label>Data de envio
                <input type="date" value={janela.data} min={dataLocal(new Date())} onChange={e => setJanela(j => ({ ...j, data: e.target.value }))} />
              </label>
              <label>Horário
                <input type="time" value={janela.horario} onChange={e => setJanela(j => ({ ...j, horario: e.target.value }))} />
              </label>
            </div>
            <small className="muted">A mensagem fica agendada. Ela só será marcada como enviada quando você registrar o envio.</small>
            {janelaErr && <p className="err" role="alert">{janelaErr}</p>}
          </div>
        </Modal>
      )}
      <p className="muted small wa-rodape">Contato da clínica: {CLINICA}</p>
    </>
  )
}
