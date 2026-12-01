# StudyFlow — backend

API REST Express + TypeScript para o StudyFlow. A aplicação exporta um handler para Vercel Functions e não inicia um servidor persistente no ambiente de produção. O cliente Supabase usa a chave pública e o JWT do usuário; as políticas RLS continuam sendo aplicadas em todas as consultas.

## Requisitos e comandos

Node.js 20.9+ e npm.

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

Scripts: `npm run build`, `npm run typecheck`, `npm test`. A API local usa `http://localhost:3001`.
O servidor local e o health check iniciam mesmo antes de configurar o Supabase. Para operações autenticadas, preencha os valores reais no `.env` e reinicie a API; sem configuração, a API retorna `503` explícito nas rotas que dependem do Supabase.

## Ambiente

- `NODE_ENV`: `development`, `test` ou `production`.
- `PORT`: porta local (padrão 3001).
- `FRONTEND_URL`: origem frontend autorizada pelo CORS.
- `SUPABASE_URL`: Project URL, não a connection string PostgreSQL.
- `SUPABASE_ANON_KEY`: chave pública do projeto. Nenhuma operação comum necessita service role.

## Banco e autenticação

Execute em ordem `supabase/migrations/001_initial_schema.sql`, `002_rls_policies.sql` e `003_indexes.sql` pelo Supabase SQL Editor ou Supabase CLI. O trigger de `auth.users` cria `profiles`; as tabelas operacionais possuem RLS e relações compostas para evitar associação a dados de outro usuário.

O middleware valida cada Bearer token com `auth.getUser(token)`. Não aceite `user_id` da entrada: ele é sempre extraído do usuário validado e as chamadas ao Postgres usam o JWT do mesmo usuário.

## Rotas

Todas as rotas abaixo são prefixadas por `/api/v1`. `/health` é pública; os demais recursos exigem `Authorization: Bearer <access_token>`.

- `GET /health`
- `/subjects`: GET (paginação/filtros), GET `/:id`, POST, PUT `/:id`, DELETE `/:id`
- `/tasks`: CRUD e PATCH `/:id/status`
- `/study-plans`: CRUD e PATCH `/:id/status`
- `/schedule`: CRUD
- `/study-sessions`: CRUD
- `/dashboard/summary`, `/dashboard/study-hours`, `/dashboard/subject-performance`, `/dashboard/task-statistics`, `/dashboard/goals`

Listagens aceitam `page`, `limit` (máximo 100), `sort` (colunas permitidas), `direction`, `search` e filtros compatíveis com o recurso. Formato de erro: `{ "error": { "message": "..." } }`.

## OpenAPI

Especificação inicial disponível em `openapi.yaml`.

## Vercel

Importe este projeto como repositório independente. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `FRONTEND_URL` e `NODE_ENV=production`. O `vercel.json` direciona as requisições para `api/index.ts`; teste `/api/v1/health` após publicar. No backend, ajuste `FRONTEND_URL` somente para a origem HTTPS real do frontend.

## SMTP de recuperação de senha

No Supabase, abra **Project Settings → Authentication → SMTP Settings** (ou **Authentication → SMTP Settings**, conforme o painel). Em Resend, crie a conta, verifique um domínio próprio e obtenha os parâmetros SMTP no painel do serviço. Cadastre hostname, porta, usuário, senha SMTP e remetente verificado no Supabase. Atualize os templates de confirmação e recuperação para pt-BR. Não use valores de exemplo em produção. O frontend reporta erros do Supabase; o sucesso da solicitação não revela se o e-mail está cadastrado.
