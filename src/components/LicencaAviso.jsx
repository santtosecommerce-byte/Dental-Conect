import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

// Aviso de licença. Mostra só quando a licença está inativa ou vencida.
export default function LicencaAviso() {
  const [msg, setMsg] = useState('')
  useEffect(() => {
    supabase.rpc('licenca_ok').then(({ data, error }) => {
      if (error || data === true) return setMsg('')
      supabase.from('licenca').select('mensagem').eq('id', 1).single()
        .then(r => setMsg(r.data?.mensagem || 'Licença inativa. Entre em contato com o suporte.'))
    })
  }, [])
  if (!msg) return null
  return (
    <div className="licenca-aviso" role="alert">
      <b>Modo somente leitura.</b> {msg}
    </div>
  )
}
