-- T2: pessoas e papéis, com RLS.
-- Gestor: grava tudo. Diretoria: lê tudo. Brincante: lê só a própria linha.
-- Nada é apagado: não existe permissão nem política de DELETE.

create type public.papel as enum ('gestor', 'diretoria', 'brincante');

create table public.pessoas (
  id        uuid primary key references auth.users (id) on delete restrict,
  nome      text not null check (length(trim(nome)) between 1 and 120),
  email     text not null unique check (email = lower(trim(email)) and email like '_%@_%'),
  papel     public.papel not null default 'brincante',
  ativo     boolean not null default true,
  criado_em timestamptz not null default now()
);

comment on table public.pessoas is 'Quem usa o app. O id é o mesmo de auth.users.';
comment on column public.pessoas.ativo is 'Inativo perde poderes de gestor/Diretoria, mas continua vendo o próprio saldo.';

-- Funções auxiliares usadas pelas políticas. security definer evita recursão de RLS;
-- search_path vazio impede que alguém sequestre nomes de tabela ou função.

create function public.papel_atual()
returns public.papel
language sql stable security definer set search_path = ''
as $$
  select p.papel from public.pessoas p where p.id = (select auth.uid()) and p.ativo
$$;

create function public.is_gestor()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.papel_atual() = 'gestor', false)
$$;

create function public.is_diretoria()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.papel_atual() in ('gestor', 'diretoria'), false)
$$;

revoke execute on function public.papel_atual(), public.is_gestor(), public.is_diretoria() from public, anon;
grant execute on function public.papel_atual(), public.is_gestor(), public.is_diretoria() to authenticated;

-- Permissões de tabela: o Supabase concede tudo por padrão; aqui fica só o necessário.
-- e-mail e id não mudam por aqui (o e-mail é trocado junto com o Auth, numa Edge Function).

revoke all on public.pessoas from anon, authenticated;
grant select on public.pessoas to authenticated;
grant insert (id, nome, email, papel, ativo) on public.pessoas to authenticated;
grant update (nome, papel, ativo) on public.pessoas to authenticated;

alter table public.pessoas enable row level security;

create policy pessoas_select on public.pessoas
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_diretoria()));

create policy pessoas_insert on public.pessoas
  for insert to authenticated
  with check ((select public.is_gestor()));

create policy pessoas_update on public.pessoas
  for update to authenticated
  using ((select public.is_gestor()))
  with check ((select public.is_gestor()));

-- Sempre tem que existir pelo menos um gestor ativo. Vale também para a chave
-- service_role, que ignora RLS. O lock evita que dois gestores se rebaixem ao mesmo tempo.

create function public.impedir_sem_gestor()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.papel <> 'gestor' or not old.ativo then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.papel = 'gestor' and new.ativo then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext('pessoas_ultimo_gestor'));
  if not exists (
    select 1 from public.pessoas p
    where p.papel = 'gestor' and p.ativo and p.id <> old.id
  ) then
    raise exception 'Não é possível ficar sem nenhum gestor ativo'
      using errcode = 'P0001', hint = 'Promova outra pessoa a gestor antes.';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger pessoas_impedir_sem_gestor
  before update of papel, ativo or delete on public.pessoas
  for each row execute function public.impedir_sem_gestor();
