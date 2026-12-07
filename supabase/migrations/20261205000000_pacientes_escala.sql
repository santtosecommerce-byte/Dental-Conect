-- Busca rápida em toda a base de pacientes (sem limite de quantidade).
-- Índices com trigramas: o "contém" por nome e CPF continua rápido com milhares de pacientes.
create extension if not exists pg_trgm;
create index if not exists patients_nome_trgm on patients using gin (lower(full_name) gin_trgm_ops);
create index if not exists patients_cpf_trgm on patients using gin (cpf gin_trgm_ops);
create index if not exists patients_nome_ordem on patients (full_name);
