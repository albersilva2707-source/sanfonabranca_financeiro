-- T9 (decisão no Checkpoint 2): depois do fechamento, Figurinos e o relatório
-- mostram o rateio congelado, igual aos débitos gravados por fechar_rateio().
--
-- O que entra no rateio: gasto que não é extra e não foi estornado, ou que foi
-- estornado DEPOIS do fechamento (já estava nos débitos). Esse estorno aparece no
-- relatório numa linha à parte. Com o valor fixado de cada tipo travado após o
-- fechamento, as views passam a reproduzir exatamente os valores congelados.

alter table public.gastos
  add column estorno_pos_fechamento boolean not null default false,
  add constraint gastos_estorno_pos_fechamento check (
    not estorno_pos_fechamento or (estornado_em is not null and not extra)
  );

comment on column public.gastos.estorno_pos_fechamento is
  'Gasto do rateio estornado depois do fechamento: continua no rateio congelado (os débitos não mudam).';

-- Estorno: espera o fechamento terminar (for share, como os triggers da 0005) e grava
-- se aconteceu depois dele. Comparar horários não serve: now() é o início da transação.
create or replace function public.estornar_gasto(p_gasto uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_fechado timestamptz;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem estornar gastos' using errcode = '42501';
  end if;
  if length(v_motivo) not between 3 and 200 then
    raise exception 'Informe o motivo do estorno (3 a 200 caracteres)' using errcode = '22023';
  end if;
  select fechado_em into v_fechado from public.rateio for share;

  -- o where com estornado_em is null resolve dois estornos ao mesmo tempo: o segundo não acha a linha
  update public.gastos
     set estornado_em = now(), estornado_por = (select auth.uid()), motivo_estorno = v_motivo,
         estorno_pos_fechamento = (v_fechado is not null and not extra)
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

-- Valor fixado travado depois do fechamento (vale também para service_role) --------
create function public.congelar_valor_fixado()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.valor_fixado_centavos is distinct from old.valor_fixado_centavos
     and (select fechado_em from public.rateio for share) is not null then
    raise exception 'O rateio já foi fechado: o valor do figurino não muda' using errcode = 'QFE04';
  end if;
  return new;
end;
$$;

create trigger tipos_congelar_valor_fixado
  before update on public.tipos_figurino
  for each row execute function public.congelar_valor_fixado();

revoke execute on function public.congelar_valor_fixado() from public, anon, authenticated;

-- Views do rateio: mesmas colunas, só muda quais gastos contam --------------------

create or replace view public.rateio_base with (security_invoker = true) as
select
  coalesce((
    select sum(g.valor_centavos) from public.gastos g
    where not g.extra and (g.estornado_em is null or g.estorno_pos_fechamento)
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
      where not g.extra and (g.estornado_em is null or g.estorno_pos_fechamento)
        and g.categoria = 'material' and g.tipo_figurino_id = t.id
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

-- Relatório: o estorno pós-fechamento continua no rateado, marcado (linha à parte).
create or replace view public.gastos_por_categoria with (security_invoker = true) as
select
  g.categoria,
  g.extra,
  count(*)::bigint as quantidade,
  sum(g.valor_centavos)::bigint as total_centavos,
  g.estorno_pos_fechamento
from public.gastos g
where (g.estornado_em is null or g.estorno_pos_fechamento)
  and (select public.is_diretoria())
group by g.categoria, g.extra, g.estorno_pos_fechamento;
