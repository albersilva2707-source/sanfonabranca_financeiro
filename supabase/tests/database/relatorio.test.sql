-- Testes da view do relatório de gastos (T9). Rodar com: npm run test:rls
begin;
select plan(8);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- o trigger impede apagar/marcar gastos; aqui é só montar o cenário
delete from public.gastos;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local');
insert into public.pessoas (id, nome, email, papel, ativo) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor',    true),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',       'b1@teste.local', 'brincante', true);
insert into public.gastos (descricao, categoria, valor_centavos, extra, estornado_em, estornado_por, motivo_estorno, criado_por) values
  ('Cetim',     'material',    1000, false, null,  null, null,     '00000000-0000-4000-8000-0000000000a1'),
  ('Linha',     'material',     500, false, null,  null, null,     '00000000-0000-4000-8000-0000000000a1'),
  ('Lanche',    'alimentacao',  900, false, null,  null, null,     '00000000-0000-4000-8000-0000000000a1'),
  ('Errado',    'alimentacao', 7700, false, now(), '00000000-0000-4000-8000-0000000000a1', 'errado', '00000000-0000-4000-8000-0000000000a1'),
  ('Ônibus',    'transporte',  3000, true,  null,  null, null,     '00000000-0000-4000-8000-0000000000a1'),
  ('Refri',     'alimentacao', 10000, true, null,  null, null,     '00000000-0000-4000-8000-0000000000a1'),
  ('Extra err', 'alimentacao', 4400, true,  now(), '00000000-0000-4000-8000-0000000000a1', 'errado', '00000000-0000-4000-8000-0000000000a1');
set local session_replication_role = default;

-- Diretoria vê as somas por categoria, sem estornados, separando os extras ------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';

select set_eq(
  $$select categoria::text, extra, quantidade::int, total_centavos::bigint
      from public.gastos_por_categoria$$,
  $$values ('material', false, 2, 1500::bigint), ('alimentacao', false, 1, 900::bigint),
           ('transporte', true, 1, 3000::bigint), ('alimentacao', true, 1, 10000::bigint)$$,
  'Diretoria vê o total por categoria, separando extras e ignorando estornados'
);
select is((select sum(total_centavos)::bigint from public.gastos_por_categoria), 15400::bigint,
  'total geral = rateio (R$ 24) + extras (R$ 130)');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.gastos_por_categoria), 4, 'gestor também vê');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.gastos_por_categoria), 0, 'brincante não vê nada');

reset role;
update public.pessoas set ativo = false where id = '00000000-0000-4000-8000-0000000000d1';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.gastos_por_categoria), 0, 'Diretoria inativa não vê nada');

set local role anon;
select throws_ok($$select * from public.gastos_por_categoria$$, '42501', null, 'anônimo não lê a view');

-- A view é só leitura (agrupada: o Postgres não deixa gravar nela) ----------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok($$delete from public.gastos_por_categoria$$, '55000', null, 'nem o gestor apaga pela view');
select throws_ok($$update public.gastos_por_categoria set total_centavos = 0$$, '55000', null,
  'nem o gestor altera pela view');

select * from finish();
rollback;
