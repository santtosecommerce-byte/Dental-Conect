// Edge Function: gera um rascunho de campanha com o Muse (Meta Model API).
// Segurança: só administrador ativo chama. A chave MODEL_API_KEY fica no servidor.
// Privacidade: a função NÃO recebe nem envia dados de pacientes, só o objetivo da campanha.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)

  try {
    const auth = req.headers.get('Authorization') ?? ''
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    })
    const { data: { user } } = await sb.auth.getUser()
    if (!user) return json({ error: 'Não autorizado' }, 401)

    const { data: prof } = await sb.from('profiles').select('role, active').eq('id', user.id).single()
    if (!prof?.active || prof.role !== 'admin') return json({ error: 'Somente administrador' }, 403)

    // Licença: com o sistema em modo somente leitura, a IA também fica bloqueada
    const { data: licOk } = await sb.rpc('licenca_ok')
    if (licOk !== true) return json({ error: 'Licença inativa. Recurso indisponível.' }, 402)

    const body = await req.json().catch(() => ({}))
    const objetivo = String(body.objetivo ?? '').trim()
    const tratamento = String(body.tratamento ?? '').trim()
    const tom = String(body.tom ?? 'acolhedor e profissional').trim()
    if (objetivo.length < 5) return json({ error: 'Descreva o objetivo da campanha.' }, 400)
    if (objetivo.length > 500) return json({ error: 'Objetivo muito longo.' }, 400)

    const prompt = [
      'Você escreve e-mails de relacionamento para um consultório odontológico no Brasil.',
      'Responda SOMENTE com um objeto JSON válido, sem texto antes ou depois, com as chaves:',
      '"assunto" (até 70 caracteres), "corpo" (texto do e-mail, em parágrafos curtos, até 900 caracteres) e "cta" (chamada para ação, até 40 caracteres).',
      'Regras: não invente preços, descontos, prazos de garantia nem resultados clínicos. Não use urgência falsa.',
      'Não use promessas de cura. Inclua a frase: "Para não receber mais e-mails, responda SAIR."',
      `Tom: ${tom}.`,
      tratamento ? `Tratamento em destaque: ${tratamento}.` : '',
      `Objetivo da campanha: ${objetivo}.`,
    ].filter(Boolean).join('\n')

    const r = await fetch('https://api.meta.ai/v1/responses', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('MODEL_API_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'muse-ember-1.0', input: prompt }),
    })
    if (!r.ok) return json({ error: 'O serviço de IA não respondeu. Tente de novo em instantes.' }, 502)
    const data = await r.json()

    // Lê o texto da resposta de forma defensiva (o formato pode variar entre versões da API)
    const texto: string = data.output_text ??
      (data.output ?? []).flatMap((o: any) => (o.content ?? []).map((c: any) => c.text ?? '')).join('')
    const ini = texto.indexOf('{'), fim = texto.lastIndexOf('}')
    if (ini < 0 || fim < 0) return json({ error: 'Resposta inesperada da IA. Tente novamente.' }, 502)
    const parsed = JSON.parse(texto.slice(ini, fim + 1))

    return json({
      assunto: String(parsed.assunto ?? '').slice(0, 120),
      corpo: String(parsed.corpo ?? '').slice(0, 2000),
      cta: String(parsed.cta ?? '').slice(0, 60),
    })
  } catch (e) {
    return json({ error: 'Não foi possível gerar o rascunho: ' + (e as Error).message }, 500)
  }
})
