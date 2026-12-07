// Como o app lê os totais do painel e os inadimplentes no Supabase.
import { buscarInadimplentes, buscarTotais } from '@/data/painel';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

describe('buscarTotais', () => {
  it('lê a view painel_totais (uma linha)', async () => {
    const maybeSingle = jest.fn(async () => ({ data: { arrecadadoCentavos: 6666 }, error: null }));
    const select = jest.fn(() => ({ maybeSingle }));
    jest.mocked(supabase.from).mockReturnValue({ select } as never);

    await expect(buscarTotais()).resolves.toEqual({ arrecadadoCentavos: 6666 });
    expect(supabase.from).toHaveBeenCalledWith('painel_totais');
    expect(select).toHaveBeenCalledWith(expect.stringContaining('aReceberCentavos:a_receber_centavos'));
  });

  it('repassa o erro', async () => {
    const maybeSingle = jest.fn(async () => ({ data: null, error: { code: '42501' } }));
    jest.mocked(supabase.from).mockReturnValue({ select: () => ({ maybeSingle }) } as never);
    await expect(buscarTotais()).rejects.toMatchObject({ code: '42501' });
  });
});

describe('buscarInadimplentes', () => {
  it('manda a data de hoje do celular e traz os campos em camelCase', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({
      data: [
        {
          pessoa_id: 'b1',
          nome: 'Ana',
          ativo: true,
          restante_centavos: 11334,
          atrasada_desde: '2026-02-28',
        },
      ],
      error: null,
    } as never);

    await expect(buscarInadimplentes('2026-07-15')).resolves.toEqual([
      { pessoaId: 'b1', nome: 'Ana', ativo: true, restanteCentavos: 11334, atrasadaDesde: '2026-02-28' },
    ]);
    expect(supabase.rpc).toHaveBeenCalledWith('inadimplentes', { p_hoje: '2026-07-15' });
  });

  it('repassa o erro', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: '42501' } } as never);
    await expect(buscarInadimplentes('2026-07-15')).rejects.toMatchObject({ code: '42501' });
  });
});
