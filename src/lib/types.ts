export type Empresa = { id: string; nome: string }

export type Cliente = { id: string; nome: string; contexto: string | null; ativo: boolean }
export type Unidade = { id: string; cliente_id: string; nome: string; cidade: string | null; ativo: boolean }

export type Checklist = {
  id: string
  cliente_id: string | null
  titulo: string
  versao: number
  publicado: boolean
  itens?: { count: number }[]
}
export type Secao = { id: string; checklist_id: string; nome: string; ordem: number }
export type Item = {
  id: string
  checklist_id: string
  secao_id: string | null
  codigo: string | null
  pergunta: string
  regra: string | null
  peso: number
  ordem: number
  pontua: boolean
  foto_politica: 'opcional' | 'obrigatoria' | 'nao_conforme'
  secao?: { id: string; nome: string; ordem: number } | null
}

export type StatusAuditoria = 'capturando' | 'concluida'
export type StatusResposta = 'nao_avaliado' | 'conforme' | 'nao_conforme' | 'nao_aplica'

export type Auditoria = {
  id: string
  empresa_id: string
  status: StatusAuditoria
  nota: number | null
  auditor_nome: string | null
  auditor_crn: string | null
  total_itens: number
  created_at: string
  concluida_em: string | null
  cliente: { id: string; nome: string; contexto?: string | null } | null
  unidade: { id: string; nome: string; cidade: string | null } | null
  checklist: { id: string; titulo: string; versao: number } | null
}

export type Resumo = {
  auditoria_id: string
  total_itens: number
  avaliados: number
  pendentes: number
  nao_conformes: number
  cobertura_pct: number | null
  nota_pct: number | null
}

export type Resposta = {
  id: string
  item_id: string
  status_resposta: StatusResposta
  observacao: string | null
  ia_analise: string | null
  ia_confianca: number | null
  definido_por: 'ia' | 'humano' | null
  definido_em: string | null
  item: Item
}

export type Evidencia = {
  id: string
  item_id: string | null
  resposta_id: string | null
  tipo: 'audio' | 'foto'
  path: string
  mime: string | null
  duracao_seg: number | null
  seq: number
  transcricao: string | null
  descricao: string | null
  processamento: 'pendente' | 'processando' | 'ok' | 'erro'
  erro: string | null
  created_at: string
}

export type EvidenciaItem = {
  evidencia_id: string
  resposta_id: string
  trecho: string | null
  confianca: number | null
}

export type PlanoAcao = {
  id: string
  resposta_id: string | null
  o_que: string
  responsavel: string | null
  prazo: string | null
  status: 'aberto' | 'em_andamento' | 'concluido'
}
