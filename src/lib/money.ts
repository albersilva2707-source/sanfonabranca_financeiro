// Dinheiro é sempre guardado em centavos inteiros (ver SPEC.md).
// Formatação manual, sem Intl, para dar o mesmo texto no Android, iPhone e Node.

/** Maior valor de uma coluna integer do Postgres, onde os centavos são guardados. */
export const MAXIMO_CENTAVOS = 2_147_483_647;

export function formatarReais(centavos: number): string {
  if (!Number.isSafeInteger(centavos)) {
    throw new Error(`Valor deve ser em centavos inteiros: ${centavos}`);
  }
  const sinal = centavos < 0 ? '-' : '';
  const absoluto = Math.abs(centavos);
  const reais = Math.floor(absoluto / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const resto = (absoluto % 100).toString().padStart(2, '0');
  return `${sinal}R$ ${reais},${resto}`;
}

// Reais: "1234" ou com milhar "1.234"; centavos opcionais com 1 ou 2 dígitos após a vírgula.
const FORMATO_REAIS = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

/** Lê o que o usuário digitou ("R$ 1.234,56") e devolve centavos, ou null se for inválido. */
export function lerReais(texto: string): number | null {
  const limpo = texto.trim().replace(/^R\$\s*/, '');
  const partes = FORMATO_REAIS.exec(limpo);
  if (!partes) return null;

  const reais = Number(partes[1].replaceAll('.', ''));
  const centavos = Number((partes[2] ?? '').padEnd(2, '0'));
  const total = reais * 100 + centavos;
  return Number.isSafeInteger(total) ? total : null;
}
