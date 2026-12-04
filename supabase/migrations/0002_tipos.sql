-- T6: tipos de figurino e o tipo de cada pessoa, com RLS.
-- Gestor: grava. Diretoria: lê todos. Brincante: lê só o tipo do próprio figurino.
-- Nada é apagado: não existe permissão nem política de DELETE.

create table public.tipos_figurino (
  id                    uuid primary key default gen_random_uuid(),
  nome                  text not null check (length(trim(nome)) between 1 and 60),
  valor_fixado_centavos integer check (valor_fixado_centavos >= 0),
  criado_em             timestamptz not null default now()
);

comment on table public.tipos_figurino is 'Tipos de figurino (Dama, Cavalheiro, Noiva...). O custo de cada tipo é rateado entre quem o usa.';
comment on column public.tipos_figurino.valor_fixado_centavos is 'Valor cobrado fixado pelo gestor; null = cobra o valor calculado pelo rateio.';

create unique index tipos_figurino_nome_unico on public.tipos_figurino (lower(trim(nome)));

alter table public.pessoas
  add column tipo_figurino_id uuid references public.tipos_figurino (id) on delete restrict;

create index pessoas_tipo_figurino_id on public.pessoas (tipo_figurino_id);

comment on column public.pessoas.tipo_figurino_id is 'Figurino da pessoa; null = sem figurino (não entra no rateio).';

-- Permissões -----------------------------------------------------------------

revoke all on public.tipos_figurino from anon, authenticated;
grant select on public.tipos_figurino to authenticated;
grant insert (nome, valor_fixado_centavos) on public.tipos_figurino to authenticated;
grant update (nome, valor_fixado_centavos) on public.tipos_figurino to authenticated;

grant update (tipo_figurino_id) on public.pessoas to authenticated;

alter table public.tipos_figurino enable row level security;

create policy tipos_figurino_select on public.tipos_figurino
  for select to authenticated
  using (
    (select public.is_diretoria())
    or id = (select p.tipo_figurino_id from public.pessoas p where p.id = (select auth.uid()))
  );

create policy tipos_figurino_insert on public.tipos_figurino
  for insert to authenticated
  with check ((select public.is_gestor()));

create policy tipos_figurino_update on public.tipos_figurino
  for update to authenticated
  using ((select public.is_gestor()))
  with check ((select public.is_gestor()));
