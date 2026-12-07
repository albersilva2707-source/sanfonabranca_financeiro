// Como o app interpreta as respostas do Supabase ao cadastrar e ao alterar uma pessoa.
import { FunctionsHttpError } from '@supabase/supabase-js';

import { cadastrar, ErroCadastro, salvarPessoa } from '@/data/pessoas';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn(), functions: { invoke: jest.fn() } } }));

/** Simula supabase.from('pessoas').update(...).eq(...).select(...) devolvendo `resposta`; guarda a linha enviada. */
function respostaDoUpdate(resposta: { data: unknown; error: unknown }) {
  const enviado: { linha?: unknown } = {};
  const cadeia = {
    update: (linha: unknown) => Object.assign(enviado, { linha }) && cadeia,
    eq: () => cadeia,
    select: async () => resposta,
  };
  jest.mocked(supabase.from).mockReturnValue(cadeia as never);
  return enviado;
}

describe('salvarPessoa', () => {
  it('quando a RLS não altera nenhuma linha, avisa que não tem permissão', async () => {
    respostaDoUpdate({ data: [], error: null });
    await expect(salvarPessoa({ id: '1', papel: 'gestor' })).rejects.toThrow(
      'Você não tem permissão para alterar pessoas.',
    );
  });

  it('quando o banco impede ficar sem gestor, explica o motivo', async () => {
    respostaDoUpdate({ data: null, error: { code: 'P0001', message: 'Não é possível ficar sem nenhum gestor ativo' } });
    await expect(salvarPessoa({ id: '1', papel: 'brincante' })).rejects.toThrow(/nenhum gestor ativo/);
  });

  it('inativar e reativar mandam só a coluna ativo', async () => {
    const inativar = respostaDoUpdate({ data: [{ id: '1' }], error: null });
    await salvarPessoa({ id: '1', ativo: false });
    expect(inativar.linha).toEqual({ ativo: false });

    const reativar = respostaDoUpdate({ data: [{ id: '1' }], error: null });
    await salvarPessoa({ id: '1', ativo: true });
    expect(reativar.linha).toEqual({ ativo: true });
  });

  it('quando uma linha muda, termina sem erro', async () => {
    respostaDoUpdate({ data: [{ id: '1' }], error: null });
    await expect(salvarPessoa({ id: '1', papel: 'diretoria' })).resolves.toBeUndefined();
  });

  it('envia só o que mudou, com os nomes de coluna do banco', async () => {
    const soTipo = respostaDoUpdate({ data: [{ id: '1' }], error: null });
    await salvarPessoa({ id: '1', tipoFigurinoId: 't1' });
    expect(soTipo.linha).toEqual({ tipo_figurino_id: 't1' });

    // mudar só o papel não pode apagar o figurino da pessoa
    const soPapel = respostaDoUpdate({ data: [{ id: '1' }], error: null });
    await salvarPessoa({ id: '1', papel: 'diretoria' });
    expect(soPapel.linha).toEqual({ papel: 'diretoria' });

    const tirarFigurino = respostaDoUpdate({ data: [{ id: '1' }], error: null });
    await salvarPessoa({ id: '1', papel: 'brincante', tipoFigurinoId: null });
    expect(tirarFigurino.linha).toEqual({ papel: 'brincante', tipo_figurino_id: null });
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
