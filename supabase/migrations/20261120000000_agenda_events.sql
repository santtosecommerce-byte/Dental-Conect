-- Compromissos e lembretes da agenda interna.
-- Consultas continuam em appointments; eventos e avisos ficam aqui e aparecem na mesma agenda.
create type event_kind as enum ('evento','lembrete');

create table agenda_events (
  id uuid primary key default gen_random_uuid(),
  kind event_kind not null default 'evento',
  title text not null check (length(btrim(title)) between 1 and 120),
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  owner_id uuid not null default auth.uid() references profiles(id),
  cancelled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create index on agenda_events (starts_at) where cancelled = false;

create table event_reminders (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references agenda_events(id),
  owner_id uuid not null references profiles(id),
  offset_minutes int not null check (offset_minutes between 0 and 20160),
  notify_at timestamptz,
  status text not null default 'pendente' check (status in ('pendente','exibido','cancelado')),
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  -- um aviso por evento e antecedência: impede duplicação
  unique (event_id, offset_minutes)
);
create index on event_reminders (owner_id, status, notify_at);

-- Calcula o horário do aviso ao criar.
create function reminder_compute() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.notify_at := (select starts_at - make_interval(mins => new.offset_minutes) from agenda_events where id = new.event_id);
  if new.notify_at is null then raise exception 'Evento não encontrado para o lembrete'; end if;
  return new;
end $$;
create trigger reminder_before_insert before insert on event_reminders
  for each row execute function reminder_compute();

-- Sincroniza avisos quando o evento muda ou é cancelado: atualiza no lugar, sem duplicar.
create function agenda_sync_reminders() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update event_reminders r set
    notify_at = new.starts_at - make_interval(mins => r.offset_minutes),
    status = case
      when new.cancelled then 'cancelado'
      when r.status = 'cancelado' then 'pendente'
      when old.starts_at is distinct from new.starts_at then 'pendente'
      else r.status end,
    seen_at = case when old.starts_at is distinct from new.starts_at then null else r.seen_at end
  where r.event_id = new.id;
  return new;
end $$;
create trigger agenda_after_update after update on agenda_events
  for each row execute function agenda_sync_reminders();

create function touch_updated() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger agenda_touch before update on agenda_events
  for each row execute function touch_updated();

create trigger audit_agenda_events after insert or update on agenda_events
  for each row execute function log_audit();

alter table agenda_events enable row level security;
alter table event_reminders enable row level security;

-- Eventos são da equipe; lembretes são pessoais.
create policy ag_read on agenda_events for select
  using ((kind = 'evento' and current_role_name() is not null) or owner_id = auth.uid());
create policy ag_insert on agenda_events for insert
  with check (owner_id = auth.uid() and current_role_name() is not null);
create policy ag_update on agenda_events for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- Sem DELETE: cancelamento pelo campo cancelled.

create policy rm_read on event_reminders for select using (owner_id = auth.uid());
create policy rm_insert on event_reminders for insert with check (owner_id = auth.uid());
create policy rm_update on event_reminders for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
