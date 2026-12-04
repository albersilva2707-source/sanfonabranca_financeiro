// Como o app lança, estorna e lê o saldo no Supabase.
import { buscarSaldo, estornarLancamento, lancarAjudaBracal, lancarIsencao, lancarPagamento } from '@/data/lancamentos';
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

describe('lancarAjudaBracal', () => {
  it('chama a RPC com descrição e valor', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: 'id', error: null } as never);
    await lancarAjudaBracal({ pessoaId: 'p1', descricao: 'Costura', valorCentavos: 3000 });
    expect(supabase.rpc).toHaveBeenCalledWith('lancar_ajuda_bracal', {
      p_pessoa: 'p1',
      p_descricao: 'Costura',
      p_valor: 3000,
    });
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } } as never);
    await expect(lancarAjudaBracal({ pessoaId: 'p1', descricao: 'Costura', valorCentavos: 3000 })).rejects.toThrow(
      'Só gestores podem lançar ajuda braçal.',
    );
  });
});

describe('lancarIsencao', () => {
  beforeEach(() => jest.mocked(supabase.rpc).mockResolvedValue({ data: 'id', error: null } as never));

  it('total: sem valor nem percentual', async () => {
    await lancarIsencao({ pessoaId: 'p1', modo: 'total', motivo: 'Família' });
    expect(supabase.rpc).toHaveBeenCalledWith('lancar_isencao', {
      p_pessoa: 'p1',
      p_modo: 'total',
      p_valor: null,
      p_percentual: null,
      p_motivo: 'Família',
    });
  });

  it('em R$: manda o valor', async () => {
    await lancarIsencao({ pessoaId: 'p1', modo: 'valor', valorCentavos: 2000, motivo: 'Desconto' });
    expect(supabase.rpc).toHaveBeenCalledWith('lancar_isencao', {
      p_pessoa: 'p1',
      p_modo: 'valor',
      p_valor: 2000,
      p_percentual: null,
      p_motivo: 'Desconto',
    });
  });

  it('em %: manda o percentual (o banco converte em R$)', async () => {
    await lancarIsencao({ pessoaId: 'p1', modo: 'percentual', percentualCentesimos: 3333, motivo: 'Bolsa' });
    expect(supabase.rpc).toHaveBeenCalledWith('lancar_isencao', {
      p_pessoa: 'p1',
      p_modo: 'percentual',
      p_valor: null,
      p_percentual: 3333,
      p_motivo: 'Bolsa',
    });
  });

  it('traduz a recusa do banco', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: 'QFE12', message: 'x' } } as never);
    await expect(lancarIsencao({ pessoaId: 'p1', modo: 'total', motivo: 'Família' })).rejects.toThrow(
      'Esta pessoa já tem isenção total.',
    );
  });
});
