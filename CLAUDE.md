# CLAUDE.md

Guia para o Claude Code trabalhar neste repositório. O README.md tem o passo a passo completo para humanos.

## O projeto
VozAudit: app web de auditorias de campo por voz. O auditor narra a vistoria e tira fotos; uma Edge Function
transcreve (Whisper), distribui o conteúdo entre os itens do checklist e sugere conforme / não conforme /
não se aplica. O auditor revisa e conclui com nota ponderada.

**Stack:** React 18 + Vite 5 + TypeScript (strict) + Tailwind 3 · Supabase (Auth, Postgres com RLS, Storage,
Edge Functions em Deno) · OpenAI (Whisper + GPT-4o-mini).

## Comandos
```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # tsc -b && vite build — use para validar tipos antes de concluir uma mudança
npm run preview
```
Não há testes automatizados nem linter configurados; `npm run build` é a checagem.

Edge Function (precisa do Supabase CLI linkado ao projeto):
```bash
npx supabase functions deploy processar-evidencia
```

## Estrutura
- `src/pages/` — telas (Login, NovaSenha, PrimeiroAcesso, VisaoGeral, Checklists, ChecklistEditor, Cadastros, Auditoria)
- `src/components/` — Layout, NovaAuditoria, `ui.tsx` (botões, modal, badges, Spinner)
- `src/contexts/AuthContext.tsx` — sessão e empresa selecionada
- `src/lib/` — `supabase.ts` (cliente, `BUCKET`, `msgErro`), `types.ts`, `evidencias.ts` (upload / URL assinada), `useGravador.ts` (MediaRecorder)
- `supabase/migrations/` — `001_schema`, `002_rls`, `003_storage` (rodados em ordem no SQL Editor)
- `supabase/functions/processar-evidencia/index.ts` — IA (Deno, `npm:` imports)
- `supabase/seed_exemplo.sql` — dados de exemplo

Rotas em `src/App.tsx`: sem sessão → `/login`; sem empresa → PrimeiroAcesso; senão o Layout com as páginas.

## Regras do domínio
- **Multiempresa com RLS:** toda tabela é filtrada por empresa via `usuarios_empresas`. Tabela nova precisa de
  `empresa_id` e política RLS em uma nova migration (`004_...sql`) — nunca edite migrations já aplicadas.
- **O auditor manda:** a IA nunca sobrescreve uma resposta marcada manualmente.
- **Nota** = soma dos pesos conformes ÷ soma dos pesos avaliados (conformes + não conformes) × 100.
  "Não se aplica", pendentes e itens que não pontuam ficam fora.
- Evidências ficam no bucket `audit-evidencias` em `{empresa}/{auditoria}/{audio|foto}/{arquivo}`.
- A chave da OpenAI só existe nas secrets da Edge Function; nunca no front-end nem em `VITE_*`.

## Convenções
- Código, nomes de tabelas, variáveis e textos da UI em **português**.
- Tabelas do módulo com prefixo `audit_`.
- Componentes funcionais com hooks; estilo só com classes Tailwind.
- Erros do Supabase exibidos com `msgErro(e)`.

## Cuidados
- Nunca faça commit do `.env` nem exiba seu conteúdo; use `.env.example` como modelo.
- Microfone e câmera só funcionam em HTTPS ou localhost.
