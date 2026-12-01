import { useState, type FormEvent } from 'react'
import { Mic } from 'lucide-react'
import { supabase, msgErro } from '../lib/supabase'
import { Alerta, Button, Input, Label } from '../components/ui'

type Modo = 'entrar' | 'criar' | 'recuperar'

export default function Login() {
  const [modo, setModo] = useState<Modo>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [info, setInfo] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro(''); setInfo(''); setEnviando(true)
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
        if (error) throw error.message === 'Invalid login credentials' ? new Error('E-mail ou senha incorretos.') : error
      } else if (modo === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email, password: senha })
        if (error) throw error
        if (!data.session) setInfo('Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/nova-senha` })
        if (error) throw error
        setInfo('Se o e-mail existir, você receberá um link para definir uma nova senha.')
      }
    } catch (e) {
      setErro(msgErro(e))
    } finally {
      setEnviando(false)
    }
  }

  const titulos: Record<Modo, string> = { entrar: 'Entrar', criar: 'Criar conta', recuperar: 'Recuperar senha' }

  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-br from-brand-50 to-slate-100 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-lg">
        <div className="mb-6 flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white"><Mic className="h-5 w-5" /></div>
          <div>
            <div className="text-lg font-bold">VozAudit</div>
            <div className="text-xs text-slate-500">Auditorias por voz</div>
          </div>
        </div>
        <h1 className="mb-4 text-xl font-semibold">{titulos[modo]}</h1>
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <Label>E-mail</Label>
            <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {modo !== 'recuperar' && (
            <div>
              <Label>Senha</Label>
              <Input type="password" required minLength={6} autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
                value={senha} onChange={(e) => setSenha(e.target.value)} />
            </div>
          )}
          {erro && <Alerta>{erro}</Alerta>}
          {info && <Alerta tipo="ok">{info}</Alerta>}
          <Button type="submit" loading={enviando} className="w-full">{titulos[modo]}</Button>
        </form>
        <div className="mt-5 flex justify-between text-sm">
          {modo !== 'entrar'
            ? <button className="text-brand-600 hover:underline" onClick={() => setModo('entrar')}>Voltar para entrar</button>
            : <button className="text-brand-600 hover:underline" onClick={() => setModo('criar')}>Criar conta</button>}
          {modo === 'entrar' && <button className="text-slate-500 hover:underline" onClick={() => setModo('recuperar')}>Esqueci a senha</button>}
        </div>
      </div>
    </div>
  )
}
