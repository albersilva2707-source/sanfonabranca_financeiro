// Como o app pede parcelamento e mudança de vencimento ao Supabase.
import { alterarVencimento, gerarParcelas } from '@/data/parcelas';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

describe('gerarParcelas', () => {
  it('chama a RPC com os nomes de parâmetro do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: null } as never);
    await gerarParcelas({ pessoaId: 'p1', quantidade: 3, primeiroVencimento: '2026-08-10' });
    expect(supabase.rpc).toHaveBeenCalledWith('gerar_parcelas', {
      p_pessoa: 'p1',
      p_quantidade: 3,
      p_primeiro_vencimento: '2026-08-10',
    });
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: 'QFE07', message: 'x' } } as never);
    await expect(gerarParcelas({ pessoaId: 'p1', quantidade: 3, primeiroVencimento: '2026-08-10' })).rejects.toThrow(
      'Esta pessoa já foi parcelada.',
    );
  });
});

describe('alterarVencimento', () => {
  function respostaDoUpdate(resposta: { data: unknown; error: unknown }) {
    const pedido: { tabela?: string; linha?: unknown; id?: unknown } = {};
    jest.mocked(supabase.from).mockImplementation((tabela: string) => {
      pedido.tabela = tabela;
      return {
        update: (linha: unknown) => {
          pedido.linha = linha;
          return { eq: (_c: string, id: unknown) => ((pedido.id = id), { select: async () => resposta }) };
        },
      } as never;
    });
    return pedido;
  }

  it('grava só o vencimento da parcela', async () => {
    const pedido = respostaDoUpdate({ data: [{ id: 'x' }], error: null });
    await alterarVencimento({ id: 'x', vencimento: '2026-09-05' });
    expect(pedido).toEqual({ tabela: 'parcelas', linha: { vencimento: '2026-09-05' }, id: 'x' });
  });

  it('nenhuma linha alterada (RLS) vira recusa', async () => {
    respostaDoUpdate({ data: [], error: null });
    await expect(alterarVencimento({ id: 'x', vencimento: '2026-09-05' })).rejects.toThrow(
      'Só gestores podem mudar o vencimento.',
    );
  });
});
