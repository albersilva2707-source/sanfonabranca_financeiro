import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Lancar from '@/app/(diretoria)/lancar';
import { useLancarPagamento, useSaldo } from '@/data/lancamentos';
import { useFigurinoDaPessoa } from '@/data/parcelas';
import { usePessoas } from '@/data/pessoas';

const mockVoltar = jest.fn();
let mockParametros: { pessoa?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockVoltar, push: jest.fn() }),
  useLocalSearchParams: () => mockParametros,
}));
jest.mock('@/data/lancamentos', () => ({ useLancarPagamento: jest.fn(), useSaldo: jest.fn() }));
jest.mock('@/data/parcelas', () => ({ useFigurinoDaPessoa: jest.fn() }));
jest.mock('@/data/pessoas', () => ({ usePessoas: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

let lancar: jest.Mock;

beforeEach(() => {
  mockVoltar.mockClear();
  mockParametros = {};
  lancar = jest.fn(async () => undefined);
  jest.mocked(useLancarPagamento).mockReturnValue({ mutateAsync: lancar, isPending: false } as never);
  jest.mocked(useFigurinoDaPessoa).mockReturnValue({
    isPending: false,
    isError: false,
    data: { id: 'b1', nome: 'Ana', ativo: true, valorFigurinoCentavos: 17000, tipo: { nome: 'Dama' } },
  } as never);
  jest.mocked(useSaldo).mockReturnValue({
    isPending: false,
    isError: false,
    data: { restanteCentavos: 9000 },
  } as never);
  jest.mocked(usePessoas).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      pages: [
        [
          { id: 'b1', nome: 'Ana', email: 'a@x', papel: 'brincante', ativo: true, tipoFigurinoId: 't1' },
          { id: 'b2', nome: 'Bia', email: 'b@x', papel: 'brincante', ativo: false, tipoFigurinoId: 't1' },
        ],
      ],
    },
  } as never);
});

it('vindo do detalhe, já mostra a pessoa e o que falta pagar, e lança o pagamento', async () => {
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);

  expect(screen.getByText('Ana')).toBeOnTheScreen();
  expect(screen.getByText('Falta pagar: R$ 90,00')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Valor do pagamento'), '80,00');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar pagamento' }));

  await waitFor(() => expect(lancar).toHaveBeenCalledWith({ pessoaId: 'b1', valorCentavos: 8000 }));
  expect(mockVoltar).toHaveBeenCalled();
});

it('sem pessoa escolhida, busca pelo nome e escolhe', async () => {
  await render(<Lancar />);

  expect(screen.queryByLabelText('Valor do pagamento')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Buscar pessoa pelo nome'), 'bi');
  expect(usePessoas).toHaveBeenLastCalledWith('bi');
  await fireEvent.press(screen.getByRole('button', { name: 'Bia (inativo)' }));

  expect(screen.getByLabelText('Valor do pagamento')).toBeOnTheScreen();
  expect(useFigurinoDaPessoa).toHaveBeenLastCalledWith('b2');
  await fireEvent.press(screen.getByRole('button', { name: 'Trocar pessoa' }));
  expect(screen.getByLabelText('Buscar pessoa pelo nome')).toBeOnTheScreen();
});

it('valor inválido mostra o erro e não lança', async () => {
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);

  await fireEvent.changeText(screen.getByLabelText('Valor do pagamento'), '0');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar pagamento' }));

  expect(await screen.findByText('O valor tem que ser maior que zero.')).toBeOnTheScreen();
  expect(lancar).not.toHaveBeenCalled();
});

it('recusa do banco aparece na tela e não volta', async () => {
  mockParametros = { pessoa: 'b1' };
  lancar.mockRejectedValue(new Error('Só gestores podem lançar pagamentos.'));
  await render(<Lancar />);

  await fireEvent.changeText(screen.getByLabelText('Valor do pagamento'), '80');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar pagamento' }));

  expect(await screen.findByText('Só gestores podem lançar pagamentos.')).toBeOnTheScreen();
  expect(mockVoltar).not.toHaveBeenCalled();
});
