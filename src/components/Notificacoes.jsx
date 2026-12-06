import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'

// Cores com significado fixo: vermelho = urgente, dourado = atenção, azul = informativo.
const ORDEM = { red: 0, gold: 1, blue: 2 }
const money = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const hoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }
const diaISO = off => { const d = hoje(); d.setDate(d.getDate() + off); return d }

export default function Notificacoes() {
  const [itens, setItens] = useState([])
  const [aberto, setAberto] = useState(false)
  const ref = useRef(null)

  async function carregar() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data: prof } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    const role = prof?.role
    const lista = []
    const h = hoje()

    // Vermelho: cobranças vencidas (admin e recepção)
    if (role === 'admin' || role === 'recepcionista') {
      const { data: pag } = await supabase.from('payments').select('amount_due, amount_paid, due_date')
        .in('status', ['pendente', 'parcial']).lt('due_date', h.toISOString().slice(0, 10))
      if (pag?.length) {
        const total = pag.reduce((s, p) => s + Math.max(0, Number(p.amount_due) - Number(p.amount_paid)), 0)
        lista.push({ cor: 'red', titulo: `${pag.length} cobrança(s) em atraso`, texto: `Total a receber: ${money(total)}`, rota: 'financeiro' })
      }
    }

    // Dourado: consultas de hoje e amanhã ainda não confirmadas
    const { data: cons } = await supabase.from('appointments').select('id')
      .eq('status', 'agendada').gte('starts_at', diaISO(0).toISOString()).lt('starts_at', diaISO(2).toISOString())
    if (cons?.length) lista.push({ cor: 'gold', titulo: `${cons.length} consulta(s) aguardando confirmação`, texto: 'Hoje e amanhã', rota: 'whatsapp' })

    // Azul: aniversariantes de hoje
    const { data: pacs } = await supabase.from('patients').select('full_name, birth_date').eq('active', true).not('birth_date', 'is', null)
    const niver = (pacs || []).filter(p => {
      const d = new Date(p.birth_date + 'T00:00:00')
      return d.getDate() === h.getDate() && d.getMonth() === h.getMonth()
    })
    if (niver.length) lista.push({ cor: 'blue', titulo: `${niver.length} aniversariante(s) hoje`, texto: niver.map(p => p.full_name.split(' ')[0]).join(', '), rota: 'pacientes' })

    setItens(lista.sort((a, b) => ORDEM[a.cor] - ORDEM[b.cor]))
  }

  useEffect(() => {
    carregar()
    const t = setInterval(carregar, 60000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (!aberto) return
    const fechar = e => { if (ref.current && !ref.current.contains(e.target)) setAberto(false) }
    document.addEventListener('mousedown', fechar)
    return () => document.removeEventListener('mousedown', fechar)
  }, [aberto])

  const total = itens.length
  const corBadge = itens[0]?.cor || 'blue'

  return (
    <div className="bell-wrap" ref={ref}>
      <button type="button" className="bell" aria-label={`Notificações: ${total}`} aria-expanded={aberto} onClick={() => setAberto(a => !a)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8z" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {total > 0 && <span className={`nbadge nb-${corBadge}`}>{total}</span>}
      </button>
      {aberto && (
        <div className="bell-pop" role="dialog" aria-label="Notificações">
          <div className="bell-legenda">
            <span><i className="dot-red" />Urgente</span><span><i className="dot-gold" />Atenção</span><span><i className="dot-blue" />Informativo</span>
          </div>
          {itens.length === 0 ? <p className="muted small bell-vazio">Nada pendente agora.</p> : itens.map((n, i) => (
            <div key={i} className={`bell-item bi-${n.cor}`}>
              <b>{n.titulo}</b><small>{n.texto}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
