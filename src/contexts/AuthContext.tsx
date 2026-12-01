import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { Empresa } from '../lib/types'

type Ctx = {
  session: Session | null
  carregando: boolean
  empresas: Empresa[]
  empresa: Empresa | null
  setEmpresaId: (id: string) => void
  recarregarEmpresas: () => Promise<void>
  sair: () => Promise<void>
}

const AuthContext = createContext<Ctx | null>(null)
const LS_KEY = 'vozaudit.empresa'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [empresaId, setEmpresaIdState] = useState<string | null>(() => {
    try { return localStorage.getItem(LS_KEY) } catch { return null }
  })

  const recarregarEmpresas = useCallback(async () => {
    const { data } = await supabase.from('empresas').select('id, nome').order('nome')
    setEmpresas(data ?? [])
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      if (data.session) await recarregarEmpresas()
      setCarregando(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSession(s)
      if (s) recarregarEmpresas()
      else setEmpresas([])
    })
    return () => sub.subscription.unsubscribe()
  }, [recarregarEmpresas])

  const setEmpresaId = (id: string) => {
    setEmpresaIdState(id)
    try { localStorage.setItem(LS_KEY, id) } catch { /* sem storage */ }
  }

  const empresa = empresas.find((e) => e.id === empresaId) ?? empresas[0] ?? null

  const sair = async () => {
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{ session, carregando, empresas, empresa, setEmpresaId, recarregarEmpresas, sair }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const c = useContext(AuthContext)
  if (!c) throw new Error('useAuth fora do AuthProvider')
  return c
}
