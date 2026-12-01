-- =====================================================================
-- VozAudit — 003: bucket privado para áudios e fotos
-- Caminho dos arquivos: {empresa_id}/{auditoria_id}/{audio|foto}/{arquivo}
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit)
values ('audit-evidencias', 'audit-evidencias', false, 52428800)  -- 50 MB por arquivo
on conflict (id) do nothing;

-- Só membros da empresa (1ª pasta do caminho) leem / enviam / apagam
drop policy if exists "evidencias_select" on storage.objects;
create policy "evidencias_select" on storage.objects for select to authenticated
  using (bucket_id = 'audit-evidencias' and public.is_membro(((storage.foldername(name))[1])::uuid));

drop policy if exists "evidencias_insert" on storage.objects;
create policy "evidencias_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'audit-evidencias' and public.is_membro(((storage.foldername(name))[1])::uuid));

drop policy if exists "evidencias_delete" on storage.objects;
create policy "evidencias_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'audit-evidencias' and public.is_membro(((storage.foldername(name))[1])::uuid));
