// Como o app lê as somas do relatório de gastos no Supabase.
import { buscarGastosPorCategoria } from '@/data/relatorio';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn() } }));

function respostaDoSelect(resposta: { data: unknown; error: unknown }) {
  const pedido: { tabela?: string; campos?: string } = {};
  jest.mocked(supabase.from).mockImplementation((tabela: string) => {
    pedido.tabela = tabela;
    return {
      select: async (campos: string) => {
        pedido.campos = campos;
        return resposta;
      },
    } as never;
  });
  return pedido;
}

it('lê a view gastos_por_categoria com nomes do app', async () => {
  const linhas = [{ categoria: 'material', extra: false, quantidade: 2, totalCentavos: 1500 }];
  const pedido = respostaDoSelect({ data: linhas, error: null });

  await expect(buscarGastosPorCategoria()).resolves.toEqual(linhas);
  expect(pedido.tabela).toBe('gastos_por_categoria');
  expect(pedido.campos).toBe(
    'categoria, extra, quantidade, totalCentavos:total_centavos, estornoPosFechamento:estorno_pos_fechamento',
  );
});

it('repassa o erro da consulta', async () => {
  const erro = { code: '42501', message: 'x' };
  respostaDoSelect({ data: null, error: erro });
  await expect(buscarGastosPorCategoria()).rejects.toBe(erro);
});
