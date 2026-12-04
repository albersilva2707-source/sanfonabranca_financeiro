-- T14: rifas. Cada venda credita quem vendeu, ou é direcionada/dividida entre pessoas
-- ativas (nunca para um "grupo"). O crédito é um lançamento 'rifa' ligado à venda;
-- trocar a divisão estorna os créditos atuais e lança os novos; venda errada é
-- estornada inteira. O crédito de rifa não se estorna sozinho (a soma deixaria de
-- fechar com o valor da venda).

create table public.rifas (
  id                     uuid primary key default gen_random_uuid(),
  nome                   text not null check (length(trim(nome)) between 3 and 60),
  valor_bilhete_centavos integer not null check (valor_bilhete_centavos > 0),
  criado_em              timestamptz not null default now()
);

create unique index rifas_nome_unico on public.rifas (lower(trim(nome)));

comment on table public.rifas is 'Rifas: nome e valor do bilhete (que trava depois da primeira venda).';

create table public.vendas_rifa (
  id             uuid primary key default gen_random_uuid(),
  rifa_id        uuid not null references public.rifas (id) on delete restrict,
  vendedor_id    uuid not null references public.pessoas (id) on delete restrict,
  quantidade     integer not null check (quantidade between 1 and 10000),
  -- quantidade × valor do bilhete, guardado no lançamento da venda
  valor_centavos integer not null check (valor_centavos > 0),
  estornada_em   timestamptz,
  estornada_por  uuid references public.pessoas (id) on delete restrict,
  motivo_estorno text check (length(motivo_estorno) between 3 and 200),
  criado_por     uuid not null references public.pessoas (id) on delete restrict,
  criado_em      timestamptz not null default now(),
  constraint vendas_rifa_estorno_completo check (
    (estornada_em is null) = (estornada_por is null) and (estornada_em is null) = (motivo_estorno is null)
  )
);

create index vendas_rifa_rifa_idx on public.vendas_rifa (rifa_id, criado_em desc);
create index vendas_rifa_vendedor_idx on public.vendas_rifa (vendedor_id);

comment on table public.vendas_rifa is
  'Bilhetes vendidos por uma pessoa. Quem recebe o crédito está nos lançamentos ligados (venda_rifa_id).';

alter table public.lancamentos
  add column venda_rifa_id uuid references public.vendas_rifa (id) on delete restrict,
  -- crédito de rifa sempre vem de uma venda; o estorno dele aponta para a mesma venda
  add constraint lancamentos_rifa_venda check (tipo <> 'rifa' or venda_rifa_id is not null),
  add constraint lancamentos_venda_tipo check (venda_rifa_id is null or tipo in ('rifa', 'estorno'));

create index lancamentos_venda_idx on public.lancamentos (venda_rifa_id) where venda_rifa_id is not null;

-- Permissões -----------------------------------------------------------------------

alter table public.rifas enable row level security;
alter table public.vendas_rifa enable row level security;

revoke all on public.rifas, public.vendas_rifa from anon, authenticated;
grant select on public.rifas, public.vendas_rifa to authenticated;
grant insert (nome, valor_bilhete_centavos) on public.rifas to authenticated;
grant update (nome, valor_bilhete_centavos) on public.rifas to authenticated;
-- vendas só pelas RPCs

-- nome e valor do bilhete não são sensíveis: todos leem (o brincante vê de que rifa veio o crédito)
create policy rifas_select on public.rifas
  for select to authenticated using (true);
create policy rifas_insert on public.rifas
  for insert to authenticated with check ((select public.is_gestor()));
create policy rifas_update on public.rifas
  for update to authenticated
  using ((select public.is_gestor()))
  with check ((select public.is_gestor()));

-- Diretoria lê todas; cada pessoa lê as que vendeu e as de que recebeu crédito
create policy vendas_rifa_select on public.vendas_rifa
  for select to authenticated
  using (
    (select public.is_diretoria())
    or vendedor_id = (select auth.uid())
    or exists (
      select 1 from public.lancamentos l
       where l.venda_rifa_id = vendas_rifa.id and l.pessoa_id = (select auth.uid())
    )
  );

-- Proteções no próprio banco (valem também para a chave service_role) -------------------

-- valor do bilhete trava na primeira venda (o valor da venda foi calculado com ele)
create function public.travar_valor_bilhete()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.valor_bilhete_centavos is distinct from old.valor_bilhete_centavos
     and exists (select 1 from public.vendas_rifa where rifa_id = old.id) then
    raise exception 'Rifa com venda lançada: o valor do bilhete não muda' using errcode = 'QFE13';
  end if;
  return new;
end;
$$;

create trigger rifas_travar_valor
  before update on public.rifas
  for each row execute function public.travar_valor_bilhete();

-- venda não é apagada; só as colunas do estorno mudam, uma vez
create function public.proteger_venda_rifa()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Venda não é apagada; use o estorno' using errcode = 'QFE17';
  end if;
  if old.estornada_em is not null
     or (new.rifa_id, new.vendedor_id, new.quantidade, new.valor_centavos, new.criado_por, new.criado_em)
        is distinct from
        (old.rifa_id, old.vendedor_id, old.quantidade, old.valor_centavos, old.criado_por, old.criado_em) then
    raise exception 'Venda lançada não muda; estorne e lance de novo' using errcode = 'QFE17';
  end if;
  return new;
