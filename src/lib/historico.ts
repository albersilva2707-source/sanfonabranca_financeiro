// Regras de tela do histórico (testadas em tests/historico.test.ts): filtros de
// período e tipo, e os textos que ligam o estorno ao lançamento original.
import type { TipoLancamento } from '@/domain/tipos';

import { formatarDataLocal } from './gasto';
import { descreverLancamento } from './lancamento';
import { formatarReais } from './money';

export type Periodo = '7' | '30' | '90';

export const PERIODOS: readonly { valor: Periodo; titulo: string }[] = [
  { valor: '7', titulo: '7 dias' },
  { valor: '30', titulo: '30 dias' },
  { valor: '90', titulo: '90 dias' },
];

/** Meia-noite (no fuso do celular) do primeiro dia do período; hoje conta como um dia. */
export function inicioDoPeriodo(periodo: Periodo, agora = new Date()): string {
  const inicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - (Number(periodo) - 1));
  return inicio.toISOString();
}

export const TIPOS_FILTRO: readonly { valor: TipoLancamento; titulo: string }[] = [
  { valor: 'pagamento', titulo: 'Pagamento' },
  { valor: 'rifa', titulo: 'Rifa' },
  { valor: 'ajuda_bracal', titulo: 'Ajuda braçal' },
  { valor: 'isencao', titulo: 'Isenção' },
  { valor: 'estorno', titulo: 'Estorno' },
];

/** Os campos de vínculo que a view historico_lancamentos traz. */
export type Vinculo = {
  estornoDe: string | null;
  originalTipo: TipoLancamento | null;
  originalIsencaoTotal: boolean | null;
  originalValorCentavos: number | null;
  originalCriadoEm: string | null;
  estornoId: string | null;
  estornadoEm: string | null;
  estornadoPorNome: string | null;
  motivoEstorno: string | null;
};

const FEMININO: ReadonlySet<TipoLancamento> = new Set(['rifa', 'ajuda_bracal', 'isencao']);

/** O estorno diz o que estornou; o original estornado diz quando, por quem e por quê. */
export function textoVinculo(v: Vinculo): string | null {
  if (v.estornoDe && v.originalTipo && v.originalCriadoEm) {
    const nome = descreverLancamento({ tipo: v.originalTipo, isencaoTotal: Boolean(v.originalIsencaoTotal) });
    const valor = v.originalValorCentavos ? ` de ${formatarReais(v.originalValorCentavos)}` : '';
    const lancado = FEMININO.has(v.originalTipo) ? 'lançada' : 'lançado';
    return `Estorna: ${nome}${valor}, ${lancado} em ${formatarDataLocal(new Date(v.originalCriadoEm))}`;
  }
  if (v.estornoId && v.estornadoEm) {
    const por = v.estornadoPorNome ? ` por ${v.estornadoPorNome}` : '';
    const motivo = v.motivoEstorno ? `. Motivo: ${v.motivoEstorno}` : '';
    return `Estornado em ${formatarDataLocal(new Date(v.estornadoEm))}${por}${motivo}`;
  }
  return null;
}

/** Crédito de rifa: a rifa e quem vendeu (o vendedor só aparece para quem pode vê-lo). */
export function textoRifa(l: { rifaNome: string | null; vendedorNome: string | null }): string | null {
  if (!l.rifaNome) return null;
  return l.vendedorNome ? `${l.rifaNome} · vendida por ${l.vendedorNome}` : l.rifaNome;
}
