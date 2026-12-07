-- T18: ajustes da auditoria de RLS (supabase/tests/database/rls_auditoria.test.sql).

-- 1. Duas funções de trigger ficaram com o EXECUTE padrão (PUBLIC). Não dá para chamá-las
--    fora de um trigger, mas nenhuma função interna deve aparecer para anon ou authenticated.
revoke execute on function public.impedir_sem_gestor(), public.proteger_gasto() from public, anon, authenticated;

-- 2. O Supabase concede tudo a anon e authenticated em todo objeto novo do schema public.
--    Até aqui cada migration revogou à mão; daqui em diante, o que a migration não conceder
--    explicitamente fica fechado. (O EXECUTE de função para PUBLIC é padrão global do
--    Postgres e não sai por schema: o teste de catálogo pega função nova esquecida.)
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
