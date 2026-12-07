-- Painel da Diretoria (T17): totais a partir dos saldos e a lista de inadimplentes
-- (quem tem parcela atrasada, com a mesma distribuição de src/domain/parcelas.ts).
-- Rodar com: npm run test:rls
begin;
select plan(16);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- os triggers impedem apagar; aqui é só limpeza do teste
delete from public.gastos;
delete from public.lancamentos;
delete from public.parcelas;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local'),
  ('00000000-0000-4000-8000-0000000000b3', 'b3@teste.local'),
  ('00000000-0000-4000-8000-0000000000b4', 'b4@teste.local');
insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Dama', 17000);
insert into public.pessoas (id, nome, email, papel, ativo, tipo_figurino_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor',    true,  null),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true,  null),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',       'b1@teste.local', 'brincante', true,  '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',       'b2@teste.local', 'brincante', true,  '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b3', 'Clara',     'b3@teste.local', 'brincante', true,  null),
  ('00000000-0000-4000-8000-0000000000b4', 'Duda',      'b4@teste.local', 'brincante', false, '00000000-0000-4000-8000-0000000000f1');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.fechar_rateio()$$, 'gestor fecha o rateio (R$ 170 cada)');
-- Ana: 3 parcelas desde 31/01 (56,66 + 56,66 + 56,68); paga só a 1ª
select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b1', 3, '2026-01-31');
select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 5666);
-- Bia: 2 parcelas (10/06 e 10/07); a ajuda braçal quita a última, a 1ª continua em aberto
select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b2', 2, '2026-06-10');
select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b2', 'Costura', 8500);
-- Duda (inativa): 1 parcela em 01/05, nada pago
select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b4', 1, '2026-05-01');
-- Clara: sem figurino, pagou R$ 10 (fica a favor)
select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b3', 1000);

-- Totais (Diretoria) ----------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select results_eq(
  $$select brincantes, arrecadado_centavos, abatimentos_centavos, a_receber_centavos, credito_a_favor_centavos
      from public.painel_totais$$,
  $$values (3::bigint, 6666::bigint, 8500::bigint, 36834::bigint, 1000::bigint)$$,
  'brincantes com figurino, arrecadado (só pagamentos), abatimentos, a receber e crédito a favor');
select results_eq(
  $$select arrecadado_centavos, a_receber_centavos from public.painel_totais$$,
  $$select sum(pago_centavos)::bigint, sum(restante_centavos)::bigint from public.saldo_brincante$$,
  'os totais batem com a soma dos saldos');

-- Inadimplentes -------------------------------------------------------------------------------
select results_eq(
  $$select nome, restante_centavos, atrasada_desde from public.inadimplentes('2026-07-15') order by nome$$,
  $$values ('Ana'::text, 11334::bigint, '2026-02-28'::date),
           ('Bia'::text,  8500::bigint, '2026-06-10'::date),
           ('Duda'::text, 17000::bigint, '2026-05-01'::date)$$,
  'em 15/07: Ana (2ª parcela), Bia (a 1ª, porque a ajuda braçal quitou a última) e Duda (inativa: a dívida continua)');
select results_eq(
  $$select nome from public.inadimplentes('2026-06-01') order by nome$$,
  $$values ('Ana'::text), ('Duda'::text)$$,
  'em 01/06 a parcela da Bia ainda não venceu');
select is((select count(*)::int from public.inadimplentes('2026-02-28')), 0,
  'no dia do vencimento ainda não está atrasada (Ana vence 28/02)');
select is((select ativo from public.inadimplentes('2026-07-15') where nome = 'Duda'), false,
  'a lista diz quem está inativo');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 5666);
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select atrasada_desde from public.inadimplentes('2026-07-15') where nome = 'Ana'), '2026-03-31'::date,
  'pagou a 2ª: o atraso passa a contar da 3ª');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 5668);
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.inadimplentes('2026-07-15') where nome = 'Ana'), 0,
  'quitou: sai da lista');
select is((select count(*)::int from public.inadimplentes('2026-07-15') where nome = 'Clara'), 0,
  'sem parcelas não é inadimplente');

-- Inativar não mexe na dívida -----------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$update public.pessoas set ativo = false where id = '00000000-0000-4000-8000-0000000000b2'$$,
  'gestor marca Bia como inativa');
select results_eq(
  $$select debito_centavos, restante_centavos, ativo from public.saldo_brincante
     where pessoa_id = '00000000-0000-4000-8000-0000000000b2'$$,
  $$values (17000::bigint, 8500::bigint, false)$$,
  'inativa: débito e restante continuam');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}';
select is((select count(*)::int from public.parcelas), 2, 'inativa: continua vendo as próprias parcelas');

-- Só a Diretoria -------------------------------------------------------------------------------
select is((select count(*)::int from public.painel_totais), 0, 'brincante não vê os totais');
select is((select count(*)::int from public.inadimplentes('2026-07-15')), 0, 'brincante não vê a lista');
reset role;
set local role anon;
select throws_ok($$select * from public.inadimplentes('2026-07-15')$$, '42501', null, 'anônimo não chama');

select * from finish();
rollback;
