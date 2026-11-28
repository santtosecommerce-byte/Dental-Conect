-- Dental Connect: schema inicial (Supabase / PostgreSQL)
create extension if not exists btree_gist;
create extension if not exists pgcrypto;

create type user_role as enum ('admin','recepcionista','dentista');
create type appt_status as enum ('agendada','confirmada','em_atendimento','concluida','cancelada','faltou');
create type msg_status as enum ('pendente','enviando','enviada','entregue','lida','falhou','cancelada');
create type pay_status as enum ('pendente','parcial','pago','cancelado');

-- Usuarios e profissionais
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null,
  role user_role not null default 'recepcionista',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table professionals (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid unique references profiles(id),
  name text not null,
  cro text,
  specialty text,
  color text default '#2563eb',
  active boolean not null default true
);

-- Pacientes
create table patients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  cpf text unique,
  birth_date date,
  phone text,
  whatsapp text,
  email text,
  address jsonb,
  notes text,
  professional_id uuid references professionals(id),
  ortho_interval_days int,          -- periodicidade da manutencao ortodontica
  status text not null default 'ativo' check (status in ('ativo','inativo')),
  created_at timestamptz not null default now(),
  created_by uuid references profiles(id)
);
create index on patients using gin (to_tsvector('portuguese', full_name));

create table consents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id),
  kind text not null check (kind in ('tratamento_dados','whatsapp','imagem','tratamento')),
  granted boolean not null,
  source text,
  recorded_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- Procedimentos e agenda
create table procedures (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_minutes int not null default 30,
  default_price numeric(10,2) not null default 0,
  active boolean not null default true
);
create table appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id),
  professional_id uuid not null references professionals(id),
  procedure_id uuid references procedures(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status appt_status not null default 'agendada',
  notes text,
  rescheduled_from uuid references appointments(id),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- impede conflito de horario do mesmo profissional
  exclude using gist (
    professional_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status not in ('cancelada','faltou'))
);

-- Prontuario (somente insercao: correcoes viram nova versao)
create table clinical_entries (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id),
  appointment_id uuid references appointments(id),
  professional_id uuid not null references professionals(id),
  procedure_id uuid references procedures(id),
  performed_at timestamptz not null default now(),
  evolution text,
  notes text,
  amount numeric(10,2),
  supersedes uuid references clinical_entries(id),  -- versao anterior
  created_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
create table attachments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id),
  entry_id uuid references clinical_entries(id),
  kind text not null check (kind in ('foto','radiografia','documento')),
  storage_path text not null,       -- bucket privado 'clinical-files'
  file_name text,
  uploaded_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- Financeiro
create table payments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id),
  entry_id uuid references clinical_entries(id),
  amount_due numeric(10,2) not null,
  amount_paid numeric(10,2) not null default 0,
  method text,
  status pay_status not null default 'pendente',
  due_date date,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

-- Automacoes e mensagens
create table automations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('lembrete_24h','confirmacao','limpeza_6m','manutencao_orto','paciente_ausente','reativacao','aniversario')),
  template text not null,           -- ex.: 'Ola {{nome}}, sua consulta e {{data}} as {{horario}}'
  wa_template_name text,            -- template aprovado na Meta
  offset_days int,
  active boolean not null default false
);
create table messages (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id),
  automation_id uuid references automations(id),
  appointment_id uuid references appointments(id),
  body text not null,
  status msg_status not null default 'pendente',
  is_sandbox boolean not null default true,   -- ambiente de teste identificado
  attempts int not null default 0,
  last_error text,
  wa_message_id text,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on messages (status, scheduled_for);

create table settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
create table audit_log (
  id bigint generated always as identity primary key,
  user_id uuid,
  table_name text not null,
  record_id text,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  at timestamptz not null default now()
);

-- Funcoes auxiliares
create function current_role_name() returns user_role
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() and active $$;

-- Auditoria
create function log_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(user_id, table_name, record_id, action, old_data, new_data)
  values (auth.uid(), tg_table_name,
          coalesce((to_jsonb(new)->>'id'), (to_jsonb(old)->>'id')),
          tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['patients','consents','appointments','clinical_entries',
    'attachments','payments','automations','settings','profiles','professionals','procedures']
  loop
    execute format('create trigger audit_%1$s after insert or update or delete on %1$s
                    for each row execute function log_audit()', t);
  end loop;
end $$;

-- Prontuario nunca e alterado nem apagado
create function block_clinical_changes() returns trigger language plpgsql as
$$ begin raise exception 'Registros clinicos nao podem ser alterados ou excluidos. Crie uma nova versao.'; end $$;
create trigger clinical_append_only before update or delete on clinical_entries
  for each row execute function block_clinical_changes();

-- RLS
alter table profiles enable row level security;
alter table professionals enable row level security;
alter table patients enable row level security;
alter table consents enable row level security;
alter table procedures enable row level security;
alter table appointments enable row level security;
alter table clinical_entries enable row level security;
alter table attachments enable row level security;
alter table payments enable row level security;
alter table automations enable row level security;
alter table messages enable row level security;
alter table settings enable row level security;
alter table audit_log enable row level security;

-- Cadastros e agenda: todos os papeis ativos leem; admin e recepcao escrevem
create policy p_read on patients for select using (current_role_name() is not null);
create policy p_write on patients for all
  using (current_role_name() in ('admin','recepcionista'))
  with check (current_role_name() in ('admin','recepcionista'));
create policy c_read on consents for select using (current_role_name() is not null);
create policy c_write on consents for all
  using (current_role_name() in ('admin','recepcionista'))
  with check (current_role_name() in ('admin','recepcionista'));
create policy a_read on appointments for select using (current_role_name() is not null);
create policy a_write on appointments for all
  using (current_role_name() is not null)
  with check (current_role_name() is not null);
create policy pr_read on professionals for select using (current_role_name() is not null);
create policy pr_write on professionals for all
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');
create policy pc_read on procedures for select using (current_role_name() is not null);
create policy pc_write on procedures for all
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');

-- Informacao clinica: recepcao NAO ve; so admin e dentista. Sem DELETE (nao ha policy).
create policy ce_read on clinical_entries for select
  using (current_role_name() in ('admin','dentista'));
create policy ce_insert on clinical_entries for insert
  with check (current_role_name() in ('admin','dentista'));
create policy at_read on attachments for select
  using (current_role_name() in ('admin','dentista'));
create policy at_insert on attachments for insert
  with check (current_role_name() in ('admin','dentista'));

-- Financeiro e mensagens: admin e recepcao
create policy pay_all on payments for all
  using (current_role_name() in ('admin','recepcionista'))
  with check (current_role_name() in ('admin','recepcionista'));
create policy m_all on messages for all
  using (current_role_name() in ('admin','recepcionista'))
  with check (current_role_name() in ('admin','recepcionista'));
create policy au_read on automations for select using (current_role_name() is not null);
create policy au_write on automations for all
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');

-- Perfis, configuracoes e auditoria
create policy pf_self on profiles for select
  using (id = auth.uid() or current_role_name() = 'admin');
create policy pf_admin on profiles for all
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');
create policy st_admin on settings for all
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');
create policy al_read on audit_log for select using (current_role_name() = 'admin');

-- Cria perfil automaticamente ao registrar usuario (papel inicial minimo)
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Depois de rodar: crie o bucket privado 'clinical-files' no Storage e,
-- no SQL Editor, promova o primeiro usuario:
--   update profiles set role = 'admin' where id = '<uuid do usuario>';
