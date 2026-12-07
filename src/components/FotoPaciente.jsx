import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

const ini = n => (n || '').split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()
const TIPOS = ['image/jpeg', 'image/png', 'image/webp']
const MAX = 5 * 1024 * 1024

// Último registro de autorização de imagem do paciente
async function temAutorizacao(patientId) {
  const { data } = await supabase.from('consents').select('granted, revoked_at')
    .eq('patient_id', patientId).eq('kind', 'imagem').order('recorded_at', { ascending: false }).limit(1)
  const ult = data?.[0]
  return !!(ult && ult.granted && !ult.revoked_at)
}

// Redimensiona no próprio aparelho para 600 px e salva em JPEG (arquivos pequenos e sem metadados de localização)
function reduzir(file) {
  return new Promise((ok, falha) => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 600 / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      c.toBlob(b => (b ? ok(b) : falha(new Error('falha ao processar'))), 'image/jpeg', 0.85)
      URL.revokeObjectURL(img.src)
    }
    img.onerror = () => falha(new Error('imagem inválida'))
    img.src = URL.createObjectURL(file)
  })
}

// Avatar pequeno para listas (foto se houver autorização, senão iniciais)
export function Avatar({ patient, className = 'av' }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let vivo = true
    if (!patient.foto_path) return
    temAutorizacao(patient.id).then(async ok => {
      if (!ok || !vivo) return
      const { data } = await supabase.storage.from('pacientes-fotos').createSignedUrl(patient.foto_path, 3600)
      if (vivo && data) setUrl(data.signedUrl)
    })
    return () => { vivo = false }
  }, [patient.id, patient.foto_path])
  return <span className={`${className} av-foto`}>{url ? <img src={url} alt="" /> : ini(patient.full_name)}</span>
}

// Foto grande na ficha, com troca e remoção (admin e recepção)
export default function FotoPaciente({ patient, role, onChange }) {
  const [url, setUrl] = useState(null)
  const [path, setPath] = useState(patient.foto_path || null)
  const [consentir, setConsentir] = useState(false)
  const [aceite, setAceite] = useState(false)
  const [pendente, setPendente] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const pode = role === 'admin' || role === 'recepcionista'

  useEffect(() => {
    let vivo = true
    setUrl(null)
    if (!path) return
    temAutorizacao(patient.id).then(async ok => {
      if (!ok || !vivo) return
      const { data } = await supabase.storage.from('pacientes-fotos').createSignedUrl(path, 3600)
      if (vivo && data) setUrl(data.signedUrl)
    })
    return () => { vivo = false }
  }, [path, patient.id])

  async function gravarFoto(arquivo) {
    setBusy(true); setErr(''); setMsg('')
    try {
      const blob = await reduzir(arquivo)
      const novo = `${patient.id}/perfil.jpg`
      const up = await supabase.storage.from('pacientes-fotos').upload(novo, blob, { contentType: 'image/jpeg', upsert: true })
      if (up.error) throw up.error
      const { error } = await supabase.from('patients').update({ foto_path: novo }).eq('id', patient.id)
      if (error) throw error
      setPath(novo); onChange?.(novo); setMsg('Foto salva.')
    } catch (e) {
      setErr('Não foi possível salvar a foto. ' + (e.message || ''))
    } finally { setBusy(false) }
  }

  async function escolher(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!TIPOS.includes(f.type)) return setErr('Use uma foto JPG, PNG ou WebP.')
    if (f.size > MAX) return setErr('A foto deve ter no máximo 5 MB.')
    if (await temAutorizacao(patient.id)) return gravarFoto(f)
    setPendente(f) // pede autorização antes de qualquer gravação
  }

  async function confirmarAutorizacao() {
    setBusy(true)
    const { error } = await supabase.from('consents').insert({ patient_id: patient.id, kind: 'imagem', granted: true, source: 'foto-paciente' })
    setBusy(false)
    if (error) return setErr('Não foi possível registrar a autorização.')
    const f = pendente; setPendente(null); setAceite(false)
    gravarFoto(f)
  }

  async function remover() {
    if (!path) return
    setBusy(true); setErr('')
    await supabase.storage.from('pacientes-fotos').remove([path])
    const { error } = await supabase.from('patients').update({ foto_path: null }).eq('id', patient.id)
    setBusy(false)
    if (error) return setErr('Não foi possível remover a foto.')
    setPath(null); setUrl(null); onChange?.(null); setMsg('Foto removida.')
  }

  return (
    <section className="foto-card">
      <div className="foto-av">{url ? <img src={url} alt={`Foto de ${patient.full_name}`} /> : <span>{ini(patient.full_name)}</span>}</div>
      <div className="foto-info">
        <b>Foto do paciente</b>
        <small className="muted">Use para confirmar a identidade no atendimento. Só aparece com autorização de imagem.</small>
        {pode && (
          <div className="foto-acoes">
            <label className="btn-ghost sm foto-btn">
              {path ? 'Trocar foto' : 'Adicionar foto'}
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={escolher} hidden />
            </label>
            {path && <button className="btn-ghost sm" onClick={remover} disabled={busy}>Remover</button>}
          </div>
        )}
        {msg && <small className="ok">{msg}</small>}
        {err && <small className="err" role="alert">{err}</small>}
      </div>

      {pendente && (
        <div className="foto-consent" role="dialog" aria-label="Autorização de imagem">
          <p><b>Autorização de imagem</b></p>
          <p className="muted small">Autorizo a guarda desta foto no prontuário do paciente, para identificação no consultório. A foto não será usada em divulgação sem autorização específica.</p>
          <label className="foto-check"><input type="checkbox" checked={aceite} onChange={e => setAceite(e.target.checked)} /> Confirmo a autorização do paciente</label>
          <div className="foto-acoes">
            <button className="btn" disabled={!aceite || busy} onClick={confirmarAutorizacao}>{busy ? 'Salvando…' : 'Salvar foto'}</button>
            <button className="btn-ghost" onClick={() => { setPendente(null); setAceite(false) }}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  )
}
