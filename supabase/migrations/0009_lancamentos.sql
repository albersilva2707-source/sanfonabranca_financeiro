-- T12: livro-caixa do brincante. Só recebe inclusão (pelas RPCs); correção é um
-- lançamento de estorno que aponta para o original. O saldo é sempre derivado
-- (view saldo_brincante), com as mesmas regras de src/domain/saldo.ts.

create type public.tipo_lancamento as enum ('pagamento', 'rifa', 'ajuda_bracal', 'isencao', 'estorno');

create table public.lancamentos (
  id             uuid primary key default gen_random_uuid(),
  pessoa_id      uuid not null references public.pessoas (id) on delete restrict,
  tipo           public.tipo_lancamento not null,
  valor_centavos integer not null check (valor_centavos >= 0),
  -- isenção total: zera o restante enquanto valer; o valor não importa
  isencao_total  boolean not null default false,
  -- estorno: aponta para o original (cada lançamento é estornado no máximo uma vez)
  estorno_de     uuid unique references public.lancamentos (id) on delete restrict,
  motivo         text check (motivo is null or length(motivo) between 3 and 200),
  criado_por     uuid not null references public.pessoas (id) on delete restrict,
  criado_em      timestamptz not null default now(),
  constraint lancamentos_estorno check ((tipo = 'estorno') = (estorno_de is not null)),
  constraint lancamentos_estorno_motivo check (tipo <> 'estorno' or motivo is not null),
  constraint lancamentos_isencao_total check (not isencao_total or tipo = 'isencao'),
  constraint lancamentos_valor check (tipo in ('estorno', 'isencao') or valor_centavos > 0)
);

create index lancamentos_pessoa_idx on public.lancamentos (pessoa_id, criado_em desc);

comment on table public.lancamentos is
  'Livro-caixa só de inclusão: nada é alterado nem apagado; correção é um estorno.';

alter table public.lancamentos enable row level security;

revoke all on public.lancamentos from anon, authenticated;
grant select on public.lancamentos to authenticated;  -- gravação só pelas RPCs

-- Diretoria lê todos; cada pessoa lê os próprios (inativo também)
create policy lancamentos_select on public.lancamentos
  for select to authenticated
  using ((select public.is_diretoria()) or pessoa_id = (select auth.uid()));

-- Livro-caixa imutável no próprio banco (vale também para a chave service_role)
create function public.proteger_lancamento()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception 'Lançamento não é alterado nem apagado; use o estorno' using errcode = 'QFE10';
end;
$$;

create trigger lancamentos_proteger
  before update or delete on public.lancamentos
  for each row execute function public.proteger_lancamento();

revoke execute on function public.proteger_lancamento() from public, anon, authenticated;

-- Pagamento: só gestor, a qualquer hora (antes do fechamento o débito é provisório).
create function public.lancar_pagamento(p_pessoa uuid, p_valor integer)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem lançar pagamentos' using errcode = '42501';
  end if;
  if p_valor is null or p_valor <= 0 then
    raise exception 'O valor tem que ser maior que zero' using errcode = '22023';
  end if;
  if not exists (select 1 from public.pessoas where id = p_pessoa) then
    raise exception 'Pessoa não encontrada' using errcode = 'QFE02';
  end if;
  insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por)
  values (p_pessoa, 'pagamento', p_valor, (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;

-- Estorno de qualquer lançamento (pagamento agora; rifa, ajuda braçal e isenção depois).
create function public.estornar_lancamento(p_lancamento uuid, p_motivo text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_original public.lancamentos;
  v_id uuid;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem estornar' using errcode = '42501';
  end if;
  if length(v_motivo) not between 3 and 200 then
    raise exception 'Informe o motivo do estorno (3 a 200 caracteres)' using errcode = '22023';
  end if;
  select * into v_original from public.lancamentos where id = p_lancamento;
  if not found then
    raise exception 'Lançamento não encontrado' using errcode = 'QFE02';
  end if;
  if v_original.tipo = 'estorno' then
    raise exception 'Um estorno não pode ser estornado' using errcode = 'QFE11';
  end if;

  begin
    insert into public.lancamentos (pessoa_id, tipo, valor_centavos, estorno_de, motivo, criado_por)
    values (v_original.pessoa_id, 'estorno', v_original.valor_centavos, v_original.id, v_motivo, (select auth.uid()))
    returning id into v_id;
  exception when unique_violation then
    -- estorno_de é único: dois estornos ao mesmo tempo, o segundo cai aqui
    raise exception 'Este lançamento já foi estornado' using errcode = 'QFE01';
  end;
  return v_id;
end;
$$;

revoke execute on function public.lancar_pagamento(uuid, integer), public.estornar_lancamento(uuid, text)
  from public, anon;
grant execute on function public.lancar_pagamento(uuid, integer), public.estornar_lancamento(uuid, text)
  to authenticated;

-- Saldo de cada pessoa com figurino ou com lançamento (mesmas regras de src/domain/saldo.ts):
--   débito = valor congelado no fechamento; com o rateio aberto, o cobrado atual do tipo
--   pago = pagamentos; abatimentos = rifa + ajuda braçal + isenções (a total vale o que falta)
-- security_invoker: a RLS de pessoas e lancamentos vale para quem consulta (o brincante
-- vê só a própria linha). O valor provisório vem de custo_por_tipo, que só a Diretoria lê:
-- para o brincante, com o rateio aberto, o débito aparece como 0 (a T15 trata).
create view public.saldo_brincante with (security_invoker = true) as
with validos as (
  select l.* from public.lancamentos l
   where l.tipo <> 'estorno'
     and not exists (select 1 from public.lancamentos e where e.estorno_de = l.id)
),
por_pessoa as (
  select
    pessoa_id,
    coalesce(sum(valor_centavos) filter (where tipo = 'pagamento'), 0)::bigint as pago,
    coalesce(sum(valor_centavos) filter (where tipo <> 'pagamento' and not isencao_total), 0)::bigint as outros,
    bool_or(isencao_total) as isento
  from validos
  group by pessoa_id
),
base as (
  select
    p.id as pessoa_id,
    p.nome,
    p.ativo,
    p.tipo_figurino_id,
    coalesce(p.valor_figurino_centavos, c.cobrado_centavos, 0)::bigint as debito,
    coalesce(l.pago, 0) as pago,
    coalesce(l.outros, 0) as outros,
    coalesce(l.isento, false) as isento
  from public.pessoas p
  left join por_pessoa l on l.pessoa_id = p.id
  left join public.custo_por_tipo c on c.tipo_id = p.tipo_figurino_id
  where p.tipo_figurino_id is not null or p.valor_figurino_centavos is not null or l.pessoa_id is not null
),
creditos as (
  select *,
    case when isento then greatest(0, debito - pago - outros) else 0 end + outros as abatimentos
  from base
)
select
  pessoa_id,
  nome,
  ativo,
  tipo_figurino_id,
  debito as debito_centavos,
  pago as pago_centavos,
  abatimentos as abatimentos_centavos,
  pago + abatimentos as creditos_centavos,
  greatest(0, debito - pago - abatimentos) as restante_centavos,
  greatest(0, pago + abatimentos - debito) as credito_a_favor_centavos,
  isento
from creditos;

revoke all on public.saldo_brincante from anon, authenticated;
grant select on public.saldo_brincante to authenticated;
