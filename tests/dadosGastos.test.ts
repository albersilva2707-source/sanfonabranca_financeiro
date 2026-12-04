// Como o app envia um gasto ao Supabase e interpreta a resposta.
import { estornarGasto, lancarGasto } from '@/data/gastos';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn() } }));

function respostaDoInsert(resposta: { data: unknown; error: unknown }) {
  const enviado: { linha?: unknown } = {};
  const cadeia = {
    insert: (linha: unknown) => Object.assign(enviado, { linha }) && cadeia,
    select: async () => resposta,
  };
  jest.mocked(supabase.from).mockReturnValue(cadeia as never);
  return enviado;
}

const GASTO = {
  descricao: 'Cetim',
  categoria: 'material' as const,
  valorCentavos: 833,
  data: '2026-05-02',
  tipoFigurinoId: 't1',
  quantidade: 2.5,
  valorUnitarioCentavos: 333,
};

it('envia o gasto com os nomes de coluna do banco (sem extra nem criado_por)', async () => {
  const enviado = respostaDoInsert({ data: [{ id: 'g1' }], error: null });
  await expect(lancarGasto(GASTO)).resolves.toBeUndefined();
  expect(enviado.linha).toEqual({
    descricao: 'Cetim',
    categoria: 'material',
    valor_centavos: 833,
    data: '2026-05-02',
    tipo_figurino_id: 't1',
    quantidade: 2.5,
    valor_unitario_centavos: 333,
  });
});

it('erro do banco vira mensagem para a tela', async () => {
  respostaDoInsert({ data: null, error: { code: '42501', message: 'new row violates row-level security policy' } });
  await expect(lancarGasto(GASTO)).rejects.toThrow('Só gestores podem lançar gastos.');
});

describe('estornarGasto', () => {
  it('chama a RPC com o id e o motivo', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: null } as never);
    await expect(estornarGasto({ id: 'g1', motivo: 'Valor errado' })).resolves.toBeUndefined();
    expect(supabase.rpc).toHaveBeenCalledWith('estornar_gasto', { p_gasto: 'g1', p_motivo: 'Valor errado' });
  });

  it('gasto já estornado vira mensagem para a tela', async () => {
    jest.mocked(supabase.rpc).mockResolvedValue({ data: null, error: { code: 'QFE01', message: 'x' } } as never);
    await expect(estornarGasto({ id: 'g1', motivo: 'Valor errado' })).rejects.toThrow('Este gasto já foi estornado.');
  });
});