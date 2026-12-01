import { supabase, BUCKET } from './supabase'
import type { Evidencia } from './types'

export function extensao(mime = '') {
  if (mime.includes('webm')) return 'webm'
  if (mime.includes('mp4') || mime.includes('m4a')) return 'm4a'
  if (mime.includes('ogg')) return 'ogg'
  if (mime.includes('mpeg')) return 'mp3'
  if (mime.includes('png')) return 'png'
  if (mime.includes('webp')) return 'webp'
  return 'jpg'
}

/**
 * 1) Envia o arquivo ao Storage em {empresa}/{auditoria}/{tipo}/{arquivo}
 * 2) Registra a evidência no banco (RPC)
 * 3) Dispara a IA (Edge Function) sem esperar terminar
 */
export async function enviarEvidencia(params: {
  empresaId: string
  auditoriaId: string
  tipo: 'audio' | 'foto'
  arquivo: Blob
  itemId?: string | null
  duracaoSeg?: number | null
}): Promise<Evidencia> {
  const { empresaId, auditoriaId, tipo, arquivo, itemId, duracaoSeg } = params
  const nome = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${extensao(arquivo.type)}`
  const path = `${empresaId}/${auditoriaId}/${tipo}/${nome}`

  const up = await supabase.storage.from(BUCKET).upload(path, arquivo, {
    cacheControl: '3600', upsert: false, contentType: arquivo.type || undefined,
  })
  if (up.error) throw up.error

  const { data, error } = await supabase.rpc('fn_audit_evidencia_criar', {
    p_auditoria_id: auditoriaId,
    p_tipo: tipo,
    p_path: path,
    p_item_id: itemId ?? null,
    p_mime: arquivo.type || null,
    p_tamanho_bytes: arquivo.size,
    p_duracao_seg: duracaoSeg ?? null,
  })
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]) // não deixa arquivo órfão
    throw error
  }
  const ev = data as Evidencia
  processarEvidencia(ev.id)
  return ev
}

/** Chama a Edge Function. Não bloqueia a tela: o resultado aparece no próximo recarregamento. */
export function processarEvidencia(evidenciaId: string) {
  supabase.functions.invoke('processar-evidencia', { body: { evidencia_id: evidenciaId } })
    .then(({ error }) => { if (error) console.error('[processar-evidencia]', error) })
}

export async function urlAssinada(path: string, segundos = 3600) {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, segundos)
  return data?.signedUrl ?? null
}

export async function excluirEvidencia(ev: Evidencia) {
  const { error } = await supabase.from('audit_evidencias').delete().eq('id', ev.id)
  if (error) throw error
  await supabase.storage.from(BUCKET).remove([ev.path])
}
