import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { Card, EmptyState, Modal } from './ui.jsx'
import Tooth from './Tooth.jsx'

export const CONDITIONS = [
  ['higido', 'Hígido'], ['carie', 'Cárie'], ['restauracao', 'Restauração'], ['canal', 'Canal'],
  ['coroa', 'Coroa'], ['implante', 'Implante'], ['protese', 'Prótese'], ['fratura', 'Fratura'],
  ['extraido', 'Extraído'], ['ausente', 'Ausente'],
]
const LABEL = Object.fromEntries(CONDITIONS)
const UP = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const LO = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
const dateOf = iso => new Date(iso).toLocaleDateString('pt-BR')

export default function Odontograma({ patient, userId }) {
  const [current, setCurrent] = useState(null)
  const [recent, setRecent] = useState([])
  const [sel, setSel] = useState(null)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const [cur, hist] = await Promise.all([
      supabase.from('patient_teeth').select('tooth, condition').eq('patient_id', patient.id),
      supabase.from('tooth_records').select('id, tooth, condition, note, recorded_at, professionals(name)')
        .eq('patient_id', patient.id).order('recorded_at', { ascending: false }).limit(20),
    ])
    if (cur.error || hist.error) return setErr('Não foi possível carregar o odontograma.')
    setErr('')
    setCurrent(Object.fromEntries(cur.data.map(r => [r.tooth, r.condition])))
    setRecent(hist.data || [])
  }, [patient.id])

  useEffect(() => { load() }, [load])

  const tile = (n, lower) => {
    const c = current?.[String(n)] || 'higido'
    return (
      <button key={n} type="button" className="tile-btn" onClick={() => setSel(String(n))}
        aria-label={`Dente ${n}: ${LABEL[c]}`}>
        <Tooth number={n} condition={c} lower={lower} label={`Dente ${n}, ${LABEL[c]}`} />
        <span className="tn">{n}</span>
      </button>
    )
  }

  return (
    <>
      <Card>
        <p className="arch-label">Arcada superior</p>
        <div className="arch">{UP.map(n => tile(n, false))}</div>
        <p className="arch-label">Arcada inferior</p>
        <div className="arch">{LO.map(n => tile(n, true))}</div>
        <div className="legend">
          {CONDITIONS.map(([k, l]) => <span key={k}><i className={`sw ${k}`} />{l}</span>)}
        </div>
      </Card>
      <p className="muted small">Toque em um dente para registrar a condição. Cada alteração fica no histórico.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <Card>
        <h2 className="sec">Últimas alterações</h2>
        {current === null ? <p className="muted">Carregando…</p>
          : recent.length === 0 ? <EmptyState title="Odontograma sem registros" text="Toque em um dente para começar." />
          : recent.map(r => (
            <div key={r.id} className="list-row">
              <span className="grow">Dente {r.tooth} · {LABEL[r.condition]}
                <small>{dateOf(r.recorded_at)} · {r.professionals?.name || '—'}{r.note ? ` · ${r.note}` : ''}</small></span>
            </div>
          ))}
      </Card>
      {sel && (
        <ToothModal tooth={sel} current={current?.[sel] || 'higido'} patient={patient} userId={userId}
          onClose={() => setSel(null)} onSaved={() => { setSel(null); load() }} />
      )}
    </>
  )
}

function ToothModal({ tooth, current, patient, userId, onClose, onSaved }) {
  const [cond, setCond] = useState(current)
  const [note, setNote] = useState('')
  const [hist, setHist] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    supabase.from('tooth_records').select('condition, note, recorded_at, professionals(name)')
      .eq('patient_id', patient.id).eq('tooth', tooth).order('recorded_at', { ascending: false }).limit(10)
      .then(({ data, error }) => { if (!error) setHist(data || []) })
  }, [patient.id, tooth])

  async function save(e) {
    e.preventDefault(); setErr('')
    if (cond === current && !note.trim()) return setErr('Escolha uma condição diferente ou escreva uma observação.')
    setBusy(true)
    const { error } = await supabase.from('tooth_records').insert({
      patient_id: patient.id, tooth, condition: cond, note: note.trim() || null,
      professional_id: patient.professional_id || null, recorded_by: userId,
    })
    if (error) { setErr('Não foi possível salvar: ' + error.message); return setBusy(false) }
    onSaved()
  }

  return (
    <Modal title={`Dente ${tooth}`} onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        <button type="submit" form="tooth-form" className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Registrar'}</button>
      </>}>
      <form id="tooth-form" onSubmit={save}>
        <div className="chips" role="group" aria-label="Condição do dente">
          {CONDITIONS.map(([k, l]) => (
            <button type="button" key={k} className="chip" aria-pressed={cond === k} onClick={() => setCond(k)}>{l}</button>
          ))}
        </div>
        <label>Observação (opcional)<input value={note} maxLength={200} onChange={e => setNote(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}
        {hist.length > 0 && (
          <>
            <h2 className="sec">Histórico deste dente</h2>
            {hist.map((h, i) => (
              <div key={i} className="list-row">
                <span className="grow">{LABEL[h.condition]}
                  <small>{dateOf(h.recorded_at)} · {h.professionals?.name || '—'}{h.note ? ` · ${h.note}` : ''}</small></span>
              </div>
            ))}
          </>
        )}
      </form>
    </Modal>
  )
}
