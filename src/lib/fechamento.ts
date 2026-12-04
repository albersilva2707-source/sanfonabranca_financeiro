// Regras de tela do fechamento do rateio (o fechamento em si é a RPC fechar_rateio).

export const PALAVRA_FECHAR = 'FECHAR';

/** O botão de fechar só libera depois de digitar FECHAR (espaços e minúsculas não atrapalham). */
export function confirmouFechamento(texto: string): boolean {
  return texto.trim().toUpperCase() === PALAVRA_FECHAR;
}

const ERROS_FECHAMENTO: Record<string, string> = {
  QFE04: 'O rateio já foi fechado.',
  QFE05: 'Ninguém tem figurino ainda. Atribua os figurinos antes de fechar.',
  '42501': 'Só gestores podem fechar o rateio.',
};

export function mensagemErroFechamento(erro: { code?: string }): string {
  return (erro.code && ERROS_FECHAMENTO[erro.code]) || 'Não foi possível fechar o rateio. Tente de novo.';
}
