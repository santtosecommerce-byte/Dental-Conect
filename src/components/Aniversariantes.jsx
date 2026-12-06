import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { Modal } from './ui.jsx'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const primeiroNome = n => (n || '').trim().split(/\s+/)[0] || ''
const numeroWa = tel => { const d = (tel || '').replace(/\D/g, ''); if (!d) return null; return d.length <= 11 ? '55' + d : d }

export default function Aniversariantes() {
  const [lista, setLista] = useState([])
  const [consentidos, setConsentidos] = useState(new Set())
  const [aberto, setAberto] = useState(false)
  const mes = new Date().getMonth()
  const hojeDia = new Date().getDate()

  useEffect(() => {
    let vivo = true
    Promise.all([
      supabase.from('patients').select('id, full_name, birth_date, whatsapp, phone').eq('active', true).not('birth_date', 'is', null),
      supabase.from('consents').select('patient_id, granted, revoked_at, recorded_at').eq('kind', 'whatsapp_lembrete').order('recorded_at', { ascending: false }),
    ]).then(([p, c]) => {
      if (!vivo) return
      const doMes = (p.data || []).filter(x => new Date(x.birth_date + 'T00:00:00').getMonth() === mes)
        .map(x => ({ ...x, dia: new Date(x.birth_date + 'T00:00:00').getDate() }))
        .sort((a, b) => a.dia - b.dia)
      setLista(doMes)
      const ultimo = {}
      ;(c.data || []).forEach(r => { if (!(r.patient_id in ultimo)) ultimo[r.patient_id] = r })
      setConsentidos(new Set(Object.values(ultimo).filter(r => r.granted && !r.revoked_at).map(r => r.patient_id)))
    })
    return () => { vivo = false }
  }, [mes])

  const texto = nome => `Olá, ${primeiroNome(nome)}! Passando para desejar um feliz aniversário. Um abraço da equipe da Dra. Ananda Faria!`

  return (
    <>
      <button type="button" className="aniv-btn" onClick={() => setAberto(true)}>
        <span className="aniv-ico" aria-hidden="true">🎂</span>
        Aniversariantes
        {lista.length > 0 && <span className="nbadge nb-blue">{lista.length}</span>}
      </button>
      {aberto && (
        <Modal title={`Aniversariantes de ${MESES[mes]}`} onClose={() => setAberto(false)}>
          {lista.length === 0 ? <p className="muted">Nenhum aniversariante neste mês.</p> : (
            <ul className="aniv-lista">
              {lista.map(p => {
                const num = numeroWa(p.whatsapp || p.phone)
                const ok = num && consentidos.has(p.id)
                const hoje = p.dia === hojeDia
                return (
                  <li key={p.id} className={`aniv-item ${hoje ? 'hoje' : ''}`}>
                    <span className="aniv-dia">{String(p.dia).padStart(2, '0')}</span>
                    <span className="aniv-nome">{p.full_name}{hoje && <small>hoje</small>}</span>
                    {ok ? (
                      <a className="btn-ghost sm" href={`https://wa.me/${num}?text=${encodeURIComponent(texto(p.full_name))}`} target="_blank" rel="noopener">Parabenizar</a>
                    ) : (
                      <span className="muted small">{!num ? 'sem WhatsApp' : 'sem autorização'}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </Modal>
      )}
    </>
  )
}
