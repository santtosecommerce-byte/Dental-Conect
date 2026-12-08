import { ordenar } from '../categorias.js'
import { useEffect, useState } from 'react'
import { tocarConfirmacao } from '../sound.js'
import { supabase } from '../supabase'
import { Modal } from './ui.jsx'

export const STATUS = [
  ['agendada', 'Agendada'], ['confirmada', 'Confirmada'], ['em_atendimento', 'Em atendimento'],
  ['concluida', 'Concluída'], ['faltou', 'Faltou'], ['cancelada', 'Cancelada'],
]
export const STATUS_TONE = { agendada: 'neutral', confirmada: 'ok', em_atendimento: 'warn', concluida: 'ok', faltou: 'warn', cancelada: 'neutral' }
const STATUS_LABEL = Object.fromEntries(STATUS)
const pad = n => String(n).padStart(2, '0')
const toLocal = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
export const statusLabel = s => STATUS_LABEL[s] || s

export default function AppointmentForm({ appt, day, userId, onClose, onSaved }) {
  const isEdit = Boolean(appt)
  const raw = appt?.raw
  const [patient, setPatient] = useState(isEdit && raw?.patient_id ? { id: raw.patient_id, full_name: appt.title } : null)
  const [nomeAvulso, setNomeAvulso] = useState(raw?.nome_avulso || '')
  const [contatoAvulso, setContatoAvulso] = useState(raw?.contato_avulso || '')
  const [semCadastro, setSemCadastro] = useState(isEdit && !raw?.patient_id && !!raw?.nome_avulso)
  const [pq, setPq] = useState('')
  const [pres, setPres] = useState([])
  const [procs, setProcs] = useState([])
  const [profs, setProfs] = useState([])
  const [proc, setProc] = useState(raw?.procedure_id || '')
  const [prof, setProf] = useState(raw?.professional_id || '')
  const d0 = isEdit ? new Date(raw.starts_at) : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0)
  const [start, setStart] = useState(toLocal(d0))
  const [dur, setDur] = useState(isEdit ? Math.round((new Date(raw.ends_at) - new Date(raw.starts_at)) / 60000) : 60)
  const [status, setStatus] = useState(raw?.status || 'agendada')
  const [categoria, setCategoria] = useState(raw?.categoria || 'normal')
  const [notes, setNotes] = useState(raw?.notes || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('procedures').select('id, name, default_minutes, categoria_proc').eq('active', true).order('name').then(({ data }) => setProcs(data || []))
    supabase.from('professionals').select('id, name').eq('active', true).order('name').then(({ data }) => {
      setProfs(data || []); if (!prof && data?.length) setProf(data[0].id)
    })
  }, [])

  // Busca de paciente cadastrado
  useEffect(() => {
    const t = pq.trim()
    if (isEdit || t.length < 2) { setPres([]); return }
    const h = setTimeout(async () => {
      const { data } = await supabase.rpc('search_patients', { q: t })
      setPres((data || []).slice(0, 8))
    }, 250)
    return () => clearTimeout(h)
  }, [pq, isEdit])

  function pickProc(id) {
    setProc(id)
    const p = procs.find(x => x.id === id)
    if (p?.default_minutes) setDur(p.default_minutes)
  }

  async function openFicha() {
    const { data } = await supabase.from('patients').select('*, professionals(name)').eq('id', raw.patient_id).single()
    if (!data) return
    window.__pendingPatient = data
    window.dispatchEvent(new CustomEvent('open-patient', { detail: data }))
    location.hash = 'pacientes'
    onClose()
  }

  async function save(e, override) {
    e?.preventDefault()
    setErr('')
    if (!patient && !nomeAvulso.trim()) return setErr('Escolha um paciente cadastrado ou informe o nome da pessoa.')
    if (!proc) return setErr('Escolha o procedimento.')
    if (!prof) return setErr('Escolha o profissional.')
    const starts = new Date(start)
    if (isNaN(starts)) return setErr('Informe a data e o horário de início.')
    const ends = new Date(starts.getTime() + dur * 60000)
    const st = override || status
    setBusy(true)
    const payload = { starts_at: starts.toISOString(), ends_at: ends.toISOString(), procedure_id: proc,
      professional_id: prof, notes: notes.trim() || null, status: st, categoria,
      patient_id: patient?.id ?? null, nome_avulso: patient ? null : (nomeAvulso.trim() || null),
      contato_avulso: patient ? null : (contatoAvulso.trim() || null) }
    const res = isEdit
      ? await supabase.from('appointments').update(payload).eq('id', appt.id)
      : await supabase.from('appointments').insert({ ...payload, created_by: userId })
    if (res.error) {
      setBusy(false)
      const conflito = res.error.code === '23P01' || /exclusion|conflict|overlap/i.test(res.error.message || '')
      return setErr(conflito ? 'Este profissional já tem consulta nesse horário. Escolha outro horário ou outro profissional.' : 'Não foi possível salvar: ' + res.error.message)
    }
    if (st === 'concluida') tocarConfirmacao()
    onSaved()
  }

  return (
    <Modal title={isEdit ? 'Consulta' : 'Nova consulta'} onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        <button type="submit" form="appt-form" className="btn" disabled={busy}>{busy ? 'Salvando…' : isEdit ? 'Salvar alterações' : 'Agendar'}</button>
      </>}>
      <form id="appt-form" onSubmit={save}>
        {patient ? (
          <label>Paciente *
            <span className="pick">{patient.full_name} <button type="button" className="link" onClick={() => { setPatient(null); setPq(''); setPres([]) }}>trocar</button>
              {isEdit && <> · <button type="button" className="link" onClick={openFicha}>abrir ficha</button></>}</span>
          </label>
        ) : semCadastro ? (
          <>
          <label>Nome do paciente *
            <input value={nomeAvulso} placeholder="Nome completo" onChange={e => setNomeAvulso(e.target.value)} />
          </label>
          <label>WhatsApp ou telefone (para retorno)
            <input inputMode="tel" value={contatoAvulso} placeholder="(11) 99999-9999" onChange={e => setContatoAvulso(e.target.value)} />
          </label>
          </>
        ) : (
          <label>Paciente *
            <input value={pq} placeholder="Digite o nome do paciente" onChange={e => setPq(e.target.value)} />
            {pres.length > 0 && <div className="pres">{pres.map(p => (
              <button type="button" key={p.id} className="pres-item" onClick={() => { setPatient(p); setPres([]) }}>{p.full_name}</button>
            ))}</div>}
          </label>
        )}
        <p className="muted small" style={{ margin: '2px 0 10px' }}>
          {patient ? null : semCadastro
            ? <button type="button" className="link" onClick={() => { setSemCadastro(false); setNomeAvulso('') }}>{isEdit ? 'vincular a um cadastro' : 'usar um cadastro'}</button>
            : <button type="button" className="link" onClick={() => setSemCadastro(true)}>sem cadastro? agendar pelo nome</button>}
        </p>
        <label>Procedimento *<select value={proc} onChange={e => pickProc(e.target.value)}>
          <option value="">Escolha…</option>{ordenar(procs).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Profissional *<select value={prof} onChange={e => setProf(e.target.value)}>
          {profs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <div className="field-row">
          <label>Início *<input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} required /></label>
          <label>Duração<select value={dur} onChange={e => setDur(Number(e.target.value))}>
            {[30, 60, 90, 120, 150, 180].map(m => <option key={m} value={m}>{m >= 60 ? `${m / 60}${m % 60 ? ',5' : ''} h` : `${m} min`}</option>)}
          </select></label>
        </div>
        <label>Tipo de atendimento<select value={categoria} onChange={e => setCategoria(e.target.value)}>
          <option value="normal">Normal</option><option value="primeira">Primeira consulta</option><option value="retorno">Retorno</option><option value="encaixe">Encaixe / urgência</option><option value="especial">Procedimento especial</option>
        </select></label>
        {isEdit && <label>Status<select value={status} onChange={e => setStatus(e.target.value)}>
          {STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>}
        <label>Observações<textarea rows={3} maxLength={500} value={notes} onChange={e => setNotes(e.target.value)} /></label>
        {isEdit && (
          <div className="quick-status">
            <button type="button" className="btn sm ghost" disabled={busy} onClick={() => save(null, 'confirmada')}>Confirmar presença</button>
            <button type="button" className="btn sm ghost" disabled={busy} onClick={() => save(null, 'concluida')}>Marcar concluída</button>
            <button type="button" className="btn sm ghost" disabled={busy} onClick={() => save(null, 'faltou')}>Registrar falta</button>
            <button type="button" className="btn sm danger" disabled={busy} onClick={() => save(null, 'cancelada')}>Cancelar consulta</button>
          </div>
        )}
        {err && <p className="err" role="alert">{err}</p>}
      </form>
    </Modal>
  )
}
