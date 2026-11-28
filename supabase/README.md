# Supabase · passo a passo (ordem obrigatória)

## Antes de começar
- Projeto Supabase criado (região de São Paulo recomendada).
- Anote a URL e a anon key em Project Settings > API. Nunca use a service_role key no projeto.

## 1. Rodar as migrações (SQL Editor, nesta ordem)
Cole o conteúdo de cada arquivo, clique em Run e confirme "Success" antes do próximo:
1. `supabase/migrations/20261119000000_schema.sql`      tabelas, RLS, auditoria, agenda sem conflito
2. `supabase/migrations/20261119000100_consent_channels.sql`  consentimentos por canal
3. `supabase/migrations/20261119000200_storage.sql`     bucket privado de arquivos clínicos
4. `supabase/migrations/20261120000000_agenda_events.sql`  compromissos e lembretes
5. `supabase/migrations/20261121000000_ficha_digital.sql`  dente (FDI) em cada procedimento
5b. `supabase/migrations/20261122000000_odontograma.sql`  odontograma com histórico imutável

Não execute `001_dental_connect_schema.sql` da raiz: é a mesma coisa que a migração 1 e geraria erro de "já existe".

## 2. Rodar o seed (SQL Editor)
6. `supabase/seed.sql`   dentista (CRO 110841), procedimentos, automações desligadas e dados da clínica

## 3. Configurar autenticação
6. Authentication > Sign In / Providers > Email: DESLIGUE "Allow new users to sign up".
7. Authentication > Users > Add user: crie o seu usuário (e os da recepção e do dentista) com senha forte.

## 4. Promover o administrador
8. No SQL Editor:
       update profiles set role = 'admin', active = true where id = 'UUID-DO-SEU-USUARIO';
   (o UUID aparece em Authentication > Users)

## 5. Vincular o dentista ao login (quando ele tiver conta)
9. update professionals set profile_id = 'UUID-DO-USUARIO-DO-DENTISTA' where cro = '110841';

## 6. Conferir antes de usar o app
Rode no SQL Editor e confira os resultados esperados:
- `select count(*) from procedures;`                 esperado: 8
- `select count(*) from automations where active;`   esperado: 0
- `select id, role from profiles;`                   seu usuário aparece como admin
- `select * from storage.buckets where id = 'clinical-files';`  existe e public = false

## 7. Ligar o front-end
10. Copie `.env.example` para `.env` e preencha:
        VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
        VITE_SUPABASE_ANON_KEY=sua-anon-key-publica
11. `npm install` e depois `npm run dev` para testar localmente.
12. Para publicar: Netlify > Add new site > importar o repositório, com as mesmas duas variáveis VITE_* em Site settings > Environment variables.

## Se algum passo der erro
Copie a mensagem completa do SQL Editor e envie. Não pule passos: a migração 2 depende da 1, e a 4 depende das anteriores.

## Nunca
- Não coloque a service_role key no front-end, no `.env` do Vite ou no GitHub.
- Não crie política de DELETE em prontuário, anexos, consentimentos ou compromissos.
