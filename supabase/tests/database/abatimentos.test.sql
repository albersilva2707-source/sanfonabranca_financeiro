-- Testes de ajuda braçal e isenção (T13). Rodar com: npm run test:rls
begin;
select plan(33);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- os triggers impedem apagar gastos e lançamentos; aqui é só limpeza do teste
delete from public.gastos;
delete from public.lancamentos;  -- a integração (paridade) deixa lançamentos no banco local
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local'),
  ('00000000-0000-4000-8000-0000000000b3', 'b3@teste.local');
insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Dama', 17000);
insert into public.pessoas (id, nome, email, papel, ativo, tipo_figurino_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor',    true, null),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true, null),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',       'b1@teste.local', 'brincante', true, '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',       'b2@teste.local', 'brincante', true, '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b3', 'Clara',     'b3@teste.local', 'brincante', true, null);

prepare saldo_ana as
  select abatimentos_centavos, restante_centavos, isento
    from public.saldo_brincante where pessoa_id = '00000000-0000-4000-8000-0000000000b1';

-- Só o gestor lança ------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b1', 'Costura', 3000)$$,
  '42501', null, 'Diretoria (consulta) não lança ajuda braçal');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'total', null, null, 'Família')$$,
  '42501', null, 'nem isenção');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b1', 'Costura', 3000)$$,
  '42501', null, 'brincante não lança ajuda braçal');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'total', null, null, 'Família')$$,
  '42501', null, 'nem isenção para si');

-- Ajuda braçal ----------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b1', 'ab', 3000)$$,
  '22023', null, 'ajuda braçal exige descrição (3 a 200 caracteres)');
select throws_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b1', 'Costura', 0)$$,
  '22023', null, 'ajuda braçal com valor zero');
select throws_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000ff', 'Costura', 3000)$$,
  'QFE02', null, 'ajuda braçal para pessoa desconhecida');
select lives_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b1', '  Costura das saias  ', 3000)$$,
  'gestor lança ajuda braçal de R$ 30 (rateio aberto)');
select results_eq('saldo_ana', $$values (3000::bigint, 14000::bigint, false)$$,
  'ajuda braçal de R$ 30 reduz o restante em R$ 30 como abatimento');
select results_eq(
  $$select tipo::text, descricao, valor_centavos, criado_por from public.lancamentos where tipo = 'ajuda_bracal'$$,
  $$values ('ajuda_bracal', 'Costura das saias', 3000, '00000000-0000-4000-8000-0000000000a1'::uuid)$$,
  'guarda a descrição sem espaços nas pontas e quem lançou');

-- Isenção: motivo e modo -------------------------------------------------------------------
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'total', null, null, '  ')$$,
  '22023', null, 'isenção sem motivo não salva (critério 5)');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'metade', null, null, 'Família')$$,
  '22023', null, 'modo desconhecido');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'valor', 0, null, 'Família')$$,
  '22023', null, 'isenção em R$ exige valor maior que zero');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'percentual', null, 5000, 'Família')$$,
  'QFE06', null, 'isenção em % só depois do fechamento (o valor do figurino ainda não existe)');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000ff', 'total', null, null, 'Família')$$,
  'QFE02', null, 'isenção para pessoa desconhecida');

-- Isenção parcial em R$ e total --------------------------------------------------------------
select lives_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'valor', 2000, null, 'Desconto')$$,
  'isenção parcial de R$ 20');
select results_eq('saldo_ana', $$values (5000::bigint, 12000::bigint, false)$$, 'isenção parcial abate o restante');
create temp table ids (nome text, id uuid);
insert into ids select 'total', public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'total', null, null, '  Família  ');
select results_eq('saldo_ana', $$values (17000::bigint, 0::bigint, true)$$, 'isenção total zera o restante (critério 5)');
select results_eq(
  $$select isencao_total, valor_centavos, motivo from public.lancamentos where id = (select id from ids)$$,
  $$values (true, 0, 'Família')$$, 'a isenção total é uma marca, com o motivo');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'total', null, null, 'De novo')$$,
  'QFE12', null, 'não lança outra isenção total enquanto a primeira vale');
select lives_ok($$select public.estornar_lancamento((select id from ids), 'Lançada errado')$$, 'estorna a isenção total');
select results_eq('saldo_ana', $$values (5000::bigint, 12000::bigint, false)$$, 'sem a isenção total, o restante volta');
select lives_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'total', null, null, 'Agora sim')$$,
  'depois de estornada, pode lançar outra isenção total');

-- Isenção em % depois do fechamento: sobre o valor do figurino, para baixo ------------------
select lives_ok($$select public.fechar_rateio()$$, 'fecha o rateio');
select lives_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b2', 'percentual', null, 3333, 'Bolsa')$$,
  'isenção de 33,33% para Bia');
select results_eq(
  $$select valor_centavos, percentual_centesimos from public.lancamentos
     where pessoa_id = '00000000-0000-4000-8000-0000000000b2' and tipo = 'isencao'$$,
  $$values (5666, 3333)$$,
  '33,33% de R$ 170 = R$ 56,661 → R$ 56,66 (convertido em R$ no lançamento; o % fica guardado)');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b2', 'percentual', null, 0, 'Bolsa')$$,
  '22023', null, '0% é recusado');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b2', 'percentual', null, 10001, 'Bolsa')$$,
  '22023', null, 'mais de 100% é recusado');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b3', 'percentual', null, 5000, 'Bolsa')$$,
  'QFE08', null, 'isenção em % para quem não tem figurino');
select lives_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b2', 'Montagem', 1000)$$,
  'ajuda braçal também depois do fechamento');

-- Nem com a chave service_role ---------------------------------------------------------------
reset role;
select throws_ok($$insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por)
  values ('00000000-0000-4000-8000-0000000000b1', 'ajuda_bracal', 100, '00000000-0000-4000-8000-0000000000a1')$$,
  '23514', null, 'ajuda braçal sem descrição é recusada pelo banco');
select throws_ok($$insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por)
  values ('00000000-0000-4000-8000-0000000000b1', 'isencao', 100, '00000000-0000-4000-8000-0000000000a1')$$,
  '23514', null, 'isenção sem motivo é recusada pelo banco');
select throws_ok($$insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por, motivo, percentual_centesimos)
  values ('00000000-0000-4000-8000-0000000000b1', 'pagamento', 100, '00000000-0000-4000-8000-0000000000a1', null, 5000)$$,
  '23514', null, 'só isenção tem percentual');

select * from finish();
rollback;
