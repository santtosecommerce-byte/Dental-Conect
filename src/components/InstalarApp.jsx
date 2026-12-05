import { useEffect, useState } from 'react'

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const jaInstalado = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true

const PASSOS = {
  iphone: ['Toque em Compartilhar, o quadrado com a seta, na barra do Safari.', 'Role a lista e toque em Adicionar à Tela de Início.', 'Toque em Adicionar, no canto superior direito.', 'Pronto: o ícone aparece na sua tela inicial.'],
  android: ['Toque nos três pontinhos, no canto superior direito do Chrome.', 'Toque em Instalar app ou Adicionar à tela inicial.', 'Confirme em Instalar.', 'Pronto: o ícone aparece junto dos seus apps.'],
}

const APPLE = (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M16.4 12.6c0-2.2 1.8-3.3 1.9-3.4-1-1.5-2.6-1.7-3.2-1.7-1.4-.1-2.7.8-3.4.8-.7 0-1.8-.8-3-.8-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 6.9 1.2 9.1.8 1.1 1.7 2.3 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7c1.3 0 2.1-1.1 2.8-2.2.9-1.3 1.2-2.5 1.2-2.6 0 0-2.7-1-2.7-4.2zM14.1 5.4c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.7 1.4-.6.7-1.1 1.8-1 2.9 1 .1 2.1-.5 2.7-1.3z" />
  </svg>
)
const ROBO = (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M7 9.5a5 5 0 0 1 10 0z" />
    <rect x="7" y="10.5" width="10" height="8" rx="1.5" />
    <rect x="4.5" y="10.5" width="1.8" height="6" rx=".9" />
    <rect x="17.7" y="10.5" width="1.8" height="6" rx=".9" />
    <rect x="9" y="18.5" width="2" height="3" rx="1" />
    <rect x="13" y="18.5" width="2" height="3" rx="1" />
    <path d="M8.6 6.4l-1.2-1.6M15.4 6.4l1.2-1.6" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    <circle cx="10" cy="7.6" r=".7" fill="#0c1d28" />
    <circle cx="14" cy="7.6" r=".7" fill="#0c1d28" />
  </svg>
)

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
  if (pronto) return <p className="im-ok" role="status">Dental Connect instalado neste aparelho.</p>

  async function instalarAndroid() {
    if (!evento) return
    evento.prompt()
    const { outcome } = await evento.userChoice
    if (outcome === 'accepted') setPronto(true)
    setEvento(null)
  }

  const cartoes = [
    { k: 'iphone', t: 'iPhone', s: 'iOS · Safari' },
    { k: 'android', t: 'Android', s: 'Chrome' },
  ]

  return (
    <section className="im" aria-label="Instalar o Dental Connect no celular">
      <p className="im-titulo">Instale no seu celular</p>
      <div className="im-cards">
        {cartoes.map(c => (
          <button key={c.k} type="button" className={`im-card ${(c.k === 'iphone') === ios ? 'on' : ''}`} onClick={() => setAberto(c.k)}>
            <span className="im-ico">{c.k === 'iphone' ? APPLE : ROBO}</span>
            <span className="im-nome">{c.t}</span>
            <span className="im-sub">{c.s}</span>
          </button>
        ))}
      </div>

      {aberto && (
        <div className="im-fundo" onClick={() => setAberto(null)}>
          <div className="im-folha" role="dialog" aria-label={`Como instalar no ${aberto === 'iphone' ? 'iPhone' : 'Android'}`} onClick={e => e.stopPropagation()}>
            <div className="im-grip" />
            <h3 className="im-h">{aberto === 'iphone' ? 'iPhone · pelo Safari' : 'Android · pelo Chrome'}</h3>
            {aberto === 'android' && evento && <button type="button" className="im-btn" onClick={instalarAndroid}>Instalar agora</button>}
            <ol className="im-passos">
              {PASSOS[aberto].map((p, i) => <li key={i}><b>{i + 1}</b><span>{p}</span></li>)}
            </ol>
            <button type="button" className="im-fechar" onClick={() => setAberto(null)}>Fechar</button>
          </div>
        </div>
      )}
    </section>
  )
}
