-- T7: gastos e o custo de cada tipo de figurino.
-- Gestor lança; Diretoria lê; brincante não vê gastos.
-- Gasto lançado não é alterado nem apagado (correção por estorno fica para depois).
-- As views reproduzem src/domain/rateio.ts; a paridade é testada em
-- supabase/tests/database/gastos.test.sql e tests/integracao/paridade-rateio.test.ts.

create type public.categoria_gasto as enum ('material', 'transporte', 'combustivel', 'alimentacao', 'outras');

create table public.gastos (
  id                      uuid primary key default gen_random_uuid(),
  descricao               text not null check (length(trim(descricao)) between 1 and 200),
  categoria               public.categoria_gasto not null,
  valor_centavos          integer not null check (valor_centavos > 0),
  data                    date not null default current_date,
  tipo_figurino_id        uuid references public.tipos_figurino (id) on delete restrict,
  quantidade              numeric(12, 3) check (quantidade > 0),
  valor_unitario_centavos integer check (valor_unitario_centavos >= 0),
  extra                   boolean not null default false,
  criado_por              uuid not null default auth.uid() references public.pessoas (id) on delete restrict,
  criado_em               timestamptz not null default now(),
  -- quantidade e valor unitário vêm juntos, e o total tem que bater com eles
  constraint gastos_quantidade_completa check ((quantidade is null) = (valor_unitario_centavos is null)),
  constraint gastos_total_confere check (quantidade is null or valor_centavos = round(quantidade * valor_unitario_centavos))
);

comment on table public.gastos is 'Gastos da quadrilha. Material ligado a um tipo é do figurino; o resto é despesa geral.';
comment on column public.gastos.extra is 'Lançado depois do fechamento do rateio: não entra no rateio (marcado pela T8).';

create index gastos_data on public.gastos (data desc, criado_em desc);
create index gastos_tipo_figurino_id on public.gastos (tipo_figurino_id);

revoke all on public.gastos from anon, authenticated;
grant select on public.gastos to authenticated;
grant insert (descricao, categoria, valor_centavos, data, tipo_figurino_id, quantidade, valor_unitario_centavos)
  on public.gastos to authenticated;

alter table public.gastos enable row level security;

create policy gastos_select on public.gastos
  for select to authenticated
  using ((select public.is_diretoria()));

create policy gastos_insert on public.gastos
  for insert to authenticated
  with check ((select public.is_gestor()) and criado_por = (select auth.uid()));

-- Custo por tipo -------------------------------------------------------------
-- Custo = ⌈materiais do tipo ÷ brincantes do tipo⌉ + ⌈despesas gerais ÷ total de brincantes⌉.
-- Entra no rateio quem tem figurino atribuído (ativo ou não). Gastos extras ficam de fora.
-- security_invoker: valem as permissões de quem consulta; só Diretoria e gestor veem algo.

create view public.rateio_base with (security_invoker = true) as
select
  coalesce((
    select sum(g.valor_centavos) from public.gastos g
    where not g.extra and not (g.categoria = 'material' and g.tipo_figurino_id is not null)
  ), 0)::bigint as despesas_gerais_centavos,
  (select count(*) from public.pessoas p where p.tipo_figurino_id is not null)::bigint as total_brincantes
where (select public.is_diretoria());

create view public.custo_por_tipo with (security_invoker = true) as
with por_tipo as (
  select
    t.id as tipo_id,
    t.nome,
    t.valor_fixado_centavos::bigint as valor_fixado_centavos,
    (select count(*) from public.pessoas p where p.tipo_figurino_id = t.id)::bigint as quantidade,
    coalesce((
      select sum(g.valor_centavos) from public.gastos g
      where not g.extra and g.categoria = 'material' and g.tipo_figurino_id = t.id
    ), 0)::bigint as materiais_centavos,
    case when b.total_brincantes > 0
      then (b.despesas_gerais_centavos + b.total_brincantes - 1) / b.total_brincantes
      else 0 end as parte_geral_total
  from public.tipos_figurino t
  cross join public.rateio_base b
),
partes as (
  select
    tipo_id, nome, valor_fixado_centavos, quantidade, materiais_centavos,
    case when quantidade > 0 then (materiais_centavos + quantidade - 1) / quantidade else 0 end as parte_material_centavos,
    case when quantidade > 0 then parte_geral_total else 0 end as parte_geral_centavos
  from por_tipo
),
calculado as (
  select *, parte_material_centavos + parte_geral_centavos as calculado_centavos from partes
)
select
  tipo_id, nome, quantidade, materiais_centavos, parte_material_centavos, parte_geral_centavos,
  calculado_centavos, valor_fixado_centavos,
  coalesce(valor_fixado_centavos, calculado_centavos) as cobrado_centavos,
  coalesce(valor_fixado_centavos, calculado_centavos) - calculado_centavos as diferenca_centavos
from calculado;

create view public.resumo_rateio with (security_invoker = true) as
select
  b.total_brincantes,
  b.despesas_gerais_centavos,
  case when b.total_brincantes > 0
    then (b.despesas_gerais_centavos + b.total_brincantes - 1) / b.total_brincantes
    else 0 end as parte_geral_centavos,
  t.total_rateado + case when b.total_brincantes > 0 then b.despesas_gerais_centavos else 0 end as total_rateado_centavos,
  t.total_calculado as total_calculado_centavos,
  t.total_calculado - t.total_rateado
    - case when b.total_brincantes > 0 then b.despesas_gerais_centavos else 0 end as sobra_arredondamento_centavos,
  t.total_cobrado as total_cobrado_centavos,
  t.nao_rateado + case when b.total_brincantes > 0 then 0 else b.despesas_gerais_centavos end as nao_rateado_centavos
from public.rateio_base b
cross join lateral (
  select
    coalesce(sum(c.materiais_centavos) filter (where c.quantidade > 0), 0)::bigint as total_rateado,
    coalesce(sum(c.materiais_centavos) filter (where c.quantidade = 0), 0)::bigint as nao_rateado,
    coalesce(sum(c.calculado_centavos * c.quantidade), 0)::bigint as total_calculado,
    coalesce(sum(c.cobrado_centavos * c.quantidade), 0)::bigint as total_cobrado
  from public.custo_por_tipo c
) t;

revoke all on public.rateio_base, public.custo_por_tipo, public.resumo_rateio from anon, authenticated;
grant select on public.rateio_base, public.custo_por_tipo, public.resumo_rateio to authenticated;
