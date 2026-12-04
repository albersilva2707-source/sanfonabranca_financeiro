import { fireEvent, render, screen } from '@testing-library/react-native';

import Figurinos from '@/app/(diretoria)/figurinos/index';
import { useSessao } from '@/data/auth';
import { useCustosPorTipo, useResumoRateio } from '@/data/gastos';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockIr, back: jest.fn() }) }));
jest.mock('@/data/gastos', () => ({ useCustosPorTipo: jest.fn(), useResumoRateio: jest.fn() }));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const custo = (tipo: object) => ({
  quantidade: 0,
  materiaisCentavos: 0,
  parteMaterialCentavos: 0,
  parteGeralCentavos: 0,
  calculadoCentavos: 0,
  valorFixadoCentavos: null,
  cobradoCentavos: 0,
  diferencaCentavos: 0,
  ...tipo,
});

const CUSTOS = [
  custo({ tipoId: 't1', nome: 'Dama', quantidade: 10, calculadoCentavos: 17000, cobradoCentavos: 17000 }),
  custo({
    tipoId: 't2',
    nome: 'Noiva',
    quantidade: 1,
    calculadoCentavos: 23000,
    valorFixadoCentavos: 25000,
    cobradoCentavos: 25000,
    diferencaCentavos: 2000,
  }),
];

const RESUMO = {
  totalBrincantes: 40,
  despesasGeraisCentavos: 80000,
  parteGeralCentavos: 2000,
  totalRateadoCentavos: 230000,
  totalCalculadoCentavos: 230000,
  sobraArredondamentoCentavos: 0,
  totalCobradoCentavos: 232000,
  naoRateadoCentavos: 0,
};

function comPapel(papel: 'gestor' | 'diretoria') {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'p', nome: 'X', papel, ativo: true } } as never);
}

beforeEach(() => {
  mockIr.mockClear();
  jest.mocked(useCustosPorTipo).mockReturnValue({ isPending: false, isError: false, data: CUSTOS } as never);
  jest.mocked(useResumoRateio).mockReturnValue({ isPending: false, isError: false, data: RESUMO } as never);
});

it('Diretoria vê o custo de cada tipo e o resumo do rateio, sem poder criar tipos', async () => {
  comPapel('diretoria');
  await render(<Figurinos />);

  expect(screen.getByText('40 brincantes com figurino')).toBeOnTheScreen();
  expect(screen.getByText('Despesas gerais: R$ 800,00 (R$ 20,00 para cada um)')).toBeOnTheScreen();
  expect(screen.getByText('10 brincantes · custo R$ 170,00')).toBeOnTheScreen();
  expect(screen.getByText('1 brincante · custo R$ 230,00 · cobrado R$ 250,00 (fixado)')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Novo tipo' })).toBeNull();
});

it('qualquer um da Diretoria abre o detalhe do tipo; gestor também cria tipos', async () => {
  comPapel('gestor');
  await render(<Figurinos />);

  await fireEvent.press(screen.getByRole('button', { name: /^Noiva/ }));
  expect(mockIr).toHaveBeenLastCalledWith({ pathname: '/figurinos/[id]', params: { id: 't2' } });

  await fireEvent.press(screen.getByRole('button', { name: 'Novo tipo' }));
  expect(mockIr).toHaveBeenLastCalledWith('/figurinos/editar');
});

it('avisa quando há gasto sem ninguém para pagar', async () => {
  comPapel('diretoria');
  jest.mocked(useResumoRateio).mockReturnValue({
    isPending: false,
    isError: false,
    data: { ...RESUMO, naoRateadoCentavos: 5000 },
  } as never);
  await render(<Figurinos />);

  expect(screen.getByText(/R\$ 50,00 em gastos ainda não têm quem pague/)).toBeOnTheScreen();
});

it('sem tipos, explica o que fazer', async () => {
  comPapel('gestor');
  jest.mocked(useCustosPorTipo).mockReturnValue({ isPending: false, isError: false, data: [] } as never);
  await render(<Figurinos />);

  expect(screen.getByText(/Nenhum tipo cadastrado/)).toBeOnTheScreen();
});
