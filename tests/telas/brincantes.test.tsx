import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Brincantes from '@/app/(diretoria)/brincantes/index';
import { useBrincantes } from '@/data/brincantes';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockIr }) }));
jest.mock('@/data/brincantes', () => ({ useBrincantes: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const base = { debitoCentavos: 17000, restanteCentavos: 0, creditoAFavorCentavos: 0, isento: false, ativo: true };
const BRINCANTES = [
  { ...base, pessoaId: 'b1', nome: 'Ana', restanteCentavos: 9000 },
  { ...base, pessoaId: 'b2', nome: 'Bia', ativo: false, restanteCentavos: 17000 },
  { ...base, pessoaId: 'b3', nome: 'Clara', creditoAFavorCentavos: 1000 },
  { ...base, pessoaId: 'b4', nome: 'Duda', isento: true },
];

const proximaPagina = jest.fn();

function comLista(itens: object[], extra: object = {}) {
  jest.mocked(useBrincantes).mockReturnValue({
    isPending: false,
    isError: false,
    data: { pages: [itens] },
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: proximaPagina,
    refetch: jest.fn(),
    ...extra,
  } as never);
}

beforeEach(() => {
  mockIr.mockClear();
  proximaPagina.mockClear();
  comLista(BRINCANTES);
});

it('mostra o saldo de cada um: quanto falta, quitado, a favor, isento e inativo', async () => {
  await render(<Brincantes />);

  expect(screen.getByRole('button', { name: 'Ana, falta R$ 90,00' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Bia, inativo, falta R$ 170,00' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Clara, quitado, R$ 10,00 a favor' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Duda, isento' })).toBeOnTheScreen();
});

it('abre o detalhe do brincante', async () => {
  await render(<Brincantes />);

  await fireEvent.press(screen.getByRole('button', { name: /^Ana/ }));
  expect(mockIr).toHaveBeenCalledWith({ pathname: '/brincantes/[id]', params: { id: 'b1' } });
});

it('busca pelo nome no servidor (depois de parar de digitar)', async () => {
  await render(<Brincantes />);
  expect(useBrincantes).toHaveBeenLastCalledWith('');

  await fireEvent.changeText(screen.getByLabelText('Buscar por nome'), 'mar');
  await waitFor(() => expect(useBrincantes).toHaveBeenLastCalledWith('mar'));
});

it('carrega mais ao chegar no fim', async () => {
  comLista(BRINCANTES, { hasNextPage: true });
  await render(<Brincantes />);

  await fireEvent(screen.getByTestId('lista-brincantes'), 'onEndReached');
  expect(proximaPagina).toHaveBeenCalled();
});

it('busca sem resultado diz o que foi buscado', async () => {
  comLista([]);
  await render(<Brincantes />);
  await fireEvent.changeText(screen.getByLabelText('Buscar por nome'), 'zé');

  expect(await screen.findByText('Ninguém encontrado com "zé".')).toBeOnTheScreen();
});

it('erro: mensagem e tentar de novo', async () => {
  const refetch = jest.fn();
  comLista([], { isError: true, data: undefined, refetch });
  await render(<Brincantes />);

  expect(screen.getByText('Não foi possível carregar os brincantes.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(refetch).toHaveBeenCalled();
});
