import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { offsetLabel } from '../agenda.js'

const shownOnDevice = new Set()
const fmt = iso => new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// Avisos enquanto o app estiver aberto. Avisos vencidos enquanto estava fechado aparecem ao abrir.
export default function DueReminders({ userId }) {
  const [due, setDue] = useState([])
  const [err, setErr] = useState('')

  useEffect(() => {
    let alive = true
    async function poll() {
      const { data, error } = await supabase.from('event_reminders')
        .select('id, offset_minutes, notify_at, agenda_events(title, starts_at, cancelled)')
        .eq('owner_id', userId).eq('status', 'pendente')
        .lte('notify_at', new Date().toISOString()).order('notify_at').limit(10)
      if (!alive) return
      if (error) return setErr('Não foi possível verificar os avisos.')
      const live = (data || []).filter(r => r.agenda_events && !r.agenda_events.cancelled)
      setErr(''); setDue(live)
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        live.forEach(r => {
          if (shownOnDevice.has(r.id)) return
          shownOnDevice.add(r.id)
          const n = new Notification(r.agenda_events.title, { body: `${fmt(r.agenda_events.starts_at)} · ${offsetLabel(r.offset_minutes)}`, tag: r.id })
          // Ao tocar na notificação: abre o app, marca como visto no banco e some da tela
          n.onclick = () => { window.focus(); markSeen(r.id); n.close() }
        })
      }
    }
    poll()
    const t = setInterval(poll, 60000)
    return () => { alive = false; clearInterval(t) }
  }, [userId])

  async function markSeen(id) {
    const { data, error } = await supabase.from('event_reminders')
      .update({ status: 'exibido', seen_at: new Date().toISOString() }).eq('id', id).select('id')
    // Sem erro mas sem linha alterada = o banco não aceitou a gravação
    if (error || !data?.length) return setErr('Não foi possível salvar o aviso como visto. Tente de novo.')
    setDue(d => d.filter(x => x.id !== id))
  }
  const dismiss = markSeen

  // Estado do aviso do aparelho: pedido, confirmação e lembrança da escolha
  const [perm, setPerm] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'indisponivel'))
  const [fechado, setFechado] = useState(() => localStorage.getItem('dc-avisos-ok') === '1')
  const [ativado, setAtivado] = useState(false)

  function lembrarEscolha() {
    localStorage.setItem('dc-avisos-ok', '1')
    setFechado(true)
  }
  async function ativarAvisos() {
    const r = await Notification.requestPermission()
    setPerm(r)
    lembrarEscolha()
    if (r === 'granted') {
      setAtivado(true)
      setTimeout(() => setAtivado(false), 3000)
    }
  }

  const mostrarPedido = perm === 'default' && !fechado
  const mostrarIphone = perm === 'indisponivel' && !fechado
  if (!due.length && !err && !mostrarPedido && !mostrarIphone && !ativado) return null

  return (
    <div className="toasts" role="status" aria-live="polite">
      {err && <div className="toast-card"><span className="grow">{err}</span></div>}
      {mostrarPedido && (
        <div className="toast-card">
          <span className="grow">Ative os avisos para receber alertas mesmo fora da tela.</span>
          <button onClick={ativarAvisos}>Ativar</button>
          <button className="toast-x" aria-label="Fechar aviso" onClick={lembrarEscolha}>×</button>
        </div>
      )}
      {mostrarIphone && (
        <div className="toast-card">
          <span className="grow">Para receber avisos no iPhone, adicione o Dental Connect à Tela de Início.</span>
          <button className="toast-x" aria-label="Fechar aviso" onClick={lembrarEscolha}>×</button>
        </div>
      )}
      {ativado && (
        <div className="toast-card toast-ok">
          <span className="grow">Avisos ativados neste aparelho.</span>
        </div>
      )}
      {due.map(r => (
        <div key={r.id} className="toast-card">
          <span className="grow">{r.agenda_events.title}<small> · {fmt(r.agenda_events.starts_at)} ({offsetLabel(r.offset_minutes)})</small></span>
          <button onClick={() => dismiss(r.id)}>Entendi</button>
        </div>
      ))}
    </div>
  )
}
