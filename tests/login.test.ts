import {
  areaDoPapel,
  codigoValido,
  ehGestor,
  emailValido,
  mensagemErroCodigo,
  mensagemErroEnvio,
  normalizarEmail,
} from '@/lib/login';

describe('normalizarEmail', () => {
  it('tira espaços e passa para minúsculas, como o cadastro guarda', () => {
    expect(normalizarEmail('  Maria.Silva@Gmail.COM ')).toBe('maria.silva@gmail.com');
  });
});

describe('emailValido', () => {
  it('aceita e-mail comum', () => {
    expect(emailValido('maria@gmail.com')).toBe(true);
  });

  it('recusa texto sem @, sem domínio ou com espaço', () => {
    expect(emailValido('')).toBe(false);
    expect(emailValido('maria')).toBe(false);
    expect(emailValido('maria@')).toBe(false);
    expect(emailValido('maria@gmail')).toBe(false);
    expect(emailValido('ma ria@gmail.com')).toBe(false);
  });
});

describe('codigoValido', () => {
  it('aceita exatamente 6 dígitos', () => {
    expect(codigoValido('012345')).toBe(true);
  });

  it('recusa menos ou mais de 6 dígitos e letras', () => {
    expect(codigoValido('12345')).toBe(false);
    expect(codigoValido('1234567')).toBe(false);
    expect(codigoValido('12a456')).toBe(false);
  });
});

describe('mensagemErroEnvio', () => {
  it('pede para esperar quando passa do limite de tentativas', () => {
    expect(mensagemErroEnvio({ status: 429 })).toMatch(/aguarde/i);
  });

  it('avisa falta de conexão quando o servidor não responde', () => {
    expect(mensagemErroEnvio({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/conexão/i);
  });

  it('não revela se o e-mail existe: mensagem única para os outros erros', () => {
    const naoCadastrado = mensagemErroEnvio({ status: 422, code: 'otp_disabled' });
    const outro = mensagemErroEnvio({ status: 400 });
    expect(naoCadastrado).toBe(outro);
    expect(naoCadastrado).toMatch(/cadastrado/i);
  });
});

describe('mensagemErroCodigo', () => {
  it('diz que o código está errado ou vencido', () => {
    expect(mensagemErroCodigo({ status: 403, code: 'otp_expired' })).toMatch(/inválido ou expirado/i);
  });

  it('pede para esperar quando passa do limite de tentativas', () => {
    expect(mensagemErroCodigo({ status: 429 })).toMatch(/aguarde/i);
  });

  it('avisa falta de conexão', () => {
    expect(mensagemErroCodigo({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/conexão/i);
  });
});

describe('areaDoPapel', () => {
  it('gestor e Diretoria ativos vão para a área da Diretoria', () => {
    expect(areaDoPapel({ papel: 'gestor', ativo: true })).toBe('diretoria');
    expect(areaDoPapel({ papel: 'diretoria', ativo: true })).toBe('diretoria');
  });

  it('brincante vai para a área do brincante, ativo ou não', () => {
    expect(areaDoPapel({ papel: 'brincante', ativo: true })).toBe('brincante');
    expect(areaDoPapel({ papel: 'brincante', ativo: false })).toBe('brincante');
  });

  it('gestor ou Diretoria inativos perdem a área da Diretoria', () => {
    expect(areaDoPapel({ papel: 'gestor', ativo: false })).toBe('brincante');
  });

  it('sem cadastro em pessoas não há área', () => {
    expect(areaDoPapel(null)).toBeNull();
  });
});

describe('ehGestor (o mesmo que public.is_gestor no banco)', () => {
  it('só o gestor ativo grava', () => {
    expect(ehGestor({ papel: 'gestor', ativo: true })).toBe(true);
  });

  it('gestor inativo, Diretoria (consulta) e brincante não gravam', () => {
    expect(ehGestor({ papel: 'gestor', ativo: false })).toBe(false);
    expect(ehGestor({ papel: 'diretoria', ativo: true })).toBe(false);
    expect(ehGestor({ papel: 'brincante', ativo: true })).toBe(false);
  });

  it('sem cadastro, não grava', () => {
    expect(ehGestor(null)).toBe(false);
  });
});
