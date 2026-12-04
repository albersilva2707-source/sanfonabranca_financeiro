import { fireEvent, render, screen } from '@testing-library/react-native';

import EditarPessoa from '@/app/(diretoria)/usuarios/[id]';
import { useSessao } from '@/data/auth';
import { usePessoa, useSalvarPessoa } from '@/data/pessoas';
import { useTipos } from '@/data/tipos';

const mockVoltar = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockVoltar, push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
jest.mock('@/data/pessoas', () => ({ usePessoa: jest.fn(), useSalvarPessoa: jest.fn() }));
jest.mock('@/data/tipos', () => ({ useTipos: jest.fn() }));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const MARIA = {
  id: 'b1',
  nome: 'Maria',
  email: 'maria@gmail.com',
  papel: 'brincante',
  ativo: true,
  tipoFigurinoId: null as string | null,
};

function preparar(pessoa = MARIA) {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'g1', papel: 'gestor' }, recarregarPessoa: jest.fn() } as never);
  jest.mocked(usePessoa).mockReturnValue({ isPending: false, isError: false, data: pessoa } as never);
  jest.mocked(useTipos).mockReturnValue({
    isPending: false,
    isError: false,
    data: [
      { id: 't1', nome: 'Dama', valorFixadoCentavos: null },
      { id: 't2', nome: 'Noiva', valorFixadoCentavos: 25000 },
    ],
  } as never);
  const mutateAsync = jest.fn(async () => undefined);
  jest.mocked(useSalvarPessoa).mockReturnValue({ mutateAsync, isPending: false } as never);
  return mutateAsync;
}

beforeEach(() => mockVoltar.mockClear());

it('atribui um figurino e salva só o que mudou', async () => {
  const mutateAsync = preparar();
  await render(<EditarPessoa />);

  expect(screen.getByRole('radio', { name: /^Sem figurino/ })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();

  await fireEvent.press(screen.getByRole('radio', { name: /^Dama/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  expect(mutateAsync).toHaveBeenCalledWith({ id: 'b1', tipoFigurinoId: 't1' });
  expect(mockVoltar).toHaveBeenCalled();
});

it('tira o figurino e muda o papel numa só gravação', async () => {
  const mutateAsync = preparar({ ...MARIA, tipoFigurinoId: 't2' });
  await render(<EditarPessoa />);

  expect(screen.getByRole('radio', { name: /^Noiva/ })).toBeChecked();
  await fireEvent.press(screen.getByRole('radio', { name: /^Sem figurino/ }));
  await fireEvent.press(screen.getByRole('radio', { name: /^Diretoria/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  expect(mutateAsync).toHaveBeenCalledWith({ id: 'b1', papel: 'diretoria', tipoFigurinoId: null });
});
