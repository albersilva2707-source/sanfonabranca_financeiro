// Regras puras do cadastro de tipos de figurino (testadas em tests/tipo.test.ts).
import { z } from 'zod';

import { formatarReais, lerReais, MAXIMO_CENTAVOS } from './money';

export const esquemaTipo = z
  .object({
    nome: z.string().trim().min(1, 'Informe o nome.').max(60, 'Use até 60 caracteres.'),
    valorFixado: z.string(),
  })
  .transform((dados, ctx) => {
    if (!dados.valorFixado.trim()) return { nome: dados.nome, valorFixadoCentavos: null };
    const centavos = lerReais(dados.valorFixado);
    if (centavos === null || centavos > MAXIMO_CENTAVOS) {
      ctx.addIssue({
        code: 'custom',
        path: ['valorFixado'],
        message: centavos === null ? 'Valor inválido. Exemplo: 200 ou 199,90.' : 'Valor alto demais.',
      });
      return z.NEVER;
    }
    return { nome: dados.nome, valorFixadoCentavos: centavos };
  });

export type CamposTipo = z.input<typeof esquemaTipo>;
export type DadosTipo = z.output<typeof esquemaTipo>;

/** Valor fixado como o gestor digitaria ("1.200,50"); vazio quando não há. */
export function valorParaCampo(centavos: number | null): string {
  return centavos === null ? '' : formatarReais(centavos).replace('R$ ', '');
}

export function textoValorTipo(centavos: number | null): string {
  return centavos === null ? 'Valor calculado pelo rateio' : `Valor fixado: ${formatarReais(centavos)}`;
}

export function mensagemErroTipo(erro: { code?: string }): string {
  if (erro.code === '23505') return 'Já existe um tipo com este nome.';
  if (erro.code === '42501') return 'Só gestores podem alterar tipos de figurino.';
  if (erro.code === 'QFE04')
    return 'O rateio já foi fechado: o valor do figurino não muda mais. O nome ainda pode ser trocado.';
  return 'Não foi possível salvar o tipo. Tente de novo.';
}

/** "1 brincante", "10 brincantes". */
export function contarBrincantes(n: number): string {
  return n === 1 ? '1 brincante' : `${n} brincantes`;
}
