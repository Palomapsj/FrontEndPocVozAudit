import { useState, type FormEvent } from 'react'
import { supabase, msgErro } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import { Alerta, Button, Input, Label } from '../components/ui'

// Usuário logado sem empresa: cria a primeira empresa (vira admin dela)
export default function PrimeiroAcesso() {
  const { recarregarEmpresas, setEmpresaId, sair, session } = useAuth()
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function criar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true); setErro('')
    const { data, error } = await supabase.rpc('fn_criar_empresa', { p_nome: nome })
    if (error) { setErro(msgErro(error)); setEnviando(false); return }
    setEmpresaId(data as string)
    await recarregarEmpresas()
  }

  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={criar} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-8 shadow-lg">
        <h1 className="text-xl font-semibold">Bem-vinda(o)!</h1>
        <p className="text-sm text-slate-600">
          Sua conta ({session?.user.email}) ainda não está ligada a nenhuma empresa. Crie a sua para começar
          — ou peça para um administrador te adicionar a uma empresa existente.
        </p>
        <div>
          <Label>Nome da empresa</Label>
          <Input required value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Nutri Consultoria" />
        </div>
        {erro && <Alerta>{erro}</Alerta>}
        <div className="flex justify-between">
          <Button type="button" variant="ghost" onClick={sair}>Sair</Button>
          <Button type="submit" loading={enviando}>Criar empresa</Button>
        </div>
      </form>
    </div>
  )
}
