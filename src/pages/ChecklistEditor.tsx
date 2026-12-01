import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { supabase, msgErro } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Checklist, Item, Secao } from '../lib/types'
import { Alerta, Button, Card, Input, Label, Modal, Select, Spinner, Textarea } from '../components/ui'

type ItemForm = Partial<Item>

export default function ChecklistEditor() {
  const { id } = useParams()
  const nav = useNavigate()
  const { empresa } = useAuth()
  const [ck, setCk] = useState<Checklist | null>(null)
  const [secoes, setSecoes] = useState<Secao[]>([])
  const [itens, setItens] = useState<Item[]>([])
  const [erro, setErro] = useState('')
  const [editSecao, setEditSecao] = useState<Partial<Secao> | null>(null)
  const [editItem, setEditItem] = useState<ItemForm | null>(null)

  const carregar = useCallback(async () => {
    const [c, s, i] = await Promise.all([
      supabase.from('audit_checklists').select('*').eq('id', id).single(),
      supabase.from('audit_secoes').select('*').eq('checklist_id', id).order('ordem'),
      supabase.from('audit_checklist_itens').select('*').eq('checklist_id', id).order('ordem'),
    ])
    if (c.error) return setErro(msgErro(c.error))
    setCk(c.data); setSecoes(s.data ?? []); setItens(i.data ?? [])
  }, [id])

  useEffect(() => { carregar() }, [carregar])

  async function atualizarCk(campos: Partial<Checklist>) {
    const { error } = await supabase.from('audit_checklists').update(campos).eq('id', id)
    if (error) return setErro(msgErro(error))
    setCk((c) => (c ? { ...c, ...campos } : c))
  }

  async function salvarSecao(e: FormEvent) {
    e.preventDefault()
    if (!editSecao || !empresa) return
    const payload = { nome: editSecao.nome, ordem: editSecao.ordem ?? secoes.length + 1, checklist_id: id, empresa_id: empresa.id }
    const { error } = editSecao.id
      ? await supabase.from('audit_secoes').update(payload).eq('id', editSecao.id)
      : await supabase.from('audit_secoes').insert(payload)
    if (error) return setErro(msgErro(error))
    setEditSecao(null); carregar()
  }

  async function salvarItem(e: FormEvent) {
    e.preventDefault()
    if (!editItem || !empresa) return
    const payload = {
      checklist_id: id, empresa_id: empresa.id,
      secao_id: editItem.secao_id || null,
      codigo: editItem.codigo || null,
      pergunta: editItem.pergunta,
      regra: editItem.regra || null,
      peso: Number(editItem.peso ?? 1),
      pontua: editItem.pontua ?? true,
      foto_politica: editItem.foto_politica ?? 'opcional',
      ordem: editItem.ordem ?? (itens.reduce((m, i) => Math.max(m, i.ordem), 0) + 1),
    }
    const { error } = editItem.id
      ? await supabase.from('audit_checklist_itens').update(payload).eq('id', editItem.id)
      : await supabase.from('audit_checklist_itens').insert(payload)
    if (error) return setErro(msgErro(error))
    setEditItem(null); carregar()
  }

  async function excluir(tabela: 'audit_secoes' | 'audit_checklist_itens', rid: string) {
    if (!window.confirm('Excluir? Itens já usados em auditorias também somem dessas auditorias.')) return
    const { error } = await supabase.from(tabela).delete().eq('id', rid)
    if (error) return setErro(msgErro(error))
    carregar()
  }

  async function excluirChecklist() {
    if (!window.confirm('Excluir este checklist inteiro?')) return
    const { error } = await supabase.from('audit_checklists').delete().eq('id', id)
    if (error) return setErro('Não foi possível excluir (talvez já existam auditorias com ele). Despublique em vez disso.')
    nav('/checklists')
  }

  if (!ck) return erro ? <Alerta>{erro}</Alerta> : <Spinner />

  const grupos = [
    ...secoes.map((s) => ({ secao: s as Secao | null, itens: itens.filter((i) => i.secao_id === s.id) })),
    { secao: null, itens: itens.filter((i) => !i.secao_id || !secoes.some((s) => s.id === i.secao_id)) },
  ].filter((g) => g.secao || g.itens.length)

  return (
    <div className="space-y-6">
      <Link to="/checklists" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Checklists
      </Link>

      <Card className="flex flex-wrap items-end gap-4 p-5">
        <div className="min-w-[240px] flex-1">
          <Label>Título</Label>
          <Input defaultValue={ck.titulo} onBlur={(e) => e.target.value !== ck.titulo && atualizarCk({ titulo: e.target.value })} />
        </div>
        <div className="w-24">
          <Label>Versão</Label>
          <Input type="number" min={1} defaultValue={ck.versao} onBlur={(e) => atualizarCk({ versao: Number(e.target.value) })} />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" checked={ck.publicado} onChange={(e) => atualizarCk({ publicado: e.target.checked })} />
          Publicado (disponível para novas auditorias)
        </label>
        <Button variant="ghost" onClick={excluirChecklist}><Trash2 className="h-4 w-4" /> Excluir</Button>
      </Card>

      {erro && <Alerta>{erro}</Alerta>}

      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setEditSecao({ nome: '' })}><Plus className="h-4 w-4" /> Seção</Button>
        <Button onClick={() => setEditItem({ pergunta: '', peso: 1, pontua: true, foto_politica: 'opcional', secao_id: secoes[0]?.id })}>
          <Plus className="h-4 w-4" /> Item
        </Button>
      </div>

      {grupos.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">Adicione seções e itens ao checklist.</Card>}

      {grupos.map(({ secao, itens: its }) => (
        <Card key={secao?.id ?? 'sem'}>
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
            <h2 className="font-semibold">{secao ? `${secao.ordem}. ${secao.nome}` : 'Sem seção'}</h2>
            {secao && (
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditSecao(secao)} aria-label="Editar seção"><Pencil className="h-4 w-4" /></Button>
                <Button size="sm" variant="ghost" onClick={() => excluir('audit_secoes', secao.id)} aria-label="Excluir seção"><Trash2 className="h-4 w-4" /></Button>
              </div>
            )}
          </div>
          <ul className="divide-y divide-slate-100">
            {its.length === 0 && <li className="px-5 py-4 text-sm text-slate-500">Nenhum item nesta seção.</li>}
            {its.map((i) => (
              <li key={i.id} className="flex items-start justify-between gap-3 px-5 py-3">
                <div className="text-sm">
                  <div><span className="mr-2 font-mono text-xs text-slate-400">{i.codigo}</span>{i.pergunta}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    Peso {i.peso}{!i.pontua && ' · não pontua'} · foto {i.foto_politica.replace('_', ' ')}
                    {i.regra && <> · Critério: {i.regra}</>}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditItem(i)} aria-label="Editar item"><Pencil className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => excluir('audit_checklist_itens', i.id)} aria-label="Excluir item"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <Modal aberto={!!editSecao} titulo={editSecao?.id ? 'Editar seção' : 'Nova seção'} onFechar={() => setEditSecao(null)}>
        <form onSubmit={salvarSecao} className="space-y-4">
          <div><Label>Nome</Label><Input required value={editSecao?.nome ?? ''} onChange={(e) => setEditSecao({ ...editSecao, nome: e.target.value })} /></div>
          <div><Label>Ordem</Label><Input type="number" value={editSecao?.ordem ?? secoes.length + 1} onChange={(e) => setEditSecao({ ...editSecao, ordem: Number(e.target.value) })} /></div>
          <div className="flex justify-end"><Button type="submit">Salvar</Button></div>
        </form>
      </Modal>

      <Modal aberto={!!editItem} titulo={editItem?.id ? 'Editar item' : 'Novo item'} onFechar={() => setEditItem(null)} largura="max-w-2xl">
        <form onSubmit={salvarItem} className="grid gap-4 sm:grid-cols-4">
          <div className="sm:col-span-3">
            <Label>Seção</Label>
            <Select value={editItem?.secao_id ?? ''} onChange={(e) => setEditItem({ ...editItem, secao_id: e.target.value })}>
              <option value="">Sem seção</option>
              {secoes.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </Select>
          </div>
          <div><Label>Código</Label><Input value={editItem?.codigo ?? ''} placeholder="1.1" onChange={(e) => setEditItem({ ...editItem, codigo: e.target.value })} /></div>
          <div className="sm:col-span-4"><Label>Pergunta</Label><Textarea required rows={2} value={editItem?.pergunta ?? ''} onChange={(e) => setEditItem({ ...editItem, pergunta: e.target.value })} /></div>
          <div className="sm:col-span-4">
            <Label>Critério de conformidade (ajuda a IA a decidir)</Label>
            <Textarea rows={2} value={editItem?.regra ?? ''} onChange={(e) => setEditItem({ ...editItem, regra: e.target.value })} />
          </div>
          <div><Label>Peso</Label><Input type="number" step="0.5" min={0} value={editItem?.peso ?? 1} onChange={(e) => setEditItem({ ...editItem, peso: Number(e.target.value) })} /></div>
          <div className="sm:col-span-2">
            <Label>Foto</Label>
            <Select value={editItem?.foto_politica ?? 'opcional'} onChange={(e) => setEditItem({ ...editItem, foto_politica: e.target.value as Item['foto_politica'] })}>
              <option value="opcional">Opcional</option>
              <option value="obrigatoria">Obrigatória</option>
              <option value="nao_conforme">Obrigatória se não conforme</option>
            </Select>
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input type="checkbox" checked={editItem?.pontua ?? true} onChange={(e) => setEditItem({ ...editItem, pontua: e.target.checked })} /> Pontua
          </label>
          <div className="flex justify-end sm:col-span-4"><Button type="submit">Salvar</Button></div>
        </form>
      </Modal>
    </div>
  )
}
