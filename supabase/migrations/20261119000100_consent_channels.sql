-- Separa consentimentos por canal (LGPD: autorização específica por finalidade).
-- Corrige o CHECK original, que não aceitava os novos tipos usados pelo cadastro.
alter table consents drop constraint if exists consents_kind_check;

update consents set kind = 'whatsapp_lembrete' where kind = 'whatsapp';
update consents set kind = 'tratamento_dados' where kind = 'tratamento';

alter table consents add constraint consents_kind_check check (kind in (
  'tratamento_dados',      -- base legal para guardar dados pessoais e de saúde
  'whatsapp_lembrete',     -- lembretes, confirmações, retornos (transacional)
  'whatsapp_marketing',    -- aniversário e campanhas de desconto
  'email_marketing',       -- campanhas e mala direta
  'imagem'                 -- fotos e radiografias no prontuário
));

-- Histórico de consentimento: nunca apagar, só registrar revogação.
create or replace function protect_consents() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Consentimentos não podem ser apagados. Registre a revogação.';
  end if;
  return new;
end $$;
drop trigger if exists consents_no_delete on consents;
create trigger consents_no_delete before delete on consents
  for each row execute function protect_consents();
