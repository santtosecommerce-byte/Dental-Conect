-- Categoria do atendimento (faixa de cor). Independente do status.
alter table appointments add column if not exists categoria text not null default 'normal'
  check (categoria in ('normal','primeira','retorno','encaixe','especial'));
