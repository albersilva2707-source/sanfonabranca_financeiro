-- Testes de rifas: venda, divisão, troca de beneficiário e estorno da venda (T14).
-- Rodar com: npm run test:rls
begin;
select plan(50);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- os triggers impedem apagar; aqui é só limpeza do teste
delete from public.gastos;
delete from public.lancamentos;  -- a integração deixa lançamentos e vendas no banco local
delete from public.vendas_rifa;
delete from public.rifas;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local'),
  ('00000000-0000-4000-8000-0000000000b3', 'b3@teste.local'),
  ('00000000-0000-4000-8000-0000000000b4', 'b4@teste.local');
insert into public.pessoas (id, nome, email, papel, ativo) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor',    true),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',       'b1@teste.local', 'brincante', true),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',       'b2@teste.local', 'brincante', true),
  ('00000000-0000-4000-8000-0000000000b3', 'Clara',     'b3@teste.local', 'brincante', true),
  ('00000000-0000-4000-8000-0000000000b4', 'Duda',      'b4@teste.local', 'brincante', false);

-- abatimentos (rifa entra aqui) de cada pessoa, para conferir quem ganhou o crédito
prepare abatimentos as
  select p.nome, coalesce(s.abatimentos_centavos, 0)::bigint
    from public.pessoas p left join public.saldo_brincante s on s.pessoa_id = p.id
   where p.id in ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b2',
                  '00000000-0000-4000-8000-0000000000b3');

create temp table ids (nome text primary key, id uuid);
grant select, insert on ids to authenticated;

-- Rifa: cadastro só pelo gestor ------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok($$insert into public.rifas (nome, valor_bilhete_centavos) values ('Rifa X', 1000)$$,
  '42501', null, 'Diretoria (consulta) não cadastra rifa');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$with r as (insert into public.rifas (nome, valor_bilhete_centavos) values ('São João', 1000) returning id)
    insert into ids select 'rifa', id from r$$,
  'gestor cadastra a rifa São João, bilhete de R$ 10');
select throws_ok($$insert into public.rifas (nome, valor_bilhete_centavos) values (' são joão ', 500)$$,
  '23505', null, 'nome de rifa repetido (sem diferenciar maiúsculas)');
select throws_ok($$insert into public.rifas (nome, valor_bilhete_centavos) values ('Bingo', 0)$$,
  '23514', null, 'bilhete de R$ 0 é recusado');

-- Quem lança venda ---------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5, null)$$,
  '42501', null, 'Diretoria não lança venda');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5, null)$$,
  '42501', null, 'brincante não lança venda para si');

-- Venda sem troca: crédito para quem vendeu (critério 4) ------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$insert into ids select 'v1', public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5, null)$$,
  'Ana vendeu 5 bilhetes (R$ 50), sem troca');
select set_eq('abatimentos', $$values ('Ana', 5000::bigint), ('Bia', 0), ('Clara', 0)$$,
  'o crédito de R$ 50 vai para Ana, que vendeu (critério 4)');
select results_eq(
  $$select v.quantidade, v.valor_centavos, v.vendedor_id, v.criado_por from public.vendas_rifa v
     where v.id = (select id from ids where nome = 'v1')$$,
  $$values (5, 5000, '00000000-0000-4000-8000-0000000000b1'::uuid, '00000000-0000-4000-8000-0000000000a1'::uuid)$$,
  'a venda guarda quantidade, valor (bilhetes × R$ 10), quem vendeu e quem lançou');
select results_eq(
  $$select pessoa_id, tipo::text, valor_centavos from public.lancamentos
     where venda_rifa_id = (select id from ids where nome = 'v1')$$,
  $$values ('00000000-0000-4000-8000-0000000000b1'::uuid, 'rifa', 5000)$$,
  'um crédito de rifa no livro-caixa de Ana, ligado à venda');

-- Validações da venda --------------------------------------------------------------------------
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 0, null)$$,
  '22023', null, 'quantidade zero');
