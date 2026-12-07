// Regras puras do login por código (sem React e sem rede), testadas em tests/login.test.ts.

export type Papel = 'gestor' | 'diretoria' | 'brincante';
export type Area = 'diretoria' | 'brincante';

/** Forma mínima dos erros do Supabase Auth que interessam à tela. */
export type ErroAuth = { status?: number; code?: string; name?: string };

export function normalizarEmail(texto: string): string {
  return texto.trim().toLowerCase();
}

export function emailValido(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function codigoValido(codigo: string): boolean {
  return /^\d{6}$/.test(codigo);
}

const SEM_CONEXAO = 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
const MUITAS_TENTATIVAS = 'Muitas tentativas. Aguarde um minuto e tente de novo.';

function erroComum(erro: ErroAuth): string | null {
  if (erro.name === 'AuthRetryableFetchError' || erro.status === 0) return SEM_CONEXAO;
  if (erro.status === 429) return MUITAS_TENTATIVAS;
  return null;
}

/**
 * Mensagem única para e-mail não cadastrado e outros erros: não revelamos quais
 * e-mails existem (o próprio Supabase não distingue esses casos).
 */
export function mensagemErroEnvio(erro: ErroAuth): string {
  return (
    erroComum(erro) ??
    'Não conseguimos enviar o código. Confira se este é o e-mail cadastrado pela tesouraria.'
  );
}

export function mensagemErroCodigo(erro: ErroAuth): string {
  return erroComum(erro) ?? 'Código inválido ou expirado. Confira o e-mail ou peça um novo código.';
}

/** Gestor e Diretoria ativos usam a área da Diretoria; os demais, a do brincante. */
export function areaDoPapel(pessoa: { papel: Papel; ativo: boolean } | null): Area | null {
  if (!pessoa) return null;
  return pessoa.ativo && pessoa.papel !== 'brincante' ? 'diretoria' : 'brincante';
}

/**
 * Quem grava: só o gestor ativo. É a mesma regra de public.is_gestor() no banco, que
 * recusa os outros de qualquer forma; aqui ela só decide o que a tela mostra.
 */
export function ehGestor(pessoa: { papel: Papel; ativo: boolean } | null): boolean {
  return pessoa?.papel === 'gestor' && pessoa.ativo;
}
