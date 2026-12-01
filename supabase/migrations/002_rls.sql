-- =====================================================================
-- VozAudit — 002: segurança por empresa (Row Level Security)
-- Cada usuário só enxerga e altera dados das empresas às quais pertence.
-- =====================================================================

alter table public.empresas              enable row level security;
alter table public.usuarios_empresas     enable row level security;
alter table public.audit_clientes        enable row level security;
alter table public.audit_unidades        enable row level security;
alter table public.audit_checklists      enable row level security;
alter table public.audit_secoes          enable row level security;
alter table public.audit_checklist_itens enable row level security;
alter table public.audit_auditorias      enable row level security;
alter table public.audit_respostas       enable row level security;
alter table public.audit_evidencias      enable row level security;
alter table public.audit_evidencia_itens enable row level security;
alter table public.audit_planos_acao     enable row level security;

-- Empresas: vê as suas; criação só pela função fn_criar_empresa
drop policy if exists empresas_select on public.empresas;
create policy empresas_select on public.empresas
  for select using (public.is_membro(id));

drop policy if exists empresas_update on public.empresas;
create policy empresas_update on public.empresas
  for update using (exists (
    select 1 from public.usuarios_empresas
    where user_id = auth.uid() and empresa_id = empresas.id and papel = 'admin'));

-- Vínculos: o usuário vê os próprios vínculos
drop policy if exists ue_select on public.usuarios_empresas;
create policy ue_select on public.usuarios_empresas
  for select using (user_id = auth.uid());

-- Demais tabelas: acesso total para membros da empresa
do $$
declare t text;
begin
  foreach t in array array[
    'audit_clientes','audit_unidades','audit_checklists','audit_secoes','audit_checklist_itens',
    'audit_auditorias','audit_respostas','audit_evidencias','audit_evidencia_itens','audit_planos_acao'
  ] loop
    execute format('drop policy if exists %I on public.%I', t || '_membro', t);
    execute format(
      'create policy %I on public.%I for all using (public.is_membro(empresa_id)) with check (public.is_membro(empresa_id))',
      t || '_membro', t);
  end loop;
end $$;
