-- =====================================================================
-- VozAudit — 001: esquema (tabelas, view, funções)
-- Rode no Supabase: SQL Editor > New query > cole tudo > Run
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- Empresas e vínculo de usuários (multiempresa)
-- ---------------------------------------------------------------------
create table if not exists public.empresas (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  created_at  timestamptz not null default now()
);

create table if not exists public.usuarios_empresas (
  user_id     uuid not null references auth.users(id) on delete cascade,
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  papel       text not null default 'membro' check (papel in ('admin','membro')),
  created_at  timestamptz not null default now(),
  primary key (user_id, empresa_id)
);

-- O usuário logado pertence à empresa?
create or replace function public.is_membro(p_empresa_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.usuarios_empresas
    where user_id = auth.uid() and empresa_id = p_empresa_id
  );
$$;

-- Cria uma empresa e torna o usuário logado admin dela (usado no primeiro acesso)
create or replace function public.fn_criar_empresa(p_nome text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  insert into public.empresas(nome) values (trim(p_nome)) returning id into v_id;
  insert into public.usuarios_empresas(user_id, empresa_id, papel) values (auth.uid(), v_id, 'admin');
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- Cadastros
-- ---------------------------------------------------------------------
create table if not exists public.audit_clientes (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  nome        text not null,
  contexto    text,              -- texto livre que ajuda a IA (ex.: "rede de hotéis, padrão ANVISA")
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.audit_unidades (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  cliente_id  uuid not null references public.audit_clientes(id) on delete cascade,
  nome        text not null,
  cidade      text,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Checklists
-- ---------------------------------------------------------------------
create table if not exists public.audit_checklists (
  id          uuid primary key default gen_random_uuid(),
  empresa_id  uuid not null references public.empresas(id) on delete cascade,
  cliente_id  uuid references public.audit_clientes(id) on delete set null, -- null = serve para qualquer cliente
  titulo      text not null,
  versao      int  not null default 1,
  publicado   boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.audit_secoes (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id) on delete cascade,
  checklist_id  uuid not null references public.audit_checklists(id) on delete cascade,
  nome          text not null,
  ordem         int  not null default 0
);

create table if not exists public.audit_checklist_itens (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id) on delete cascade,
  checklist_id  uuid not null references public.audit_checklists(id) on delete cascade,
  secao_id      uuid references public.audit_secoes(id) on delete set null,
  codigo        text,
  pergunta      text not null,
  regra         text,            -- critério de conformidade, usado pela IA
  peso          numeric not null default 1,
  ordem         int not null default 0,
  pontua        boolean not null default true,
  foto_politica text not null default 'opcional' check (foto_politica in ('opcional','obrigatoria','nao_conforme')),
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Auditorias
-- ---------------------------------------------------------------------
create table if not exists public.audit_auditorias (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id) on delete cascade,
  cliente_id    uuid not null references public.audit_clientes(id),
  unidade_id    uuid not null references public.audit_unidades(id),
  checklist_id  uuid not null references public.audit_checklists(id),
  status        text not null default 'capturando' check (status in ('capturando','concluida')),
  auditor_id    uuid references auth.users(id),
  auditor_nome  text,
  auditor_crn   text,
  nota          numeric,         -- % de conformidade ao concluir
  total_itens   int not null default 0,
  created_at    timestamptz not null default now(),
  concluida_em  timestamptz
);

create table if not exists public.audit_respostas (
  id                    uuid primary key default gen_random_uuid(),
  empresa_id            uuid not null references public.empresas(id) on delete cascade,
  auditoria_id          uuid not null references public.audit_auditorias(id) on delete cascade,
  item_id               uuid not null references public.audit_checklist_itens(id) on delete cascade,
  status_resposta       text not null default 'nao_avaliado'
                        check (status_resposta in ('nao_avaliado','conforme','nao_conforme','nao_aplica')),
  observacao            text,
  observacao_editada_em timestamptz,
  ia_analise            text,
  ia_confianca          numeric,
  definido_por          text check (definido_por in ('ia','humano')),
  definido_em           timestamptz,
  unique (auditoria_id, item_id)
);

create table if not exists public.audit_evidencias (
  id                uuid primary key default gen_random_uuid(),
  empresa_id        uuid not null references public.empresas(id) on delete cascade,
  auditoria_id      uuid not null references public.audit_auditorias(id) on delete cascade,
  item_id           uuid references public.audit_checklist_itens(id) on delete set null,
  resposta_id       uuid references public.audit_respostas(id) on delete set null,
  tipo              text not null check (tipo in ('audio','foto')),
  path              text not null,     -- caminho no bucket audit-evidencias
  mime              text,
  tamanho_bytes     bigint,
  duracao_seg       numeric,
  seq               bigint generated always as identity,
  transcricao       text,
  descricao         text,
  processamento     text not null default 'pendente' check (processamento in ('pendente','processando','ok','erro')),
  erro              text,
  processado_em     timestamptz,
  capturado_em      timestamptz,
  created_at        timestamptz not null default now()
);

-- Trechos da transcrição associados a cada item pela IA
create table if not exists public.audit_evidencia_itens (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id) on delete cascade,
  auditoria_id  uuid not null references public.audit_auditorias(id) on delete cascade,
  evidencia_id  uuid not null references public.audit_evidencias(id) on delete cascade,
  resposta_id   uuid not null references public.audit_respostas(id) on delete cascade,
  trecho        text,
  confianca     numeric
);

create table if not exists public.audit_planos_acao (
  id            uuid primary key default gen_random_uuid(),
  empresa_id    uuid not null references public.empresas(id) on delete cascade,
  auditoria_id  uuid not null references public.audit_auditorias(id) on delete cascade,
  resposta_id   uuid references public.audit_respostas(id) on delete set null,
  o_que         text not null,
  responsavel   text,
  prazo         date,
  status        text not null default 'aberto' check (status in ('aberto','em_andamento','concluido')),
  created_at    timestamptz not null default now()
);

-- Índices
create index if not exists idx_aud_empresa_data   on public.audit_auditorias(empresa_id, created_at desc);
create index if not exists idx_resp_auditoria      on public.audit_respostas(auditoria_id);
create index if not exists idx_evid_auditoria      on public.audit_evidencias(auditoria_id);
create index if not exists idx_itens_checklist     on public.audit_checklist_itens(checklist_id, ordem);
create index if not exists idx_evitens_auditoria   on public.audit_evidencia_itens(auditoria_id);

-- ---------------------------------------------------------------------
-- View de resumo (cobertura e nota ponderada)
-- ---------------------------------------------------------------------
create or replace view public.vw_audit_auditoria_resumo
with (security_invoker = true) as
select
  a.id as auditoria_id,
  a.empresa_id,
  count(r.id)                                                        as total_itens,
  count(r.id) filter (where r.status_resposta <> 'nao_avaliado')     as avaliados,
  count(r.id) filter (where r.status_resposta =  'nao_avaliado')     as pendentes,
  count(r.id) filter (where r.status_resposta =  'nao_conforme')     as nao_conformes,
  round(100.0 * count(r.id) filter (where r.status_resposta <> 'nao_avaliado')
        / nullif(count(r.id),0), 1)                                  as cobertura_pct,
  round(100.0 *
    sum(i.peso) filter (where i.pontua and r.status_resposta = 'conforme')
    / nullif(sum(i.peso) filter (where i.pontua and r.status_resposta in ('conforme','nao_conforme')),0)
  , 1)                                                               as nota_pct
from public.audit_auditorias a
left join public.audit_respostas r on r.auditoria_id = a.id
left join public.audit_checklist_itens i on i.id = r.item_id
group by a.id, a.empresa_id;

-- ---------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------

-- Cria a auditoria + uma resposta "não avaliado" para cada item do checklist
create or replace function public.fn_audit_criar(
  p_empresa_id uuid, p_cliente_id uuid, p_unidade_id uuid, p_checklist_id uuid,
  p_auditor_nome text default null, p_auditor_crn text default null
) returns uuid
language plpgsql security invoker set search_path = public
as $$
declare v_id uuid; v_total int;
begin
  if not public.is_membro(p_empresa_id) then raise exception 'Sem acesso à empresa'; end if;

  select count(*) into v_total from public.audit_checklist_itens where checklist_id = p_checklist_id;
  if v_total = 0 then raise exception 'O checklist não tem itens'; end if;

  insert into public.audit_auditorias(empresa_id, cliente_id, unidade_id, checklist_id, auditor_id, auditor_nome, auditor_crn, total_itens)
  values (p_empresa_id, p_cliente_id, p_unidade_id, p_checklist_id, auth.uid(), nullif(trim(p_auditor_nome),''), nullif(trim(p_auditor_crn),''), v_total)
  returning id into v_id;

  insert into public.audit_respostas(empresa_id, auditoria_id, item_id)
  select p_empresa_id, v_id, i.id from public.audit_checklist_itens i where i.checklist_id = p_checklist_id;

  return v_id;
end;
$$;

-- Registra uma evidência já enviada ao Storage
create or replace function public.fn_audit_evidencia_criar(
  p_auditoria_id uuid, p_tipo text, p_path text,
  p_item_id uuid default null, p_mime text default null, p_tamanho_bytes bigint default null,
  p_duracao_seg numeric default null, p_capturado_em timestamptz default null
) returns public.audit_evidencias
language plpgsql security invoker set search_path = public
as $$
declare v_aud public.audit_auditorias; v_resp uuid; v_row public.audit_evidencias;
begin
  select * into v_aud from public.audit_auditorias where id = p_auditoria_id;
  if v_aud.id is null then raise exception 'Auditoria não encontrada'; end if;
  if v_aud.status = 'concluida' then raise exception 'Auditoria já concluída'; end if;

  if p_item_id is not null then
    select id into v_resp from public.audit_respostas where auditoria_id = p_auditoria_id and item_id = p_item_id;
  end if;

  insert into public.audit_evidencias(empresa_id, auditoria_id, item_id, resposta_id, tipo, path, mime, tamanho_bytes, duracao_seg, capturado_em)
  values (v_aud.empresa_id, p_auditoria_id, p_item_id, v_resp, p_tipo, p_path, p_mime, p_tamanho_bytes, p_duracao_seg, coalesce(p_capturado_em, now()))
  returning * into v_row;
  return v_row;
end;
$$;

-- Conclui a auditoria gravando a nota
create or replace function public.fn_audit_concluir(p_auditoria_id uuid)
returns numeric
language plpgsql security invoker set search_path = public
as $$
declare v_nota numeric;
begin
  select nota_pct into v_nota from public.vw_audit_auditoria_resumo where auditoria_id = p_auditoria_id;
  update public.audit_auditorias
     set status = 'concluida', concluida_em = now(), nota = v_nota
   where id = p_auditoria_id;
  return v_nota;
end;
$$;

-- Reabre uma auditoria concluída
create or replace function public.fn_audit_reabrir(p_auditoria_id uuid)
returns void
language sql security invoker set search_path = public
as $$
  update public.audit_auditorias set status = 'capturando', concluida_em = null, nota = null where id = p_auditoria_id;
$$;
