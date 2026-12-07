// Regras de tela das rifas (testadas em tests/rifa.test.ts). Gravar é pelas RPCs
// lancar_venda_rifa, trocar_beneficiarios e estornar_venda_rifa; a soma da divisão é
// conferida aqui e de novo no banco.
import { z } from 'zod';

import { dividirIgualmente, faltaNaDivisao } from '@/domain/divisao';

import { formatarReais, lerReais, MAXIMO_CENTAVOS } from './money';
import { valorParaCampo } from './tipo';

export const esquemaRifa = z.object({ nome: z.string(), valor: z.string() }).transform((campos, ctx) => {
  const erro = (campo: string, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });
  const nome = campos.nome.trim();
  const valor = lerReais(campos.valor);
  let valido = true;
  if (nome.length < 3 || nome.length > 60) {
    erro('nome', 'Informe o nome (3 a 60 caracteres).');
    valido = false;
  }
  if (valor === null || valor > MAXIMO_CENTAVOS) {
    erro('valor', 'Valor inválido. Exemplo: 10 ou 2,50.');
    valido = false;
  } else if (valor === 0) {
    erro('valor', 'O bilhete tem que valer mais que zero.');
    valido = false;
  }
  if (!valido || valor === null) return z.NEVER;
  return { nome, valorBilheteCentavos: valor };
});

export type CamposRifa = z.input<typeof esquemaRifa>;
export type DadosRifa = z.output<typeof esquemaRifa>;

/** Uma linha da divisão como está no formulário. */
export type ParteTexto = { pessoaId: string; nome: string; valor: string };
export type Parte = { pessoaId: string; valorCentavos: number };

const MAXIMO_BILHETES = 10000;

function lerBilhetes(texto: string): number | null {
  if (!/^\d{1,5}$/.test(texto.trim())) return null;
  const n = Number(texto.trim());
  return n >= 1 && n <= MAXIMO_BILHETES ? n : null;
}

/** Confere as partes contra o total; devolve a divisão em centavos ou a mensagem de erro. */
function lerDivisao(totalCentavos: number, partes: ParteTexto[]): Parte[] | string {
  if (partes.length === 0) return 'Escolha pelo menos uma pessoa.';
  const divisao: Parte[] = [];
  for (const parte of partes) {
    const valor = lerReais(parte.valor);
    if (valor === null || valor === 0 || valor > MAXIMO_CENTAVOS) {
      return `Confira o valor de ${parte.nome} (maior que zero).`;
    }
    divisao.push({ pessoaId: parte.pessoaId, valorCentavos: valor });
  }
  const falta = faltaNaDivisao(
    totalCentavos,
    divisao.map((p) => p.valorCentavos),
  );
  if (falta !== 0) {
    return `A divisão soma ${formatarReais(totalCentavos - falta)}; tem que ser ${formatarReais(totalCentavos)}.`;
  }
  return divisao;
}

export type DestinoVenda = 'vendedor' | 'dividir';

/** Venda de rifa lançada pelo vendedor já escolhido; divisao null = tudo para quem vendeu. */
export function esquemaVenda(rifas: readonly { id: string; valorBilheteCentavos: number }[]) {
  return z
    .object({
      rifaId: z.string().optional(),
      quantidade: z.string(),
      destino: z.string().optional(),
      partes: z.array(z.object({ pessoaId: z.string(), nome: z.string(), valor: z.string() })),
    })
    .transform((campos, ctx) => {
      const erro = (campo: string, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });
      const rifa = rifas.find((r) => r.id === campos.rifaId);
      const quantidade = lerBilhetes(campos.quantidade);
      let valido = true;
      if (!rifa) {
        erro('rifaId', 'Escolha a rifa.');
        valido = false;
      }
      if (quantidade === null) {
        erro('quantidade', 'Informe quantos bilhetes (1 a 10.000).');
        valido = false;
      }
      if (campos.destino !== 'vendedor' && campos.destino !== 'dividir') {
        erro('destino', 'Escolha quem recebe o crédito.');
        valido = false;
      }
      if (!valido || !rifa || quantidade === null) return z.NEVER;
      if (campos.destino === 'vendedor') return { rifaId: rifa.id, quantidade, divisao: null };

      const divisao = lerDivisao(rifa.valorBilheteCentavos * quantidade, campos.partes);
      if (typeof divisao === 'string') {
        erro('partes', divisao);
        return z.NEVER;
      }
      return { rifaId: rifa.id, quantidade, divisao };
    });
}

