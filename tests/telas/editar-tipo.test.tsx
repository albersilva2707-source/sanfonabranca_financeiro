import { fireEvent, render, screen } from '@testing-library/react-native';

import EditarTipo from '@/app/(diretoria)/figurinos/editar';
import { useSalvarTipo, useTipo } from '@/data/tipos';

const mockVoltar = jest.fn();
let mockParametros: { id?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockVoltar, push: jest.fn() }),
  useLocalSearchParams: () => mockParametros,
  Stack: { Screen: () => null },
}));
jest.mock('@/data/tipos', () => ({ useSalvarTipo: jest.fn(), useTipo: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

function salvarFalso(resultado: 'ok' | Error = 'ok') {
  const mutateAsync = jest.fn(async () => {
    if (resultado !== 'ok') throw resultado;
    return { id: 't1' };
  });
  jest.mocked(useSalvarTipo).mockReturnValue({ mutateAsync, isPending: false } as never);
  return mutateAsync;
}

beforeEach(() => {
  mockVoltar.mockClear();
  mockParametros = {};
  jest.mocked(useTipo).mockReturnValue({ isPending: false, isError: false, data: undefined } as never);
});

it('cria um tipo novo com valor fixado em centavos', async () => {
  const mutateAsync = salvarFalso();
  await render(<EditarTipo />);

  await fireEvent.changeText(screen.getByLabelText('Nome'), ' Noiva ');
  await fireEvent.changeText(screen.getByLabelText('Valor fixado (opcional)'), '250');
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  expect(mutateAsync).toHaveBeenCalledWith({ nome: 'Noiva', valorFixadoCentavos: 25000 });
  expect(mockVoltar).toHaveBeenCalled();
});

it('não envia valor que não é dinheiro', async () => {
  const mutateAsync = salvarFalso();
  await render(<EditarTipo />);

  await fireEvent.changeText(screen.getByLabelText('Nome'), 'Dama');
  await fireEvent.changeText(screen.getByLabelText('Valor fixado (opcional)'), '10.50');
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText('Valor inválido. Exemplo: 200 ou 199,90.')).toBeOnTheScreen();
  expect(mutateAsync).not.toHaveBeenCalled();
});

it('edita um tipo existente: mostra os dados e pode tirar o valor fixado', async () => {
  mockParametros = { id: 't1' };
  jest.mocked(useTipo).mockReturnValue({
    isPending: false,
    isError: false,
    data: { id: 't1', nome: 'Dama', valorFixadoCentavos: 120050 },
  } as never);
  const mutateAsync = salvarFalso();
  await render(<EditarTipo />);

  expect(screen.getByLabelText('Nome')).toHaveDisplayValue('Dama');
  expect(screen.getByLabelText('Valor fixado (opcional)')).toHaveDisplayValue('1.200,50');

  await fireEvent.changeText(screen.getByLabelText('Valor fixado (opcional)'), '');
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  expect(mutateAsync).toHaveBeenCalledWith({ id: 't1', nome: 'Dama', valorFixadoCentavos: null });
});

it('mostra o erro do servidor e fica na tela', async () => {
  salvarFalso(new Error('Já existe um tipo com este nome.'));
  await render(<EditarTipo />);

  await fireEvent.changeText(screen.getByLabelText('Nome'), 'Dama');
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Já existe um tipo com este nome.');
  expect(mockVoltar).not.toHaveBeenCalled();
});
