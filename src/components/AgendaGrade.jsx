import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadRange, startOfDay } from '../agenda.js'
import AppointmentForm from './Consultas.jsx'
import { EventForm } from './Agenda.jsx'

const HOUR_PX = 56
const START_H = 7
const END_H = 21
const HOURS = Array.from({ length: END_H - START_H }, (_, i) => START_H + i)
const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const DOW_MINI = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const pad = n => String(n).padStart(2, '0')
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const weekStart = d => { const x = startOfDay(d); return addD(x, -x.getDay()) }
const sameDay = (iso, d) => new Date(iso).toDateString() === d.toDateString()
const isToday = d => d.toDateString() === new Date().toDateString()
const hm = iso => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

const BLOCK_CLASS = { agendada: 'pendente', confirmada: 'confirmado', em_atendimento: 'atendimento', concluida: 'concluido', faltou: 'faltou', cancelada: 'cancelado' }
// Cores de status (documento Dental Connect). Categoria (retorno, encaixe...) fica numa faixa lateral.
const LEGEND = [['pendente', 'Aguardando confirmação'], ['confirmado', 'Confirmada'], ['atendimento', 'Em atendimento'], ['concluido', 'Concluída'], ['faltou', 'Não compareceu'], ['cancelado', 'Cancelada'], ['evento', 'Bloqueio'], ['cat-retorno', 'Retorno'], ['cat-primeira', 'Primeira consulta'], ['cat-encaixe', 'Encaixe / urgência'], ['cat-especial', 'Procedimento especial']]

// Divide em faixas os blocos que se sobrepõem na tela.
// minMin = duração mínima visual (em minutos) de um bloco, pela altura mínima do texto.
function layoutDay(list, minMin) {
  const toMs = x => new Date(x).getTime()
  const startOf = it => toMs(it.at)
  const endOf = it => Math.max(toMs(it.end || new Date(startOf(it) + 60 * 60000)), startOf(it) + minMin * 60000)
  const sorted = [...list].sort((a, b) => startOf(a) - startOf(b) || endOf(b) - endOf(a))
  const out = []
  let cluster = [], clusterEnd = -1
  const flush = () => {
    if (!cluster.length) return
    const lanes = []
    cluster.forEach(it => {
      let lane = lanes.findIndex(e => e <= startOf(it))
      if (lane === -1) { lane = lanes.length; lanes.push(0) }
      lanes[lane] = endOf(it)
      it._lane = lane
    })
    const group = cluster
    group.forEach(it => { it._cols = lanes.length; it._group = group; out.push(it) })
    cluster = []; clusterEnd = -1
  }
  sorted.forEach(it => {
    if (cluster.length && startOf(it) >= clusterEnd) flush()
    cluster.push(it)
    clusterEnd = Math.max(clusterEnd, endOf(it))
  })
  flush()
  return out
}

function place(it, px) {
  const d = new Date(it.at)
  const dayStart = startOfDay(d).getTime()
  const startMin = (d.getTime() - dayStart) / 60000 - START_H * 60
  const endMin = it.end ? (new Date(it.end).getTime() - dayStart) / 60000 - START_H * 60 : startMin + 60
  const top = Math.max(0, startMin) / 60 * px
  const height = Math.max(46, (Math.min(endMin, (END_H - START_H) * 60) - Math.max(0, startMin)) / 60 * px)
  return { top, height }
}

// Semana: sobreposição densa vira um botão que abre o dia, como no Google Agenda
function renderPill(i, px, openDay) {
  const grp = [...i._group].sort((a, b) => new Date(a.at) - new Date(b.at))
  const start = new Date(grp[0].at)
  const end = grp.reduce((m, x) => { const e = new Date(x.end || new Date(new Date(x.at).getTime() + 60 * 60000)); return e > m ? e : m }, new Date(0))
  const p = place({ at: start.toISOString(), end: end.toISOString() }, px)
  return (
    <button key={'p' + grp[0].key} type="button" className="ag-pill" style={{ top: p.top, height: Math.max(p.height, 52), left: '4px', right: '4px' }}
      onClick={openDay} aria-label={`${grp.length} consultas. Abrir o dia.`}>
      <strong>{grp.length} consultas</strong>
      <small>{hm(grp[0].at)} – {hm(end.toISOString())}</small>
    </button>
  )
}

