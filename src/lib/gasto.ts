// Regras puras do lançamento de gastos (testadas em tests/gasto.test.ts).
import { z } from 'zod';

import type { Categoria } from '@/domain/tipos';

import { formatarReais, lerReais, MAXIMO_CENTAVOS } from './money';

export const CATEGORIAS = [
  'material',
  'transporte',
  'combustivel',
  'alimentacao',
  'outras',
] as const satisfies readonly Categoria[];

export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  material: 'Material',
  transporte: 'Transporte',
  combustivel: 'Combustível',
  alimentacao: 'Alimentação',
  outras: 'Outras despesas',
};

const doisDigitos = (n: number) => n.toString().padStart(2, '0');

/** "02/05/2026" → "2026-05-02" (formato do banco), ou null se a data não existe. */
export function lerData(texto: string): string | null {
  const partes = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto.trim());
  if (!partes) return null;
  const [dia, mes, ano] = partes.slice(1).map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  if (data.getUTCFullYear() !== ano || data.getUTCMonth() !== mes - 1 || data.getUTCDate() !== dia) return null;
  return `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`;
}

/** "2026-05-02" → "02/05/2026". */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** Data de um instante no fuso do celular, como dd/mm/aaaa. */
export function formatarDataLocal(instante: Date): string {
  return `${doisDigitos(instante.getDate())}/${doisDigitos(instante.getMonth() + 1)}/${instante.getFullYear()}`;
}

export function hojeNoCampo(agora = new Date()): string {
  return formatarDataLocal(agora);
}

/** 2.5 → "2,5" (quantidade guardada com até 3 casas). */
export function formatarQuantidade(quantidade: number): string {
  return Number(quantidade.toFixed(3)).toString().replace('.', ',');
}

/** Quantidade em milésimos ("2,5" → 2500), para fazer contas só com inteiros. */
export function lerQuantidade(texto: string): number | null {
  const partes = /^(\d+)(?:,(\d{1,3}))?$/.exec(texto.trim());
  if (!partes) return null;
  const milesimos = Number(partes[1]) * 1000 + Number((partes[2] ?? '').padEnd(3, '0'));
  return Number.isSafeInteger(milesimos) && milesimos > 0 ? milesimos : null;
}

/** Quantidade × valor unitário, arredondado como o round() do Postgres (meio para cima). */
export function totalPorQuantidade(quantidadeMilesimos: number, valorUnitarioCentavos: number): number {
  return Math.floor((quantidadeMilesimos * valorUnitarioCentavos + 500) / 1000);
}

const VALOR_INVALIDO = 'Valor inválido. Exemplo: 200 ou 199,90.';

const ehCategoria = (valor: string | undefined): valor is Categoria =>
  (CATEGORIAS as readonly string[]).includes(valor ?? '');

/**
 * Campos do formulário (texto) → gasto para o banco. Todas as regras ficam no
 * transform para que os erros de todos os campos apareçam de uma vez.
 */
export const esquemaGasto = z
  .object({
    descricao: z.string(),
    categoria: z.string().optional(),
    valor: z.string(),
    data: z.string(),
    tipoId: z.string(),
    quantidade: z.string(),
    valorUnitario: z.string(),
  })
  .transform((campos, ctx) => {
    let valido = true;
    const erro = (campo: string, message: string) => {
      ctx.addIssue({ code: 'custom', path: [campo], message });
      valido = false;
    };

    const descricao = campos.descricao.trim();
    if (!descricao) erro('descricao', 'Informe a descrição.');
    else if (descricao.length > 200) erro('descricao', 'Use até 200 caracteres.');

    const categoria = campos.categoria;
    if (!ehCategoria(categoria)) erro('categoria', 'Escolha a categoria.');

    const data = lerData(campos.data);
    if (!data) erro('data', 'Data inválida. Use dd/mm/aaaa.');

    // Quantidade e valor unitário: opcionais, mas sempre juntos.
    const temQuantidade = campos.quantidade.trim() !== '';
    const temUnitario = campos.valorUnitario.trim() !== '';
    let porQuantidade: { milesimos: number; unitario: number; total: number } | null = null;
    let quantidadeOk = true;
    if (temQuantidade || temUnitario) {
      const milesimos = temQuantidade ? lerQuantidade(campos.quantidade) : null;
      const unitario = temUnitario ? lerReais(campos.valorUnitario) : null;
      if (!temQuantidade) erro('quantidade', 'Informe também a quantidade.');
      else if (milesimos === null) erro('quantidade', 'Quantidade inválida.');
      if (!temUnitario) erro('valorUnitario', 'Informe também o valor unitário.');
      else if (unitario === null) erro('valorUnitario', VALOR_INVALIDO);
      if (milesimos !== null && unitario !== null) {
        porQuantidade = { milesimos, unitario, total: totalPorQuantidade(milesimos, unitario) };
      } else {
        quantidadeOk = false;
      }
    }

    let valorCentavos: number | null = null;
    if (campos.valor.trim() === '') {
      if (porQuantidade) valorCentavos = porQuantidade.total;
      else if (quantidadeOk) erro('valor', 'Informe o valor.');
    } else {
      valorCentavos = lerReais(campos.valor);
      if (valorCentavos === null) erro('valor', VALOR_INVALIDO);
      else if (porQuantidade && valorCentavos !== porQuantidade.total) {
        erro('valor', `O total não bate com quantidade × valor unitário (${formatarReais(porQuantidade.total)}).`);
      }
    }
    if (valorCentavos !== null && valorCentavos > MAXIMO_CENTAVOS) erro('valor', 'Valor alto demais.');
    if (valorCentavos === 0) erro('valor', 'O valor tem que ser maior que zero.');

    if (!valido || !ehCategoria(categoria) || data === null || valorCentavos === null) return z.NEVER;
    return {
      descricao,
      categoria,
      valorCentavos,
      data,
      tipoFigurinoId: campos.tipoId === '' ? null : campos.tipoId,
      quantidade: porQuantidade ? porQuantidade.milesimos / 1000 : null,
      valorUnitarioCentavos: porQuantidade ? porQuantidade.unitario : null,
    };
  });

export type CamposGasto = z.input<typeof esquemaGasto>;
export type NovoGasto = z.output<typeof esquemaGasto>;

export function mensagemErroGasto(erro: { code?: string }): string {
  if (erro.code === '42501') return 'Só gestores podem lançar gastos.';
  if (erro.code === '23503') return 'O tipo de figurino escolhido não existe mais.';
  return 'Não foi possível lançar o gasto. Tente de novo.';
}

export const esquemaEstorno = z.object({
  motivo: z.string().trim().min(3, 'Informe o motivo (pelo menos 3 letras).').max(200, 'Use até 200 caracteres.'),
});

export type DadosEstorno = z.output<typeof esquemaEstorno>;

const ERROS_ESTORNO: Record<string, string> = {
  QFE01: 'Este gasto já foi estornado.',
  QFE02: 'Gasto não encontrado.',
  '42501': 'Só gestores podem estornar gastos.',
  '22023': 'Informe o motivo do estorno (3 a 200 caracteres).',
};

export function mensagemErroEstorno(erro: { code?: string }): string {
  return (erro.code && ERROS_ESTORNO[erro.code]) || 'Não foi possível estornar. Tente de novo.';
}
