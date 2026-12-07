// Lista de brincantes pela API (T17), contra o Supabase local: a busca por nome
// responde em menos de 1 s (com o seed de 200 brincantes, supabase/seeds/brincantes_grande.sql).
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

let diretoria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
});

// a mesma consulta de src/data/brincantes.ts (primeira página)
const buscar = (termo: string) =>
  diretoria
    .from('saldo_brincante')
    .select('pessoa_id, nome, ativo, debito_centavos, restante_centavos, credito_a_favor_centavos, isento')
    .ilike('nome', `%${termo}%`)
    .order('nome')
    .order('pessoa_id')
    .range(0, 49);

it('a busca por nome responde em menos de 1 s', async () => {
  await buscar('a'); // aquece a conexão
  const inicio = performance.now();
  const { data, error } = await buscar('silva');
  const ms = performance.now() - inicio;

  expect(error).toBeNull();
  expect(Array.isArray(data)).toBe(true);
  expect(ms).toBeLessThan(1000);
});

it('a busca acha pelo meio do nome, sem diferenciar maiúsculas', async () => {
  const { data, error } = await buscar('BRINCANTE');
  expect(error).toBeNull();
  expect(data!.map((l) => l.nome)).toEqual(expect.arrayContaining(['Maria Brincante', 'João Brincante']));
});
