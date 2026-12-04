// Fechamento do rateio pela API (T8), contra o Supabase local.
// Fechar de verdade é irreversível e mudaria os outros testes deste banco: o
// fechamento em si (valores congelados, gasto extra, sem reabrir) é testado em
// supabase/tests/database/fechamento.test.sql, dentro de uma transação.
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

let diretoria: SupabaseClient;
let maria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
});

it('todos veem a situação do rateio; no banco de teste ele está aberto', async () => {
  for (const cliente of [diretoria, maria]) {
    const { data, error } = await cliente.from('rateio').select('fechadoEm:fechado_em').single();
    expect(error).toBeNull();
    expect(data).toEqual({ fechadoEm: null });
  }
});

it('Diretoria (consulta) e brincante não fecham o rateio', async () => {
  for (const cliente of [diretoria, maria]) {
    const { error } = await cliente.rpc('fechar_rateio');
    expect(error?.code).toBe('42501');
  }
});

it('ninguém mexe no rateio nem no valor congelado direto pela API', async () => {
  const rateio = await diretoria.from('rateio').update({ fechado_em: new Date().toISOString() }).eq('id', true);
  expect(rateio.error?.code).toBe('42501');
  const valor = await maria.from('pessoas').update({ valor_figurino_centavos: 0 }).eq('email', 'maria@sanfona.test');
  expect(valor.error?.code).toBe('42501');
});
