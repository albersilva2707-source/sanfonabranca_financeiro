import { fireEvent, render, screen } from '@testing-library/react-native';

import Gastos from '@/app/(diretoria)/gastos/index';
import { useSessao } from '@/data/auth';
import { useGastos } from '@/data/gastos';
import { useTipos } from '@/data/tipos';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockIr, back: jest.fn() }) }));
jest.mock('@/data/gastos', () => ({ useGastos: jest.fn() }));
jest.mock('@/data/tipos', () => ({ useTipos: jest.fn() }));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const GASTOS = [
  {
    id: 'g1',
    descricao: 'Cetim',
    categoria: 'material',
    valorCentavos: 150000,
    data: '2026-05-02',
    extra: false,
    tipoFigurinoId: 't1',
    quantidade: null,
    valorUnitarioCentavos: null,
    tipo: { nome: 'Dama' },
    criadoPor: { nome: 'Tesoureiro' },
    estornadoEm: null,
    motivoEstorno: null,
    estornadoPor: null,
  },
  {
    id: 'g2',
    descricao: 'Gasolina',
    categoria: 'combustivel',
    valorCentavos: 8050,
    data: '2026-06-10',
    extra: true,
    tipoFigurinoId: null,
    quantidade: null,
    valorUnitarioCentavos: null,
    tipo: null,
    criadoPor: { nome: 'Tesoureiro' },
    estornadoEm: '2026-06-11T10:00:00+00:00',
    motivoEstorno: 'Lançado em dobro',
    estornadoPor: { nome: 'Tesoureiro' },
  },
];

function comPapel(papel: 'gestor' | 'diretoria') {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'p', papel, ativo: true } } as never);
}

function comGastos(lista: unknown[]) {
  jest.mocked(useGastos).mockReturnValue({
    isPending: false,
    isError: false,
    data: { pages: [lista] },
    hasNextPage: false,
    isFetchingNextPage: false,
  } as never);
}

beforeEach(() => {
  mockIr.mockClear();
  jest.mocked(useGastos).mockClear();
  jest.mocked(useTipos).mockReturnValue({
    isPending: false,
    isError: false,
    data: [{ id: 't1', nome: 'Dama', valorFixadoCentavos: null }],
  } as never);
  comGastos(GASTOS);
});

it('Diretoria vê os gastos com valor, data, categoria e figurino, sem poder lançar', async () => {
  comPapel('diretoria');
  await render(<Gastos />);

  expect(screen.getByText('Cetim')).toBeOnTheScreen();
  expect(screen.getByText('R$ 1.500,00')).toBeOnTheScreen();
  expect(screen.getByText('02/05/2026 · Material · Dama')).toBeOnTheScreen();
  expect(screen.getByText('10/06/2026 · Combustível · Despesa geral')).toBeOnTheScreen();
  expect(screen.getByText('GASTO EXTRA')).toBeOnTheScreen();
  expect(screen.getByText('ESTORNADO · Lançado em dobro')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Lançar gasto' })).toBeNull();
});

it('gestor abre o lançamento', async () => {
  comPapel('gestor');
  await render(<Gastos />);

  await fireEvent.press(screen.getByRole('button', { name: 'Lançar gasto' }));
  expect(mockIr).toHaveBeenCalledWith('/gastos/novo');
});

it('filtra por categoria e por figurino no servidor', async () => {
  comPapel('diretoria');
  await render(<Gastos />);
  expect(useGastos).toHaveBeenLastCalledWith({ categoria: undefined, tipoId: undefined, situacao: undefined });

  await fireEvent.press(screen.getByRole('radio', { name: 'Combustível' }));
  expect(useGastos).toHaveBeenLastCalledWith({ categoria: 'combustivel', tipoId: undefined, situacao: undefined });

  await fireEvent.press(screen.getByRole('radio', { name: 'Dama' }));
  expect(useGastos).toHaveBeenLastCalledWith({ categoria: 'combustivel', tipoId: 't1', situacao: undefined });

  await fireEvent.press(screen.getByRole('radio', { name: 'Estornados' }));
  expect(useGastos).toHaveBeenLastCalledWith({ categoria: 'combustivel', tipoId: 't1', situacao: 'estornados' });

  await fireEvent.press(screen.getAllByRole('radio', { name: 'Todas' })[0]);
  expect(useGastos).toHaveBeenLastCalledWith({ categoria: undefined, tipoId: 't1', situacao: 'estornados' });
});

it('sem resultado no filtro, diz isso', async () => {
  comPapel('diretoria');
  comGastos([]);
  await render(<Gastos />);

  expect(screen.getByText('Nenhum gasto lançado ainda.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('radio', { name: 'Material' }));
  expect(screen.getByText('Nenhum gasto com estes filtros.')).toBeOnTheScreen();
});

it('tocar num gasto abre o detalhe', async () => {
  comPapel('diretoria');
  await render(<Gastos />);

  await fireEvent.press(screen.getByRole('button', { name: /^Cetim/ }));
  expect(mockIr).toHaveBeenCalledWith({ pathname: '/gastos/[id]', params: { id: 'g1' } });
});