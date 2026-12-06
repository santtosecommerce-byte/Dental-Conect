import { useState } from 'react'
import { supabase } from '../supabase'

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO']
const TIPOS = ['image/jpeg', 'image/png', 'application/pdf']
const MAX = 5 * 1024 * 1024

export default function CadastroProfissional() {
  const [f, setF] = useState({ nome: '', email: '', telefone: '', cro: '', uf: 'SP', consent: false })
  const [arquivos, setArquivos] = useState({ identidade: null, cro: null })
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const [ok, setOk] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  function escolher(k) {
    return e => {
      const file = e.target.files?.[0]
      if (!file) return
      if (!TIPOS.includes(file.type)) return setErro('Envie uma foto (JPG ou PNG) ou um PDF.')
      if (file.size > MAX) return setErro('Cada arquivo deve ter no máximo 5 MB.')
      setErro('')
      setArquivos({ ...arquivos, [k]: file })
    }
  }

  async function enviar(e) {
    e.preventDefault()
    setErro('')
    if (!f.consent) return setErro('Para continuar, aceite o tratamento dos seus dados.')
    if (!arquivos.identidade || !arquivos.cro) return setErro('Envie o documento de identidade e o comprovante do CRO.')
    setBusy(true)
    const pasta = crypto.randomUUID()
    const extensao = arquivo => arquivo.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '')
    const pathId = `${pasta}/identidade.${extensao(arquivos.identidade)}`
    const pathCro = `${pasta}/cro.${extensao(arquivos.cro)}`
    const up1 = await supabase.storage.from('cadastro-docs').upload(pathId, arquivos.identidade, { contentType: arquivos.identidade.type })
    const up2 = up1.error ? up1 : await supabase.storage.from('cadastro-docs').upload(pathCro, arquivos.cro, { contentType: arquivos.cro.type })
    if (up1.error || up2.error) { setBusy(false); return setErro('Não foi possível enviar os documentos. Tente novamente.') }
    const { error } = await supabase.from('cadastros').insert({
      nome: f.nome.trim(), email: f.email.trim().toLowerCase(), telefone: f.telefone.replace(/\D/g, ''),
      cro: f.cro.replace(/\D/g, ''), uf_cro: f.uf, doc_identidade: pathId, doc_cro: pathCro,
      consentimento_lgpd: true,
    })
    setBusy(false)
    if (error) return setErro('Não foi possível enviar o cadastro. Verifique os dados e tente de novo.')
    setOk(true)
  }

  if (ok) return (
    <main className="cad-wrap">
      <section className="cad-card">
        <h1>Cadastro recebido</h1>
        <p className="muted">Vamos conferir seu CRO e seus documentos. Assim que aprovarmos, enviamos o acesso e o período de teste de 14 dias para o seu e-mail.</p>
      </section>
    </main>
  )

  return (
    <main className="cad-wrap">
      <form className="cad-card" onSubmit={enviar} noValidate>
        <p className="cad-over">Dental Connect</p>
        <h1>Peça seu acesso</h1>
        <p className="muted">Teste grátis por 14 dias. Para análise, confirmamos seu CRO e seus documentos.</p>

        <label>Nome completo<input value={f.nome} onChange={set('nome')} autoComplete="name" required /></label>
        <label>E-mail<input type="email" value={f.email} onChange={set('email')} autoComplete="email" required /></label>
        <label>WhatsApp<input inputMode="tel" value={f.telefone} onChange={set('telefone')} placeholder="(11) 99999-9999" required /></label>
        <div className="cad-linha">
          <label>Número do CRO<input inputMode="numeric" value={f.cro} onChange={set('cro')} required /></label>
          <label>UF do CRO<select value={f.uf} onChange={set('uf')}>{UFS.map(u => <option key={u}>{u}</option>)}</select></label>
        </div>

        <label>Documento de identidade (foto ou PDF, até 5 MB)<input type="file" accept="image/jpeg,image/png,application/pdf" onChange={escolher('identidade')} /></label>
        {arquivos.identidade && <small className="muted">Anexado: {arquivos.identidade.name}</small>}
        <label>Comprovante do CRO (foto ou PDF, até 5 MB)<input type="file" accept="image/jpeg,image/png,application/pdf" onChange={escolher('cro')} /></label>
        {arquivos.cro && <small className="muted">Anexado: {arquivos.cro.name}</small>}

        <label className="cad-check"><input type="checkbox" checked={f.consent} onChange={set('consent')} />
          <span>Autorizo o tratamento dos meus dados para análise do cadastro, conforme a <a href="#politica">Política de Privacidade</a>.</span>
        </label>

        {erro && <p className="err" role="alert">{erro}</p>}
        <button className="btn-gold wide" disabled={busy}>{busy ? 'Enviando…' : 'Enviar cadastro'}</button>
        <p className="muted small">Sem cartão agora. O pagamento só é pedido ao fim do teste.</p>
      </form>
    </main>
  )
}