end;
$$;

create trigger vendas_rifa_proteger
  before update or delete on public.vendas_rifa
  for each row execute function public.proteger_venda_rifa();

revoke execute on function public.travar_valor_bilhete(), public.proteger_venda_rifa()
  from public, anon, authenticated;

-- Divisão ------------------------------------------------------------------------------

-- Confere a divisão ([{"pessoa": uuid, "valor": centavos}, ...]) e lança um crédito por
-- beneficiário. A soma tem que ser exatamente o valor da venda. Uso interno das RPCs.
create function public.creditar_divisao(p_venda uuid, p_pessoa_vendedor uuid, p_total integer, p_divisao jsonb)
returns void
language plpgsql set search_path = ''
as $$
declare
  v_parte record;
  v_soma bigint := 0;
  v_ativo boolean;
begin
  if p_divisao is null then
    -- sem troca: tudo para quem vendeu
    p_divisao := jsonb_build_array(jsonb_build_object('pessoa', p_pessoa_vendedor, 'valor', p_total));
  end if;
  if jsonb_typeof(p_divisao) <> 'array' or jsonb_array_length(p_divisao) not between 1 and 50 then
    raise exception 'Informe de 1 a 50 beneficiários' using errcode = '22023';
  end if;
  if (select count(distinct x.pessoa) <> count(*) or bool_or(x.pessoa is null)
        from jsonb_to_recordset(p_divisao) as x(pessoa uuid)) then
    raise exception 'Cada pessoa aparece uma vez na divisão' using errcode = '22023';
  end if;

  for v_parte in select x.pessoa, x.valor from jsonb_to_recordset(p_divisao) as x(pessoa uuid, valor integer) loop
    if v_parte.valor is null or v_parte.valor <= 0 then
      raise exception 'Cada parte tem que ser maior que zero' using errcode = '22023';
    end if;
    select ativo into v_ativo from public.pessoas where id = v_parte.pessoa;
    if not found then
      raise exception 'Pessoa não encontrada' using errcode = 'QFE02';
    end if;
    if not v_ativo then
      raise exception 'Pessoa inativa não recebe crédito de rifa' using errcode = 'QFE15';
    end if;
    v_soma := v_soma + v_parte.valor;
    insert into public.lancamentos (pessoa_id, tipo, valor_centavos, venda_rifa_id, criado_por)
    values (v_parte.pessoa, 'rifa', v_parte.valor, p_venda, (select auth.uid()));
  end loop;

  if v_soma <> p_total then
    raise exception 'A soma da divisão tem que ser igual ao valor da venda' using errcode = 'QFE14';
  end if;
end;
$$;

revoke execute on function public.creditar_divisao(uuid, uuid, integer, jsonb) from public, anon, authenticated;

-- Estorna os créditos ainda válidos de uma venda (troca ou estorno da venda). Uso interno.
create function public.estornar_creditos_venda(p_venda uuid, p_motivo text)
returns void
language sql set search_path = ''
as $$
  insert into public.lancamentos (pessoa_id, tipo, valor_centavos, estorno_de, venda_rifa_id, motivo, criado_por)
  select l.pessoa_id, 'estorno', l.valor_centavos, l.id, p_venda, p_motivo, (select auth.uid())
    from public.lancamentos l
   where l.venda_rifa_id = p_venda and l.tipo = 'rifa'
     and not exists (select 1 from public.lancamentos e where e.estorno_de = l.id);
$$;

revoke execute on function public.estornar_creditos_venda(uuid, text) from public, anon, authenticated;

-- RPCs -------------------------------------------------------------------------------------

