// Como o app lê a situação do rateio e pede o fechamento ao Supabase.
import { buscarRateio, fecharRateio } from '@/data/rateio';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

describe('buscarRateio', () => {
  function respostaDoSelect(resposta: { data: unknown; error: unknown }) {
    const pedido: { tabela?: string; campos?: string } = {};
    jest.mocked(supabase.from).mockImplementation((tabela: string) => {
      pedido.tabela = tabela;
      return {
        select: (campos: string) => {
          pedido.campos = campos;
          return { single: async () => resposta };
        },
      } as never;
    });
    return pedido;
  }

  it('lê a linha única do rateio com nomes do app', async () => {
    const pedido = respostaDoSelect({ data: { fechadoEm: null, fechadoPor: null }, error: null });
    await expect(buscarRateio()).resolves.toEqual({ fechadoEm: null, fechadoPor: null });
    expect(pedido.tabela).toBe('rateio');
    expect(pedido.campos).toBe('fechadoEm:fechado_em, fechadoPor:pessoas(nome)');
  });

  it('repassa o erro da consulta', async () => {
    const erro = { code: '42501', message: 'x' };
    respostaDoSelect({ data: null, error: erro });
    await expect(buscarRateio()).rejects.toBe(erro);
  });
});

describe('fecharRateio', () => {
  it('chama a RPC sem parâmetros', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: null } as never);
    await expect(fecharRateio()).resolves.toBeUndefined();
    expect(supabase.rpc).toHaveBeenCalledWith('fechar_rateio');
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: 'QFE04', message: 'x' } } as never);
    await expect(fecharRateio()).rejects.toThrow('O rateio já foi fechado.');
  });
});
