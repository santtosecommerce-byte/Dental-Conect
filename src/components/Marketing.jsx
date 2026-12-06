import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { EmptyState } from './ui.jsx'

const TONS = ['acolhedor e profissional', 'descontraído e próximo', 'objetivo e direto']

export default function Marketing({ role }) {
  const [objetivo, setObjetivo] = useState('')
  const [tratamento, setTratamento] = useState('')
  const [tom, setTom] = useState(TONS[0])
  const [rascunho, setRascunho] = useState(null)
  const [nome, setNome] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [lista, setLista] = useState([])

  const carregar = () => supabase.from('marketing_campaigns').select('id, nome, assunto, status, criado_em')
    .order('criado_em', { ascending: false }).limit(20).then(({ data }) => setLista(data || []))

  useEffect(() => { if (role === 'admin') carregar() }, [role])

  if (role !== 'admin') return <EmptyState title="Acesso restrito" text="A área de marketing é liberada só para o administrador." />

  async function gerar(e) {
    e.preventDefault()
    setErr(''); setMsg(''); setBusy(true)
    const { data, error } = await supabase.functions.invoke('gerar-rascunho', { body: { objetivo, tratamento, tom } })
    setBusy(false)
    if (error || data?.error) {
      let detalhe = data?.error || error?.message || 'erro desconhecido'
      try { const ctx = await error?.context?.json?.(); if (ctx?.error) detalhe = ctx.error } catch {}
      return setErr(`Não foi possível gerar o rascunho. Detalhe: ${detalhe}`)
    }
    setRascunho(data)
    setNome(`${tratamento || 'Campanha'} · ${new Date().toLocaleDateString('pt-BR')}`)
  }

  async function salvar() {
    setErr(''); setMsg('')
    if (!nome.trim()) return setErr('Dê um nome à campanha.')
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase.from('marketing_campaigns').insert({
      nome: nome.trim(), objetivo, tratamento: tratamento || null,
      assunto: rascunho.assunto, corpo: rascunho.corpo, cta: rascunho.cta, criado_por: user.id,
    })
    if (error) return setErr('Não foi possível salvar: ' + error.message)
    setMsg('Rascunho salvo. Nenhum e-mail foi enviado.')
    setRascunho(null); setObjetivo(''); setTratamento('')
    carregar()
  }

  return (
    <>
      <header className="page-head"><div><h1>Marketing</h1><p className="muted small">Rascunhos de e-mail com apoio do Muse. Nada é enviado nesta etapa.</p></div></header>

      <form className="card" onSubmit={gerar}>
        <label>Objetivo da campanha *<textarea rows={3} maxLength={500} value={objetivo} onChange={e => setObjetivo(e.target.value)}
          placeholder="Ex.: incentivar a limpeza semestral antes do fim do ano" /></label>
        <div className="field-row">
          <label>Tratamento em destaque<input value={tratamento} maxLength={80} onChange={e => setTratamento(e.target.value)} placeholder="Ex.: clareamento" /></label>
          <label>Tom<select value={tom} onChange={e => setTom(e.target.value)}>{TONS.map(t => <option key={t}>{t}</option>)}</select></label>
        </div>
        <button className="btn" disabled={busy || objetivo.trim().length < 5}>{busy ? 'Gerando…' : 'Gerar rascunho'}</button>
        {err && <p className="err" role="alert">{err}</p>}
      </form>

      {rascunho && (
        <section className="card">
          <h2 className="sec">Revise antes de salvar</h2>
          <label>Nome da campanha<input value={nome} maxLength={120} onChange={e => setNome(e.target.value)} /></label>
          <label>Assunto<input value={rascunho.assunto} onChange={e => setRascunho({ ...rascunho, assunto: e.target.value })} /></label>
          <label>Texto<textarea rows={8} value={rascunho.corpo} onChange={e => setRascunho({ ...rascunho, corpo: e.target.value })} /></label>
          <label>Chamada para ação<input value={rascunho.cta} onChange={e => setRascunho({ ...rascunho, cta: e.target.value })} /></label>
          <button className="btn" onClick={salvar}>Salvar rascunho</button>
        </section>
      )}

      {msg && <p className="ok" role="status">{msg}</p>}

      <section className="card">
        <h2 className="sec">Rascunhos salvos</h2>
        {lista.length === 0 ? <EmptyState title="Nenhum rascunho ainda" text="Gere o primeiro acima." /> : lista.map(c => (
          <div key={c.id} className="list-row">
            <span className="grow">{c.nome}<small>{c.assunto || 'Sem assunto'} · {new Date(c.criado_em).toLocaleDateString('pt-BR')}</small></span>
            <span className="pill">{c.status}</span>
          </div>
        ))}
      </section>
    </>
  )
}
