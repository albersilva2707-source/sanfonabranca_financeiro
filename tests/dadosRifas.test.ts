// Como o app grava rifas e vendas no Supabase.
import { estornarVendaRifa, lancarVendaRifa, salvarRifa, trocarBeneficiarios } from '@/data/rifas';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

describe('lancarVendaRifa', () => {
  it('manda a divisão no formato do banco ({pessoa, valor})', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: 'v1', error: null } as never);
    await lancarVendaRifa({
      vendedorId: 'b1',
      rifaId: 'r1',
      quantidade: 5,
      divisao: [
        { pessoaId: 'b2', valorCentavos: 3000 },
        { pessoaId: 'b3', valorCentavos: 2000 },
      ],
    });
    expect(supabase.rpc).toHaveBeenCalledWith('lancar_venda_rifa', {
      p_rifa: 'r1',
      p_vendedor: 'b1',
      p_quantidade: 5,
      p_divisao: [
        { pessoa: 'b2', valor: 3000 },
        { pessoa: 'b3', valor: 2000 },
      ],
    });
  });

  it('sem divisão: manda null (tudo para quem vendeu)', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: 'v1', error: null } as never);
    await lancarVendaRifa({ vendedorId: 'b1', rifaId: 'r1', quantidade: 5, divisao: null });
    expect(supabase.rpc).toHaveBeenCalledWith('lancar_venda_rifa', {
      p_rifa: 'r1',
      p_vendedor: 'b1',
      p_quantidade: 5,
      p_divisao: null,
    });
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: 'QFE14', message: 'x' } } as never);
    await expect(lancarVendaRifa({ vendedorId: 'b1', rifaId: 'r1', quantidade: 5, divisao: null })).rejects.toThrow(
      'A soma da divisão tem que ser igual ao valor da venda.',
    );
  });
});

describe('trocarBeneficiarios', () => {
  it('chama a RPC com a nova divisão', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: null } as never);
    await trocarBeneficiarios({ vendaId: 'v1', divisao: [{ pessoaId: 'b3', valorCentavos: 5000 }] });
    expect(supabase.rpc).toHaveBeenCalledWith('trocar_beneficiarios', {
      p_venda: 'v1',
      p_divisao: [{ pessoa: 'b3', valor: 5000 }],
    });
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: 'QFE01', message: 'x' } } as never);
    await expect(trocarBeneficiarios({ vendaId: 'v1', divisao: [] })).rejects.toThrow('Esta venda foi estornada.');
  });
});

describe('estornarVendaRifa', () => {
  it('chama a RPC com o motivo', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: null } as never);
    await estornarVendaRifa({ vendaId: 'v1', motivo: 'Quantidade errada' });
    expect(supabase.rpc).toHaveBeenCalledWith('estornar_venda_rifa', { p_venda: 'v1', p_motivo: 'Quantidade errada' });
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: 'QFE01', message: 'x' } } as never);
    await expect(estornarVendaRifa({ vendaId: 'v1', motivo: 'Errado' })).rejects.toThrow(
      'Esta venda já foi estornada.',
    );
  });
});

describe('salvarRifa', () => {
  function respostaDaGravacao(resposta: { data: unknown; error: unknown }) {
    const pedido: { tabela?: string; insert?: unknown; update?: unknown; id?: unknown } = {};
    jest.mocked(supabase.from).mockImplementation((tabela: string) => {
      pedido.tabela = tabela;
      return {
        insert: (linha: unknown) => ((pedido.insert = linha), { select: async () => resposta }),
        update: (linha: unknown) => {
          pedido.update = linha;
          return { eq: (_c: string, id: unknown) => ((pedido.id = id), { select: async () => resposta }) };
        },
      } as never;
    });
    return pedido;
  }

  it('cria a rifa', async () => {
    const pedido = respostaDaGravacao({ data: [{ id: 'r1' }], error: null });
    await salvarRifa({ nome: 'São João', valorBilheteCentavos: 1000 });
    expect(pedido).toEqual({ tabela: 'rifas', insert: { nome: 'São João', valor_bilhete_centavos: 1000 } });
  });

  it('altera a rifa', async () => {
    const pedido = respostaDaGravacao({ data: [{ id: 'r1' }], error: null });
    await salvarRifa({ id: 'r1', nome: 'Junina', valorBilheteCentavos: 1000 });
    expect(pedido).toEqual({ tabela: 'rifas', update: { nome: 'Junina', valor_bilhete_centavos: 1000 }, id: 'r1' });
  });

  it('traduz a recusa do banco, e a recusa silenciosa da RLS', async () => {
    respostaDaGravacao({ data: null, error: { code: 'QFE13', message: 'x' } });
    await expect(salvarRifa({ id: 'r1', nome: 'Junina', valorBilheteCentavos: 2000 })).rejects.toThrow(
      'Esta rifa já tem venda: o valor do bilhete não muda.',
    );
    respostaDaGravacao({ data: [], error: null });
    await expect(salvarRifa({ id: 'r1', nome: 'Junina', valorBilheteCentavos: 2000 })).rejects.toThrow(
      'Só gestores podem alterar rifas.',
    );
  });
});
