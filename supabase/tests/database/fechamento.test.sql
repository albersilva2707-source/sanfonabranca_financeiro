-- Testes do fechamento do rateio (T8). Rodar com: npm run test:rls
begin;
select plan(26);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- o trigger impede apagar gastos; aqui é só limpeza do teste
delete from public.gastos;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local'),
  ('00000000-0000-4000-8000-0000000000b3', 'b3@teste.local'),
  ('00000000-0000-4000-8000-0000000000b4', 'b4@teste.local'),
  ('00000000-0000-4000-8000-0000000000b5', 'b5@teste.local');
insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Dama', null),
  ('00000000-0000-4000-8000-0000000000f2', 'T Noiva', 25000);
insert into public.pessoas (id, nome, email, papel, ativo) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor',    true),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',       'b1@teste.local', 'brincante', true),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',       'b2@teste.local', 'brincante', false),
  ('00000000-0000-4000-8000-0000000000b3', 'Clara',     'b3@teste.local', 'brincante', true),
  ('00000000-0000-4000-8000-0000000000b4', 'Duda',      'b4@teste.local', 'brincante', true);
-- material de Dama R$ 10 (2 damas = R$ 5 cada) e R$ 9 de despesa geral (3 brincantes = R$ 3 cada)
insert into public.gastos (id, descricao, categoria, valor_centavos, tipo_figurino_id, criado_por) values
  ('00000000-0000-4000-8000-00000000e001', 'Cetim', 'material', 1000, '00000000-0000-4000-8000-0000000000f1',
   '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-00000000e002', 'Lanche', 'alimentacao', 900, null,
   '00000000-0000-4000-8000-0000000000a1');

select is((select count(*)::int from public.rateio where fechado_em is null), 1, 'o rateio começa aberto, numa linha só');

-- Pela API ninguém mexe direto no rateio nem no valor congelado -----------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok($$update public.rateio set fechado_em = now()$$, '42501', null,
  'nem o gestor fecha por UPDATE direto');
select throws_ok($$update public.pessoas set valor_figurino_centavos = 1$$, '42501', null,
  'o valor do figurino não é gravado pela API');
select throws_ok($$select public.fechar_rateio()$$, 'QFE05', null,
  'não fecha sem ninguém com figurino');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok($$select public.fechar_rateio()$$, '42501', null, 'Diretoria (consulta) não fecha');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.fechar_rateio()$$, '42501', null, 'brincante não fecha');

-- Figurinos atribuídos (Bia está inativa, mas tem figurino: entra no rateio) ----
reset role;
update public.pessoas set tipo_figurino_id = '00000000-0000-4000-8000-0000000000f1'
 where id in ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b2');
update public.pessoas set tipo_figurino_id = '00000000-0000-4000-8000-0000000000f2'
 where id = '00000000-0000-4000-8000-0000000000b3';

-- Gestor fecha ------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.fechar_rateio()$$, 'gestor fecha o rateio');

prepare valores as
  select nome, valor_figurino_centavos from public.pessoas
   where id in ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b2',
                '00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000b4')
   order by nome;
prepare esperados as
  values ('Ana'::text, 800), ('Bia', 800), ('Clara', 25000), ('Duda', null::int);
select results_eq('valores', 'esperados',
  'congela o cobrado de cada um: Dama R$ 5 + R$ 3; Noiva fixada em R$ 250; sem figurino fica vazio');
select results_eq(
  $$select fechado_em is not null, fechado_por from public.rateio$$,
  $$values (true, '00000000-0000-4000-8000-0000000000a1'::uuid)$$,
  'registra quando e quem fechou');
select throws_ok($$select public.fechar_rateio()$$, 'QFE04', null, 'não fecha duas vezes');

-- Depois do fechamento (critério 2b) -------------------------------------------
select lives_ok($$insert into public.gastos (descricao, categoria, valor_centavos)
  values ('Lanche da festa', 'alimentacao', 10000)$$,
  'gestor ainda lança gastos depois de fechar');
select is((select extra from public.gastos where descricao = 'Lanche da festa'), true,
  'gasto lançado depois do fechamento vira GASTO EXTRA');
select results_eq('valores', 'esperados', 'o gasto extra não muda nenhum débito');
select is((select despesas_gerais_centavos from public.rateio_base), 900::bigint,
  'o gasto extra fica fora das despesas gerais');
select lives_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e001', 'Comprado em dobro')$$,
  'gestor ainda estorna depois de fechar');
select results_eq('valores', 'esperados', 'estorno depois do fechamento não muda os débitos congelados');
select throws_ok($$update public.pessoas set tipo_figurino_id = null
  where id = '00000000-0000-4000-8000-0000000000b1'$$, 'QFE04', null,
  'depois de fechar, o figurino de ninguém muda');
select lives_ok($$update public.pessoas set ativo = false where id = '00000000-0000-4000-8000-0000000000b1'$$,
  'inativar alguém continua possível (a dívida fica)');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is((select valor_figurino_centavos from public.pessoas where id = '00000000-0000-4000-8000-0000000000b1'),
  800, 'brincante vê o próprio valor congelado');
select is((select fechado_em is not null from public.rateio), true, 'brincante vê que o rateio está fechado');

-- Nem com a chave service_role (postgres ignora RLS e grants) --------------------
reset role;
select throws_ok($$update public.rateio set fechado_em = null$$, 'QFE04', null,
  'o banco recusa reabrir o rateio (critério 2d)');
select throws_ok($$delete from public.rateio$$, 'QFE04', null, 'o rateio não é apagado');
select throws_ok($$insert into public.rateio default values$$, '23505', null, 'só existe um rateio');
select throws_ok($$update public.pessoas set valor_figurino_centavos = 1
  where id = '00000000-0000-4000-8000-0000000000b1'$$, 'QFE04', null, 'o valor congelado não muda');
select throws_ok($$update public.pessoas set tipo_figurino_id = null
  where id = '00000000-0000-4000-8000-0000000000b3'$$, 'QFE04', null, 'nem a troca de figurino');
select throws_ok($$insert into public.pessoas (id, nome, email, papel, tipo_figurino_id)
  values ('00000000-0000-4000-8000-0000000000b5', 'Eva', 'b5@teste.local', 'brincante',
          '00000000-0000-4000-8000-0000000000f1')$$, 'QFE04', null,
  'quem entra depois de fechar não ganha figurino do rateio');

select * from finish();
rollback;
