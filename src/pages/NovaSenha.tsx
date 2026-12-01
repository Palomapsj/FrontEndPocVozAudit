import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, msgErro } from '../lib/supabase'
import { Alerta, Button, Input, Label } from '../components/ui'

// Página aberta pelo link de "Esqueci a senha"
export default function NovaSenha() {
  const nav = useNavigate()
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true); setErro('')
    const { error } = await supabase.auth.updateUser({ password: senha })
    setEnviando(false)
    if (error) return setErro(msgErro(error))
    nav('/', { replace: true })
  }

  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={salvar} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-xl font-semibold">Definir nova senha</h1>
        <div>
          <Label>Nova senha</Label>
          <Input type="password" minLength={6} required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </div>
        {erro && <Alerta>{erro}</Alerta>}
        <Button type="submit" loading={enviando} className="w-full">Salvar</Button>
      </form>
    </div>
  )
}
