import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClipboardList, Plus } from 'lucide-react'
import { supabase, msgErro } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Checklist, Cliente } from '../lib/types'
import { Alerta, Button, Card, Input, Label, Modal, Select, Spinner } from '../components/ui'

export default function Checklists() {
  const { empresa } = useAuth()
  const nav = useNavigate()
  const [lista, setLista] = useState<Checklist[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [carregando, setCarregando] = useState(true)
  const [novo, setNovo] = useState<{ titulo: string; cliente_id: string } | null>(null)
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (!empresa) return
    Promise.all([
      supabase.from('audit_checklists').select('id, cliente_id, titulo, versao, publicado, itens:audit_checklist_itens(count)')
        .eq('empresa_id', empresa.id).order('titulo'),
      supabase.from('audit_clientes').select('*').eq('empresa_id', empresa.id).eq('ativo', true).order('nome'),
    ]).then(([c, cl]) => {
      setLista((c.data as Checklist[]) ?? []); setClientes(cl.data ?? []); setCarregando(false)
    })
  }, [empresa])

  async function criar(e: FormEvent) {
    e.preventDefault()
    if (!novo || !empresa) return
    const { data, error } = await supabase.from('audit_checklists')
      .insert({ empresa_id: empresa.id, titulo: novo.titulo, cliente_id: novo.cliente_id || null })
      .select('id').single()
    if (error) return setErro(msgErro(error))
    nav(`/checklists/${data.id}`)
  }

  if (carregando) return <Spinner />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Checklists</h1>
        <Button onClick={() => setNovo({ titulo: '', cliente_id: '' })}><Plus className="h-4 w-4" /> Novo checklist</Button>
      </div>

      {lista.length === 0 ? (
        <Card className="p-10 text-center text-slate-500">
          <ClipboardList className="mx-auto mb-2 h-8 w-8" />
          Nenhum checklist ainda. Crie o primeiro para começar a auditar.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {lista.map((c) => (
            <Link key={c.id} to={`/checklists/${c.id}`}>
              <Card className="h-full p-5 transition hover:border-brand-400 hover:shadow">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <h3 className="font-semibold">{c.titulo}</h3>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${c.publicado ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {c.publicado ? 'Publicado' : 'Rascunho'}
                  </span>
                </div>
                <div className="text-sm text-slate-500">
                  v{c.versao} · {c.itens?.[0]?.count ?? 0} itens
                  {c.cliente_id && <> · {clientes.find((x) => x.id === c.cliente_id)?.nome}</>}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}

      <Modal aberto={!!novo} titulo="Novo checklist" onFechar={() => setNovo(null)}>
        <form onSubmit={criar} className="space-y-4">
          <div><Label>Título</Label><Input required value={novo?.titulo ?? ''} onChange={(e) => setNovo({ ...novo!, titulo: e.target.value })} /></div>
          <div>
            <Label>Cliente</Label>
            <Select value={novo?.cliente_id ?? ''} onChange={(e) => setNovo({ ...novo!, cliente_id: e.target.value })}>
              <option value="">Qualquer cliente</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Select>
          </div>
          {erro && <Alerta>{erro}</Alerta>}
          <div className="flex justify-end"><Button type="submit">Criar e editar itens</Button></div>
        </form>
      </Modal>
    </div>
  )
}
