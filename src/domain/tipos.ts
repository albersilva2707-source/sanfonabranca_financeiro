// Tipos do domínio de rateio. Valores sempre em centavos inteiros.

/** Categorias de gasto da spec (sem acento, iguais ao enum do banco). */
export type Categoria = 'material' | 'transporte' | 'combustivel' | 'alimentacao' | 'outras';

export type TipoFigurino = {
  id: string;
  /** Valor cobrado fixado pelo gestor; null = cobra o valor calculado. */
  valorFixadoCentavos: number | null;
};

export type GastoRateio = {
  valorCentavos: number;
  categoria: Categoria;
  tipoId: string | null;
};

/** Quem tem figurino atribuído entra no rateio, ativo ou não. */
export type BrincanteRateio = { tipoId: string | null; ativo: boolean };

export type CustoTipo = {
  tipoId: string;
  quantidade: number;
  materiaisCentavos: number;
  /** Por brincante, arredondado para cima. */
  parteMaterialCentavos: number;
  /** Por brincante, arredondado para cima. */
  parteGeralCentavos: number;
  calculadoCentavos: number;
  cobradoCentavos: number;
  /** cobrado − calculado (diferença do valor fixado). */
  diferencaCentavos: number;
};

export type Rateio = {
  totalBrincantes: number;
  despesasGeraisCentavos: number;
  /** Parte das despesas gerais de cada brincante, arredondada para cima. */
  parteGeralCentavos: number;
  porTipo: Record<string, CustoTipo>;
  /** Gastos efetivamente divididos entre brincantes. */
  totalRateadoCentavos: number;
  /** Soma do valor calculado de todos os brincantes. */
  totalCalculadoCentavos: number;
  /** calculado − rateado: centavos que ficam no caixa por arredondar para cima. */
  sobraArredondamentoCentavos: number;
  /** Soma do que será cobrado (com valores fixados). */
  totalCobradoCentavos: number;
  /** Gastos sem ninguém para pagar (tipo sem brincantes, ou nenhum brincante). */
  naoRateadoCentavos: number;
};

// Saldo e parcelas -------------------------------------------------------------

/**
 * Tipos de lançamento do livro-caixa. Pagamento conta como "pago"; rifa, ajuda
 * braçal e isenção são abatimentos; estorno anula o lançamento em estornoDe.
 */
export type TipoLancamento = 'pagamento' | 'rifa' | 'ajuda_bracal' | 'isencao' | 'estorno';

export type Lancamento = {
  id: string;
  tipo: TipoLancamento;
  /** Ignorado no estorno e na isenção total. */
  valorCentavos: number;
  /** Só no estorno: o lançamento anulado. */
  estornoDe: string | null;
  /** Isenção total: zera o restante enquanto não for estornada (o valor não importa). */
  isencaoTotal: boolean;
};

export type Saldo = {
  debitoCentavos: number;
  /** Soma dos pagamentos. */
  pagoCentavos: number;
  /** Rifas + ajuda braçal + isenções (a isenção total vale o que faltava). */
  abatimentosCentavos: number;
  creditosCentavos: number;
  /** Nunca negativo. */
  restanteCentavos: number;
  /** O que passou do débito. */
  creditoAFavorCentavos: number;
  /** Tem isenção total válida. */
  isento: boolean;
};

export type Parcela = {
  id: string;
  numero: number;
  /** aaaa-mm-dd */
  vencimento: string;
  valorCentavos: number;
};

export type StatusParcela = 'aberta' | 'parcial' | 'paga' | 'atrasada';

export type ParcelaSituacao = Parcela & {
  /** Coberto por pagamentos (da mais antiga para a mais nova). */
  pagoCentavos: number;
  /** Coberto por abatimentos (das parcelas finais para as primeiras). */
  abatidoCentavos: number;
  restanteCentavos: number;
  status: StatusParcela;
};
