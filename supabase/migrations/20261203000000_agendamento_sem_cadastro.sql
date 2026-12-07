-- Agendamento sem ficha de paciente: guarda o nome informado e permite vincular o cadastro depois.
alter table appointments alter column patient_id drop not null;
alter table appointments add column if not exists nome_avulso text;
alter table appointments drop constraint if exists appt_paciente_ou_nome;
alter table appointments add constraint appt_paciente_ou_nome
  check (patient_id is not null or nome_avulso is not null);
