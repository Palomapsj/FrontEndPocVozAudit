import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Mic, Plus } from 'lucide-react'
import { supabase, msgErro } from '../lib/supabase'
import { useAuth } from '../contexts/AuthContext'
import type { Auditoria, Resumo } from '../lib/types'
import { Alerta, BadgeAuditoria, Button, Card, Input, Spinner, corNota, fmtData, fmtPct } from '../components/ui'
import NovaAuditoria from '../components/NovaAuditoria'

const hoje = new Date()
const iso = (d: Date) => d.toISOString().slice(0, 10)
const inicioMes = iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1))
const fimMes = iso(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0))

export default function VisaoGeral() {
  const { empresa } = useAuth()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const inicio = params.get('start') ?? inicioMes
  const fim = params.get('end') ?? fimMes

  const [auditorias, setAuditorias] = useState<Auditoria[]>([])
  const [resumos, setResumos] = useState<Record<string, Resumo>>({})
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [novaAberta, setNovaAberta] = useState(false)

  const carregar = useCallback(async () => {
    if (!empresa) return
    setCarregando(true)
    const fimDia = new Date(`${fim}T23:59:59`).toISOString()
    const inicioDia = new Date(`${inicio}T00:00:00`).toISOString()
    const { data, error } = await supabase.from('audit_auditorias')
      .select('id, empresa_id, status, nota, auditor_nome, auditor_crn, total_itens, created_at, concluida_em, cliente:audit_clientes(id,nome), unidade:audit_unidades(id,nome,cidade), checklist:audit_checklists(id,titulo,versao)')
      .eq('empresa_id', empresa.id).gte('created_at', inicioDia).lte('created_at', fimDia)
      .order('created_at', { ascending: false }).limit(500)
    if (error) { setErro(msgErro(error)); setCarregando(false); return }
    const lista = (data as unknown as Auditoria[]) ?? []
    setAuditorias(lista)
    if (lista.length) {
      const { data: rs } = await supabase.from('vw_audit_auditoria_resumo').select('*').in('auditoria_id', lista.map((a) => a.id))
      setResumos(Object.fromEntries((rs ?? []).map((r: Resumo) => [r.auditoria_id, r])))
    } else setResumos({})
    setCarregando(false)
  }, [empresa, inicio, fim])

  useEffect(() => { carregar() }, [carregar])

  const kpis = useMemo(() => {
    const concluidas = auditorias.filter((a) => a.status === 'concluida')
    const notas = concluidas.map((a) => a.nota).filter((n): n is number => n != null)
    return {
      total: auditorias.length,
      capturando: auditorias.length - concluidas.length,
      concluidas: concluidas.length,
      media: notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null,
    }
  }, [auditorias])

  const setPeriodo = (k: 'start' | 'end', v: string) => {
    const p = new URLSearchParams(params); p.set(k, v); setParams(p, { replace: true })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Mic className="h-6 w-6 text-brand-600" />
          <h1 className="text-2xl font-bold">Checklist por voz</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" value={inicio} onChange={(e) => setPeriodo('start', e.target.value)} className="w-auto" />
          <span className="text-slate-400">até</span>
          <Input type="date" value={fim} onChange={(e) => setPeriodo('end', e.target.value)} className="w-auto" />
          <Button onClick={() => setNovaAberta(true)}><Plus className="h-4 w-4" /> Nova auditoria</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['Auditorias', kpis.total, ''],
          ['Em captura', kpis.capturando, ''],
          ['Concluídas', kpis.concluidas, ''],
          ['Nota média', fmtPct(kpis.media), corNota(kpis.media)],
        ].map(([rot, val, cor]) => (
          <Card key={rot as string} className="p-5">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{rot}</div>
            <div className={`mt-1 text-3xl font-bold ${cor}`}>{val}</div>
          </Card>
        ))}
      </div>

      {erro && <Alerta>{erro}</Alerta>}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold">Auditorias</h2>
          <span className="text-sm text-slate-500">{auditorias.length} registros</span>
        </div>
        {carregando ? <Spinner /> : auditorias.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">Nenhuma auditoria no período.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-2">Unidade</th>
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2">Checklist</th>
                  <th className="px-3 py-2">Auditor</th>
                  <th className="px-3 py-2">Cobertura</th>
                  <th className="px-3 py-2">Nota</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Criada em</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditorias.map((a) => {
                  const r = resumos[a.id]
                  const nota = a.status === 'concluida' ? a.nota : r?.nota_pct
                  return (
                    <tr key={a.id} onClick={() => nav(`/auditorias/${a.id}`)} className="cursor-pointer hover:bg-slate-50">
                      <td className="px-5 py-3 font-medium">{a.unidade?.nome}</td>
                      <td className="px-3 py-3">{a.cliente?.nome}</td>
                      <td className="px-3 py-3">{a.checklist?.titulo} <span className="text-xs text-slate-400">v{a.checklist?.versao}</span></td>
                      <td className="px-3 py-3">{a.auditor_nome ?? '—'}{a.auditor_crn && <div className="text-xs text-slate-400">CRN {a.auditor_crn}</div>}</td>
                      <td className="px-3 py-3">
                        {r ? <>{r.avaliados}/{r.total_itens} <span className="text-xs text-slate-400">({fmtPct(r.cobertura_pct)})</span></> : '—'}
                      </td>
                      <td className={`px-3 py-3 font-semibold ${corNota(nota)}`}>{fmtPct(nota)}</td>
                      <td className="px-3 py-3"><BadgeAuditoria status={a.status} /></td>
                      <td className="px-3 py-3 text-slate-500">{fmtData(a.created_at)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <NovaAuditoria aberto={novaAberta} onFechar={() => setNovaAberta(false)} onCriada={(id) => nav(`/auditorias/${id}`)} />
    </div>
  )
}
