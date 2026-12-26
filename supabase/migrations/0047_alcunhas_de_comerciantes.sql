-- 0047 Alcunhas de comerciantes: o que cada ambiente já disse que é o mesmo sítio.
--
-- O QUE ISTO RESOLVE. Os relatórios juntam as marcas conhecidas sozinhos e
-- agrupam o resto pelas duas primeiras palavras. O que sobra ("padaria centrl",
-- "padaria central lda") só uma pessoa sabe se é o mesmo sítio. A app já sabia
-- fazer a pergunta e não tinha onde guardar a resposta.
--
-- POR AMBIENTE. "Café da esquina" não é o mesmo café em duas casas.
--
-- SÓ AGRUPA. Nenhuma despesa é tocada: apagar a linha desfaz a junção, e os
-- relatórios voltam exatamente ao que eram.
--
-- A CHAVE PRIMÁRIA É A REGRA. Uma origem tem um destino e um só, por ambiente.
-- Uma linha em que origem e destino são iguais não junta nada: é só o nome que
-- a casa deu àquele comerciante.
--
-- Sem `if not exists` de propósito: se já lá estiver uma tabela com este nome,
-- quem corre isto tem de o saber.
create table merchant_aliases (
  space_id    text not null references spaces(id) on delete cascade,
  -- A chave do grupo antes de qualquer junção: marca ou primeiras palavras.
  origin_key  text not null check (origin_key <> ''),
  target_key  text not null check (target_key <> ''),
  target_name text not null check (btrim(target_name) <> ''),
  created_by  text,
  created_at  timestamptz not null default now(),
  primary key (space_id, origin_key)
);

alter table merchant_aliases enable row level security;
drop policy if exists merchant_aliases_all on merchant_aliases;
create policy merchant_aliases_all on merchant_aliases
  for all using (is_app_user()) with check (is_app_user());

comment on table merchant_aliases is
  'Junções de comerciantes confirmadas por pessoas, por ambiente. Só mudam o agrupamento nos relatórios; as despesas nunca são alteradas.';
