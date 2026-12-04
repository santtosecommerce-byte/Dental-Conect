import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { loadDay, saveEvent, cancelEvent, OFFSETS, startOfDay } from '../agenda.js'
import { Card, EmptyState, Pill, Icon, Modal, Skeleton } from './ui.jsx'
import { PATHS } from './Shell.jsx'
import AppointmentForm, { STATUS_TONE, statusLabel } from './Consultas.jsx'

const pad = n => String(n).padStart(2, '0')
const toLocalInput = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const timeOf = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dayLabel = d => d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }

export default function Agenda({ userId }) {
  const [day, setDay] = useState(() => startOfDay(new Date()))
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [appt, setAppt] = useState(null)
  const [newAppt, setNewAppt] = useState(false)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick(t => t + 1), [])
  const closeForm = useCallback(() => setEditing(null), [])

  useEffect(() => {
    let alive = true
    setItems(null); setError('')
    loadDay(day)
      .then(r => { if (alive) setItems(r) })
      .catch(e => { if (alive) { setError(e.message); setItems([]) } })
    return () => { alive = false }
  }, [day, tick])

  const isToday = day.getTime() === startOfDay(new Date()).getTime()
  const closeAppt = () => { setAppt(null); setNewAppt(false) }
  const afterAppt = () => { closeAppt(); reload() }

  return (
    <div>
      <header className="page-head">
        <div>
          <small className="date">{isToday ? 'Hoje' : ' '}</small>
          <h1>Agenda</h1>
        </div>
        <button className="btn-gold" onClick={() => setEditing({ day })}>
          <Icon d={PATHS.agenda} size={18} />Novo
        </button>
      </header>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: -6, marginBottom: 10 }}>
        <button className="btn-ghost" onClick={() => setNewAppt(true)}>Nova consulta</button>
      </div>

      <div className="agenda-bar">
        <div className="day-nav">
          <button className="icon-btn" aria-label="Dia anterior" onClick={() => setDay(d => addDays(d, -1))}>‹</button>
          <button className="btn-ghost" onClick={() => setDay(startOfDay(new Date()))}>Hoje</button>
          <button className="icon-btn" aria-label="Próximo dia" onClick={() => setDay(d => addDays(d, 1))}>›</button>
        </div>
        <strong className="cap">{dayLabel(day)}</strong>
      </div>

      {error && <p className="err" role="alert">{error}</p>}

      <Card>
        {items === null ? <Skeleton rows={3} />
          : items.length === 0 ? (
            <EmptyState title="Nada marcado neste dia" text="Crie um compromisso ou lembrete. Ele aparece aqui e gera o aviso programado." />
          ) : items.map(it => {
            const consulta = it.type === 'consulta'
            const mine = !consulta && it.owner === userId
            const Row = (mine || consulta) ? 'button' : 'div'
            return (
              <Row key={it.key} className="ag-row" onClick={consulta ? () => setAppt(it) : mine ? () => setEditing(it) : undefined}
                   aria-label={consulta ? `Consulta de ${it.title}` : mine ? `Editar ${it.title}` : undefined}>
                <time>{timeOf(it.at)}</time>
                <span className="grow">{it.title}<small>{it.sub}</small></span>
                <Pill tone={consulta ? STATUS_TONE[it.status] || 'neutral' : 'neutral'}>
                  {consulta ? statusLabel(it.status) : it.type}
                </Pill>
              </Row>
            )
          })}
      </Card>

      {(appt || newAppt) && (
        <AppointmentForm appt={appt} day={day} userId={userId} onClose={closeAppt} onSaved={afterAppt} />
      )}
      {editing && (
        <EventForm item={editing.key ? editing : null} day={day} userId={userId}
                   onClose={closeForm} onSaved={() => { setEditing(null); reload() }} />
      )}
    </div>
  )
}

