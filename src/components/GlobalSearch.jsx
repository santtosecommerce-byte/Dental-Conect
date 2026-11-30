import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'

const fmtCpf = c => { const d = (c || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : c || '' }

export default function GlobalSearch() {
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(false)
  const input = useRef(null)

  // Ctrl+K (ou ⌘K) foca a busca de qualquer tela
  useEffect(() => {
    const onKey = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); setOpen(true) }
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  // Busca com pequeno atraso, para não consultar a cada letra
  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); setErr(''); return }
    let alive = true
    setBusy(true)
    const t = setTimeout(async () => {
      const { data, error } = await supabase.rpc('search_patients', { q: q.trim() })
      if (!alive) return
      if (error) setErr('Não foi possível buscar agora.')
      else { setErr(''); setResults(data || []) }
      setBusy(false)
    }, 250)
    return () => { alive = false; clearTimeout(t) }
  }, [q])

  function pick(p) {
    window.__pendingPatient = p
    window.dispatchEvent(new CustomEvent('open-patient', { detail: p }))
    location.hash = 'pacientes'
    setOpen(false); setQ(''); setResults([])
  }

  const show = open && q.trim().length >= 2

  return (
    <div className="gsearch" role="search">
      <div className="gsearch-field">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M16 16l4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
        <input ref={input} type="search" value={q} placeholder="Buscar paciente: nome, CPF ou telefone"
          aria-label="Buscar paciente" autoComplete="off"
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={e => { setQ(e.target.value); setOpen(true) }}
          onKeyDown={e => { if (e.key === 'Escape') { setQ(''); setOpen(false); e.currentTarget.blur() } }} />
        <kbd className="gsearch-kbd" aria-hidden="true">Ctrl K</kbd>
      </div>
      {show && (
        <div className="gsearch-list" role="listbox">
          {busy && results.length === 0 && <div className="gsearch-empty">Buscando…</div>}
          {err && <div className="gsearch-empty err">{err}</div>}
          {!busy && !err && results.length === 0 && <div className="gsearch-empty">Nenhum paciente encontrado.</div>}
          {results.map(p => (
            <button key={p.id} type="button" className="gsearch-item" role="option" onMouseDown={e => e.preventDefault()} onClick={() => pick(p)}>
              <span className="av s">{p.full_name.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase()}</span>
              <span className="grow">
                <strong>{p.full_name}</strong>
                <small>{[fmtCpf(p.cpf), p.whatsapp || p.phone].filter(Boolean).join(' · ') || 'Sem CPF nem telefone'}</small>
              </span>
              {p.status !== 'ativo' && <span className="pill">inativo</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
