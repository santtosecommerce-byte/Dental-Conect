-- Odontograma: cada alteração de um dente vira um registro novo. Nada é editado ou apagado.
create type tooth_condition as enum (
  'higido','carie','restauracao','canal','coroa','implante','protese','fratura','extraido','ausente'
);

create table tooth_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id),
  tooth text not null check (tooth ~ '^(1[1-8]|2[1-8]|3[1-8]|4[1-8])$'),  -- notação FDI
  condition tooth_condition not null,
  note text check (note is null or length(note) <= 200),
  professional_id uuid references professionals(id),
  recorded_by uuid references profiles(id) default auth.uid(),
  recorded_at timestamptz not null default now()
);
create index on tooth_records (patient_id, tooth, recorded_at desc);

create function block_tooth_changes() returns trigger language plpgsql as $$
begin raise exception 'Alterações do odontograma não podem ser editadas ou apagadas. Registre uma nova condição.'; end $$;
create trigger tooth_append_only before update or delete on tooth_records
  for each row execute function block_tooth_changes();

create trigger audit_tooth_records after insert on tooth_records
  for each row execute function log_audit();

-- Estado atual de cada dente: a última condição registrada.
create view patient_teeth with (security_invoker = true) as
  select distinct on (patient_id, tooth) patient_id, tooth, condition, note, recorded_at
  from tooth_records
  order by patient_id, tooth, recorded_at desc, id desc;

alter table tooth_records enable row level security;
create policy tr_read on tooth_records for select using (current_role_name() in ('admin','dentista'));
create policy tr_insert on tooth_records for insert with check (current_role_name() in ('admin','dentista'));
-- Sem UPDATE e sem DELETE.
