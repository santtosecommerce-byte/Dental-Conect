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
const money = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dateOf = iso => new Date(iso).toLocaleDateString('pt-BR')
const dateTime = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function Odontograma({ patient, userId }) {
  const [current, setCurrent] = useState(null)
  const [recent, setRecent] = useState([])
  const [procs, setProcs] = useState({})
  const [sel, setSel] = useState(null)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    const [cur, hist, cl] = await Promise.all([
      supabase.from('patient_teeth').select('tooth, condition').eq('patient_id', patient.id),
      supabase.from('tooth_records').select('id, tooth, condition, note, recorded_at, professionals(name)')
        .eq('patient_id', patient.id).order('recorded_at', { ascending: false }).limit(20),
      supabase.from('clinical_entries').select('id, performed_at, tooth, evolution, amount, procedures(name), professionals(name)')
        .eq('patient_id', patient.id).eq('status', 'ativo').not('tooth', 'is', null).order('performed_at', { ascending: false }),
    ])
    if (cur.error || hist.error || cl.error) return setErr('Não foi possível carregar o odontograma.')
    setErr('')
    setCurrent(Object.fromEntries(cur.data.map(r => [r.tooth, r.condition])))
    setRecent(hist.data || [])
    const map = {}
    cl.data.forEach(r => r.tooth.split(',').forEach(t => { (map[t] = map[t] || []).push(r) }))
    setProcs(map)
  }, [patient.id])

  useEffect(() => { load() }, [load])

  const tile = (n, lower) => {
    const c = current?.[String(n)] || 'higido'
    const count = (procs[String(n)] || []).length
    return (
      <button key={n} type="button" className="tile-btn" onClick={() => setSel(String(n))}
        aria-label={`Dente ${n}: ${LABEL[c]}${count ? `, ${count} procedimento${count > 1 ? 's' : ''}` : ''}`}>
        <span className="tile-wrap">
          <Tooth number={n} condition={c} lower={lower} label={`Dente ${n}, ${LABEL[c]}`} />
          {count > 0 && <span className="tile-count" aria-hidden="true">{count}</span>}
        </span>
        <span className="tn">{n}</span>
      </button>
    )
  }

  const totalProcs = Object.values(procs).reduce((s, list) => s + list.length, 0)
  const uniqueProcs = new Set(Object.values(procs).flat().map(r => r.id)).size

  return (
    <>
      <Card>
        <p className="arch-label">Arcada superior</p>
        <div className="arch">{UP.map(n => tile(n, false))}</div>
        <p className="arch-label">Arcada inferior</p>
        <div className="arch">{LO.map(n => tile(n, true))}</div>
        <div className="legend">
          {CONDITIONS.map(([k, l]) => <span key={k}><i className={`sw ${k}`} />{l}</span>)}
          <span><i className="sw badge-sw" />Nº de procedimentos</span>
        </div>
      </Card>
      <p className="muted small">
        Toque em um dente para ver os procedimentos e registrar uma condição.
        {uniqueProcs > 0 && ` ${uniqueProcs} procedimento${uniqueProcs > 1 ? 's' : ''} registrado${uniqueProcs > 1 ? 's' : ''} neste paciente.`}
      </p>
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
          procs={procs[sel] || []} history={recent.filter(r => r.tooth === sel)}
          onClose={() => setSel(null)} onSaved={() => { setSel(null); load() }} />
      )}
    </>
  )
}

function ToothModal({ tooth, current, patient, userId, procs, history, onClose, onSaved }) {
  const [cond, setCond] = useState(current)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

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

  const total = procs.reduce((s, r) => s + Number(r.amount || 0), 0)

  return (
    <Modal title={`Dente ${tooth}`} onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        <button type="submit" form="tooth-form" className="btn" disabled={busy}>{busy ? 'Salvando…' : 'Registrar condição'}</button>
      </>}>
      <form id="tooth-form" onSubmit={save}>
        <h2 className="sec">Procedimentos neste dente</h2>
        {procs.length === 0 ? <p className="muted small">Nenhum procedimento registrado neste dente.</p> : (
          <>
            <p className="muted small" style={{ marginTop: 0 }}>
              {procs.length} procedimento{procs.length > 1 ? 's' : ''} · total {money(total)}
            </p>
            {procs.map(r => (
              <div key={r.id} className="list-row">
                <span className="grow">
                  {r.procedures?.name || 'Procedimento'}
                  <small>{dateTime(r.performed_at)} · {r.professionals?.name || '—'}</small>
                  {r.evolution && <small>{r.evolution}</small>}
                </span>
                {r.amount != null && <b>{money(r.amount)}</b>}
              </div>
            ))}
          </>
        )}

        <h2 className="sec" style={{ marginTop: 18 }}>Condição atual</h2>
        <div className="chips" role="group" aria-label="Condição do dente">
          {CONDITIONS.map(([k, l]) => (
            <button type="button" key={k} className="chip" aria-pressed={cond === k} onClick={() => setCond(k)}>{l}</button>
          ))}
        </div>
        <label>Observação (opcional)<input value={note} maxLength={200} onChange={e => setNote(e.target.value)} /></label>
        {err && <p className="err" role="alert">{err}</p>}

        {history.length > 0 && (
          <>
            <h2 className="sec" style={{ marginTop: 18 }}>Histórico de condições</h2>
            {history.map((h, i) => (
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
