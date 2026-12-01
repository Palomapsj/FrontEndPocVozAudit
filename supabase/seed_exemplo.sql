-- =====================================================================
-- VozAudit — dados de exemplo (OPCIONAL)
-- 1) Entre no app uma vez e crie sua empresa no primeiro acesso.
-- 2) Troque o e-mail abaixo pelo seu e rode este script.
-- =====================================================================
do $$
declare
  v_email   text := 'seu-email@exemplo.com';
  v_emp     uuid;
  v_cli     uuid;
  v_ck      uuid;
  v_s1      uuid; v_s2 uuid; v_s3 uuid;
begin
  select ue.empresa_id into v_emp
    from public.usuarios_empresas ue join auth.users u on u.id = ue.user_id
   where u.email = v_email limit 1;
  if v_emp is null then raise exception 'Usuário % sem empresa. Entre no app e crie a empresa primeiro.', v_email; end if;

  insert into public.audit_clientes(empresa_id, nome, contexto)
  values (v_emp, 'Cliente Demo — Restaurante', 'Restaurante comercial; seguir RDC 216/ANVISA.')
  returning id into v_cli;

  insert into public.audit_unidades(empresa_id, cliente_id, nome, cidade) values
    (v_emp, v_cli, 'Unidade Centro — Cozinha Central', 'São Paulo'),
    (v_emp, v_cli, 'Unidade Paulista', 'São Paulo');

  insert into public.audit_checklists(empresa_id, cliente_id, titulo, publicado)
  values (v_emp, v_cli, 'Checklist Demo — Segurança Alimentar', true) returning id into v_ck;

  insert into public.audit_secoes(empresa_id, checklist_id, nome, ordem) values (v_emp, v_ck, 'Câmaras frias', 1) returning id into v_s1;
  insert into public.audit_secoes(empresa_id, checklist_id, nome, ordem) values (v_emp, v_ck, 'Manipulação', 2) returning id into v_s2;
  insert into public.audit_secoes(empresa_id, checklist_id, nome, ordem) values (v_emp, v_ck, 'Estoque', 3) returning id into v_s3;

  insert into public.audit_checklist_itens(empresa_id, checklist_id, secao_id, codigo, pergunta, regra, peso, ordem) values
    (v_emp, v_ck, v_s1, '1.1', 'O registro de temperatura das câmaras está preenchido no dia?', 'Planilha do dia preenchida em todos os horários.', 2, 1),
    (v_emp, v_ck, v_s1, '1.2', 'O termômetro está calibrado e com certificado dentro da validade?', 'Certificado de calibração vigente.', 1, 2),
    (v_emp, v_ck, v_s1, '1.3', 'O armazenamento respeita a separação entre crus e prontos?', 'Prontos acima, crus abaixo, sem contato.', 2, 3),
    (v_emp, v_ck, v_s2, '2.1', 'Todos os colaboradores usam EPI completo?', 'Touca, avental e calçado fechado.', 2, 4),
    (v_emp, v_ck, v_s2, '2.2', 'As tábuas estão separadas por cor/tipo de alimento?', 'Tábuas identificadas por cor.', 1, 5),
    (v_emp, v_ck, v_s3, '3.1', 'Os produtos estão etiquetados com data de validade?', 'Etiqueta com produto, data de abertura e validade.', 2, 6),
    (v_emp, v_ck, v_s3, '3.2', 'Há produtos vencidos no estoque?', 'Conforme = nenhum produto vencido.', 3, 7);
end $$;
