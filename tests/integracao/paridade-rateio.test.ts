// Paridade: as views custo_por_tipo / resumo_rateio dão o mesmo resultado que
// src/domain/rateio.ts para os dados que estão no banco local (critério da T7).
import type { SupabaseClient } from '@supabase/supabase-js';

import { calcularRateio } from '@/domain/rateio';
import type { Categoria } from '@/domain/tipos';

import { entrar } from './ambiente';

let gestor: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor } = await entrar('tesoureiro@sanfona.test'));
});

async function ler<T>(consulta: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const { data, error } = await consulta;
  if (error) throw error;
  return data!;
}

async function rateioPeloDominio() {
  const tipos = await ler<{ id: string; valor_fixado_centavos: number | null }>(
    gestor.from('tipos_figurino').select('id, valor_fixado_centavos'),
  );
  const pessoas = await ler<{ tipo_figurino_id: string | null; ativo: boolean }>(
    gestor.from('pessoas').select('tipo_figurino_id, ativo'),
  );
  const gastos = await ler<{ valor_centavos: number; categoria: Categoria; tipo_figurino_id: string | null }>(
    gestor.from('gastos').select('valor_centavos, categoria, tipo_figurino_id').eq('extra', false).is('estornado_em', null),
  );
  return calcularRateio({
    tipos: tipos.map((t) => ({ id: t.id, valorFixadoCentavos: t.valor_fixado_centavos })),
    brincantes: pessoas.map((p) => ({ tipoId: p.tipo_figurino_id, ativo: p.ativo })),
    gastos: gastos.map((g) => ({ valorCentavos: g.valor_centavos, categoria: g.categoria, tipoId: g.tipo_figurino_id })),
  });
}

async function rateioPelasViews() {
  const porTipo = await ler<Record<string, number | string | null>>(gestor.from('custo_por_tipo').select('*'));
  const [resumo] = await ler<Record<string, number>>(gestor.from('resumo_rateio').select('*'));
  return { porTipo, resumo };
}

it('views e domínio calculam o mesmo rateio, inclusive com valores que não dividem exato', async () => {
  const tipos = await ler<{ id: string; nome: string }>(gestor.from('tipos_figurino').select('id, nome'));
  const dama = tipos.find((t) => t.nome === 'Dama')!;
  const noiva = tipos.find((t) => t.nome === 'Noiva')!;
  const centavosQuebrados = () => 1 + Math.floor(Math.random() * 99_999);
  const { data: lancados, error } = await gestor.from('gastos').insert([
    { descricao: 'Paridade material', categoria: 'material', valor_centavos: centavosQuebrados(), tipo_figurino_id: dama.id },
    { descricao: 'Paridade noiva', categoria: 'material', valor_centavos: centavosQuebrados(), tipo_figurino_id: noiva.id },
    { descricao: 'Paridade geral', categoria: 'alimentacao', valor_centavos: centavosQuebrados() },
    { descricao: 'Paridade transporte do tipo', categoria: 'transporte', valor_centavos: centavosQuebrados(), tipo_figurino_id: dama.id },
  ]).select('id');
  expect(error).toBeNull();
  // um gasto lançado errado e estornado não pode entrar em nenhum dos dois cálculos
  const estorno = await gestor.rpc('estornar_gasto', { p_gasto: lancados![0].id, p_motivo: 'Teste de paridade' });
  expect(estorno.error).toBeNull();

  const dominio = await rateioPeloDominio();
  const { porTipo, resumo } = await rateioPelasViews();

  expect(resumo).toEqual({
    total_brincantes: dominio.totalBrincantes,
    despesas_gerais_centavos: dominio.despesasGeraisCentavos,
    parte_geral_centavos: dominio.parteGeralCentavos,
    total_rateado_centavos: dominio.totalRateadoCentavos,
    total_calculado_centavos: dominio.totalCalculadoCentavos,
    sobra_arredondamento_centavos: dominio.sobraArredondamentoCentavos,
    total_cobrado_centavos: dominio.totalCobradoCentavos,
    nao_rateado_centavos: dominio.naoRateadoCentavos,
  });

  expect(porTipo).toHaveLength(Object.keys(dominio.porTipo).length);
  for (const linha of porTipo) {
    const esperado = dominio.porTipo[linha.tipo_id as string];
    expect(linha).toMatchObject({
      quantidade: esperado.quantidade,
      materiais_centavos: esperado.materiaisCentavos,
      parte_material_centavos: esperado.parteMaterialCentavos,
      parte_geral_centavos: esperado.parteGeralCentavos,
      calculado_centavos: esperado.calculadoCentavos,
      cobrado_centavos: esperado.cobradoCentavos,
      diferenca_centavos: esperado.diferencaCentavos,
    });
  }
});
