import { useCallback, useEffect, useState } from 'react'
import { Avatar } from './components/FotoPaciente.jsx'
import { supabase } from './supabase'
import Ficha from './components/Ficha.jsx'
import { Modal } from './components/ui.jsx'

const KINDS = {
  tratamento_dados: 'Tratamento de dados pessoais e de saúde (LGPD)',
  whatsapp_lembrete: 'WhatsApp: lembretes, confirmações e retornos',
  whatsapp_marketing: 'WhatsApp: aniversário e campanhas de desconto',
  email_marketing: 'E-mail: campanhas e mala direta',
  imagem: 'Uso de fotos e radiografias no prontuário',
}
const EMPTY = { full_name: '', cpf: '', birth_date: '', phone: '', whatsapp: '', email: '', notes: '',
  professional_id: '', ortho_interval_days: '', endereco: '' }

const digits = s => (s || '').replace(/\D/g, '')
const fmtCpf = c => (digits(c).length === 11 ? digits(c).replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : c || '')
const fmtDate = d => (d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '')
const ini = n => n.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()

function cpfOk(c) {
  c = digits(c)
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false
  for (let t = 9; t < 11; t++) {
    let s = 0
    for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i)
    if (((s * 10) % 11) % 10 !== Number(c[t])) return false
  }
  return true
}

