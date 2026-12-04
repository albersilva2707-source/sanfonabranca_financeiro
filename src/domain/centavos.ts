// Conferência compartilhada pelas regras de dinheiro do domínio.

export function exigirCentavos(valor: number): void {
  if (!Number.isSafeInteger(valor) || valor < 0) {
    throw new Error(`Valor deve ser em centavos inteiros, não negativo: ${valor}`);
  }
}
