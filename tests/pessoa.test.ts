import {
  esquemaNovaPessoa,
  mensagemErroCadastro,
  mensagemErroPapel,
  padraoBusca,
  ROTULO_PAPEL,
} from '@/lib/pessoa';

describe('esquemaNovaPessoa', () => {
  it('limpa espaços e põe o e-mail em minúsculas', () => {
    const r = esquemaNovaPessoa.parse({ nome: '  Ana Souza ', email: ' Ana@Gmail.COM ', papel: 'brincante' });
    expect(r).toEqual({ nome: 'Ana Souza', email: 'ana@gmail.com', papel: 'brincante' });
  });

  it('exige nome', () => {
    const r = esquemaNovaPessoa.safeParse({ nome: '   ', email: 'ana@gmail.com', papel: 'brincante' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ path: ['nome'], message: 'Informe o nome.' });
  });

  it('limita o nome a 120 caracteres', () => {
    const r = esquemaNovaPessoa.safeParse({ nome: 'a'.repeat(121), email: 'ana@gmail.com', papel: 'brincante' });
    expect(r.error?.issues[0]).toMatchObject({ path: ['nome'], message: 'Use até 120 caracteres.' });
  });

  it('recusa e-mail inválido', () => {
    const r = esquemaNovaPessoa.safeParse({ nome: 'Ana', email: 'ana@', papel: 'brincante' });
    expect(r.error?.issues[0]).toMatchObject({ path: ['email'], message: 'E-mail inválido.' });
  });

  it('só aceita os três papéis', () => {
    const r = esquemaNovaPessoa.safeParse({ nome: 'Ana', email: 'ana@gmail.com', papel: 'admin' });
    expect(r.error?.issues[0]).toMatchObject({ path: ['papel'], message: 'Escolha um papel.' });
  });
});

describe('ROTULO_PAPEL', () => {
  it('nomeia os papéis como a quadrilha fala', () => {
    expect(ROTULO_PAPEL).toEqual({ gestor: 'Gestor', diretoria: 'Diretoria (consulta)', brincante: 'Brincante' });
  });
});

describe('mensagemErroCadastro', () => {
  it('traduz os códigos da Edge Function', () => {
    expect(mensagemErroCadastro('EMAIL_JA_CADASTRADO')).toBe('Já existe uma pessoa com este e-mail.');
    expect(mensagemErroCadastro('SEM_PERMISSAO')).toBe('Só gestores podem cadastrar pessoas.');
    expect(mensagemErroCadastro('DADOS_INVALIDOS')).toBe('Confira nome, e-mail e papel.');
    expect(mensagemErroCadastro('NAO_AUTENTICADO')).toBe('Sua sessão expirou. Entre de novo.');
  });

  it('tem uma mensagem genérica para o resto', () => {
    expect(mensagemErroCadastro('ERRO_INTERNO')).toBe('Não foi possível cadastrar agora. Tente de novo.');
    expect(mensagemErroCadastro(undefined)).toBe('Não foi possível cadastrar agora. Tente de novo.');
  });
});

describe('mensagemErroPapel', () => {
  it('explica o bloqueio de ficar sem gestor', () => {
    expect(mensagemErroPapel({ code: 'P0001' })).toMatch(/nenhum gestor ativo/);
  });

  it('tem uma mensagem genérica para o resto', () => {
    expect(mensagemErroPapel({ code: '42501' })).toBe('Não foi possível mudar o papel. Tente de novo.');
  });
});

describe('padraoBusca', () => {
  it('sem texto, não filtra', () => {
    expect(padraoBusca('   ')).toBeNull();
  });

  it('procura o trecho em qualquer parte do nome', () => {
    expect(padraoBusca(' mar ')).toBe('%mar%');
  });

  it('trata % e _ digitados como texto, não como curinga', () => {
    expect(padraoBusca('50%_a')).toBe('%50\\%\\_a%');
  });

  it('remove * (o PostgREST trocaria por curinga % antes do banco)', () => {
    expect(padraoBusca('ma*ria')).toBe('%maria%');
    expect(padraoBusca(' * ')).toBeNull();
  });
});
