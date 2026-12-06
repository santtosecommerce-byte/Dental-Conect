import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { EmptyState } from './ui.jsx'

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

export default function WhatsApp({ role }) {
  const [dia, setDia] = useState(1) // 0 = hoje, 1 = amanhã
  const [consultas, setConsultas] = useState([])
  const [consentidos, setConsentidos] = useState(new Set())
  const [envios, setEnvios] = useState({})
  const [modelo, setModelo] = useState({})
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')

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
      <p className="muted small wa-rodape">Contato da clínica: {CLINICA}</p>
    </>
  )
}
