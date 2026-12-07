// Sinal sonoro discreto para ações concluídas. Desligado por padrão.
// A preferência fica no aparelho (localStorage 'dc-som'). Não usa arquivos de áudio.
const CHAVE = 'dc-som'
let ctx = null

export function somLigado() {
  try { return localStorage.getItem(CHAVE) === '1' } catch { return false }
}
export function definirSom(ligado) {
  try { localStorage.setItem(CHAVE, ligado ? '1' : '0') } catch {}
  window.dispatchEvent(new Event('dc-som-mudou'))
}

// Dois tons suaves e curtos (confirmação)
export function tocarConfirmacao() {
  if (!somLigado()) return
  try {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    ctx = ctx || new AC()
    if (ctx.state === 'suspended') ctx.resume()
    const t0 = ctx.currentTime
    ;[[880, 0], [1320, 0.12]].forEach(([freq, atraso]) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      g.gain.setValueAtTime(0.0001, t0 + atraso)
      g.gain.exponentialRampToValueAtTime(0.12, t0 + atraso + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + atraso + 0.18)
      osc.connect(g).connect(ctx.destination)
      osc.start(t0 + atraso)
      osc.stop(t0 + atraso + 0.2)
    })
  } catch {}
}