export type CamposVenda = z.input<ReturnType<typeof esquemaVenda>>;
export type DadosVenda = z.output<ReturnType<typeof esquemaVenda>>;

/** Nova divisão de uma venda já lançada (troca de beneficiários). */
export function esquemaTroca(totalCentavos: number) {
  return z
    .object({ partes: z.array(z.object({ pessoaId: z.string(), nome: z.string(), valor: z.string() })) })
    .transform((campos, ctx) => {
      const divisao = lerDivisao(totalCentavos, campos.partes);
      if (typeof divisao === 'string') {
        ctx.addIssue({ code: 'custom', path: ['partes'], message: divisao });
        return z.NEVER;
      }
      return { divisao };
    });
}

export type CamposTroca = z.input<ReturnType<typeof esquemaTroca>>;
export type DadosTroca = z.output<ReturnType<typeof esquemaTroca>>;

/** Atalho "dividir igualmente": preenche os campos; sem como dividir, devolve como está. */
export function partesIguais(totalCentavos: number, partes: ParteTexto[]): ParteTexto[] {
  if (partes.length === 0 || partes.length > totalCentavos) return partes;
  const valores = dividirIgualmente(totalCentavos, partes.length);
  return partes.map((parte, i) => ({ ...parte, valor: valorParaCampo(valores[i]) }));
}

/** "5 bilhetes × R$ 10,00 = R$ 50,00", ou null enquanto a quantidade não vale. */
export function textoTotalVenda(quantidadeTexto: string, valorBilheteCentavos: number): string | null {
  const quantidade = lerBilhetes(quantidadeTexto);
  if (quantidade === null) return null;
  const bilhetes = quantidade === 1 ? '1 bilhete' : `${quantidade} bilhetes`;
  return `${bilhetes} × ${formatarReais(valorBilheteCentavos)} = ${formatarReais(quantidade * valorBilheteCentavos)}`;
}

/** Total da venda em centavos, ou null enquanto a quantidade não vale. */
export function totalDaVenda(quantidadeTexto: string, valorBilheteCentavos: number): number | null {
  const quantidade = lerBilhetes(quantidadeTexto);
  return quantidade === null ? null : quantidade * valorBilheteCentavos;
}

const ERROS_RIFA: Record<string, string> = {
  '23505': 'Já existe uma rifa com esse nome.',
  QFE13: 'Esta rifa já tem venda: o valor do bilhete não muda.',
  '42501': 'Só gestores podem alterar rifas.',
};

export function mensagemErroRifa(erro: { code?: string }): string {
  return (erro.code && ERROS_RIFA[erro.code]) || 'Não foi possível salvar a rifa. Tente de novo.';
}

const ERROS_VENDA: Record<string, string> = {
  QFE14: 'A soma da divisão tem que ser igual ao valor da venda.',
  QFE15: 'Pessoa inativa não entra em venda de rifa.',
  QFE01: 'Esta venda foi estornada.',
  QFE02: 'Rifa, venda ou pessoa não encontrada.',
  '42501': 'Só gestores podem lançar vendas de rifa.',
  '22023': 'Confira a quantidade e a divisão.',
};

export function mensagemErroVenda(erro: { code?: string }): string {
  return (erro.code && ERROS_VENDA[erro.code]) || 'Não foi possível salvar a venda. Tente de novo.';
}

const ERROS_ESTORNO_VENDA: Record<string, string> = {
  QFE01: 'Esta venda já foi estornada.',
  '22023': 'Informe o motivo do estorno (3 a 200 caracteres).',
  '42501': 'Só gestores podem estornar.',
};

export function mensagemErroEstornoVenda(erro: { code?: string }): string {
  return (erro.code && ERROS_ESTORNO_VENDA[erro.code]) || 'Não foi possível estornar a venda. Tente de novo.';
}
