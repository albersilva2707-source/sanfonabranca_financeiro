import { fireEvent, render, screen } from '@testing-library/react-native';

import DetalheTipo from '@/app/(diretoria)/figurinos/[id]';
import { useSessao } from '@/data/auth';
import { useBrincantesDoTipo, useCustoDoTipo, useGastos } from '@/data/gastos';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockIr, back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 't1' }),
  Stack: { Screen: () => null },
}));
jest.mock('@/data/gastos', () => ({
  useCustoDoTipo: jest.fn(),
  useBrincantesDoTipo: jest.fn(),
  useGastos: jest.fn(),
}));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

function preparar(papel: 'gestor' | 'diretoria', custo: object = {}) {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'p', papel, ativo: true } } as never);
  jest.mocked(useCustoDoTipo).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      tipoId: 't1',
      nome: 'Dama',
      quantidade: 10,
      materiaisCentavos: 150000,
      parteMaterialCentavos: 15000,
      parteGeralCentavos: 2000,
      calculadoCentavos: 17000,
      valorFixadoCentavos: null,
      cobradoCentavos: 17000,
      diferencaCentavos: 0,
      ...custo,
    },
  } as never);
  jest.mocked(useBrincantesDoTipo).mockReturnValue({
    isPending: false,
    isError: false,
    data: [
      { id: 'b1', nome: 'Ana', ativo: true },
      { id: 'b2', nome: 'Bia', ativo: false },
    ],
  } as never);
  jest.mocked(useGastos).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      pages: [
        [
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
        ],
      ],
    },
  } as never);
}

beforeEach(() => mockIr.mockClear());

it('mostra de onde vem o custo de cada um', async () => {
  preparar('diretoria');
  await render(<DetalheTipo />);

  expect(screen.getByText('R$ 1.500,00 ÷ 10 brincantes')).toBeOnTheScreen();
  expect(screen.getByText('R$ 150,00')).toBeOnTheScreen();
  expect(screen.getByText('R$ 20,00')).toBeOnTheScreen();
  expect(screen.getAllByText('R$ 170,00')).toHaveLength(2); // calculado e cobrado
  expect(screen.getByText('Bia (inativo)')).toBeOnTheScreen();
  expect(screen.getByText('Cetim')).toBeOnTheScreen();
  expect(useGastos).toHaveBeenCalledWith({ tipoId: 't1' });
  expect(screen.queryByRole('button', { name: 'Editar tipo' })).toBeNull();
});

it('com valor fixado, mostra o cobrado e a diferença', async () => {
  preparar('diretoria', { valorFixadoCentavos: 20000, cobradoCentavos: 20000, diferencaCentavos: 3000 });
  await render(<DetalheTipo />);

  expect(screen.getByText('R$ 200,00 (fixado)')).toBeOnTheScreen();
  expect(screen.getByText('Diferença para o calculado: R$ 30,00 a mais')).toBeOnTheScreen();
});

it('gestor edita o tipo a partir do detalhe', async () => {
  preparar('gestor');
  await render(<DetalheTipo />);

  await fireEvent.press(screen.getByRole('button', { name: 'Editar tipo' }));
  expect(mockIr).toHaveBeenCalledWith({ pathname: '/figurinos/editar', params: { id: 't1' } });
});

it('qualquer um da Diretoria abre o detalhe de quem usa o figurino', async () => {
  preparar('diretoria');
  await render(<DetalheTipo />);

  await fireEvent.press(screen.getByRole('button', { name: 'Bia (inativo)' }));
  expect(mockIr).toHaveBeenLastCalledWith({ pathname: '/brincantes/[id]', params: { id: 'b2' } });
});

it('Diretoria (consulta) não vê o botão de editar', async () => {
  preparar('diretoria');
  await render(<DetalheTipo />);

  expect(await screen.findByText('Custo de cada um')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Editar tipo' })).toBeNull();
});