// Sobreposição densa (mais de 2 consultas ao mesmo tempo): um único cartão com uma linha por consulta
function renderDense(i, px, onBlock) {
  const grp = [...i._group].sort((a, b) => new Date(a.at) - new Date(b.at))
  const start = grp.reduce((m, x) => (new Date(x.at) < m ? new Date(x.at) : m), new Date(grp[0].at))
  const end = grp.reduce((m, x) => { const e = new Date(x.end || new Date(new Date(x.at).getTime() + 60 * 60000)); return e > m ? e : m }, new Date(0))
  const p = place({ at: start.toISOString(), end: end.toISOString() }, px)
  return (
    <div key={'c' + grp[0].key} className="ag-cluster" style={{ top: p.top, height: p.height, left: '4px', right: '4px' }}>
      <div className="ag-cluster-h">{grp.length} atendimentos</div>
      {grp.map(x => (
        <button key={x.key} type="button" className={`ag-mini ${x.type === 'consulta' ? BLOCK_CLASS[x.status] : 'evento'}`} onClick={() => onBlock(x)}>
          <b>{hm(x.at)}</b><span>{x.title}{x.sub ? ' · ' + x.sub : ''}</span>
        </button>
      ))}
    </div>
  )
}

export default function AgendaGrade({ userId }) {
  const [view, setView] = useState(() => (typeof matchMedia !== 'undefined' && matchMedia('(max-width: 640px)').matches) ? 'dia' : 'semana')
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()))
  const [calOpen, setCalOpen] = useState(false)
  const [items, setItems] = useState([])
  const [err, setErr] = useState('')
  const [appt, setAppt] = useState(null)
  const [newAppt, setNewAppt] = useState(false)
  const [evt, setEvt] = useState(null)
  const [tick, setTick] = useState(0)
  const [now, setNow] = useState(new Date())
  const [isMobile, setIsMobile] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(max-width: 640px)').matches)
  useEffect(() => {
    const mq = matchMedia('(max-width: 640px)')
    const h = () => setIsMobile(mq.matches)
    mq.addEventListener('change', h)
    return () => mq.removeEventListener('change', h)
  }, [])
  const px = isMobile ? 66 : HOUR_PX

  const days = useMemo(
    () => view === 'dia' ? [startOfDay(anchor)] : Array.from({ length: 7 }, (_, i) => addD(weekStart(anchor), i)),
    [view, anchor])
  const from = days[0]
  const to = addD(days[days.length - 1], 1)

  // Atualização automática a cada 30 s e marcador de hora atual a cada minuto
  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 30000)
    const n = setInterval(() => setNow(new Date()), 60000)
    return () => { clearInterval(t); clearInterval(n) }
  }, [])

  useEffect(() => {
    let alive = true
    loadRange(from, to)
      .then(r => { if (alive) { setItems(r); setErr('') } })
      .catch(e => { if (alive) setErr(e.message) })
    return () => { alive = false }
  }, [from.getTime(), to.getTime(), tick])

  const counts = useMemo(() => {
    const c = { total: 0, pendente: 0, confirmado: 0, concluido: 0, cancelado: 0 }
    items.filter(i => i.type === 'consulta').forEach(i => {
      c.total++
      const k = BLOCK_CLASS[i.status]
      if (k === 'pendente') c.pendente++
      if (k === 'confirmado') c.confirmado++
      if (k === 'concluido') c.concluido++
      if (k === 'cancelado' || k === 'faltou') c.cancelado++
    })
    return c
  }, [items])

  const shift = dir => setAnchor(a => addD(a, dir * (view === 'dia' ? 1 : 7)))
  const titulo = view === 'dia'
    ? anchor.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : `${days[0].toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })} – ${days[6].toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' })}`

  const onBlock = i => { if (i.type === 'consulta') setAppt(i); else setEvt(i) }

  return (
    <div className="agw">
      <aside className="agw-side">
        <button className="btn-gold wide" onClick={() => setNewAppt(true)}>+ Novo agendamento</button>
        <MiniCal value={anchor} onPick={d => setAnchor(startOfDay(d))} />
        <div className="agw-stats">
          <div><span>Consultas</span><b>{counts.total}</b></div>
          <div><span>Confirmadas</span><b>{counts.confirmado}</b></div>
          <div><span>Pendentes</span><b>{counts.pendente}</b></div>
          <div><span>Concluídas</span><b>{counts.concluido}</b></div>
          <div><span>Canceladas</span><b>{counts.cancelado}</b></div>
        </div>
        <div className="agw-legend">
          {LEGEND.map(([k, l]) => <span key={k}><i className={`lg ${k}`} />{l}</span>)}
        </div>
      </aside>

      <section className="agw-main">
        <div className="agw-top">
          <div className="agw-nav">
            <button className="btn-ghost sm" onClick={() => shift(-1)} aria-label="Anterior">‹</button>
            <button className="btn-ghost sm" onClick={() => setAnchor(startOfDay(new Date()))}>Hoje</button>
            <button className="btn-ghost sm" onClick={() => shift(1)} aria-label="Próximo">›</button>
            <button type="button" className="agw-title agw-pick" aria-haspopup="dialog" aria-expanded={calOpen}
              onClick={() => setCalOpen(o => !o)} title="Escolher data">{titulo}<span aria-hidden="true"> ▾</span></button>
          </div>
          <div className="agw-views" role="group" aria-label="Visualização">
            <button className="chip" aria-pressed={view === 'dia'} onClick={() => setView('dia')}>Dia</button>
            <button className="chip" aria-pressed={view === 'semana'} onClick={() => setView('semana')}>Semana</button>
          </div>
        </div>

        {calOpen && createPortal(
          <>
            <div className="agw-cal-bg" onClick={() => setCalOpen(false)} />
            <div className="agw-cal-pop" role="dialog" aria-label="Escolher data">
              <MiniCal value={anchor} onPick={d => { setAnchor(startOfDay(d)); setCalOpen(false) }} />
              <button type="button" className="btn-ghost sm agw-cal-hoje" onClick={() => { setAnchor(startOfDay(new Date())); setCalOpen(false) }}>Ir para hoje</button>
            </div>
          </>, document.body)}
        {isMobile && (
          <div className="ag-strip" aria-label="Escolher dia">
            {Array.from({ length: 9 }, (_, i) => addD(anchor, i - 4)).map(d => (
              <button key={d.toDateString()} type="button"
                className={`${isToday(d) ? 'today' : ''} ${d.toDateString() === anchor.toDateString() ? 'sel' : ''}`}
                onClick={() => setAnchor(startOfDay(d))} aria-pressed={d.toDateString() === anchor.toDateString()}>
                <span>{DOW[d.getDay()]}</span><b>{d.getDate()}</b>
              </button>
            ))}
          </div>
        )}
        {isMobile && (
          <div className="ag-mstats">
            <span>Consultas<b>{counts.total}</b></span>
            <span>Confirmadas<b>{counts.confirmado}</b></span>
            <span>Pendentes<b>{counts.pendente}</b></span>
            <span>Concluídas<b>{counts.concluido}</b></span>
          </div>
        )}
        {err && <p className="err" role="alert">{err}</p>}

        {isMobile && (
          <ol className="ag-list" aria-label="Atendimentos do dia">
            {items.filter(i => sameDay(i.at, anchor)).sort((a, b) => new Date(a.at) - new Date(b.at)).map(i => {
              const k = i.type === 'consulta' ? BLOCK_CLASS[i.status] : 'evento'
              const cat = i.raw?.categoria && i.raw.categoria !== 'normal' ? 'cat-' + i.raw.categoria : ''
              return (
                <li key={i.key}>
                  <button type="button" className={`ag-li ${k} ${cat}`} onClick={() => onBlock(i)}>
                    <span className="ag-li-time">{hm(i.at)}</span>
                    <span className="ag-li-body">
                      <strong>{i.title}</strong>
                      {i.sub && <small>{i.sub}</small>}
                    </span>
                  </button>
                </li>
              )
            })}
            {items.filter(i => sameDay(i.at, anchor)).length === 0 && <li className="ag-li-empty">Nenhum atendimento neste dia.</li>}
          </ol>
        )}
        <div className="ag-grid" style={{ '--cols': days.length }}>
          <div className="ag-head">
            <div className="ag-gutter" />
            {days.map(d => (
              <div key={d.toDateString()} className={`ag-dayh ${isToday(d) ? 'today' : ''}`}>
                <span>{DOW[d.getDay()]}</span><b>{d.getDate()}</b>
              </div>
            ))}
          </div>
          <div className="ag-scroll">
            <div className="ag-body" style={{ height: HOURS.length * px }}>
              <div className="ag-gutter">
                {HOURS.map(h => <span key={h} style={{ top: (h - START_H) * px }}>{pad(h)}:00</span>)}
              </div>
              {days.map(d => (
                <div key={d.toDateString()} className="ag-col">
                  {HOURS.map(h => <i key={h} className="ag-line" style={{ top: (h - START_H) * px }} />)}
                  {isToday(d) && now.getHours() >= START_H && now.getHours() < END_H && (
                    <i className="ag-now" style={{ top: ((now.getHours() - START_H) * 60 + now.getMinutes()) / 60 * px }} />
                  )}
                  {layoutDay(items.filter(i => sameDay(i.at, d)), Math.ceil(46 / px * 60)).map(i => {
                    const weekDense = view === 'semana' && i._cols > 2
                    if (weekDense && i._lane !== 0) return null
                    if (weekDense) return renderPill(i, px, () => { setAnchor(startOfDay(d)); setView('dia') })
                    const p = place(i, px)
                    const k = i.type === 'consulta' ? BLOCK_CLASS[i.status] : 'evento'
                    return (
                      <button key={i.key} type="button" className={`ag-block ${k} ${i.raw?.categoria && i.raw.categoria !== 'normal' ? 'cat-' + i.raw.categoria : ''}`} style={{ top: p.top, height: p.height, left: `calc(${i._lane / i._cols * 100}% + 4px)`, right: `calc(${(i._cols - i._lane - 1) / i._cols * 100}% + 4px)` }}
                        onClick={() => onBlock(i)} aria-label={`${hm(i.at)} ${i.title}`}>
                        <span className="ag-time">{hm(i.at)}</span>
                        <strong className="ag-name">{i.title}</strong>
                        {i.sub && <small>{i.sub}</small>}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="muted small">Atualiza sozinha a cada 30 segundos. Toque em um bloco para ver ou editar.</p>
      </section>

      {createPortal(<button type="button" className="ag-fab" aria-label="Nova consulta" onClick={() => setNewAppt(true)}>+</button>, document.body)}
      {(appt || newAppt) && (
        <AppointmentForm appt={appt} day={anchor} userId={userId}
          onClose={() => { setAppt(null); setNewAppt(false) }}
          onSaved={() => { setAppt(null); setNewAppt(false); setTick(x => x + 1) }} />
      )}
      {evt && (
        <EventForm item={evt} day={anchor} userId={userId}
          onClose={() => setEvt(null)} onSaved={() => { setEvt(null); setTick(x => x + 1) }} />
      )}
    </div>
  )
}

function MiniCal({ value, onPick }) {
  const first = new Date(value.getFullYear(), value.getMonth(), 1)
  const start = addD(first, -first.getDay())
  const cells = Array.from({ length: 42 }, (_, i) => addD(start, i))
  return (
    <div className="mini">
      <div className="mini-h">{value.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</div>
      <div className="mini-g">
        {DOW_MINI.map((d, i) => <span key={i} className="mini-dow">{d}</span>)}
        {cells.map(c => {
          const outro = c.getMonth() !== value.getMonth()
          const sel = c.toDateString() === value.toDateString()
          return (
            <button key={c.toISOString()} type="button"
              className={`mini-d ${outro ? 'out' : ''} ${isToday(c) ? 'today' : ''} ${sel ? 'sel' : ''}`}
              onClick={() => onPick(c)}>{c.getDate()}</button>
          )
        })}
      </div>
    </div>
  )
}
