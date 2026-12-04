import { fireEvent, render, screen, within } from '@testing-library/react-native';

import Relatorio from '@/app/(diretoria)/relatorio';
import { useGastos } from '@/data/gastos';
import { useRateio } from '@/data/rateio';
import { useRelatorio } from '@/data/relatorio';
import { montarRelatorio } from '@/lib/relatorio';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockIr, back: jest.fn() }),
}));
jest.mock('@/data/gastos', () => ({ useGastos: jest.fn() }));
jest.mock('@/data/relatorio', () => ({ useRelatorio: jest.fn() }));
jest.mock('@/data/rateio', () => ({ useRateio: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

// Exemplo da spec (critério 2c) + um gasto extra de R$ 100 depois do fechamento (critério 2b).
const RELATORIO = montarRelatorio(
  [
    { categoria: 'material', extra: false, quantidade: 2, totalCentavos: 150000, estornoPosFechamento: false },
    { categoria: 'outras', extra: false, quantidade: 1, totalCentavos: 10000, estornoPosFechamento: false },
    { categoria: 'alimentacao', extra: true, quantidade: 1, totalCentavos: 10000, estornoPosFechamento: false },
  ],
  { sobraArredondamentoCentavos: 2, naoRateadoCentavos: 0 },
);

// Rateio fechado: R$ 50 de material estornados depois (continuam no rateado congelado).
const RELATORIO_COM_ESTORNO = montarRelatorio(
  [
    { categoria: 'material', extra: false, quantidade: 2, totalCentavos: 150000, estornoPosFechamento: false },
    { categoria: 'material', extra: false, quantidade: 1, totalCentavos: 5000, estornoPosFechamento: true },
    { categoria: 'alimentacao', extra: true, quantidade: 1, totalCentavos: 10000, estornoPosFechamento: false },
  ],
  { sobraArredondamentoCentavos: 2, naoRateadoCentavos: 0 },
);

const EXTRA = {
  id: 'g9',
  descricao: 'Lanche do ensaio',
  categoria: 'alimentacao',
  valorCentavos: 10000,
  data: '2026-06-12',
  extra: true,
  tipoFigurinoId: null,
  quantidade: null,
  valorUnitarioCentavos: null,
  tipo: null,
  criadoPor: { nome: 'Tesoureiro' },
  estornadoEm: null,
  motivoEstorno: null,
  estornadoPor: null,
};

function comExtras(extras: object[]) {
  jest.mocked(useGastos).mockReturnValue({
    isPending: false,
    isError: false,
    data: { pages: [extras] },
    hasNextPage: false,
    isFetchingNextPage: false,
  } as never);
}

beforeEach(() => {
  mockIr.mockClear();
  jest.mocked(useRateio).mockReturnValue({ data: { fechadoEm: null, fechadoPor: null } } as never);
  jest.mocked(useRelatorio).mockReturnValue({
    isPending: false,
    isError: false,
    data: RELATORIO,
  } as never);
  comExtras([EXTRA]);
});

it('mostra o total por categoria, o total rateado, a sobra e o total geral', async () => {
  await render(<Relatorio />);

  expect(screen.getByLabelText('Material: 2 gastos, R$ 1.500,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Transporte: nenhum gasto, R$ 0,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Outras despesas: 1 gasto, R$ 100,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Total rateado: R$ 1.600,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Sobra de arredondamento: R$ 0,02')).toBeOnTheScreen();
  expect(screen.getByLabelText('Total de gastos extras: 1 gasto, R$ 100,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Total geral: R$ 1.700,00')).toBeOnTheScreen();
});

it('lista os GASTOS EXTRAS e abre o detalhe de cada um', async () => {
  await render(<Relatorio />);

  expect(jest.mocked(useGastos)).toHaveBeenCalledWith({
    extra: true,
    situacao: 'validos',
  });
  const item = screen.getByRole('button', {
    name: /^Lanche do ensaio, R\$ 100,00/,
  });
  expect(within(item).getByText('GASTO EXTRA')).toBeOnTheScreen();
  await fireEvent.press(item);
  expect(mockIr).toHaveBeenCalledWith({
    pathname: '/gastos/[id]',
    params: { id: 'g9' },
  });
});

it('sem gastos extras, diz isso', async () => {
  comExtras([]);
  await render(<Relatorio />);

  expect(screen.getByText('Nenhum gasto extra.')).toBeOnTheScreen();
});

it('avisa quando há gasto rateado sem ninguém para pagar', async () => {
  jest.mocked(useRelatorio).mockReturnValue({
    isPending: false,
    isError: false,
    data: { ...RELATORIO, naoRateadoCentavos: 5000 },
  } as never);
  await render(<Relatorio />);

  expect(screen.getByText(/R\$ 50,00 ainda não têm quem pague/)).toBeOnTheScreen();
});

it('com o rateio aberto, explica que gastos extras só existem depois do fechamento', async () => {
  comExtras([]);
  await render(<Relatorio />);

  expect(screen.getByText(/depois do fechamento do rateio/)).toBeOnTheScreen();
});

it('erro ao carregar oferece tentar de novo', async () => {
  const refetch = jest.fn();
  jest.mocked(useRelatorio).mockReturnValue({
    isPending: false,
    isError: true,
    data: undefined,
    refetch,
  } as never);
  await render(<Relatorio />);

  await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(refetch).toHaveBeenCalled();
});

it('estorno depois do fechamento aparece à parte e sai do total geral; o rateado continua o congelado', async () => {
  jest.mocked(useRelatorio).mockReturnValue({ isPending: false, isError: false, data: RELATORIO_COM_ESTORNO } as never);
  await render(<Relatorio />);

  expect(screen.getByLabelText('Material: 3 gastos, R$ 1.550,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Total rateado: R$ 1.550,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Estornado depois do fechamento: 1 gasto, −R$ 50,00')).toBeOnTheScreen();
  expect(screen.getByText(/já estava nos débitos/)).toBeOnTheScreen();
  expect(screen.getByLabelText('Total geral: R$ 1.600,00')).toBeOnTheScreen();
});

it('sem estorno depois do fechamento, a linha não aparece', async () => {
  await render(<Relatorio />);

  expect(screen.queryByLabelText(/Estornado depois do fechamento/)).toBeNull();
});
