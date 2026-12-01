// =====================================================================
// VozAudit — Edge Function: processar-evidencia
//
// Recebe { evidencia_id } e:
//  • ÁUDIO: transcreve (Whisper) e pede ao LLM para distribuir os trechos
//    entre os itens do checklist, sugerindo conforme / não conforme / NA.
//  • FOTO:  pede ao modelo com visão para descrever a foto, escolher o item
//    a que ela se refere e (se der) sugerir o status.
//
// Respostas já definidas por um humano NUNCA são sobrescritas pela IA.
//
// Secrets necessários (Supabase > Edge Functions > Secrets):
//   OPENAI_API_KEY            (obrigatório)
//   OPENAI_MODEL              (opcional, padrão gpt-4o-mini)
//   OPENAI_TRANSCRIBE_MODEL   (opcional, padrão whisper-1)
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY já existem.
// =====================================================================
import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2'

const BUCKET = 'audit-evidencias'
const OPENAI_KEY = Deno.env.get('OPENAI_API_KEY') ?? ''
const MODEL = Deno.env.get('OPENAI_MODEL') ?? 'gpt-4o-mini'
const TRANSCRIBE_MODEL = Deno.env.get('OPENAI_TRANSCRIBE_MODEL') ?? 'whisper-1'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

type Item = { id: string; codigo: string | null; pergunta: string; regra: string | null; secao: { nome: string } | null }
type Sugestao = { item_id: string; status: 'conforme' | 'nao_conforme' | 'nao_aplica'; trecho: string; analise: string; confianca: number }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (!OPENAI_KEY) return json({ erro: 'OPENAI_API_KEY não configurada nas secrets da função.' }, 500)

  // 1) Quem está chamando? Usa o JWT do usuário para checar acesso via RLS.
  const authHeader = req.headers.get('Authorization') ?? ''
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  })
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  let evidenciaId = ''
  try {
    ;({ evidencia_id: evidenciaId } = await req.json())
  } catch { /* corpo inválido */ }
  if (!evidenciaId) return json({ erro: 'evidencia_id é obrigatório' }, 400)

  // Se o usuário não enxerga a evidência pela RLS, não tem acesso.
  const { data: visivel } = await userClient.from('audit_evidencias').select('id').eq('id', evidenciaId).maybeSingle()
  if (!visivel) return json({ erro: 'Evidência não encontrada ou sem acesso' }, 404)

  try {
    await admin.from('audit_evidencias').update({ processamento: 'processando', erro: null }).eq('id', evidenciaId)
    const resultado = await processar(admin, evidenciaId)
    await admin.from('audit_evidencias')
      .update({ processamento: 'ok', processado_em: new Date().toISOString() }).eq('id', evidenciaId)
    return json({ ok: true, ...resultado })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[processar-evidencia]', msg)
    await admin.from('audit_evidencias').update({ processamento: 'erro', erro: msg.slice(0, 500) }).eq('id', evidenciaId)
    return json({ erro: msg }, 500)
  }
})

