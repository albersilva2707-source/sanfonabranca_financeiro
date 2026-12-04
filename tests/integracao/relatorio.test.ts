// Relatório de gastos pela API (T9), contra o Supabase local.
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

let diretoria: SupabaseClient;
let maria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
});

it('as somas por categoria chegam como números e batem com os gastos não estornados', async () => {
  const [porCategoria, gastos] = await Promise.all([
    diretoria.from('gastos_por_categoria').select('categoria, extra, quantidade, totalCentavos:total_centavos'),
    diretoria.from('gastos').select('valor_centavos, extra').is('estornado_em', null),
  ]);
  expect(porCategoria.error).toBeNull();
  expect(gastos.error).toBeNull();

  const linhas = porCategoria.data!;
  expect(linhas.length).toBeGreaterThan(0);
  for (const l of linhas) {
    expect(typeof l.quantidade).toBe('number');
    expect(typeof l.totalCentavos).toBe('number');
  }
  const soma = (valores: number[]) => valores.reduce((a, b) => a + b, 0);
  expect(soma(linhas.map((l) => l.totalCentavos))).toBe(soma(gastos.data!.map((g) => g.valor_centavos)));
  expect(soma(linhas.map((l) => l.quantidade))).toBe(gastos.data!.length);
});

it('brincante não vê nada do relatório', async () => {
  const { data, error } = await maria.from('gastos_por_categoria').select('categoria');
  expect(error).toBeNull();
  expect(data).toEqual([]);
});
