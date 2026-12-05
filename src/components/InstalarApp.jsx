import { useEffect, useState } from 'react'

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const jaInstalado = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true

// Cada passo tem uma ilustração simples: a área destacada mostra onde tocar.
const GUIA = {
  iphone: {
    nome: 'iPhone', via: 'pelo Safari',
    passos: [
      { t: 'Toque em Compartilhar', d: 'O quadrado com a seta, na barra de baixo do Safari.', mk: 'share' },
      { t: 'Adicionar à Tela de Início', d: 'Role a lista para baixo e toque nessa opção.', mk: 'menu' },
      { t: 'Toque em Adicionar', d: 'No canto superior direito.', mk: 'add' },
      { t: 'Pronto!', d: 'O ícone do Dental Connect aparece na sua tela inicial.', mk: 'home' },
    ],
  },
  android: {
    nome: 'Android', via: 'pelo Chrome',
    passos: [
      { t: 'Toque nos três pontinhos', d: 'No canto superior direito do Chrome.', mk: 'dots' },
      { t: 'Instalar app', d: 'Ou “Adicionar à tela inicial”, dependendo do celular.', mk: 'menuA' },
      { t: 'Confirme', d: 'Toque em Instalar na janela que aparecer.', mk: 'confirm' },
      { t: 'Pronto!', d: 'O ícone aparece junto dos seus outros apps.', mk: 'homeA' },
    ],
  },
}

// Ilustração do celular, com a parte que deve ser tocada destacada
function Mock({ kind }) {
  return (
    <div className="ig2-phone" aria-hidden="true">
      <div className="ig2-notch" />
      <div className="ig2-screen">
        {kind === 'share' && <><div className="ig2-bar" /><div className="ig2-bottom"><span>‹</span><span>›</span><span className="ig2-hl ig2-share">⇪</span><span>▢</span><span>⧉</span></div></>}
        {kind === 'menu' && <div className="ig2-list"><span>Copiar</span><span>Adicionar Favorito</span><span className="ig2-hl ig2-row">Adicionar à Tela de Início</span><span>Imprimir</span></div>}
        {kind === 'add' && <div className="ig2-add"><span>Cancelar</span><span className="ig2-hl ig2-pill">Adicionar</span><div className="ig2-app">DC</div></div>}
        {kind === 'home' && <div className="ig2-grid">{[...Array(8)].map((_, i) => <i key={i} />)}<div className="ig2-app ig2-hl">DC</div></div>}
        {kind === 'dots' && <><div className="ig2-bar"><span className="ig2-hl ig2-dots">⋮</span></div><div className="ig2-content" /></>}
        {kind === 'menuA' && <div className="ig2-list ig2-listA"><span>Nova guia</span><span>Favoritos</span><span className="ig2-hl ig2-row">Instalar app</span><span>Compartilhar</span></div>}
        {kind === 'confirm' && <div className="ig2-dialog"><b>Instalar Dental Connect?</b><span className="ig2-hl ig2-pill">Instalar</span></div>}
        {kind === 'homeA' && <div className="ig2-grid">{[...Array(8)].map((_, i) => <i key={i} />)}<div className="ig2-app ig2-hl">DC</div></div>}
      </div>
    </div>
  )
}

export default function InstalarApp() {
  const [instalado, setInstalado] = useState(false)
  const [evento, setEvento] = useState(null)
  const [aberto, setAberto] = useState(null)
  const [pronto, setPronto] = useState(false)
  const ios = typeof navigator !== 'undefined' && isIOS()

  useEffect(() => {
    setInstalado(jaInstalado())
    if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(() => {})
    const onPrompt = e => { e.preventDefault(); setEvento(e) }
    const onInstalado = () => { setPronto(true); setInstalado(true) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalado)
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalado) }
  }, [])

  if (instalado) return null
  if (pronto) return <p className="ig2-ok" role="status">Dental Connect instalado neste aparelho.</p>

  async function instalarAndroid() {
    if (!evento) return
    evento.prompt()
    const { outcome } = await evento.userChoice
    if (outcome === 'accepted') setPronto(true)
    setEvento(null)
  }

  const chave = aberto
  const g = chave ? GUIA[chave] : null

  return (
    <section className="ig2" aria-label="Instalar o Dental Connect no celular">
      <p className="ig2-kicker">Instale no seu celular</p>
      <div className="ig2-cards">
        {['iphone', 'android'].map(k => (
          <button key={k} type="button" className={`ig2-card ${(k === 'iphone') === ios ? 'on' : ''}`}
            aria-expanded={aberto === k} onClick={() => setAberto(aberto === k ? null : k)}>
            <span className="ig2-ico" aria-hidden="true">▯</span>
            <span className="ig2-title">{GUIA[k].nome}</span>
            <span className="ig2-sub">{k === 'iphone' ? 'iOS · Safari' : 'Chrome'}</span>
          </button>
        ))}
      </div>

      {g && (
        <div className="ig2-panel">
          <div className="ig2-head">
            <span className="ig2-ico" aria-hidden="true">▯</span>
            <strong>{g.nome}</strong>
            <span className="ig2-tag">{g.via}</span>
          </div>
          {chave === 'android' && evento && <button type="button" className="ig2-btn" onClick={instalarAndroid}>Instalar agora</button>}
          <ol className="ig2-steps">
            {g.passos.map((p, i) => (
              <li key={i} className="ig2-step">
                <Mock kind={p.mk} />
                <div className="ig2-text">
                  <span className="ig2-num">{i + 1}</span>
                  <b>{p.t}</b>
                  <p>{p.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <button type="button" className="ig2-other" onClick={() => setAberto(chave === 'iphone' ? 'android' : 'iphone')}>
            {chave === 'iphone' ? 'Usa Android? Ver como instalar' : 'Usa iPhone? Ver como instalar'}
          </button>
        </div>
      )}
    </section>
  )
}