async function processar(db: SupabaseClient, evidenciaId: string) {
  const { data: ev, error } = await db.from('audit_evidencias').select('*').eq('id', evidenciaId).single()
  if (error || !ev) throw new Error('Evidência não encontrada')

  const { data: aud } = await db.from('audit_auditorias')
    .select('id, checklist_id, cliente:audit_clientes(nome, contexto), unidade:audit_unidades(nome)')
    .eq('id', ev.auditoria_id).single()
  if (!aud) throw new Error('Auditoria não encontrada')

  // Se a evidência foi gravada para um item específico, a IA só avalia esse item.
  let q = db.from('audit_checklist_itens')
    .select('id, codigo, pergunta, regra, secao:audit_secoes(nome)')
    .eq('checklist_id', aud.checklist_id).order('ordem')
  if (ev.item_id) q = q.eq('id', ev.item_id)
  const { data: itens } = await q
  if (!itens?.length) throw new Error('Checklist sem itens')

  const { data: respostas } = await db.from('audit_respostas')
    .select('id, item_id, definido_por').eq('auditoria_id', ev.auditoria_id)
  const respPorItem = new Map((respostas ?? []).map((r) => [r.item_id, r]))

  // Baixa o arquivo do Storage
  const { data: arquivo, error: dlErr } = await db.storage.from(BUCKET).download(ev.path)
  if (dlErr || !arquivo) throw new Error('Falha ao baixar o arquivo: ' + dlErr?.message)

  // deno-lint-ignore no-explicit-any
  const cliente = aud.cliente as any
  const contexto = [
    cliente?.nome && `Cliente: ${cliente.nome}`,
    cliente?.contexto && `Contexto do cliente: ${cliente.contexto}`,
    // deno-lint-ignore no-explicit-any
    (aud.unidade as any)?.nome && `Unidade: ${(aud.unidade as any).nome}`,
  ].filter(Boolean).join('\n')

  const listaItens = (itens as unknown as Item[]).map((i) =>
    `- item_id: ${i.id}\n  código: ${i.codigo ?? '-'} | seção: ${i.secao?.nome ?? '-'}\n  pergunta: ${i.pergunta}\n  critério: ${i.regra ?? '-'}`
  ).join('\n')

  if (ev.tipo === 'audio') {
    const transcricao = await transcrever(arquivo, ev.mime ?? 'audio/webm')
    await db.from('audit_evidencias').update({ transcricao }).eq('id', ev.id)
    if (!transcricao.trim()) return { transcricao, itens: 0 }

    const sugestoes = await distribuir(transcricao, listaItens, contexto, !!ev.item_id)
    const validos = new Set(itens.map((i) => i.id))
    let aplicadas = 0
    for (const s of sugestoes) {
      if (!validos.has(s.item_id)) continue
      const resp = respPorItem.get(s.item_id)
      if (!resp) continue
      await db.from('audit_evidencia_itens').insert({
        empresa_id: ev.empresa_id, auditoria_id: ev.auditoria_id, evidencia_id: ev.id,
        resposta_id: resp.id, trecho: s.trecho, confianca: s.confianca,
      })
      if (resp.definido_por === 'humano') continue // não sobrescreve decisão do auditor
      await db.from('audit_respostas').update({
        status_resposta: s.status, ia_analise: s.analise, ia_confianca: s.confianca,
        definido_por: 'ia', definido_em: new Date().toISOString(),
      }).eq('id', resp.id)
      aplicadas++
    }
    return { transcricao, itens: aplicadas }
  }

  // FOTO
  const foto = await analisarFoto(arquivo, ev.mime ?? 'image/jpeg', listaItens, contexto, ev.item_id)
  const itemId = ev.item_id ?? (itens.some((i) => i.id === foto.item_id) ? foto.item_id : null)
  const resp = itemId ? respPorItem.get(itemId) : undefined
  await db.from('audit_evidencias').update({
    descricao: foto.descricao, item_id: itemId, resposta_id: resp?.id ?? null,
  }).eq('id', ev.id)
  if (resp && foto.status && resp.definido_por !== 'humano') {
    await db.from('audit_respostas').update({
      status_resposta: foto.status, ia_analise: foto.analise, ia_confianca: foto.confianca,
      definido_por: 'ia', definido_em: new Date().toISOString(),
    }).eq('id', resp.id)
  }
  return { descricao: foto.descricao, item_id: itemId }
}

