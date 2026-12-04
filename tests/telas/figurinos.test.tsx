import { fireEvent, render, screen } from '@testing-library/react-native';

import Figurinos from '@/app/(diretoria)/figurinos/index';
import { useSessao } from '@/data/auth';
import { useTipos } from '@/data/tipos';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockIr, back: jest.fn() }) }));
jest.mock('@/data/tipos', () => ({ useTipos: jest.fn() }));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const TIPOS = [
  { id: 't1', nome: 'Dama', valorFixadoCentavos: null },
  { id: 't2', nome: 'Noiva', valorFixadoCentavos: 25000 },
];

function comPapel(papel: 'gestor' | 'diretoria') {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'p', nome: 'X', papel, ativo: true } } as never);
}

beforeEach(() => {
  mockIr.mockClear();
  jest.mocked(useTipos).mockReturnValue({ isPending: false, isError: false, data: TIPOS } as never);
});

it('Diretoria vê os tipos e o valor de cada um, sem poder editar', async () => {
  comPapel('diretoria');
  await render(<Figurinos />);

  expect(screen.getByText('Dama')).toBeOnTheScreen();
  expect(screen.getByText('Valor calculado pelo rateio')).toBeOnTheScreen();
  expect(screen.getByText('Valor fixado: R$ 250,00')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Novo tipo' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Dama/ })).toBeNull();
});

it('gestor cria e edita tipos', async () => {
  comPapel('gestor');
  await render(<Figurinos />);

  await fireEvent.press(screen.getByRole('button', { name: 'Novo tipo' }));
  expect(mockIr).toHaveBeenLastCalledWith('/figurinos/editar');

  await fireEvent.press(screen.getByRole('button', { name: /Noiva/ }));
  expect(mockIr).toHaveBeenLastCalledWith({ pathname: '/figurinos/editar', params: { id: 't2' } });
});

it('sem tipos, explica o que fazer', async () => {
  comPapel('gestor');
  jest.mocked(useTipos).mockReturnValue({ isPending: false, isError: false, data: [] } as never);
  await render(<Figurinos />);

  expect(screen.getByText(/Nenhum tipo cadastrado/)).toBeOnTheScreen();
});
