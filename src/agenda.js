import { supabase } from './supabase'

export const OFFSETS = [
  { v: 0, l: 'No horário' },
  { v: 15, l: '15 min antes' },
  { v: 60, l: '1 hora antes' },
  { v: 1440, l: '1 dia antes' },
  { v: 2880, l: '2 dias antes' },
]
export const offsetLabel = v => OFFSETS.find(o => o.v === v)?.l || `${v} min antes`

export function startOfDay(d) {
  const x = new Date(d); x.setHours(0, 0, 0, 0); return x
}

// Une consultas (appointments) e compromissos (agenda_events) numa única lista.
export async function loadRange(from, to) {
  const s = from, e = to
  const [ap, ev] = await Promise.all([
    supabase.from('appointments').select('id, starts_at, ends_at, status, notes, categoria, nome_avulso, patient_id, professional_id, procedure_id, patients(full_name), procedures(name)')
      .gte('starts_at', s.toISOString()).lt('starts_at', e.toISOString()).order('starts_at'),
    supabase.from('agenda_events').select('id, kind, title, description, starts_at, ends_at, owner_id')
      .eq('cancelled', false).gte('starts_at', s.toISOString()).lt('starts_at', e.toISOString()).order('starts_at'),
  ])
  if (ap.error) throw new Error('Consultas: ' + ap.error.message)
  if (ev.error) throw new Error('Compromissos: ' + ev.error.message)
  return [
    ...ap.data.map(a => ({ key: 'a' + a.id, id: a.id, type: 'consulta', at: a.starts_at, end: a.ends_at,
      title: a.patients?.full_name || a.nome_avulso || '—', sub: [a.procedures?.name, a.notes].filter(Boolean).join(' · '), status: a.status, raw: a })),
    ...ev.data.map(x => ({ key: 'e' + x.id, id: x.id, type: x.kind, at: x.starts_at, end: x.ends_at,
      title: x.title, sub: x.description || '', owner: x.owner_id })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at))
}

export async function loadDay(day) {
  const s = startOfDay(day), e = new Date(s); e.setDate(e.getDate() + 1)
  return loadRange(s, e)
}

export async function saveEvent({ id, userId, kind, title, description, start, end, offsets }) {
  const payload = {
    kind, title: title.trim(), description: description?.trim() || null,
    starts_at: new Date(start).toISOString(),
    ends_at: end ? new Date(end).toISOString() : null,
  }
  let eventId = id
  if (id) {
    const { error } = await supabase.from('agenda_events').update(payload).eq('id', id)
    if (error) throw error
  } else {
    const { data, error } = await supabase.from('agenda_events').insert({ ...payload, owner_id: userId }).select('id').single()
    if (error) throw error
    eventId = data.id
  }

  // Avisos: cria só os novos, reativa os escolhidos de novo e cancela os desmarcados.
  const { data: existing, error: e1 } = await supabase.from('event_reminders')
    .select('offset_minutes, status').eq('event_id', eventId)
  if (e1) throw e1
  const known = new Set(existing.map(r => r.offset_minutes))
  const toInsert = offsets.filter(o => !known.has(o))
    .map(o => ({ event_id: eventId, owner_id: userId, offset_minutes: o, status: 'pendente' }))
  if (toInsert.length) {
    const { error } = await supabase.from('event_reminders').insert(toInsert)
    if (error) throw error
  }
  const reopen = existing.filter(r => offsets.includes(r.offset_minutes) && r.status === 'cancelado').map(r => r.offset_minutes)
  const close = existing.filter(r => !offsets.includes(r.offset_minutes) && r.status !== 'cancelado').map(r => r.offset_minutes)
  if (reopen.length) {
    const { error } = await supabase.from('event_reminders').update({ status: 'pendente' })
      .eq('event_id', eventId).in('offset_minutes', reopen)
    if (error) throw error
  }
  if (close.length) {
    const { error } = await supabase.from('event_reminders').update({ status: 'cancelado' })
      .eq('event_id', eventId).in('offset_minutes', close)
    if (error) throw error
  }
  return eventId
}

// Cancela (não apaga) o compromisso; o trigger cancela os avisos.
export async function cancelEvent(id) {
  const { error } = await supabase.from('agenda_events').update({ cancelled: true }).eq('id', id)
  if (error) throw error
}
