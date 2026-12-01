import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export const supabaseConfigurado = Boolean(url && key && !url.includes('SEU-PROJETO'))

export const supabase = createClient(url || 'http://localhost', key || 'anon')

export const BUCKET = 'audit-evidencias'

export function msgErro(e: unknown): string {
  if (!e) return 'Erro desconhecido'
  if (typeof e === 'string') return e
  if (e instanceof Error) return e.message
  const m = (e as { message?: string }).message
  return m || JSON.stringify(e)
}
