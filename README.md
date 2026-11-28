# Dental Connect: Dra. Ananda Faria Odontologia
1. Rode `001_dental_connect_schema.sql` no SQL Editor do Supabase e crie o bucket privado `clinical-files`.
2. Em Authentication > Providers > Email, DESATIVE o cadastro público (Allow new users to sign up).
3. Crie os usuários em Authentication > Users e defina o papel em `profiles`.
4. Copie `.env.example` para `.env` e preencha URL e anon key.
5. `npm install` e `npm run dev`. Para publicar: Netlify, com as duas variáveis `VITE_*`.
