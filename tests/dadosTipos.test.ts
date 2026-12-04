// Como o app interpreta as respostas do Supabase ao salvar um tipo de figurino.
import { supabase } from '@/data/supabase';
import { salvarTipo } from '@/data/tipos';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn() } }));

type Resposta = { data: unknown; error: unknown };

/** Simula supabase.from('tipos_figurino').insert|update(...).eq(...).select(...) e guarda o que foi enviado. */
function respostaDoBanco(resposta: Resposta) {
  const enviado: { operacao?: string; linha?: unknown; id?: unknown } = {};
  const cadeia = {
    insert: (linha: unknown) => Object.assign(enviado, { operacao: 'insert', linha }) && cadeia,
    update: (linha: unknown) => Object.assign(enviado, { operacao: 'update', linha }) && cadeia,
    eq: (_coluna: string, id: unknown) => Object.assign(enviado, { id }) && cadeia,
    select: async () => resposta,
  };
  jest.mocked(supabase.from).mockReturnValue(cadeia as never);
  return enviado;
}

const DAMA = { id: 't1', nome: 'Dama', valorFixadoCentavos: 20000 };

describe('salvarTipo', () => {
  it('sem id, cria o tipo com os nomes de coluna do banco', async () => {
    const enviado = respostaDoBanco({ data: [DAMA], error: null });
    await expect(salvarTipo({ nome: 'Dama', valorFixadoCentavos: 20000 })).resolves.toEqual(DAMA);
    expect(enviado).toEqual({ operacao: 'insert', linha: { nome: 'Dama', valor_fixado_centavos: 20000 } });
  });

  it('com id, altera aquele tipo (e pode tirar o valor fixado)', async () => {
    const enviado = respostaDoBanco({ data: [{ ...DAMA, valorFixadoCentavos: null }], error: null });
    await salvarTipo({ id: 't1', nome: 'Dama', valorFixadoCentavos: null });
    expect(enviado).toEqual({ operacao: 'update', id: 't1', linha: { nome: 'Dama', valor_fixado_centavos: null } });
  });

  it('nome repetido vira mensagem amigável', async () => {
    respostaDoBanco({ data: null, error: { code: '23505', message: 'duplicate key' } });
    await expect(salvarTipo({ nome: 'dama', valorFixadoCentavos: null })).rejects.toThrow(
      'Já existe um tipo com este nome.',
    );
  });

  it('quando a RLS não altera nenhuma linha, avisa que não tem permissão', async () => {
    respostaDoBanco({ data: [], error: null });
    await expect(salvarTipo({ id: 't1', nome: 'Dama', valorFixadoCentavos: null })).rejects.toThrow(
      'Só gestores podem alterar tipos de figurino.',
    );
  });
});