select throws_ok($$select public.lancar_venda_rifa('00000000-0000-4000-8000-0000000000ff',
    '00000000-0000-4000-8000-0000000000b1', 5, null)$$,
  'QFE02', null, 'rifa desconhecida');
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b4', 5, null)$$,
  'QFE15', null, 'vendedor inativo');
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5,
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":3000},
      {"pessoa":"00000000-0000-4000-8000-0000000000b3","valor":1900}]')$$,
  'QFE14', null, 'divisão somando R$ 49 numa venda de R$ 50 (critério 4c)');
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5,
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":3000},
      {"pessoa":"00000000-0000-4000-8000-0000000000b3","valor":2100}]')$$,
  'QFE14', null, 'divisão somando R$ 51 (critério 4c)');
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5,
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b4","valor":5000}]')$$,
  'QFE15', null, 'beneficiário inativo');
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5,
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":2500},
      {"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":2500}]')$$,
  '22023', null, 'a mesma pessoa duas vezes na divisão');
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5,
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":5000},
      {"pessoa":"00000000-0000-4000-8000-0000000000b3","valor":0}]')$$,
  '22023', null, 'parte de R$ 0 na divisão');
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5,
    '[{"pessoa":"00000000-0000-4000-8000-0000000000ff","valor":5000}]')$$,
  'QFE02', null, 'beneficiário desconhecido');

-- Venda dividida (critério 4c) -------------------------------------------------------------------
select lives_ok($$insert into ids select 'v2', public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5,
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":3000},
      {"pessoa":"00000000-0000-4000-8000-0000000000b3","valor":2000}]')$$,
  'venda de R$ 50 de Ana dividida: R$ 30 para Bia e R$ 20 para Clara');
select set_eq('abatimentos', $$values ('Ana', 5000::bigint), ('Bia', 3000), ('Clara', 2000)$$,
  'Bia ganha R$ 30, Clara R$ 20 e Ana não muda (critério 4c)');

-- Troca de beneficiário (critério 4b) -------------------------------------------------------------
select lives_ok($$insert into ids select 'v3', public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b1', 5,
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":5000}]')$$,
  'venda de R$ 50 de Ana direcionada a Bia');
select set_eq('abatimentos', $$values ('Ana', 5000::bigint), ('Bia', 8000), ('Clara', 2000)$$,
  'Bia ganha R$ 50 e o saldo de Ana não muda (critério 4b)');
