// Gastos pela API, como o app faz (T7), contra o Supabase local.
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

let gestor: SupabaseClient;
let diretoria: SupabaseClient;
let maria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor } = await entrar('tesoureiro@sanfona.test'));
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
});

async function custoDaDama() {
  const { data, error } = await diretoria
    .from('custo_por_tipo')
    .select('materiais_centavos, calculado_centavos')
    .eq('nome', 'Dama')
    .single();
  if (error) throw error;
  return data;
}

async function totalRateado() {
  const { data, error } = await diretoria.from('resumo_rateio').select('total_rateado_centavos').single();
  if (error) throw error;
  return data.total_rateado_centavos as number;
}

it('critério 1: um gasto de Dama muda na hora o custo de Dama e o total geral', async () => {
  const { data: dama } = await gestor.from('tipos_figurino').select('id').eq('nome', 'Dama').single();
  const antes = await custoDaDama();
  const totalAntes = await totalRateado();

  const { error } = await gestor
    .from('gastos')
    .insert({ descricao: 'Renda da saia', categoria: 'material', valor_centavos: 12345, tipo_figurino_id: dama!.id })
    .select('id');
  expect(error).toBeNull();

  const depois = await custoDaDama();
  expect(depois.materiais_centavos).toBe(antes.materiais_centavos + 12345);
  expect(depois.calculado_centavos).toBeGreaterThan(antes.calculado_centavos);
  expect(await totalRateado()).toBe(totalAntes + 12345);
});

it('a lista do app traz o nome do figurino e a quantidade como número', async () => {
  const { data, error } = await diretoria
    .from('gastos')
    .select('descricao, quantidade, valorUnitarioCentavos:valor_unitario_centavos, tipo:tipos_figurino(nome)')
    .eq('descricao', 'Cetim vermelho (m)')
    .single();
  expect(error).toBeNull();
  expect(data).toEqual({ descricao: 'Cetim vermelho (m)', quantidade: 30, valorUnitarioCentavos: 1500, tipo: { nome: 'Dama' } });
});

it('Diretoria não lança gasto; brincante não vê gastos nem custos', async () => {
  const lancado = await diretoria.from('gastos').insert({ descricao: 'x', categoria: 'outras', valor_centavos: 1 });
  expect(lancado.error?.code).toBe('42501');

  expect((await maria.from('gastos').select('id')).data).toEqual([]);
  expect((await maria.from('custo_por_tipo').select('tipo_id')).data).toEqual([]);
  expect((await maria.from('resumo_rateio').select('total_brincantes')).data).toEqual([]);
});
