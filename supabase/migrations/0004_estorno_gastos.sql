-- T7b: estorno de gastos. Gasto lançado errado é estornado com motivo: sai do
-- custo dos figurinos e continua na lista. Nunca é apagado nem editado; para
-- corrigir, estorna-se e lança-se de novo.

alter table public.gastos
  add column estornado_em   timestamptz,
  add column estornado_por  uuid references public.pessoas (id) on delete restrict,
  add column motivo_estorno text check (length(motivo_estorno) between 3 and 200),
  add constraint gastos_estorno_completo check (
    (estornado_em is null) = (estornado_por is null) and (estornado_em is null) = (motivo_estorno is null)
  );

comment on column public.gastos.estornado_em is 'Preenchido por estornar_gasto(): o gasto sai do rateio, mas fica no histórico.';

-- Proteção no próprio banco (vale também para a chave service_role):
-- gasto não é apagado; só as colunas do estorno mudam, uma vez.
create function public.proteger_gasto()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Gasto não é apagado; use o estorno' using errcode = 'QFE03';
  end if;
  if old.estornado_em is not null then
    raise exception 'Gasto estornado não muda' using errcode = 'QFE03';
  end if;
  if (new.descricao, new.categoria, new.valor_centavos, new.data, new.tipo_figurino_id, new.quantidade,
      new.valor_unitario_centavos, new.extra, new.criado_por, new.criado_em)
     is distinct from
     (old.descricao, old.categoria, old.valor_centavos, old.data, old.tipo_figurino_id, old.quantidade,
      old.valor_unitario_centavos, old.extra, old.criado_por, old.criado_em) then
    raise exception 'Gasto lançado não muda; estorne e lance de novo' using errcode = 'QFE03';
  end if;
  return new;
end;
$$;

create trigger gastos_proteger
  before update or delete on public.gastos
  for each row execute function public.proteger_gasto();

-- Estorno: única forma de mexer num gasto. security definer porque a API não tem
-- UPDATE em gastos; a função confere o papel e grava quem estornou.
create function public.estornar_gasto(p_gasto uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text := trim(coalesce(p_motivo, ''));
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem estornar gastos' using errcode = '42501';
  end if;
  if length(v_motivo) not between 3 and 200 then
    raise exception 'Informe o motivo do estorno (3 a 200 caracteres)' using errcode = '22023';
  end if;

  -- o where com estornado_em is null resolve dois estornos ao mesmo tempo: o segundo não acha a linha
  update public.gastos
     set estornado_em = now(), estornado_por = (select auth.uid()), motivo_estorno = v_motivo
   where id = p_gasto and estornado_em is null;
  if found then
    return;
  end if;
  if exists (select 1 from public.gastos where id = p_gasto) then
    raise exception 'Este gasto já foi estornado' using errcode = 'QFE01';
  end if;
  raise exception 'Gasto não encontrado' using errcode = 'QFE02';
end;
$$;

revoke execute on function public.estornar_gasto(uuid, text) from public, anon;
grant execute on function public.estornar_gasto(uuid, text) to authenticated;

-- Views do rateio: gastos estornados ficam de fora (mesmas colunas da 0003) ----

create or replace view public.rateio_base with (security_invoker = true) as
select
  coalesce((
    select sum(g.valor_centavos) from public.gastos g
    where not g.extra and g.estornado_em is null
      and not (g.categoria = 'material' and g.tipo_figurino_id is not null)
  ), 0)::bigint as despesas_gerais_centavos,
  (select count(*) from public.pessoas p where p.tipo_figurino_id is not null)::bigint as total_brincantes
where (select public.is_diretoria());

create or replace view public.custo_por_tipo with (security_invoker = true) as
with por_tipo as (
  select
    t.id as tipo_id,
    t.nome,
    t.valor_fixado_centavos::bigint as valor_fixado_centavos,
    (select count(*) from public.pessoas p where p.tipo_figurino_id = t.id)::bigint as quantidade,
    coalesce((
      select sum(g.valor_centavos) from public.gastos g
      where not g.extra and g.estornado_em is null and g.categoria = 'material' and g.tipo_figurino_id = t.id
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
