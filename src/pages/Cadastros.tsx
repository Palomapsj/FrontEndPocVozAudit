import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase, msgErro } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Cliente, Unidade } from '../lib/types'
import { Alerta, Button, Card, Input, Label, Modal, Select, Spinner, Textarea } from '../components/ui'

export default function Cadastros() {
  const { empresa } = useAuth()
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [unidades, setUnidades] = useState<Unidade[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [editCli, setEditCli] = useState<Partial<Cliente> | null>(null)
  const [editUni, setEditUni] = useState<Partial<Unidade> | null>(null)

  const carregar = useCallback(async () => {
    if (!empresa) return
    const [c, u] = await Promise.all([
      supabase.from('audit_clientes').select('*').eq('empresa_id', empresa.id).eq('ativo', true).order('nome'),
      supabase.from('audit_unidades').select('*').eq('empresa_id', empresa.id).eq('ativo', true).order('nome'),
    ])
    setClientes(c.data ?? []); setUnidades(u.data ?? [])
    setCarregando(false)
  }, [empresa])

  useEffect(() => { carregar() }, [carregar])

  async function salvarCliente(e: FormEvent) {
    e.preventDefault()
    if (!editCli || !empresa) return
    const payload = { nome: editCli.nome, contexto: editCli.contexto || null, empresa_id: empresa.id }
    const { error } = editCli.id
      ? await supabase.from('audit_clientes').update(payload).eq('id', editCli.id)
      : await supabase.from('audit_clientes').insert(payload)
    if (error) return setErro(msgErro(error))
    setEditCli(null); carregar()
  }

  async function salvarUnidade(e: FormEvent) {
    e.preventDefault()
    if (!editUni || !empresa) return
    const payload = { nome: editUni.nome, cidade: editUni.cidade || null, cliente_id: editUni.cliente_id, empresa_id: empresa.id }
    const { error } = editUni.id
      ? await supabase.from('audit_unidades').update(payload).eq('id', editUni.id)
      : await supabase.from('audit_unidades').insert(payload)
    if (error) return setErro(msgErro(error))
    setEditUni(null); carregar()
  }

  // "Excluir" = desativar, para não quebrar auditorias antigas
  async function desativar(tabela: 'audit_clientes' | 'audit_unidades', id: string) {
    if (!window.confirm('Remover este cadastro? Auditorias antigas continuam guardadas.')) return
    const { error } = await supabase.from(tabela).update({ ativo: false }).eq('id', id)
    if (error) return setErro(msgErro(error))
    carregar()
  }

  if (carregando) return <Spinner />

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Clientes e unidades</h1>
      {erro && <Alerta>{erro}</Alerta>}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold">Clientes</h2>
            <Button size="sm" onClick={() => setEditCli({ nome: '' })}><Plus className="h-4 w-4" /> Novo</Button>
          </div>
          <ul className="divide-y divide-slate-100">
            {clientes.length === 0 && <li className="px-5 py-6 text-sm text-slate-500">Nenhum cliente cadastrado.</li>}
            {clientes.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 px-5 py-3">
                <div>
                  <div className="font-medium">{c.nome}</div>
                  {c.contexto && <div className="text-xs text-slate-500">{c.contexto}</div>}
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditCli(c)} aria-label="Editar"><Pencil className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => desativar('audit_clientes', c.id)} aria-label="Remover"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold">Unidades</h2>
            <Button size="sm" disabled={!clientes.length} onClick={() => setEditUni({ nome: '', cliente_id: clientes[0]?.id })}>
              <Plus className="h-4 w-4" /> Nova
            </Button>
          </div>
          <ul className="divide-y divide-slate-100">
            {unidades.length === 0 && <li className="px-5 py-6 text-sm text-slate-500">Nenhuma unidade cadastrada.</li>}
            {unidades.map((u) => (
              <li key={u.id} className="flex items-start justify-between gap-3 px-5 py-3">
                <div>
                  <div className="font-medium">{u.nome}</div>
                  <div className="text-xs text-slate-500">
                    {clientes.find((c) => c.id === u.cliente_id)?.nome}{u.cidade ? ` · ${u.cidade}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditUni(u)} aria-label="Editar"><Pencil className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => desativar('audit_unidades', u.id)} aria-label="Remover"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Modal aberto={!!editCli} titulo={editCli?.id ? 'Editar cliente' : 'Novo cliente'} onFechar={() => setEditCli(null)}>
        <form onSubmit={salvarCliente} className="space-y-4">
          <div><Label>Nome</Label><Input required value={editCli?.nome ?? ''} onChange={(e) => setEditCli({ ...editCli, nome: e.target.value })} /></div>
          <div>
            <Label>Contexto para a IA (opcional)</Label>
            <Textarea rows={3} value={editCli?.contexto ?? ''} placeholder="Ex.: rede de hotéis; seguir RDC 216."
              onChange={(e) => setEditCli({ ...editCli, contexto: e.target.value })} />
          </div>
          <div className="flex justify-end"><Button type="submit">Salvar</Button></div>
        </form>
      </Modal>

      <Modal aberto={!!editUni} titulo={editUni?.id ? 'Editar unidade' : 'Nova unidade'} onFechar={() => setEditUni(null)}>
        <form onSubmit={salvarUnidade} className="space-y-4">
          <div>
            <Label>Cliente</Label>
            <Select required value={editUni?.cliente_id ?? ''} onChange={(e) => setEditUni({ ...editUni, cliente_id: e.target.value })}>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Select>
          </div>
          <div><Label>Nome</Label><Input required value={editUni?.nome ?? ''} onChange={(e) => setEditUni({ ...editUni, nome: e.target.value })} /></div>
          <div><Label>Cidade</Label><Input value={editUni?.cidade ?? ''} onChange={(e) => setEditUni({ ...editUni, cidade: e.target.value })} /></div>
          <div className="flex justify-end"><Button type="submit">Salvar</Button></div>
        </form>
      </Modal>
    </div>
  )
}
