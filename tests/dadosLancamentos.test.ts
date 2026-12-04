// Como o app lança, estorna e lê o saldo no Supabase.
import { buscarSaldo, estornarLancamento, lancarPagamento } from '@/data/lancamentos';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

describe('lancarPagamento', () => {
  it('chama a RPC com os nomes de parâmetro do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: 'id', error: null } as never);
    await lancarPagamento({ pessoaId: 'p1', valorCentavos: 8000 });
    expect(supabase.rpc).toHaveBeenCalledWith('lancar_pagamento', { p_pessoa: 'p1', p_valor: 8000 });
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } } as never);
    await expect(lancarPagamento({ pessoaId: 'p1', valorCentavos: 8000 })).rejects.toThrow(
      'Só gestores podem lançar pagamentos.',
    );
  });
});

describe('estornarLancamento', () => {
  it('chama a RPC com o id e o motivo', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: 'id', error: null } as never);
    await estornarLancamento({ id: 'l1', motivo: 'Valor errado' });
    expect(supabase.rpc).toHaveBeenCalledWith('estornar_lancamento', { p_lancamento: 'l1', p_motivo: 'Valor errado' });
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: 'QFE01', message: 'x' } } as never);
    await expect(estornarLancamento({ id: 'l1', motivo: 'Valor errado' })).rejects.toThrow(
      'Este lançamento já foi estornado.',
    );
  });
});

describe('buscarSaldo', () => {
  function respostaDoSelect(resposta: { data: unknown; error: unknown }) {
    const pedido: { tabela?: string; filtro?: unknown[] } = {};
    jest.mocked(supabase.from).mockImplementation((tabela: string) => {
      pedido.tabela = tabela;
      return {
        select: () => ({
          eq: (...filtro: unknown[]) => ((pedido.filtro = filtro), { maybeSingle: async () => resposta }),
        }),
      } as never;
    });
    return pedido;
  }

  it('lê a linha da pessoa na view saldo_brincante', async () => {
    const pedido = respostaDoSelect({ data: { restanteCentavos: 9000 }, error: null });
    await expect(buscarSaldo('p1')).resolves.toEqual({ restanteCentavos: 9000 });
    expect(pedido).toEqual({ tabela: 'saldo_brincante', filtro: ['pessoa_id', 'p1'] });
  });

  it('sem linha (sem figurino nem lançamento) devolve null', async () => {
    respostaDoSelect({ data: null, error: null });
    await expect(buscarSaldo('p1')).resolves.toBeNull();
  });
});
