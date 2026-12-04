// Como o app interpreta as respostas do Supabase ao cadastrar e ao mudar papel.
import { FunctionsHttpError } from '@supabase/supabase-js';

import { cadastrar, ErroCadastro, mudarPapel } from '@/data/pessoas';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn(), functions: { invoke: jest.fn() } } }));

/** Simula supabase.from('pessoas').update(...).eq(...).select(...) devolvendo `resposta`. */
function respostaDoUpdate(resposta: { data: unknown; error: unknown }) {
  const cadeia = { update: () => cadeia, eq: () => cadeia, select: async () => resposta };
  jest.mocked(supabase.from).mockReturnValue(cadeia as never);
}

describe('mudarPapel', () => {
  it('quando a RLS não altera nenhuma linha, avisa que não tem permissão', async () => {
    respostaDoUpdate({ data: [], error: null });
    await expect(mudarPapel({ id: '1', papel: 'gestor' })).rejects.toThrow(
      'Você não tem permissão para mudar papéis.',
    );
  });

  it('quando o banco impede ficar sem gestor, explica o motivo', async () => {
    respostaDoUpdate({ data: null, error: { code: 'P0001', message: 'Não é possível ficar sem nenhum gestor ativo' } });
    await expect(mudarPapel({ id: '1', papel: 'brincante' })).rejects.toThrow(/nenhum gestor ativo/);
  });

  it('quando uma linha muda, termina sem erro', async () => {
    respostaDoUpdate({ data: [{ id: '1' }], error: null });
    await expect(mudarPapel({ id: '1', papel: 'diretoria' })).resolves.toBeUndefined();
  });
});

describe('cadastrar', () => {
  it('lê o código de erro da Edge Function e mostra a mensagem certa', async () => {
    const resposta = Response.json(
      { error: { code: 'EMAIL_JA_CADASTRADO', message: 'x' } },
      { status: 409 },
    );
    jest.mocked(supabase.functions.invoke).mockResolvedValue({
      data: null,
      error: new FunctionsHttpError(resposta),
    } as never);

    const erro = await cadastrar({ nome: 'Ana', email: 'ana@gmail.com', papel: 'brincante' }).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroCadastro);
    expect(erro.codigo).toBe('EMAIL_JA_CADASTRADO');
    expect(erro.message).toBe('Já existe uma pessoa com este e-mail.');
  });

  it('sem conseguir ler o corpo do erro, usa a mensagem genérica', async () => {
    jest.mocked(supabase.functions.invoke).mockResolvedValue({
      data: null,
      error: new FunctionsHttpError(new Response('não é json', { status: 500 })),
    } as never);

    const erro = await cadastrar({ nome: 'Ana', email: 'ana@gmail.com', papel: 'brincante' }).catch((e) => e);
    expect(erro.message).toBe('Não foi possível cadastrar agora. Tente de novo.');
  });

  it('devolve a pessoa criada', async () => {
    const pessoa = { id: '9', nome: 'Ana', email: 'ana@gmail.com', papel: 'brincante', ativo: true };
    jest.mocked(supabase.functions.invoke).mockResolvedValue({ data: { pessoa }, error: null } as never);
    await expect(cadastrar({ nome: 'Ana', email: 'ana@gmail.com', papel: 'brincante' })).resolves.toEqual(pessoa);
  });
});