export function EventForm({ item, day, userId, onClose, onSaved }) {
  const isEdit = Boolean(item)
  const [kind, setKind] = useState(item?.type || 'evento')
  const [title, setTitle] = useState(item?.title || '')
  const [desc, setDesc] = useState(item?.sub || '')
  const [start, setStart] = useState(item
    ? toLocalInput(new Date(item.at))
    : toLocalInput(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0)))
  const [end, setEnd] = useState('')
  const [picked, setPicked] = useState(() => new Set(isEdit ? [] : [60]))
  const [ready, setReady] = useState(!isEdit)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (!isEdit) return
    supabase.from('event_reminders').select('offset_minutes').eq('event_id', item.id).neq('status', 'cancelado')
      .then(({ data, error }) => {
        if (error) setErr('Não foi possível carregar os avisos deste compromisso.')
        else setPicked(new Set((data || []).map(r => r.offset_minutes)))
        setReady(true)
      })
  }, [isEdit, item])

  const toggle = v => setPicked(p => { const n = new Set(p); n.has(v) ? n.delete(v) : n.add(v); return n })
  const canEdit = !isEdit || item.owner === userId

  async function submit(e) {
    e.preventDefault()
    setErr('')
    if (!title.trim()) return setErr('Informe um título.')
    if (!start) return setErr('Informe o horário de início.')
    if (end && new Date(end) <= new Date(start)) return setErr('O fim precisa ser depois do início.')
    setBusy(true)
    try {
      await saveEvent({ id: item?.id, userId, kind, title, description: desc, start, end: end || null,
        offsets: [...picked] })
      onSaved()
    } catch (ex) {
      setErr('Não foi possível salvar: ' + (ex.message || 'erro desconhecido'))
      setBusy(false)
    }
  }

  async function cancel() {
    if (!window.confirm('Cancelar este compromisso? Os avisos também serão cancelados.')) return
    setBusy(true)
    try { await cancelEvent(item.id); onSaved() }
    catch (ex) { setErr('Não foi possível cancelar: ' + ex.message); setBusy(false) }
  }

  return (
    <Modal title={isEdit ? 'Editar compromisso' : 'Novo compromisso'} onClose={onClose}
      footer={<>
        <button type="button" className="btn-ghost" onClick={onClose}>Fechar</button>
        {canEdit && <button type="submit" form="ev-form" className="btn" disabled={busy || !ready}>{busy ? 'Salvando…' : 'Salvar'}</button>}
      </>}>
      <form id="ev-form" onSubmit={submit}>
        <div className="chips" role="group" aria-label="Tipo">
          {[['evento', 'Evento'], ['lembrete', 'Lembrete pessoal']].map(([v, l]) => (
            <button type="button" key={v} className="chip" aria-pressed={kind === v} disabled={!canEdit}
                    onClick={() => setKind(v)}>{l}</button>
          ))}
        </div>
        <label>Título *<input value={title} maxLength={120} onChange={e => setTitle(e.target.value)} disabled={!canEdit} /></label>
        <div className="field-row">
          <label>Início *<input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} disabled={!canEdit} /></label>
          <label>Fim (opcional)<input type="datetime-local" value={end} min={start} onChange={e => setEnd(e.target.value)} disabled={!canEdit} /></label>
        </div>
        <label>Descrição<textarea rows={3} value={desc} onChange={e => setDesc(e.target.value)} disabled={!canEdit} /></label>
        <fieldset>
          <legend>Avisar antes</legend>
          <div className="chips">
            {OFFSETS.map(o => (
              <button type="button" key={o.v} className="chip" aria-pressed={picked.has(o.v)}
                      disabled={!canEdit} onClick={() => toggle(o.v)}>{o.l}</button>
            ))}
          </div>
        </fieldset>
        {err && <p className="err" role="alert">{err}</p>}
        {isEdit && canEdit && <button type="button" className="link danger" onClick={cancel} disabled={busy}>Cancelar este compromisso</button>}
        {isEdit && !canEdit && <p className="muted small">Somente quem criou pode alterar este item.</p>}
      </form>
    </Modal>
  )
}