-- Venda: p_divisao null = tudo para quem vendeu. A qualquer hora.
create function public.lancar_venda_rifa(p_rifa uuid, p_vendedor uuid, p_quantidade integer, p_divisao jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_bilhete integer;
  v_total bigint;
  v_ativo boolean;
  v_id uuid;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem lançar venda de rifa' using errcode = '42501';
  end if;
  if p_quantidade is null or p_quantidade not between 1 and 10000 then
    raise exception 'Quantidade de bilhetes de 1 a 10.000' using errcode = '22023';
  end if;
  -- for share: espera uma troca do valor do bilhete em andamento (e a impede até terminar)
  select valor_bilhete_centavos into v_bilhete from public.rifas where id = p_rifa for share;
  if not found then
    raise exception 'Rifa não encontrada' using errcode = 'QFE02';
  end if;
  select ativo into v_ativo from public.pessoas where id = p_vendedor;
  if not found then
    raise exception 'Pessoa não encontrada' using errcode = 'QFE02';
  end if;
  if not v_ativo then
    raise exception 'Pessoa inativa não lança venda de rifa' using errcode = 'QFE15';
  end if;
  v_total := v_bilhete::bigint * p_quantidade;
  if v_total > 2147483647 then
    raise exception 'Valor da venda alto demais' using errcode = '22023';
  end if;

  insert into public.vendas_rifa (rifa_id, vendedor_id, quantidade, valor_centavos, criado_por)
  values (p_rifa, p_vendedor, p_quantidade, v_total, (select auth.uid()))
  returning id into v_id;
  perform public.creditar_divisao(v_id, p_vendedor, v_total::integer, p_divisao);
  return v_id;
end;
$$;

-- Troca de beneficiário(s): estorna os créditos atuais e lança a nova divisão.
create function public.trocar_beneficiarios(p_venda uuid, p_divisao jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_venda public.vendas_rifa;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem trocar beneficiários' using errcode = '42501';
  end if;
  if p_divisao is null then
    raise exception 'Informe os beneficiários' using errcode = '22023';
  end if;
  -- for update: duas trocas ao mesmo tempo, a segunda espera e estorna os créditos da primeira
  select * into v_venda from public.vendas_rifa where id = p_venda for update;
  if not found then
    raise exception 'Venda não encontrada' using errcode = 'QFE02';
  end if;
  if v_venda.estornada_em is not null then
    raise exception 'Venda estornada' using errcode = 'QFE01';
  end if;
  perform public.estornar_creditos_venda(p_venda, 'Troca de beneficiário');
  perform public.creditar_divisao(p_venda, v_venda.vendedor_id, v_venda.valor_centavos, p_divisao);
end;
$$;

-- Venda errada: estorna todos os créditos dela e marca a venda; depois, lança-se de novo.
create function public.estornar_venda_rifa(p_venda uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_estornada timestamptz;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem estornar venda' using errcode = '42501';
  end if;
  if length(v_motivo) not between 3 and 200 then
    raise exception 'Informe o motivo do estorno (3 a 200 caracteres)' using errcode = '22023';
  end if;
  select estornada_em into v_estornada from public.vendas_rifa where id = p_venda for update;
  if not found then
    raise exception 'Venda não encontrada' using errcode = 'QFE02';
  end if;
  if v_estornada is not null then
    raise exception 'Esta venda já foi estornada' using errcode = 'QFE01';
  end if;
  perform public.estornar_creditos_venda(p_venda, v_motivo);
  update public.vendas_rifa
     set estornada_em = now(), estornada_por = (select auth.uid()), motivo_estorno = v_motivo
   where id = p_venda;
end;
$$;

revoke execute on function public.lancar_venda_rifa(uuid, uuid, integer, jsonb),
  public.trocar_beneficiarios(uuid, jsonb), public.estornar_venda_rifa(uuid, text) from public, anon;
grant execute on function public.lancar_venda_rifa(uuid, uuid, integer, jsonb),
  public.trocar_beneficiarios(uuid, jsonb), public.estornar_venda_rifa(uuid, text) to authenticated;

-- O estorno avulso não vale para crédito de rifa (só pela troca ou pelo estorno da venda).
create or replace function public.estornar_lancamento(p_lancamento uuid, p_motivo text)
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
  if v_original.tipo = 'rifa' then
    raise exception 'Crédito de rifa muda pela venda: troque os beneficiários ou estorne a venda'
      using errcode = 'QFE16';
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

-- Resumos para as telas ----------------------------------------------------------------------
-- security_invoker: a RLS de vendas, lançamentos e pessoas vale para quem consulta.

-- Bilhetes e total de cada rifa, sem as vendas estornadas
create view public.rifas_resumo with (security_invoker = true) as
select
  r.id,
  r.nome,
  r.valor_bilhete_centavos,
  coalesce(sum(v.quantidade) filter (where v.estornada_em is null), 0)::bigint as bilhetes,
  coalesce(sum(v.valor_centavos) filter (where v.estornada_em is null), 0)::bigint as total_centavos,
  count(v.id)::bigint as vendas
from public.rifas r
left join public.vendas_rifa v on v.rifa_id = r.id
group by r.id;

-- Cada venda com quem vendeu e os beneficiários atuais (créditos não estornados)
create view public.vendas_rifa_resumo with (security_invoker = true) as
select
  v.id,
  v.rifa_id,
  v.vendedor_id,
  pv.nome as vendedor_nome,
  v.quantidade,
  v.valor_centavos,
  v.estornada_em,
  v.motivo_estorno,
  v.criado_em,
  coalesce((
    select jsonb_agg(
             jsonb_build_object('pessoaId', l.pessoa_id, 'nome', pb.nome, 'valorCentavos', l.valor_centavos)
             order by l.valor_centavos desc, pb.nome)
      from public.lancamentos l
      left join public.pessoas pb on pb.id = l.pessoa_id
     where l.venda_rifa_id = v.id and l.tipo = 'rifa'
       and not exists (select 1 from public.lancamentos e where e.estorno_de = l.id)
  ), '[]'::jsonb) as beneficiarios
from public.vendas_rifa v
left join public.pessoas pv on pv.id = v.vendedor_id;

revoke all on public.rifas_resumo, public.vendas_rifa_resumo from anon, authenticated;
grant select on public.rifas_resumo, public.vendas_rifa_resumo to authenticated;
