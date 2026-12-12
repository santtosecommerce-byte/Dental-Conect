import { useState } from 'react'

// Formas aceitas hoje: Dinheiro, PIX e Cartão (débito ou crédito).
// Os valores gravados continuam os mesmos do histórico: 'Dinheiro', 'Pix', 'Débito', 'Crédito'.
// Boleto e transferência ficam para depois.
export const FORMAS_ACEITAS = ['Dinheiro', 'Pix', 'Débito', 'Crédito']
const CARTOES = ['Débito', 'Crédito']

export default function FormaPagamento({ value, onChange, parcelas, onParcelas, obrigatorio = false, id = 'forma' }) {
  // O grupo (Dinheiro, Pix ou Cartão) é local, para permitir escolher "Cartão" antes do tipo
  const [grupo, setGrupo] = useState(() => (CARTOES.includes(value) ? 'Cartão' : value || ''))
  const cartao = grupo === 'Cartão'

  function escolherGrupo(g) {
    setGrupo(g)
    onChange(g === 'Cartão' || !g ? '' : g)
  }

  return (
    <>
      <label>Forma de pagamento{obrigatorio ? ' *' : ''}
        <select id={id} value={grupo} onChange={e => escolherGrupo(e.target.value)}>
          <option value="">Escolha…</option>
          <option value="Dinheiro">Dinheiro</option>
          <option value="Pix">PIX</option>
          <option value="Cartão">Cartão</option>
        </select>
      </label>
      {cartao && (
        <label>Tipo de cartão{obrigatorio ? ' *' : ''}
          <select value={CARTOES.includes(value) ? value : ''} onChange={e => onChange(e.target.value)}>
            <option value="">Escolha…</option>
            <option value="Débito">Cartão de débito</option>
            <option value="Crédito">Cartão de crédito</option>
          </select>
        </label>
      )}
      {value === 'Crédito' && onParcelas && (
        <label>Parcelas *
          <select value={parcelas} onChange={e => onParcelas(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}x</option>)}
          </select>
        </label>
      )}
    </>
  )
}
