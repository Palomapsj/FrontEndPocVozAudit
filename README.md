# VozAudit — Auditorias por voz

Aplicação web para auditorias de campo (ex.: segurança alimentar): o auditor **narra a vistoria em áudio e tira fotos**; a IA transcreve, distribui o conteúdo entre os itens do checklist e sugere *conforme / não conforme / não se aplica*. O auditor revisa, gera o plano de ação e conclui com nota ponderada.

**Stack:** React + Vite + TypeScript + Tailwind · Supabase (Auth, Postgres com RLS, Storage, Edge Functions) · OpenAI (Whisper + GPT-4o-mini).

---

## Como subir (passo a passo)

### 0. Pré-requisitos
- [Node.js](https://nodejs.org) 18 ou superior (`node --version` para conferir)
- [Git](https://git-scm.com)
- Conta grátis no [Supabase](https://supabase.com)
- Chave da API da [OpenAI](https://platform.openai.com/api-keys) (só para a parte de IA)

Clone o repositório:
```bash
git clone https://github.com/Palomapsj/FrontEndPocVozAudit.git
cd FrontEndPocVozAudit
```

### 1. Criar o projeto no Supabase (grátis)
1. Crie uma conta em <https://supabase.com> e clique em **New project**. Guarde a senha do banco.
2. Quando o projeto terminar de criar, vá em **SQL Editor → New query** e rode, **nesta ordem**, o conteúdo de:
   1. `supabase/migrations/001_schema.sql`
   2. `supabase/migrations/002_rls.sql`
   3. `supabase/migrations/003_storage.sql`
3. Em **Authentication → URL Configuration**, coloque em *Site URL* o endereço do app (no início, `http://localhost:5173`).
   - Para testar mais rápido, você pode desligar a confirmação por e-mail em **Authentication → Sign In / Providers → Email → Confirm email**.

### 2. Publicar a função de IA
Precisa do [Supabase CLI](https://supabase.com/docs/guides/cli) e de uma chave da OpenAI (<https://platform.openai.com/api-keys>).

```bash
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF        # o "ref" está na URL do painel
npx supabase secrets set OPENAI_API_KEY=sk-...
npx supabase functions deploy processar-evidencia
```
Opcional: `OPENAI_MODEL` (padrão `gpt-4o-mini`) e `OPENAI_TRANSCRIBE_MODEL` (padrão `whisper-1`, pode usar `gpt-4o-transcribe`).

### 3. Rodar o front-end
Precisa do Node.js 18+.

```bash
cp .env.example .env      # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm install
npm run dev               # abre em http://localhost:5173
```
No Windows (PowerShell), troque o primeiro comando por:
```powershell
Copy-Item .env.example .env
```
URL e anon key ficam em **Project Settings → API** no Supabase. Se o app abrir mostrando **"Configuração pendente"**, o `.env` não foi preenchido — corrija e reinicie o `npm run dev`.

Outros comandos:
| Comando | O que faz |
|---|---|
| `npm run build` | Checa os tipos e gera a versão de produção em `dist/` |
| `npm run preview` | Serve localmente o conteúdo de `dist/` |

### 4. Primeiro acesso
1. Clique em **Criar conta**, entre e crie sua empresa.
2. (Opcional) Rode `supabase/seed_exemplo.sql` no SQL Editor — troque o e-mail no topo pelo seu — para ter cliente, unidades e um checklist de exemplo.
3. Em **Visão geral → Nova auditoria**, escolha cliente, unidade e checklist e comece a gravar.

> O microfone e a câmera só funcionam em **HTTPS** ou **localhost**.

### 5. Publicar na internet (opcional)
Qualquer hospedagem de site estático serve (Vercel, Netlify, Cloudflare Pages): comando de build `npm run build`, pasta `dist`, e as duas variáveis `VITE_SUPABASE_*`. Configure o *rewrite* de todas as rotas para `/index.html` (na Vercel isso já é automático para Vite) e atualize a *Site URL* no Supabase.

---

## Como funciona

```
Navegador ── grava áudio / foto
   │ 1. upload → Storage  audit-evidencias/{empresa}/{auditoria}/{audio|foto}/{arquivo}
   │ 2. RPC fn_audit_evidencia_criar → linha em audit_evidencias
   │ 3. invoke Edge Function processar-evidencia {evidencia_id}
   ▼
Edge Function (servidor, guarda a chave da OpenAI)
   ├─ áudio: Whisper → transcricao → LLM distribui trechos entre os itens
   │          → audit_evidencia_itens + sugestão em audit_respostas
   └─ foto:  modelo com visão → descricao + item + sugestão
Navegador recarrega a cada 4s enquanto há evidência em análise.
```

- **Áudio geral** (botão grande): a IA identifica todos os itens comentados.
- **Áudio/foto por item** (ícones no card): a IA avalia só aquele item.
- **O auditor manda:** se ele marcar um item manualmente, a IA nunca sobrescreve.
- **Nota** = soma dos pesos conformes ÷ soma dos pesos avaliados (conformes + não conformes) × 100. "Não se aplica", pendentes e itens que "não pontuam" ficam fora.

## Estrutura

```
src/
  pages/         Login, NovaSenha, PrimeiroAcesso, VisaoGeral, Checklists, ChecklistEditor, Cadastros, Auditoria
  components/    Layout, NovaAuditoria, ui (botões, modal, badges)
  contexts/      AuthContext (sessão + empresa selecionada)
  lib/           supabase, types, evidencias (upload/URL assinada), useGravador (MediaRecorder)
supabase/
  migrations/    001_schema, 002_rls, 003_storage
  functions/     processar-evidencia (IA)
  seed_exemplo.sql
```

## Tabelas
`empresas`, `usuarios_empresas`, `audit_clientes`, `audit_unidades`, `audit_checklists`, `audit_secoes`, `audit_checklist_itens`, `audit_auditorias`, `audit_respostas`, `audit_evidencias`, `audit_evidencia_itens`, `audit_planos_acao` e a view `vw_audit_auditoria_resumo`.
Todas com **RLS por empresa**: cada usuário só vê dados das empresas a que pertence.

## Adicionar outra pessoa à empresa
Peça para ela criar a conta e rode no SQL Editor:
```sql
insert into usuarios_empresas (user_id, empresa_id, papel)
select u.id, e.id, 'membro' from auth.users u, empresas e
where u.email = 'pessoa@exemplo.com' and e.nome = 'Nome da sua empresa';
```

## Próximos passos sugeridos (v2)
- Importar checklist de PDF/Word com IA
- Relatório da auditoria em PDF
- Tela de gestão de usuários da empresa
- Modo offline (gravar sem internet e enviar depois)
