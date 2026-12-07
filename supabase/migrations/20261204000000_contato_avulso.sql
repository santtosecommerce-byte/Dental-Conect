-- Telefone/WhatsApp de quem foi agendado sem ficha (para retorno e confirmação).
alter table appointments add column if not exists contato_avulso text;
