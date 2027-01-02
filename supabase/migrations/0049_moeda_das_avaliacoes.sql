-- 0049 A moeda de cada avaliação.
--
-- O QUE ISTO RESOLVE. O estudo guardava preços e fluxos sem dizer em que moeda,
-- e a app escrevia "€" em tudo. Uma ação americana ficava com um preço em
-- dólares a passar por euros.
--
-- UMA MOEDA POR ESTUDO: a da cotação. Nada do que se guarda é convertido para
-- euros, porque quem compara com a bolsa precisa do número que lá vê.
--
-- PODE SER NULA. Os estudos anteriores não registaram a moeda e não há como a
-- saber daqui: ficam "por confirmar" até alguém o dizer. Assumir euros era
-- repetir o erro, agora gravado.
--
-- Sem `if not exists` de propósito: se a coluna já lá estiver, quem corre isto
-- tem de o saber.
alter table valuations
  add column currency text check (currency ~ '^[A-Z]{3}$');

comment on column valuations.currency is
  'Moeda de todos os valores do estudo (a da cotação), em código ISO. Nula num estudo antigo: por confirmar, e não euros.';
