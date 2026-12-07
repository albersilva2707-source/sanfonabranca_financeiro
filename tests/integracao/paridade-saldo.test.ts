// Paridade: a view saldo_brincante dá o mesmo resultado que src/domain/saldo.ts para
// os lançamentos que estão no banco local (decisão 4 do plano, critério da T12).
// Lança pagamentos e um estorno de verdade no banco de teste (o livro-caixa só cresce).
import type { SupabaseClient } from '@supabase/supabase-js';

import { calcularSaldo } from '@/domain/saldo';
import type { Lancamento, TipoLancamento } from '@/domain/tipos';

import { entrar } from './ambiente';

const MARIA = '10000000-0000-4000-8000-000000000004';
const JOAO = '10000000-0000-4000-8000-000000000005';

let gestor: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor } = await entrar('tesoureiro@sanfona.test'));
});

async function rpc<T>(nome: string, args: object): Promise<T> {
  const { data, error } = await gestor.rpc(nome, args);
  if (error) throw error;
  return data as T;
}

it('pagamentos, abatimentos e estorno: a view e o domínio dão o mesmo saldo para todos', async () => {
  await rpc('lancar_pagamento', { p_pessoa: MARIA, p_valor: 8000 });
  const errado = await rpc<string>('lancar_pagamento', { p_pessoa: MARIA, p_valor: 3000 });
  await rpc('estornar_lancamento', { p_lancamento: errado, p_motivo: 'Valor errado' });
  await rpc('lancar_pagamento', { p_pessoa: JOAO, p_valor: 99999 });
  await rpc('lancar_ajuda_bracal', { p_pessoa: MARIA, p_descricao: 'Costura', p_valor: 3000 });
  await rpc('lancar_isencao', { p_pessoa: MARIA, p_modo: 'valor', p_valor: 1000, p_percentual: null, p_motivo: 'Desconto' });

  const saldos = await gestor
    .from('saldo_brincante')
    .select(
      'pessoaId:pessoa_id, debitoCentavos:debito_centavos, pagoCentavos:pago_centavos, ' +
        'abatimentosCentavos:abatimentos_centavos, creditosCentavos:creditos_centavos, ' +
        'restanteCentavos:restante_centavos, creditoAFavorCentavos:credito_a_favor_centavos, isento',
    );
  // em páginas: a API devolve no máximo 1.000 linhas por vez (max_rows) e corta sem erro
  const lancamentos: { data: Record<string, unknown>[] } = { data: [] };
  for (let inicio = 0; ; inicio += 1000) {
    const pagina = await gestor
      .from('lancamentos')
      .select('id, pessoa_id, tipo, valor_centavos, estorno_de, isencao_total')
      .order('id')
      .range(inicio, inicio + 999);
    expect(pagina.error).toBeNull();
    lancamentos.data.push(...pagina.data!);
    if (pagina.data!.length < 1000) break;
  }
  expect(saldos.error).toBeNull();

  const linhas = saldos.data as unknown as ({ pessoaId: string; debitoCentavos: number } & Record<string, unknown>)[];
  expect(linhas.map((l) => l.pessoaId)).toEqual(expect.arrayContaining([MARIA, JOAO]));
  for (const linha of linhas) {
    const daPessoa: Lancamento[] = lancamentos
      .data!.filter((l) => l.pessoa_id === linha.pessoaId)
      .map((l) => ({
        id: l.id as string,
        tipo: l.tipo as TipoLancamento,
        valorCentavos: l.valor_centavos as number,
        estornoDe: l.estorno_de as string | null,
        isencaoTotal: l.isencao_total as boolean,
      }));
    const { pessoaId, ...daView } = linha;
    expect({ pessoaId, ...calcularSaldo({ debitoCentavos: linha.debitoCentavos, lancamentos: daPessoa }) }).toEqual({
      pessoaId,
      ...daView,
    });
  }
});
