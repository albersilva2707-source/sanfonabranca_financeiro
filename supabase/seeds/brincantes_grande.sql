-- Seed grande de brincantes (T17): 200 brincantes com nomes variados, metade Dama e
-- metade Cavalheiro, para medir a busca e a paginação da lista no banco local.
-- NÃO entra no db reset (supabase/config.jsonc). Para voltar ao seed normal:
-- npx supabase db reset.
--
-- Rodar (com o Supabase local no ar):
--   docker exec -i supabase_db_quadrilha-financeiro psql -U postgres < supabase/seeds/brincantes_grande.sql

begin;

create temp table novos on commit drop as
select
  ('30000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid as id,
  (array['Ana','Bia','Carla','Duda','Eva','Fabi','Gabi','Helena','Iara','Júlia',
         'Pedro','Lucas','Mateus','Rafael','Tiago','José','Caio','Davi','Enzo','Igor'])[1 + (i % 20)]
    || ' ' ||
  (array['Silva','Souza','Lima','Costa','Alves','Rocha','Dias','Melo','Nunes','Farias'])[1 + ((i / 20) % 10)]
    || ' ' || i as nome,
  'brincante' || i || '@grande.test' as email,
  case when i % 2 = 0 then '20000000-0000-4000-8000-000000000001'::uuid   -- Dama
       else '20000000-0000-4000-8000-000000000002'::uuid end as tipo      -- Cavalheiro
from generate_series(1, 200) as i;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '', now(),
       '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from novos;

insert into public.pessoas (id, nome, email, papel, ativo, tipo_figurino_id)
select id, nome, email, 'brincante', true, tipo from novos;

commit;

select count(*) as brincantes from public.pessoas where papel = 'brincante';
