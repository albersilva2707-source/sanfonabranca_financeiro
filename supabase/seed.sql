-- Dados de desenvolvimento local (supabase db reset). Nunca rodar em produção.
-- Os e-mails caem no Inbucket local (http://127.0.0.1:54324).

with novas (id, nome, email, papel) as (
  values
    ('10000000-0000-4000-8000-000000000001'::uuid, 'Tesoureiro-chefe', 'tesoureiro@sanfona.test', 'gestor'::public.papel),
    ('10000000-0000-4000-8000-000000000002'::uuid, 'Figurinista',      'figurinista@sanfona.test', 'gestor'),
    ('10000000-0000-4000-8000-000000000003'::uuid, 'Membro Diretoria', 'diretoria@sanfona.test',   'diretoria'),
    ('10000000-0000-4000-8000-000000000004'::uuid, 'Maria Brincante',  'maria@sanfona.test',       'brincante'),
    ('10000000-0000-4000-8000-000000000005'::uuid, 'João Brincante',   'joao@sanfona.test',        'brincante')
),
usuarios as (
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  )
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '', now(),
         '{"provider":"email","providers":["email"]}', '{}', now(), now(),
         '', '', '', ''
  from novas
  returning id, email
),
identidades as (
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
         'email', now(), now(), now()
  from usuarios
)
insert into public.pessoas (id, nome, email, papel)
select n.id, n.nome, n.email, n.papel from novas n join usuarios u on u.id = n.id;

-- Tipos de figurino (T6) e o figurino de cada brincante.
insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('20000000-0000-4000-8000-000000000001', 'Dama',       null),
  ('20000000-0000-4000-8000-000000000002', 'Cavalheiro', null),
  ('20000000-0000-4000-8000-000000000003', 'Noiva',      25000);

update public.pessoas set tipo_figurino_id = '20000000-0000-4000-8000-000000000001'
  where id = '10000000-0000-4000-8000-000000000004';
update public.pessoas set tipo_figurino_id = '20000000-0000-4000-8000-000000000002'
  where id = '10000000-0000-4000-8000-000000000005';
-- Gastos de exemplo (T7), lançados pelo tesoureiro.
insert into public.gastos (descricao, categoria, valor_centavos, data, tipo_figurino_id, quantidade, valor_unitario_centavos, criado_por) values
  ('Cetim vermelho (m)', 'material',    45000, '2026-04-10', '20000000-0000-4000-8000-000000000001', 30, 1500, '10000000-0000-4000-8000-000000000001'),
  ('Chapéus de palha',   'material',    12000, '2026-04-12', '20000000-0000-4000-8000-000000000002', null, null, '10000000-0000-4000-8000-000000000001'),
  ('Gasolina da Kombi',  'combustivel', 10000, '2026-04-15', null, null, null, '10000000-0000-4000-8000-000000000001'),
  ('Lanche do ensaio',   'alimentacao',  8050, '2026-04-20', null, null, null, '10000000-0000-4000-8000-000000000001');