export default function Patients({ role, userId }) {
  const canWrite = role === 'admin' || role === 'recepcionista'
  const [rows, setRows] = useState([]), [profs, setProfs] = useState([])
  const [total, setTotal] = useState(0), [pagina, setPagina] = useState(0), [carregandoMais, setCarregandoMais] = useState(false)
  const POR_PAGINA = 50
  const [q, setQ] = useState(''), [status, setStatus] = useState('ativo')
  const [loading, setLoading] = useState(true), [msg, setMsg] = useState(null)
  const [form, setForm] = useState(null), [cons, setCons] = useState({}), [orig, setOrig] = useState({})
  const [detail, setDetail] = useState(null)
  const [ficha, setFicha] = useState(null), [saving, setSaving] = useState(false), [formErr, setFormErr] = useState('')
  useEffect(() => {
    const onOpen = e => setFicha(e.detail)
    addEventListener('open-patient', onOpen)
    if (window.__pendingPatient) { setFicha(window.__pendingPatient); window.__pendingPatient = null }
    return () => removeEventListener('open-patient', onOpen)
  }, [])

  // Lista paginada: sem limite de quantidade. Busca e filtro são feitos no banco, em toda a base.
  const buscar = useCallback(async (pag) => {
    let query = supabase.from('patients').select('*, professionals(name)', { count: 'exact' }).order('full_name')
    if (status !== 'todos') query = query.eq('status', status)
    const t = q.trim().replace(/[%,()]/g, '')
    if (t) query = query.or(`full_name.ilike.%${t}%,cpf.ilike.%${digits(t) || t}%`)
    const de = pag * POR_PAGINA, ate = de + POR_PAGINA - 1
    return query.range(de, ate)
  }, [q, status])

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error, count } = await buscar(0)
    if (error) setMsg({ err: true, text: 'Não foi possível carregar os pacientes: ' + error.message })
    else { setRows(data); setTotal(count || 0); setPagina(0); setMsg(null) }
    setLoading(false)
  }, [buscar])

  async function carregarMais() {
    setCarregandoMais(true)
    const prox = pagina + 1
    const { data, error } = await buscar(prox)
    if (error) setMsg({ err: true, text: 'Não foi possível carregar mais pacientes: ' + error.message })
    else { setRows(r => [...r, ...data]); setPagina(prox) }
    setCarregandoMais(false)
  }

  useEffect(() => { const id = setTimeout(load, 250); return () => clearTimeout(id) }, [load])
  useEffect(() => {
    supabase.from('professionals').select('id,name').eq('active', true).order('name').then(({ data }) => setProfs(data || []))
  }, [])

  async function latestConsents(patientId) {
    const { data } = await supabase.from('consents').select('kind,granted,recorded_at').eq('patient_id', patientId).order('recorded_at', { ascending: false })
    const out = {}
    ;(data || []).forEach(c => { if (!(c.kind in out)) out[c.kind] = c.granted })
    return out
  }

  async function openForm(row) {
    setFormErr('')
    if (!row) { setForm({ ...EMPTY }); setCons({}); setOrig({}); return }
    const a = row.address || {}
    const c = await latestConsents(row.id)
    setForm({ ...EMPTY, ...row, cpf: fmtCpf(row.cpf), birth_date: row.birth_date || '', ortho_interval_days: row.ortho_interval_days || '',
      professional_id: row.professional_id || '', endereco: a.texto || [a.street, a.number, a.district, a.city].filter(Boolean).join(', ') })
    setCons(c); setOrig(c)
  }

  async function openDetail(row) { setDetail({ row, cons: await latestConsents(row.id) }) }
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))

  async function save(e) {
    e.preventDefault(); setFormErr('')
    if (!form.full_name.trim()) return setFormErr('Informe o nome completo.')
    if (form.cpf && !cpfOk(form.cpf)) return setFormErr('CPF inválido. Confira os números.')
    if (form.whatsapp && ![10, 11].includes(digits(form.whatsapp).length)) return setFormErr('WhatsApp deve ter DDD e número.')
    if (cons.whatsapp_marketing && !form.whatsapp) return setFormErr('Para aniversário pelo WhatsApp, informe o número.')
    if (cons.email_marketing && !form.email) return setFormErr('Para campanhas por e-mail, informe o e-mail.')
    setSaving(true)
    const payload = {
      full_name: form.full_name.trim(), cpf: digits(form.cpf) || null, birth_date: form.birth_date || null,
      phone: form.phone || null, whatsapp: digits(form.whatsapp) || null, email: form.email || null, notes: form.notes || null,
      professional_id: form.professional_id || null, ortho_interval_days: form.ortho_interval_days ? Number(form.ortho_interval_days) : null,
      address: { texto: (form.endereco || '').trim() },
    }
    const res = form.id
      ? await supabase.from('patients').update(payload).eq('id', form.id).select('id').single()
      : await supabase.from('patients').insert({ ...payload, created_by: userId }).select('id').single()
    if (res.error) {
      setSaving(false)
      return setFormErr(res.error.code === '23505' ? 'Já existe um paciente com este CPF.' : 'Não foi possível salvar: ' + res.error.message)
    }
    const changed = Object.keys(KINDS).filter(k => (form.id ? cons[k] !== orig[k] : true)).map(k => ({
      patient_id: res.data.id, kind: k, granted: Boolean(cons[k]), source: 'cadastro',
    }))
    if (changed.length) {
      const c = await supabase.from('consents').insert(changed)
      if (c.error) { setSaving(false); return setFormErr('Paciente salvo, mas o consentimento falhou: ' + c.error.message) }
    }
    setSaving(false); setForm(null)
    setMsg({ text: form.id ? 'Cadastro atualizado.' : 'Paciente cadastrado.' })
    load()
  }

  async function toggleStatus(row) {
    const next = row.status === 'ativo' ? 'inativo' : 'ativo'
    const { error } = await supabase.from('patients').update({ status: next }).eq('id', row.id)
    if (error) return setMsg({ err: true, text: 'Não foi possível alterar: ' + error.message })
    setDetail(null); setMsg({ text: next === 'inativo' ? 'Paciente inativado. O histórico foi preservado.' : 'Paciente reativado.' }); load()
  }

  if (ficha) return <Ficha patient={ficha} role={role} userId={userId} onBack={() => { setFicha(null); load() }} />

  return (
    <>
      <div className="head">
        <div><h1>Pacientes</h1><p className="muted">Cadastro, consentimentos e histórico individual.</p></div>
        {canWrite && <button className="btn" onClick={() => openForm(null)}>Novo paciente</button>}
      </div>
      <div className="tools">
        <input type="search" placeholder="Buscar por nome ou CPF" aria-label="Buscar paciente" value={q} onChange={e => setQ(e.target.value)} />
        <select aria-label="Filtrar por situação" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="ativo">Ativos</option><option value="inativo">Inativos</option><option value="todos">Todos</option>
        </select>
      </div>
      {msg && <p className={msg.err ? 'err' : 'ok'} role="status">{msg.text}</p>}
      <div className="card">
        {loading ? <p className="muted">Carregando…</p> : rows.length === 0 ? (
          <div className="emptybox"><h2>{q ? 'Nenhum paciente encontrado' : 'Nenhum paciente cadastrado'}</h2>
            <p className="muted">{q ? 'Confira a grafia ou tente outro termo.' : 'Cadastre o primeiro paciente para começar o histórico.'}</p></div>
        ) : rows.map(r => (
          <button key={r.id} className="li" onClick={() => openDetail(r)}>
            <span className="who"><Avatar patient={r} />
              <span>{r.full_name}<small>{fmtCpf(r.cpf) || 'CPF não informado'}{r.professionals?.name ? ' · ' + r.professionals.name : ''}</small></span></span>
            <span className={'pill' + (r.status === 'ativo' ? ' ok' : '')}>{r.status}</span>
          </button>
        ))}
        {!loading && rows.length > 0 && (
          <div className="pag-rodape">
            <small className="muted">Mostrando {rows.length} de {total} paciente{total === 1 ? '' : 's'}</small>
            {rows.length < total && (
              <button className="btn-ghost sm" onClick={carregarMais} disabled={carregandoMais}>
                {carregandoMais ? 'Carregando…' : 'Carregar mais'}
              </button>
            )}
          </div>
        )}
      </div>

      {detail && (
        <div className="overlay" onClick={() => setDetail(null)}>
          <section className="sheet" role="dialog" aria-modal="true" aria-label="Paciente" onClick={e => e.stopPropagation()}>
            <h2>{detail.row.full_name}</h2>
            <dl>
              <dt>CPF</dt><dd>{fmtCpf(detail.row.cpf) || '–'}</dd>
              <dt>Nascimento</dt><dd>{fmtDate(detail.row.birth_date) || '–'}</dd>
              <dt>WhatsApp</dt><dd>{detail.row.whatsapp || '–'}</dd>
              <dt>E-mail</dt><dd>{detail.row.email || '–'}</dd>
              <dt>Dentista</dt><dd>{detail.row.professionals?.name || '–'}</dd>
              <dt>Cadastro</dt><dd>{new Date(detail.row.created_at).toLocaleDateString('pt-BR')}</dd>
            </dl>
            <h3>Consentimentos</h3>
            {Object.entries(KINDS).map(([k, label]) => (
              <p key={k} className="cons"><span className={'pill' + (detail.cons[k] ? ' ok' : '')}>{detail.cons[k] ? 'autorizado' : detail.cons[k] === false ? 'não autorizado' : 'sem registro'}</span> {label}</p>
            ))}
            {detail.row.notes && <><h3>Observações</h3><p>{detail.row.notes}</p></>}
            <div className="actions">
              <button className="btn" onClick={() => { const r = detail.row; setDetail(null); setFicha(r) }}>Abrir ficha</button>
              {canWrite && <button className="btn ghost" onClick={() => { const r = detail.row; setDetail(null); openForm(r) }}>Editar</button>}
              {canWrite && <button className="btn ghost" onClick={() => toggleStatus(detail.row)}>{detail.row.status === 'ativo' ? 'Inativar' : 'Reativar'}</button>}
              <button className="btn ghost" onClick={() => setDetail(null)}>Fechar</button>
            </div>
            <p className="muted small">Histórico clínico, agenda e financeiro deste paciente entram nas próximas etapas.</p>
          </section>
        </div>
      )}

      {form && (
        <Modal title={form.id ? 'Editar paciente' : 'Novo paciente'} onClose={() => setForm(null)}
          footer={<>
            <button type="submit" form="pac-form" className="btn" disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</button>
            <button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancelar</button>
          </>}>
          <form id="pac-form" onSubmit={save} aria-label="Cadastro de paciente">
            <label>Nome completo *<input value={form.full_name} onChange={set('full_name')} required /></label>
            <div className="two">
              <label>CPF<input value={form.cpf} onChange={set('cpf')} inputMode="numeric" placeholder="000.000.000-00" /></label>
              <label>Nascimento<input type="date" value={form.birth_date} onChange={set('birth_date')} /></label>
              <label>Telefone<input value={form.phone} onChange={set('phone')} inputMode="tel" /></label>
              <label>WhatsApp<input value={form.whatsapp} onChange={set('whatsapp')} inputMode="tel" placeholder="(11) 99999-9999" /></label>
            </div>
            <label>E-mail<input type="email" value={form.email} onChange={set('email')} /></label>
            <label>Endereço<input value={form.endereco} onChange={set('endereco')} placeholder="Rua, número, bairro, cidade" /></label>
            <div className="two">
              <label>Dentista responsável<select value={form.professional_id} onChange={set('professional_id')}>
                <option value="">Não definido</option>{profs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              <label>Manutenção ortodôntica a cada (dias)<input type="number" min="0" value={form.ortho_interval_days} onChange={set('ortho_interval_days')} /></label>
            </div>
            <label>Observações<textarea rows="3" value={form.notes} onChange={set('notes')} /></label>
            <h3>Consentimentos</h3>
            <p style={{ color: "#7e9dab", fontSize: 12, margin: "0 0 4px" }}>Autorize apenas o que o paciente confirmou. Cada item vale separadamente.</p>
            {Object.entries(KINDS).map(([k, label]) => (
              <div key={k} role="group" aria-label={label} onClick={() => setCons(c => ({ ...c, [k]: !c[k] }))} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '14px 0', borderTop: '1px solid #1d3b4a', cursor: 'pointer' }}>
                <span style={{ fontSize: 14, lineHeight: 1.45, color: '#e6f0f4', textAlign: 'left', flex: 1 }}>{label}</span>
                <span role="switch" aria-checked={Boolean(cons[k])} tabIndex={0}
                  onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setCons(c => ({ ...c, [k]: !c[k] })) } }}
                  style={{ position: 'relative', width: 46, height: 26, borderRadius: 999, flex: '0 0 46px', background: cons[k] ? '#2563eb' : '#243b48', transition: 'background .2s', outline: 'none' }}>
                  <span style={{ position: 'absolute', top: 3, left: cons[k] ? 23 : 3, width: 20, height: 20, borderRadius: '50%', background: '#fff', transition: 'left .2s', boxShadow: '0 2px 6px #0006' }} />
                </span>
              </div>
            ))}
            {formErr && <p className="err" role="alert">{formErr}</p>}
          </form>
        </Modal>
      )}
    </>
  )
}
