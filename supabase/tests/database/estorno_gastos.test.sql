-- Testes do estorno de gastos (T7b). Rodar com: npm run test:rls
begin;
select plan(22);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- o trigger impede apagar gastos; aqui é só limpeza do teste
delete from public.gastos;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b@teste.local');
insert into public.tipos_figurino (id, nome) values ('00000000-0000-4000-8000-0000000000f1', 'T Dama');
insert into public.pessoas (id, nome, email, papel, tipo_figurino_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local', 'gestor',    null),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local', 'diretoria', null),
  ('00000000-0000-4000-8000-0000000000b1', 'Brinc',     'b@teste.local', 'brincante', '00000000-0000-4000-8000-0000000000f1');
insert into public.gastos (id, descricao, categoria, valor_centavos, tipo_figurino_id, criado_por) values
  ('00000000-0000-4000-8000-00000000e001', 'Cetim errado', 'material', 10000, '00000000-0000-4000-8000-0000000000f1',
   '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-00000000e002', 'Lanche',       'outras',    4000, null,
   '00000000-0000-4000-8000-0000000000a1');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select materiais_centavos from public.custo_por_tipo where tipo_id = '00000000-0000-4000-8000-0000000000f1'),
  10000::bigint, 'antes do estorno, o material conta no custo do tipo');

-- Quem não é gestor não estorna ----------------------------------------------
select throws_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e001', 'Valor errado')$$,
  '42501', null, 'Diretoria (consulta) não estorna');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e001', 'Valor errado')$$,
  '42501', null, 'brincante não estorna');

-- Gestor estorna --------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e001', '  ok ')$$,
  '22023', null, 'motivo curto demais é recusado');
select throws_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e001', null)$$,
  '22023', null, 'motivo é obrigatório');
select lives_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e001', '  Valor digitado errado ')$$,
  'gestor estorna com motivo');
select throws_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e001', 'De novo')$$,
  'QFE01', 'Este gasto já foi estornado', 'não estorna duas vezes');
select throws_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000eeee', 'Não existe')$$,
  'QFE02', 'Gasto não encontrado', 'gasto inexistente');
select throws_ok($$update public.gastos set estornado_em = null$$, '42501', null,
  'estorno não é desfeito pela API');

reset role;
select results_eq(
  $$select motivo_estorno, estornado_por, estornado_em is not null, valor_centavos
    from public.gastos where id = '00000000-0000-4000-8000-00000000e001'$$,
  $$values ('Valor digitado errado'::text, '00000000-0000-4000-8000-0000000000a1'::uuid, true, 10000)$$,
  'registra motivo, quem e quando; o valor continua o mesmo');
select is((select count(*)::int from public.gastos), 2, 'o gasto estornado não é apagado');

-- Views ignoram estornados ---------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select materiais_centavos from public.custo_por_tipo where tipo_id = '00000000-0000-4000-8000-0000000000f1'),
  0::bigint, 'material estornado sai do custo do tipo');
select is((select despesas_gerais_centavos from public.resumo_rateio), 4000::bigint, 'despesa geral não estornada continua');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e002', 'Lanche lançado em dobro')$$,
  'gestor estorna uma despesa geral');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select despesas_gerais_centavos from public.resumo_rateio), 0::bigint, 'despesa geral estornada sai do rateio');

-- Nem com service_role o gasto muda ou some --------------------------------
reset role;
select throws_ok($$update public.gastos set valor_centavos = 1 where id = '00000000-0000-4000-8000-00000000e001'$$,
  'QFE03', null, 'valor de gasto estornado não muda');
select throws_ok($$update public.gastos set estornado_em = null, estornado_por = null, motivo_estorno = null
  where id = '00000000-0000-4000-8000-00000000e001'$$,
  'QFE03', null, 'estorno não é desfeito nem com service_role');
insert into public.gastos (id, descricao, categoria, valor_centavos, criado_por) values
  ('00000000-0000-4000-8000-00000000e003', 'Fita', 'outras', 500, '00000000-0000-4000-8000-0000000000a1');
select throws_ok($$update public.gastos set valor_centavos = 1 where id = '00000000-0000-4000-8000-00000000e003'$$,
  'QFE03', null, 'valor de gasto válido não muda (corrige-se estornando)');
select throws_ok($$delete from public.gastos where id = '00000000-0000-4000-8000-00000000e003'$$,
  'QFE03', null, 'gasto não é apagado nem com service_role');
select throws_ok($$insert into public.gastos (descricao, categoria, valor_centavos, motivo_estorno, criado_por)
  values ('x', 'outras', 1, 'motivo solto', '00000000-0000-4000-8000-0000000000a1')$$,
  '23514', null, 'motivo sem data e autor do estorno é recusado');

-- Sem login -------------------------------------------------------------------
set local role anon;
select throws_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e003', 'Anônimo')$$,
  '42501', null, 'anônimo não chama o estorno');
reset role;
select is((select estornado_em from public.gastos where id = '00000000-0000-4000-8000-00000000e003'), null,
  'gasto válido continua válido');

select * from finish();
rollback;
