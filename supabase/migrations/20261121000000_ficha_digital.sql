-- Ficha digital: registro do dente (notação FDI) em cada procedimento.
-- Endereço passa a ser um texto único em patients.address (jsonb), sem nova coluna.
alter table clinical_entries add column if not exists tooth text
  check (tooth is null or tooth ~ '^[0-9]{2}(,[0-9]{2})*$');
