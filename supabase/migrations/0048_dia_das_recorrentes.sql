-- 0048 O dia do mês que se pediu para uma despesa recorrente.
--
-- O QUE ISTO RESOLVE. A única memória do dia era a próxima data. Uma renda de
-- dia 31 passava a 28 em fevereiro, e a partir daí 28 era o dia: março já não
-- voltava a 31. O mesmo a um seguro anual de 29 de fevereiro.
--
-- PODE SER NULA. Sem ela vale o dia da próxima data, que é o que havia.
--
-- O QUE NÃO RESOLVE. Uma recorrente que já tenha escorregado para 28 fica em
-- 28: não há como saber que dia era. Corrige-se escolhendo a próxima data.
--
-- Sem `if not exists` de propósito: se a coluna já lá estiver, quem corre isto
-- tem de o saber.
alter table recurring_templates
  add column anchor_day smallint check (anchor_day between 1 and 31);

update recurring_templates set anchor_day = extract(day from next_date)::smallint;

comment on column recurring_templates.anchor_day is
  'Dia do mês pedido (1 a 31). Nos meses mais curtos usa-se o último dia, sem o esquecer.';