// ---------------------------------------------------------------------
// OpenAI
// ---------------------------------------------------------------------
async function transcrever(arquivo: Blob, mime: string): Promise<string> {
  const ext = mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : mime.includes('ogg') ? 'ogg' : mime.includes('mpeg') ? 'mp3' : 'webm'
  const form = new FormData()
  form.append('file', new File([arquivo], `audio.${ext}`, { type: mime.split(';')[0] }))
  form.append('model', TRANSCRIBE_MODEL)
  form.append('language', 'pt')
  const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${OPENAI_KEY}` }, body: form,
  })
  if (!r.ok) throw new Error(`Transcrição falhou (${r.status}): ${await r.text()}`)
  const d = await r.json()
  return d.text ?? ''
}

async function chatJSON(messages: unknown[], schema: Record<string, unknown>, nome: string) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${OPENAI_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.1,
      messages,
      response_format: { type: 'json_schema', json_schema: { name: nome, strict: true, schema } },
    }),
  })
  if (!r.ok) throw new Error(`LLM falhou (${r.status}): ${await r.text()}`)
  const d = await r.json()
  return JSON.parse(d.choices[0].message.content)
}

const SISTEMA = `Você é um auditor de qualidade e segurança alimentar. Avalia itens de checklist
com base no que o auditor falou ou fotografou em campo. Seja conservador: só marque um item se a
evidência falar claramente dele. "conforme" = atende ao critério; "nao_conforme" = não atende;
"nao_aplica" = o auditor disse que não se aplica. Responda sempre em português do Brasil.`

async function distribuir(transcricao: string, listaItens: string, contexto: string, itemUnico: boolean): Promise<Sugestao[]> {
  const schema = {
    type: 'object', additionalProperties: false, required: ['itens'],
    properties: {
      itens: {
        type: 'array',
        items: {
          type: 'object', additionalProperties: false,
          required: ['item_id', 'status', 'trecho', 'analise', 'confianca'],
          properties: {
            item_id: { type: 'string' },
            status: { type: 'string', enum: ['conforme', 'nao_conforme', 'nao_aplica'] },
            trecho: { type: 'string', description: 'Trecho literal da transcrição que embasa a decisão' },
            analise: { type: 'string', description: 'Justificativa curta (1-2 frases)' },
            confianca: { type: 'number', description: 'De 0 a 1' },
          },
        },
      },
    },
  }
  const instrucao = itemUnico
    ? 'O áudio foi gravado para o item abaixo. Avalie-o se a fala permitir.'
    : 'Identifique quais itens o auditor comentou no áudio. Ignore os itens não mencionados. Um mesmo áudio pode cobrir vários itens.'
  const out = await chatJSON([
    { role: 'system', content: SISTEMA },
    { role: 'user', content: `${contexto}\n\n${instrucao}\n\nITENS DO CHECKLIST:\n${listaItens}\n\nTRANSCRIÇÃO DO ÁUDIO:\n"""${transcricao}"""` },
  ], schema, 'distribuicao')
  return out.itens ?? []
}

async function analisarFoto(arquivo: Blob, mime: string, listaItens: string, contexto: string, itemFixo: string | null) {
  const b64 = toBase64(new Uint8Array(await arquivo.arrayBuffer()))
  const schema = {
    type: 'object', additionalProperties: false,
    required: ['descricao', 'item_id', 'status', 'analise', 'confianca'],
    properties: {
      descricao: { type: 'string', description: 'Descrição objetiva do que aparece na foto' },
      item_id: { type: ['string', 'null'], description: 'Item do checklist ao qual a foto se refere, ou null' },
      status: { type: ['string', 'null'], enum: ['conforme', 'nao_conforme', 'nao_aplica', null] },
      analise: { type: 'string' },
      confianca: { type: 'number' },
    },
  }
  const instrucao = itemFixo
    ? 'A foto foi tirada para o item abaixo. Descreva-a e, se a imagem permitir, avalie o item.'
    : 'Descreva a foto, diga a qual item ela se refere (ou null) e, se a imagem permitir, avalie o item. Se não der para avaliar, status = null.'
  return await chatJSON([
    { role: 'system', content: SISTEMA },
    {
      role: 'user',
      content: [
        { type: 'text', text: `${contexto}\n\n${instrucao}\n\nITENS DO CHECKLIST:\n${listaItens}` },
        { type: 'image_url', image_url: { url: `data:${mime.split(';')[0]};base64,${b64}` } },
      ],
    },
  ], schema, 'foto') as { descricao: string; item_id: string | null; status: Sugestao['status'] | null; analise: string; confianca: number }
}

function toBase64(bytes: Uint8Array) {
  let bin = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return btoa(bin)
}