select lives_ok($$select public.trocar_beneficiarios((select id from ids where nome = 'v3'),
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b3","valor":5000}]')$$,
  'troca o beneficiário de Bia para Clara');
select set_eq('abatimentos', $$values ('Ana', 5000::bigint), ('Bia', 3000), ('Clara', 7000)$$,
  'Bia perde os R$ 50, Clara ganha e Ana continua igual (critério 4b)');
select set_eq(
  $$select p.nome, l.tipo::text, l.valor_centavos, l.motivo from public.lancamentos l
      join public.pessoas p on p.id = l.pessoa_id
     where l.venda_rifa_id = (select id from ids where nome = 'v3')$$,
  $$values ('Bia', 'rifa', 5000, null), ('Bia', 'estorno', 5000, 'Troca de beneficiário'), ('Clara', 'rifa', 5000, null)$$,
  'os três lançamentos ficam no histórico (critério 4b)');
select results_eq(
  $$select count(*)::int from public.lancamentos
     where venda_rifa_id = (select id from ids where nome = 'v3') and criado_por = '00000000-0000-4000-8000-0000000000a1'$$,
  $$values (3)$$, 'o histórico registra qual gestor fez a troca');
select throws_ok($$select public.trocar_beneficiarios((select id from ids where nome = 'v3'),
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":4900}]')$$,
  'QFE14', null, 'troca com soma diferente do valor da venda');
select throws_ok($$select public.trocar_beneficiarios((select id from ids where nome = 'v3'), '[]')$$,
  '22023', null, 'troca sem nenhum beneficiário');

-- O crédito de rifa só muda pela venda ----------------------------------------------------------------
select throws_ok($$select public.estornar_lancamento(
    (select id from public.lancamentos where venda_rifa_id = (select id from ids where nome = 'v2')
        and pessoa_id = '00000000-0000-4000-8000-0000000000b2'), 'Errado')$$,
  'QFE16', null, 'crédito de rifa não se estorna sozinho (a divisão deixaria de fechar)');

-- Estorno da venda --------------------------------------------------------------------------------------
select throws_ok($$select public.estornar_venda_rifa((select id from ids where nome = 'v1'), ' ')$$,
  '22023', null, 'estorno de venda exige motivo');
select lives_ok($$select public.estornar_venda_rifa((select id from ids where nome = 'v1'), 'Quantidade errada')$$,
  'estorna a venda de Ana');
select set_eq('abatimentos', $$values ('Ana', 0::bigint), ('Bia', 3000), ('Clara', 7000)$$,
  'o crédito da venda estornada sai do saldo de Ana');
select results_eq(
  $$select estornada_em is not null, estornada_por, motivo_estorno from public.vendas_rifa
     where id = (select id from ids where nome = 'v1')$$,
  $$values (true, '00000000-0000-4000-8000-0000000000a1'::uuid, 'Quantidade errada')$$,
  'a venda fica marcada como estornada, com quem estornou e o motivo');
select throws_ok($$select public.estornar_venda_rifa((select id from ids where nome = 'v1'), 'De novo')$$,
  'QFE01', null, 'venda estornada não se estorna de novo');
select throws_ok($$select public.trocar_beneficiarios((select id from ids where nome = 'v1'),
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":5000}]')$$,
  'QFE01', null, 'venda estornada não troca beneficiário');

-- Valor do bilhete trava com venda lançada -------------------------------------------------------------
select throws_ok($$update public.rifas set valor_bilhete_centavos = 2000 where id = (select id from ids where nome = 'rifa')$$,
  'QFE13', null, 'com venda lançada, o valor do bilhete não muda');
select lives_ok($$update public.rifas set nome = 'Rifa de São João' where id = (select id from ids where nome = 'rifa')$$,
  'o nome pode mudar');
with r as (insert into public.rifas (nome, valor_bilhete_centavos) values ('Bingo', 500) returning id)
insert into ids select 'bingo', id from r;
select lives_ok($$update public.rifas set valor_bilhete_centavos = 700 where id = (select id from ids where nome = 'bingo')$$,
  'sem venda, o valor do bilhete muda');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok($$select public.trocar_beneficiarios((select id from ids where nome = 'v2'),
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":5000}]')$$,
  '42501', null, 'Diretoria não troca beneficiário');
select throws_ok($$select public.estornar_venda_rifa((select id from ids where nome = 'v2'), 'Errado')$$,
  '42501', null, 'Diretoria não estorna venda');

-- Quem lê as vendas (RLS) ---------------------------------------------------------------------------------
select set_eq($$select id from public.vendas_rifa$$,
  $$select id from ids where nome in ('v1', 'v2', 'v3')$$, 'Diretoria vê todas as vendas');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select set_eq($$select id from public.vendas_rifa$$,
  $$select id from ids where nome in ('v1', 'v2', 'v3')$$, 'Ana vê as vendas que fez');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}';
select set_eq($$select id from public.vendas_rifa$$,
  $$select id from ids where nome in ('v2', 'v3')$$, 'Bia vê só as vendas de que recebeu crédito');
select is_empty($$select 1 from public.lancamentos where pessoa_id <> '00000000-0000-4000-8000-0000000000b2'$$,
  'e continua sem ver o livro-caixa dos outros');

-- Resumos ----------------------------------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select results_eq(
  $$select nome, bilhetes, total_centavos from public.rifas_resumo where id = (select id from ids where nome = 'rifa')$$,
  $$values ('Rifa de São João', 10::bigint, 10000::bigint)$$,
  'o resumo da rifa não conta a venda estornada');
select results_eq(
  $$select beneficiarios from public.vendas_rifa_resumo where id = (select id from ids where nome = 'v3')$$,
  $$values ('[{"nome": "Clara", "pessoaId": "00000000-0000-4000-8000-0000000000b3", "valorCentavos": 5000}]'::jsonb)$$,
  'o resumo da venda mostra só os beneficiários atuais');

-- Nem com a chave service_role -------------------------------------------------------------------------------
reset role;
select throws_ok($$delete from public.vendas_rifa$$, 'QFE17', null, 'venda não é apagada');
select throws_ok($$update public.vendas_rifa set quantidade = 1$$, 'QFE17', null, 'venda lançada não muda');
select throws_ok($$insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por)
  values ('00000000-0000-4000-8000-0000000000b1', 'rifa', 100, '00000000-0000-4000-8000-0000000000a1')$$,
  '23514', null, 'crédito de rifa sem venda é recusado pelo banco');

select * from finish();
rollback;
