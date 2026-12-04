-- T8: fechamento definitivo do rateio e GASTOS EXTRAS.
-- O gestor fecha o rateio uma vez: o valor do figurino de cada brincante fica
-- congelado em pessoas.valor_figurino_centavos. Não existe reabrir. Gasto
-- lançado depois do fechamento entra como extra e não muda débito nenhum.
-- Estorno depois do fechamento também não muda os valores congelados.

create table public.rateio (
  id          boolean primary key default true check (id),  -- uma linha só
  fechado_em  timestamptz,
  fechado_por uuid references public.pessoas (id) on delete restrict,
  constraint rateio_fechamento_completo check ((fechado_em is null) = (fechado_por is null))
);
comment on table public.rateio is 'Situação do rateio (uma linha). Fechado por fechar_rateio(); nunca reabre.';

insert into public.rateio default values;

alter table public.rateio enable row level security;
revoke all on public.rateio from anon, authenticated;
grant select on public.rateio to authenticated;  -- sem INSERT/UPDATE/DELETE: só a RPC fecha
create policy rateio_select on public.rateio
  for select to authenticated
  using (true);  -- aberto/fechado aparece para todos, inclusive brincantes

alter table public.pessoas
  add column valor_figurino_centavos integer check (valor_figurino_centavos >= 0);
comment on column public.pessoas.valor_figurino_centavos is
  'Débito do figurino, congelado por fechar_rateio(). Vazio = rateio aberto ou pessoa sem figurino.';
-- sem grant de UPDATE nesta coluna: a API não grava o valor

-- Proteções no próprio banco (valem também para a chave service_role) ----------

create function public.proteger_rateio()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'O rateio não é apagado' using errcode = 'QFE04';
  end if;
  if old.fechado_em is not null then
    raise exception 'O rateio já foi fechado e não pode ser reaberto' using errcode = 'QFE04';
  end if;
  return new;
end;
$$;

create trigger rateio_proteger
  before update or delete on public.rateio
  for each row execute function public.proteger_rateio();

-- security definer: a checagem do rateio não depende do que quem grava pode ler (nem do
-- privilégio de UPDATE que o for share exigiria)
create function public.congelar_figurino()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_fechado timestamptz;
begin
  -- for share: se fechar_rateio estiver rodando, espera ele terminar e vê o rateio fechado
  select fechado_em into v_fechado from public.rateio for share;
  if v_fechado is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.tipo_figurino_id is not null or new.valor_figurino_centavos is not null then
      raise exception 'O rateio já foi fechado: não dá para dar figurino a quem entrou depois'
        using errcode = 'QFE04';
    end if;
  elsif new.tipo_figurino_id is distinct from old.tipo_figurino_id
     or new.valor_figurino_centavos is distinct from old.valor_figurino_centavos then
    raise exception 'O rateio já foi fechado: o figurino e o valor de cada um não mudam'
      using errcode = 'QFE04';
  end if;
  return new;
end;
$$;

create trigger pessoas_congelar_figurino
  before insert or update on public.pessoas
  for each row execute function public.congelar_figurino();

create function public.marcar_gasto_extra()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_fechado timestamptz;
begin
  select fechado_em into v_fechado from public.rateio for share;  -- mesma espera do figurino
  if v_fechado is not null then
    new.extra := true;
  end if;
  return new;
end;
$$;

create trigger gastos_marcar_extra
  before insert on public.gastos
  for each row execute function public.marcar_gasto_extra();

revoke execute on function public.proteger_rateio(), public.congelar_figurino(), public.marcar_gasto_extra()
  from public, anon, authenticated;

-- Fechamento: só o gestor, uma vez -----------------------------------------------
create function public.fechar_rateio()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_fechado timestamptz;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem fechar o rateio' using errcode = '42501';
  end if;
  -- trava a linha: dois fechamentos ao mesmo tempo, o segundo espera e vê fechado
  select fechado_em into v_fechado from public.rateio for update;
  if v_fechado is not null then
    raise exception 'O rateio já foi fechado' using errcode = 'QFE04';
  end if;
  if not exists (select 1 from public.pessoas where tipo_figurino_id is not null) then
    raise exception 'Ninguém tem figurino: atribua os figurinos antes de fechar' using errcode = 'QFE05';
  end if;

  -- o valor cobrado de cada tipo (calculado ou fixado), o mesmo que a tela mostra
  update public.pessoas p
     set valor_figurino_centavos = c.cobrado_centavos::integer
    from public.custo_por_tipo c
   where c.tipo_id = p.tipo_figurino_id;

  update public.rateio set fechado_em = now(), fechado_por = (select auth.uid());
end;
$$;

revoke execute on function public.fechar_rateio() from public, anon;
grant execute on function public.fechar_rateio() to authenticated;
