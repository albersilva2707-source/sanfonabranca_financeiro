-- T11: parcelamento do débito do figurino. Depois do fechamento, o gestor divide o
-- valor congelado de cada pessoa em parcelas mensais; os vencimentos podem ser
-- editados. A situação de cada parcela (paga, parcial…) é derivada dos lançamentos
-- (src/domain/parcelas.ts), nunca guardada aqui.

create table public.parcelas (
  id             uuid primary key default gen_random_uuid(),
  pessoa_id      uuid not null references public.pessoas (id) on delete restrict,
  numero         smallint not null check (numero between 1 and 12),
  vencimento     date not null,
  valor_centavos integer not null check (valor_centavos > 0),
  criado_por     uuid not null references public.pessoas (id) on delete restrict,
  criado_em      timestamptz not null default now(),
  unique (pessoa_id, numero)
);

create index parcelas_pessoa_idx on public.parcelas (pessoa_id, vencimento);

alter table public.parcelas enable row level security;

revoke all on public.parcelas from anon, authenticated;
grant select on public.parcelas to authenticated;
grant update (vencimento) on public.parcelas to authenticated;  -- o resto só pela RPC

-- Diretoria lê todas; cada pessoa lê as próprias (inativo também: a dívida continua)
create policy parcelas_select on public.parcelas
  for select to authenticated
  using ((select public.is_diretoria()) or pessoa_id = (select auth.uid()));

create policy parcelas_update on public.parcelas
  for update to authenticated
  using ((select public.is_gestor()))
  with check ((select public.is_gestor()));

-- Proteção no próprio banco (vale também para a chave service_role): parcela não é
-- apagada; só o vencimento muda.
create function public.proteger_parcela()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Parcela não é apagada' using errcode = 'QFE09';
  end if;
  if (new.id, new.pessoa_id, new.numero, new.valor_centavos, new.criado_por, new.criado_em)
     is distinct from
     (old.id, old.pessoa_id, old.numero, old.valor_centavos, old.criado_por, old.criado_em) then
    raise exception 'Da parcela só o vencimento muda' using errcode = 'QFE09';
  end if;
  return new;
end;
$$;

create trigger parcelas_proteger
  before update or delete on public.parcelas
  for each row execute function public.proteger_parcela();

revoke execute on function public.proteger_parcela() from public, anon, authenticated;

-- Gerar o parcelamento: só gestor, só com o rateio fechado, uma vez por pessoa.
-- Cada parcela = débito ÷ quantidade (para baixo); o centavo de ajuste vai na última.
-- Vencimentos mensais contados do primeiro (31/01 → 28/02 → 31/03).
create function public.gerar_parcelas(p_pessoa uuid, p_quantidade integer, p_primeiro_vencimento date)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_valor integer;
  v_base integer;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem parcelar' using errcode = '42501';
  end if;
  if p_quantidade is null or p_quantidade not between 1 and 12 then
    raise exception 'Quantidade de parcelas deve ser de 1 a 12' using errcode = '22023';
  end if;
  if p_primeiro_vencimento is null then
    raise exception 'Informe o vencimento da primeira parcela' using errcode = '22023';
  end if;
  -- for share: espera um fechamento em andamento
  if (select fechado_em from public.rateio for share) is null then
    raise exception 'O rateio ainda está aberto: feche antes de parcelar' using errcode = 'QFE06';
  end if;

  -- trava a pessoa: dois parcelamentos ao mesmo tempo, o segundo espera e vê o primeiro
  select valor_figurino_centavos into v_valor from public.pessoas where id = p_pessoa for update;
  if v_valor is null then
    raise exception 'Esta pessoa não tem figurino no rateio fechado' using errcode = 'QFE08';
  end if;
  if exists (select 1 from public.parcelas where pessoa_id = p_pessoa) then
    raise exception 'Esta pessoa já foi parcelada' using errcode = 'QFE07';
  end if;
  if p_quantidade > v_valor then
    raise exception 'Parcelas demais para este valor' using errcode = '22023';
  end if;

  v_base := v_valor / p_quantidade;
  insert into public.parcelas (pessoa_id, numero, vencimento, valor_centavos, criado_por)
  select p_pessoa, n, (p_primeiro_vencimento + make_interval(months => n - 1))::date,
         case when n = p_quantidade then v_valor - v_base * (p_quantidade - 1) else v_base end,
         (select auth.uid())
    from generate_series(1, p_quantidade) as n;
end;
$$;

revoke execute on function public.gerar_parcelas(uuid, integer, date) from public, anon;
grant execute on function public.gerar_parcelas(uuid, integer, date) to authenticated;
