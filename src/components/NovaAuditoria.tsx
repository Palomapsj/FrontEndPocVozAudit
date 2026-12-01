import { useEffect, useState, type FormEvent } from 'react'
import { supabase, msgErro } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Checklist, Cliente, Unidade } from '../lib/types'
import { Alerta, Button, Input, Label, Modal, Select } from './ui'

export default function NovaAuditoria({ aberto, onFechar, onCriada }: {
  aberto: boolean; onFechar: () => void; onCriada: (id: string) => void
}) {
  const { empresa, session } = useAuth()
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [unidades, setUnidades] = useState<Unidade[]>([])
  const [checklists, setChecklists] = useState<Checklist[]>([])
  const [clienteId, setClienteId] = useState('')
  const [unidadeId, setUnidadeId] = useState('')
  const [checklistId, setChecklistId] = useState('')
  const [auditor, setAuditor] = useState('')
  const [crn, setCrn] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!aberto || !empresa) return
    setErro('')
    setAuditor((a) => a || session?.user.email || '')
    Promise.all([
      supabase.from('audit_clientes').select('*').eq('empresa_id', empresa.id).eq('ativo', true).order('nome'),
      supabase.from('audit_unidades').select('*').eq('empresa_id', empresa.id).eq('ativo', true).order('nome'),
      supabase.from('audit_checklists').select('id, cliente_id, titulo, versao, publicado, itens:audit_checklist_itens(count)')
        .eq('empresa_id', empresa.id).eq('publicado', true).order('titulo'),
    ]).then(([c, u, k]) => {
      setClientes(c.data ?? []); setUnidades(u.data ?? []); setChecklists((k.data as Checklist[]) ?? [])
    })
  }, [aberto, empresa, session])

  const unidadesDoCliente = unidades.filter((u) => u.cliente_id === clienteId)
  const checklistsDoCliente = checklists.filter((c) => !c.cliente_id || c.cliente_id === clienteId)

  useEffect(() => {
    setUnidadeId(unidadesDoCliente[0]?.id ?? '')
    setChecklistId(checklistsDoCliente[0]?.id ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId, unidades.length, checklists.length])

  async function criar(e: FormEvent) {
    e.preventDefault()
    if (!empresa) return
    setEnviando(true); setErro('')
    const { data, error } = await supabase.rpc('fn_audit_criar', {
      p_empresa_id: empresa.id, p_cliente_id: clienteId, p_unidade_id: unidadeId,
      p_checklist_id: checklistId, p_auditor_nome: auditor, p_auditor_crn: crn,
    })
    setEnviando(false)
    if (error) return setErro(msgErro(error))
    onFechar()
    onCriada(data as string)
  }

  return (
    <Modal aberto={aberto} titulo="Nova auditoria por voz" onFechar={onFechar}>
      {clientes.length === 0 ? (
        <Alerta tipo="info">Cadastre um cliente, uma unidade e publique um checklist antes de criar auditorias.</Alerta>
      ) : (
        <form onSubmit={criar} className="space-y-4">
          <div>
            <Label>Cliente</Label>
            <div className="grid grid-cols-2 gap-2">
              {clientes.map((c) => (
                <button type="button" key={c.id} onClick={() => setClienteId(c.id)}
                  className={`rounded-lg border px-3 py-3 text-sm font-medium ${clienteId === c.id ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 hover:bg-slate-50'}`}>
                  {c.nome}
                </button>
              ))}
            </div>
          </div>
          {clienteId && (
            <>
              <div>
                <Label>Unidade</Label>
                <Select required value={unidadeId} onChange={(e) => setUnidadeId(e.target.value)}>
                  {unidadesDoCliente.length === 0 && <option value="">Nenhuma unidade para este cliente</option>}
                  {unidadesDoCliente.map((u) => <option key={u.id} value={u.id}>{u.nome}{u.cidade ? ` — ${u.cidade}` : ''}</option>)}
                </Select>
              </div>
              <div>
                <Label>Checklist</Label>
                <Select required value={checklistId} onChange={(e) => setChecklistId(e.target.value)}>
                  {checklistsDoCliente.length === 0 && <option value="">Nenhum checklist publicado</option>}
                  {checklistsDoCliente.map((c) => <option key={c.id} value={c.id}>{c.titulo} (v{c.versao} · {c.itens?.[0]?.count ?? 0} itens)</option>)}
                </Select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2"><Label>Auditor</Label><Input value={auditor} onChange={(e) => setAuditor(e.target.value)} /></div>
                <div><Label>CRN</Label><Input value={crn} onChange={(e) => setCrn(e.target.value)} /></div>
              </div>
            </>
          )}
          {erro && <Alerta>{erro}</Alerta>}
          <Button type="submit" className="w-full" loading={enviando} disabled={!clienteId || !unidadeId || !checklistId}>
            Começar auditoria
          </Button>
        </form>
      )}
    </Modal>
  )
}
