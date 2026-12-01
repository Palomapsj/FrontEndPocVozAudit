import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, Camera, CheckCircle2, Loader2, Mic, RefreshCw, Sparkles, Square, Trash2, AlertTriangle, ClipboardPlus,
} from 'lucide-react'
import { supabase, msgErro } from '../lib/supabase'
import type { Auditoria, Evidencia, EvidenciaItem, PlanoAcao, Resposta, Resumo, StatusResposta } from '../lib/types'
import { enviarEvidencia, excluirEvidencia, processarEvidencia, urlAssinada } from '../lib/evidencias'
import { fmtTempo, useGravador } from '../lib/useGravador'
import {
  Alerta, BadgeAuditoria, BadgeResposta, Button, Card, Input, Label, Modal, ROTULO_STATUS, Select, Spinner, Textarea,
  corNota, fmtData, fmtPct,
} from '../components/ui'

type Filtro = 'todos' | 'pendentes' | 'nao_conformes'

export default function AuditoriaPage() {
  const { id } = useParams<{ id: string }>()
  const [aud, setAud] = useState<Auditoria | null>(null)
  const [respostas, setRespostas] = useState<Resposta[]>([])
  const [evidencias, setEvidencias] = useState<Evidencia[]>([])
  const [trechos, setTrechos] = useState<EvidenciaItem[]>([])
  const [planos, setPlanos] = useState<PlanoAcao[]>([])
  const [resumo, setResumo] = useState<Resumo | null>(null)
  const [erro, setErro] = useState('')
  const [secaoAtiva, setSecaoAtiva] = useState<string>('todas')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [enviando, setEnviando] = useState(0)
  const [alvoItem, setAlvoItem] = useState<string | null>(null) // item para o qual a gravação/foto atual vai
  const [novoPlano, setNovoPlano] = useState<Partial<PlanoAcao> | null>(null)
  const fotoInput = useRef<HTMLInputElement>(null)
  const gravador = useGravador()

  const carregar = useCallback(async () => {
    if (!id) return
    const [a, r, e, t, p, s] = await Promise.all([
      supabase.from('audit_auditorias')
        .select('*, cliente:audit_clientes(id,nome,contexto), unidade:audit_unidades(id,nome,cidade), checklist:audit_checklists(id,titulo,versao)')
        .eq('id', id).single(),
      supabase.from('audit_respostas')
        .select('id, item_id, status_resposta, observacao, ia_analise, ia_confianca, definido_por, definido_em, item:audit_checklist_itens(id, checklist_id, secao_id, codigo, pergunta, regra, peso, ordem, pontua, foto_politica, secao:audit_secoes(id,nome,ordem))')
        .eq('auditoria_id', id),
      supabase.from('audit_evidencias').select('*').eq('auditoria_id', id).order('seq'),
      supabase.from('audit_evidencia_itens').select('evidencia_id, resposta_id, trecho, confianca').eq('auditoria_id', id),
      supabase.from('audit_planos_acao').select('*').eq('auditoria_id', id).order('created_at'),
      supabase.from('vw_audit_auditoria_resumo').select('*').eq('auditoria_id', id).maybeSingle(),
    ])
    if (a.error) { setErro(msgErro(a.error)); return }
    setAud(a.data as unknown as Auditoria)
    const rs = ((r.data as unknown as Resposta[]) ?? []).sort((x, y) =>
      (x.item.secao?.ordem ?? 999) - (y.item.secao?.ordem ?? 999) || x.item.ordem - y.item.ordem)
    setRespostas(rs)
    setEvidencias((e.data as Evidencia[]) ?? [])
    setTrechos((t.data as EvidenciaItem[]) ?? [])
    setPlanos((p.data as PlanoAcao[]) ?? [])
    setResumo(s.data as Resumo | null)
  }, [id])

  useEffect(() => { carregar() }, [carregar])

  // Enquanto houver evidência sendo processada pela IA, recarrega a cada 4s
  const processando = evidencias.some((e) => e.processamento === 'pendente' || e.processamento === 'processando')
  useEffect(() => {
    if (!processando) return
    const t = window.setInterval(carregar, 4000)
    return () => window.clearInterval(t)
  }, [processando, carregar])

  const secoes = useMemo(() => {
    const m = new Map<string, { id: string; nome: string; ordem: number; total: number; feitos: number }>()
    for (const r of respostas) {
      const s = r.item.secao ?? { id: 'sem', nome: 'Sem seção', ordem: 999 }
      const g = m.get(s.id) ?? { ...s, total: 0, feitos: 0 }
      g.total++; if (r.status_resposta !== 'nao_avaliado') g.feitos++
      m.set(s.id, g)
    }
    return [...m.values()].sort((a, b) => a.ordem - b.ordem)
  }, [respostas])

  const visiveis = respostas.filter((r) =>
    (secaoAtiva === 'todas' || (r.item.secao?.id ?? 'sem') === secaoAtiva) &&
    (filtro === 'todos' || (filtro === 'pendentes' ? r.status_resposta === 'nao_avaliado' : r.status_resposta === 'nao_conforme')))

  const concluida = aud?.status === 'concluida'

  // ------------------------------------------------------------------ ações
  async function enviar(tipo: 'audio' | 'foto', arquivo: Blob, itemId: string | null, duracao?: number) {
    if (!aud) return
    setEnviando((n) => n + 1); setErro('')
    try {
      await enviarEvidencia({ empresaId: aud.empresa_id, auditoriaId: aud.id, tipo, arquivo, itemId, duracaoSeg: duracao })
      await carregar()
    } catch (e) {
      setErro(`Falha ao enviar ${tipo === 'audio' ? 'o áudio' : 'a foto'}: ${msgErro(e)}`)
    } finally {
      setEnviando((n) => n - 1)
    }
  }

  async function alternarGravacao(itemId: string | null) {
    if (gravador.gravando) {
      const alvo = alvoItem
      const res = await gravador.parar()
      setAlvoItem(null)
      if (res && res.duracao >= 1) await enviar('audio', res.blob, alvo, res.duracao)
      return
    }
    setAlvoItem(itemId)
    await gravador.iniciar()
  }

  function abrirCamera(itemId: string | null) {
    setAlvoItem(itemId)
    fotoInput.current?.click()
  }

  async function onFotos(files: FileList | null) {
    const alvo = alvoItem
    setAlvoItem(null)
    if (!files) return
    for (const f of Array.from(files)) await enviar('foto', f, alvo)
    if (fotoInput.current) fotoInput.current.value = ''
  }

  async function definirStatus(r: Resposta, status: StatusResposta) {
    const agora = new Date().toISOString()
    setRespostas((rs) => rs.map((x) => (x.id === r.id ? { ...x, status_resposta: status, definido_por: 'humano', definido_em: agora } : x)))
    const { error } = await supabase.from('audit_respostas')
      .update({ status_resposta: status, definido_por: 'humano', definido_em: agora }).eq('id', r.id)
    if (error) setErro(msgErro(error))
    const { data } = await supabase.from('vw_audit_auditoria_resumo').select('*').eq('auditoria_id', id).maybeSingle()
    setResumo(data as Resumo | null)
  }

  async function salvarObs(r: Resposta, texto: string) {
    if ((r.observacao ?? '') === texto) return
    const { error } = await supabase.from('audit_respostas')
      .update({ observacao: texto || null, observacao_editada_em: new Date().toISOString() }).eq('id', r.id)
    if (error) return setErro(msgErro(error))
    setRespostas((rs) => rs.map((x) => (x.id === r.id ? { ...x, observacao: texto } : x)))
  }

  async function concluir() {
    if (resumo?.pendentes && !window.confirm(`Ainda há ${resumo.pendentes} itens pendentes. Concluir mesmo assim? (pendentes não entram na nota)`)) return
    const { error } = await supabase.rpc('fn_audit_concluir', { p_auditoria_id: id })
    if (error) return setErro(msgErro(error))
    carregar()
  }

  async function reabrir() {
    const { error } = await supabase.rpc('fn_audit_reabrir', { p_auditoria_id: id })
    if (error) return setErro(msgErro(error))
    carregar()
  }

  async function apagarEvidencia(ev: Evidencia) {
    if (!window.confirm('Excluir esta evidência? As respostas já definidas continuam como estão.')) return
    try { await excluirEvidencia(ev); carregar() } catch (e) { setErro(msgErro(e)) }
  }

  async function reprocessar(ev: Evidencia) {
    await supabase.from('audit_evidencias').update({ processamento: 'pendente', erro: null }).eq('id', ev.id)
    processarEvidencia(ev.id)
    carregar()
  }

  async function salvarPlano() {
    if (!novoPlano?.o_que || !aud) return
    const payload = {
      empresa_id: aud.empresa_id, auditoria_id: aud.id, resposta_id: novoPlano.resposta_id ?? null,
      o_que: novoPlano.o_que, responsavel: novoPlano.responsavel || null, prazo: novoPlano.prazo || null,
      status: novoPlano.status ?? 'aberto',
    }
    const { error } = novoPlano.id
      ? await supabase.from('audit_planos_acao').update(payload).eq('id', novoPlano.id)
      : await supabase.from('audit_planos_acao').insert(payload)
    if (error) return setErro(msgErro(error))
    setNovoPlano(null); carregar()
  }

  async function excluirPlano(p: PlanoAcao) {
    const { error } = await supabase.from('audit_planos_acao').delete().eq('id', p.id)
    if (error) return setErro(msgErro(error))
    carregar()
  }

  if (!aud) return erro ? <Alerta>{erro}</Alerta> : <Spinner />

  const nota = concluida ? aud.nota : resumo?.nota_pct
  const respPorId = new Map(respostas.map((r) => [r.id, r]))

  return (
    <div className="space-y-5 pb-32">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Auditorias
      </Link>

      {/* Cabeçalho */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold">{aud.unidade?.nome}</h1>
            <BadgeAuditoria status={aud.status} />
          </div>
          <div className="text-sm text-slate-500">
            {aud.cliente?.nome} · {aud.checklist?.titulo} v{aud.checklist?.versao} · {aud.auditor_nome ?? 'sem auditor'}
            {aud.auditor_crn && ` (CRN ${aud.auditor_crn})`} · {fmtData(aud.created_at)}
          </div>
        </div>
        <div className="flex items-center gap-6">
          <Indicador rotulo="Cobertura" valor={resumo ? `${resumo.avaliados}/${resumo.total_itens}` : '—'} />
          <Indicador rotulo="Não conformes" valor={String(resumo?.nao_conformes ?? 0)} cor={resumo?.nao_conformes ? 'text-red-600' : ''} />
          <Indicador rotulo={concluida ? 'Nota final' : 'Nota parcial'} valor={fmtPct(nota)} cor={corNota(nota)} />
          {concluida
            ? <Button variant="secondary" onClick={reabrir}>Reabrir</Button>
            : <Button onClick={concluir}><CheckCircle2 className="h-4 w-4" /> Concluir</Button>}
        </div>
      </Card>

      {erro && <Alerta>{erro}</Alerta>}
      {gravador.erro && <Alerta>{gravador.erro}</Alerta>}

      <div className="grid gap-5 lg:grid-cols-3">
        {/* Itens */}
        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-wrap gap-2">
            <Chip ativo={secaoAtiva === 'todas'} onClick={() => setSecaoAtiva('todas')}>Todas</Chip>
            {secoes.map((s) => (
              <Chip key={s.id} ativo={secaoAtiva === s.id} onClick={() => setSecaoAtiva(s.id)}>
                {s.nome} <span className="text-xs opacity-60">{s.feitos}/{s.total}</span>
              </Chip>
            ))}
          </div>
          <div className="flex gap-4 border-b border-slate-200 text-sm">
            {(['todos', 'pendentes', 'nao_conformes'] as Filtro[]).map((f) => (
              <button key={f} onClick={() => setFiltro(f)}
                className={`-mb-px border-b-2 pb-2 ${filtro === f ? 'border-brand-600 font-medium text-brand-700' : 'border-transparent text-slate-500'}`}>
                {f === 'todos' ? 'Todos' : f === 'pendentes' ? 'Pendentes' : 'Não conformes'}
              </button>
            ))}
          </div>

          {visiveis.length === 0 && <Card className="p-8 text-center text-sm text-slate-500">Nenhum item neste filtro.</Card>}

          {visiveis.map((r) => {
            const evs = evidencias.filter((e) => e.resposta_id === r.id || (e.item_id === r.item_id && !e.resposta_id))
            const trs = trechos.filter((t) => t.resposta_id === r.id)
            const precisaFoto = r.item.foto_politica === 'obrigatoria' ||
              (r.item.foto_politica === 'nao_conforme' && r.status_resposta === 'nao_conforme')
            const temFoto = evs.some((e) => e.tipo === 'foto')
            const gravandoEste = gravador.gravando && alvoItem === r.item_id
            return (
              <Card key={r.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="text-sm">
                    <span className="mr-2 font-mono text-xs text-slate-400">{r.item.codigo}</span>
                    <span className="font-medium">{r.item.pergunta}</span>
                    {r.item.regra && <div className="mt-0.5 text-xs text-slate-500">Critério: {r.item.regra}</div>}
                  </div>
                  <BadgeResposta status={r.status_resposta} />
                </div>

                {r.ia_analise && (
                  <div className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900">
                    <div className="mb-0.5 flex items-center gap-1 text-xs font-medium text-brand-700">
                      <Sparkles className="h-3.5 w-3.5" /> Análise da IA
                      {r.ia_confianca != null && <span className="opacity-70">· confiança {Math.round(r.ia_confianca * 100)}%</span>}
                      {r.definido_por === 'humano' && <span className="opacity-70">· revisado pelo auditor</span>}
                    </div>
                    {r.ia_analise}
                    {trs.map((t, i) => <div key={i} className="mt-1 text-xs italic text-brand-800">“{t.trecho}”</div>)}
                  </div>
                )}

                {precisaFoto && !temFoto && (
                  <div className="mt-2 flex items-center gap-1 text-xs text-amber-700">
                    <AlertTriangle className="h-3.5 w-3.5" /> Este item exige foto.
                  </div>
                )}

                {evs.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {evs.map((e) => <Midia key={e.id} ev={e} compacta />)}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {(['conforme', 'nao_conforme', 'nao_aplica'] as StatusResposta[]).map((s) => (
                    <button key={s} disabled={concluida} onClick={() => definirStatus(r, r.status_resposta === s ? 'nao_avaliado' : s)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
                        r.status_resposta === s
                          ? s === 'conforme' ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                            : s === 'nao_conforme' ? 'border-red-500 bg-red-50 text-red-700' : 'border-amber-500 bg-amber-50 text-amber-700'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                      {ROTULO_STATUS[s]}
                    </button>
                  ))}
                  <div className="ml-auto flex gap-1">
                    {!concluida && (
                      <>
                        <Button size="sm" variant={gravandoEste ? 'danger' : 'ghost'} disabled={gravador.gravando && !gravandoEste}
                          onClick={() => alternarGravacao(r.item_id)} title="Gravar áudio para este item">
                          {gravandoEste ? <><Square className="h-4 w-4" /> {fmtTempo(gravador.segundos)}</> : <Mic className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => abrirCamera(r.item_id)} title="Foto para este item"><Camera className="h-4 w-4" /></Button>
                      </>
                    )}
                    {r.status_resposta === 'nao_conforme' && (
                      <Button size="sm" variant="ghost" title="Criar ação corretiva"
                        onClick={() => setNovoPlano({ resposta_id: r.id, o_que: '', status: 'aberto' })}>
                        <ClipboardPlus className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>

                <Textarea rows={1} className="mt-2 text-xs" placeholder="Observação do auditor…" disabled={concluida}
                  defaultValue={r.observacao ?? ''} onBlur={(e) => salvarObs(r, e.target.value)} />
              </Card>
            )
          })}
        </div>

        {/* Lateral: evidências e plano de ação */}
        <div className="space-y-5">
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="font-semibold">Evidências</h2>
              {processando && <span className="flex items-center gap-1 text-xs text-brand-600"><Loader2 className="h-3.5 w-3.5 animate-spin" /> IA analisando</span>}
            </div>
            <ul className="divide-y divide-slate-100">
              {evidencias.length === 0 && <li className="px-4 py-6 text-sm text-slate-500">Grave um áudio narrando a vistoria ou tire fotos. A IA distribui o conteúdo entre os itens.</li>}
              {evidencias.map((e) => {
                const item = e.item_id ? respostas.find((r) => r.item_id === e.item_id)?.item : null
                return (
                  <li key={e.id} className="space-y-2 px-4 py-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">
                        #{e.seq} · {e.tipo === 'audio' ? `Áudio ${e.duracao_seg ? fmtTempo(e.duracao_seg) : ''}` : 'Foto'}
                        {item && <> · item {item.codigo ?? ''}</>}
                      </span>
                      <div className="flex items-center gap-1">
                        <StatusIA ev={e} />
                        {(e.processamento === 'erro' || e.processamento === 'ok') && !concluida && (
                          <button onClick={() => reprocessar(e)} title="Analisar de novo" className="rounded p-1 text-slate-400 hover:bg-slate-100"><RefreshCw className="h-3.5 w-3.5" /></button>
                        )}
                        {!concluida && <button onClick={() => apagarEvidencia(e)} title="Excluir" className="rounded p-1 text-slate-400 hover:bg-slate-100"><Trash2 className="h-3.5 w-3.5" /></button>}
                      </div>
                    </div>
                    <Midia ev={e} />
                    {e.transcricao && <p className="text-xs text-slate-600">{e.transcricao}</p>}
                    {e.descricao && <p className="text-xs text-slate-600">{e.descricao}</p>}
                    {e.erro && <p className="text-xs text-red-600">{e.erro}</p>}
                  </li>
                )
              })}
            </ul>
          </Card>

          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="font-semibold">Plano de ação</h2>
              <Button size="sm" variant="ghost" onClick={() => setNovoPlano({ o_que: '', status: 'aberto' })}><ClipboardPlus className="h-4 w-4" /></Button>
            </div>
            <ul className="divide-y divide-slate-100">
              {planos.length === 0 && <li className="px-4 py-6 text-sm text-slate-500">Nenhuma ação. Use o botão nos itens não conformes.</li>}
              {planos.map((p) => {
                const r = p.resposta_id ? respPorId.get(p.resposta_id) : null
                return (
                  <li key={p.id} className="px-4 py-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <button className="text-left font-medium hover:underline" onClick={() => setNovoPlano(p)}>{p.o_que}</button>
                      <button onClick={() => excluirPlano(p)} className="rounded p-1 text-slate-400 hover:bg-slate-100" title="Excluir"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                    <div className="text-xs text-slate-500">
                      {r && <>Item {r.item.codigo ?? ''} · </>}
                      {p.responsavel ?? 'sem responsável'} · {p.prazo ? new Date(`${p.prazo}T12:00`).toLocaleDateString('pt-BR') : 'sem prazo'} · {p.status.replace('_', ' ')}
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>
      </div>

      {/* Barra de captura fixa */}
      {!concluida && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:left-60">
          <div className="mx-auto flex max-w-3xl items-center justify-center gap-6 px-4 py-3">
            <div className="w-40 text-right text-xs text-slate-500">
              {enviando > 0 ? <span className="inline-flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Enviando…</span>
                : gravador.gravando && alvoItem ? 'Gravando para um item' : ''}
            </div>
            <button
              onClick={() => alternarGravacao(null)}
              disabled={gravador.gravando && alvoItem !== null}
              className={`flex h-16 w-16 items-center justify-center rounded-full text-white shadow-lg transition disabled:opacity-40 ${
                gravador.gravando && alvoItem === null ? 'animate-pulse bg-red-600' : 'bg-brand-600 hover:bg-brand-700'}`}
              aria-label={gravador.gravando ? 'Parar gravação' : 'Gravar áudio'}>
              {gravador.gravando && alvoItem === null ? <Square className="h-6 w-6" /> : <Mic className="h-7 w-7" />}
            </button>
            <div className="flex w-40 items-center gap-3">
              <button onClick={() => abrirCamera(null)} className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 text-slate-600 hover:bg-slate-50" aria-label="Tirar foto">
                <Camera className="h-5 w-5" />
              </button>
              <span className="text-xs text-slate-500">
                {gravador.gravando && alvoItem === null ? fmtTempo(gravador.segundos) : 'Toque para gravar'}
              </span>
            </div>
          </div>
        </div>
      )}

      <input ref={fotoInput} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => onFotos(e.target.files)} />

      <Modal aberto={!!novoPlano} titulo={novoPlano?.id ? 'Editar ação' : 'Nova ação corretiva'} onFechar={() => setNovoPlano(null)}>
        <div className="space-y-4">
          {novoPlano?.resposta_id && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Item: {respPorId.get(novoPlano.resposta_id)?.item.pergunta}
            </div>
          )}
          <div><Label>O que fazer</Label><Textarea rows={3} value={novoPlano?.o_que ?? ''} onChange={(e) => setNovoPlano({ ...novoPlano, o_que: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Responsável</Label><Input value={novoPlano?.responsavel ?? ''} onChange={(e) => setNovoPlano({ ...novoPlano, responsavel: e.target.value })} /></div>
            <div><Label>Prazo</Label><Input type="date" value={novoPlano?.prazo ?? ''} onChange={(e) => setNovoPlano({ ...novoPlano, prazo: e.target.value })} /></div>
          </div>
          <div>
            <Label>Status</Label>
            <Select value={novoPlano?.status ?? 'aberto'} onChange={(e) => setNovoPlano({ ...novoPlano, status: e.target.value as PlanoAcao['status'] })}>
              <option value="aberto">Aberto</option>
              <option value="em_andamento">Em andamento</option>
              <option value="concluido">Concluído</option>
            </Select>
          </div>
          <div className="flex justify-end"><Button onClick={salvarPlano} disabled={!novoPlano?.o_que}>Salvar</Button></div>
        </div>
      </Modal>
    </div>
  )
}

// ------------------------------------------------------------------ auxiliares
function Indicador({ rotulo, valor, cor = '' }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <div className="text-right">
      <div className="text-xs text-slate-500">{rotulo}</div>
      <div className={`text-lg font-bold ${cor}`}>{valor}</div>
    </div>
  )
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick}
      className={`rounded-full border px-3 py-1 text-sm ${ativo ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
      {children}
    </button>
  )
}

function StatusIA({ ev }: { ev: Evidencia }) {
  if (ev.processamento === 'ok') return <span className="text-xs text-emerald-600">analisado</span>
  if (ev.processamento === 'erro') return <span className="text-xs text-red-600">erro</span>
  return <span className="flex items-center gap-1 text-xs text-brand-600"><Loader2 className="h-3 w-3 animate-spin" /> {ev.processamento === 'pendente' ? 'na fila' : 'analisando'}</span>
}

/** Mostra a foto ou o player de áudio via URL assinada (bucket privado). */
function Midia({ ev, compacta }: { ev: Evidencia; compacta?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  const [ampliada, setAmpliada] = useState(false)
  useEffect(() => { urlAssinada(ev.path).then(setUrl) }, [ev.path])
  if (!url) return compacta ? <div className="h-14 w-14 animate-pulse rounded bg-slate-100" /> : null

  if (ev.tipo === 'foto') {
    return (
      <>
        <img src={url} alt={ev.descricao ?? 'Foto da evidência'} onClick={() => setAmpliada(true)}
          className={`cursor-zoom-in rounded-lg object-cover ${compacta ? 'h-14 w-14' : 'max-h-48 w-full'}`} />
        {ampliada && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setAmpliada(false)}>
            <img src={url} alt="" className="max-h-full max-w-full rounded-lg" />
          </div>
        )}
      </>
    )
  }
  return <audio controls preload="none" src={url} className={compacta ? 'h-9 w-56' : 'h-9 w-full'} />
}
