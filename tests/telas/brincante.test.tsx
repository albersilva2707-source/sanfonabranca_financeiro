import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import DetalheBrincante from '@/app/(diretoria)/brincantes/[id]';
import { useSessao } from '@/data/auth';
import { useAlterarVencimento, useFigurinoDaPessoa, useGerarParcelas, useParcelas } from '@/data/parcelas';
import { useRateio } from '@/data/rateio';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b1' }),
  Stack: { Screen: () => null },
}));
jest.mock('@/data/parcelas', () => ({
  useFigurinoDaPessoa: jest.fn(),
  useParcelas: jest.fn(),
  useGerarParcelas: jest.fn(),
  useAlterarVencimento: jest.fn(),
}));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/rateio', () => ({ useRateio: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const FECHADO = { fechadoEm: '2026-06-10T15:00:00-03:00', fechadoPor: null };
const ANA = { id: 'b1', nome: 'Ana', ativo: true, valorFigurinoCentavos: 17000, tipo: { nome: 'Dama' } };

// Parcelas no futuro distante: nenhuma atrasada, qualquer que seja a data do teste.
const PARCELAS = [
  { id: 'p1', numero: 1, vencimento: '2099-08-10', valorCentavos: 5666 },
  { id: 'p2', numero: 2, vencimento: '2099-09-10', valorCentavos: 5666 },
  { id: 'p3', numero: 3, vencimento: '2099-10-10', valorCentavos: 5668 },
];

let gerar: jest.Mock;
let alterar: jest.Mock;

function preparar({
  papel = 'gestor',
  pessoa = ANA,
  parcelas = [] as object[],
  rateio = FECHADO as object,
}: { papel?: 'gestor' | 'diretoria'; pessoa?: object; parcelas?: object[]; rateio?: object } = {}) {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'g', papel } } as never);
  jest.mocked(useRateio).mockReturnValue({ data: rateio } as never);
  jest.mocked(useFigurinoDaPessoa).mockReturnValue({ isPending: false, isError: false, data: pessoa } as never);
  jest.mocked(useParcelas).mockReturnValue({ isPending: false, isError: false, data: parcelas } as never);
}

beforeEach(() => {
  gerar = jest.fn(async () => undefined);
  alterar = jest.fn(async () => undefined);
  jest.mocked(useGerarParcelas).mockReturnValue({ mutateAsync: gerar, isPending: false } as never);
  jest.mocked(useAlterarVencimento).mockReturnValue({ mutateAsync: alterar, isPending: false } as never);
});

it('mostra o figurino e o valor congelado', async () => {
  preparar();
  await render(<DetalheBrincante />);

  expect(screen.getByText('Ana')).toBeOnTheScreen();
  expect(screen.getByText('Figurino: Dama · R$ 170,00 (congelado no fechamento)')).toBeOnTheScreen();
});

it('gestor parcela: vê a prévia e envia quantidade e data no formato do banco', async () => {
  preparar();
  await render(<DetalheBrincante />);

  await fireEvent.changeText(screen.getByLabelText('Quantidade de parcelas'), '3');
  await fireEvent.changeText(screen.getByLabelText('Vencimento da 1ª parcela'), '10/08/2026');
  expect(screen.getByText('2 × R$ 56,66 + 1 × R$ 56,68')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Gerar parcelas' }));

  await waitFor(() => expect(gerar).toHaveBeenCalledWith({ quantidade: 3, primeiroVencimento: '2026-08-10' }));
});

it('parcelamento inválido mostra o erro e não envia', async () => {
  preparar();
  await render(<DetalheBrincante />);

  await fireEvent.changeText(screen.getByLabelText('Quantidade de parcelas'), '20');
  await fireEvent.press(screen.getByRole('button', { name: 'Gerar parcelas' }));

  expect(await screen.findByText('Escolha de 1 a 12 parcelas.')).toBeOnTheScreen();
  expect(gerar).not.toHaveBeenCalled();
});

it('recusa do banco aparece na tela', async () => {
  preparar();
  gerar.mockRejectedValue(new Error('Esta pessoa já foi parcelada.'));
  await render(<DetalheBrincante />);

  await fireEvent.changeText(screen.getByLabelText('Quantidade de parcelas'), '3');
  await fireEvent.changeText(screen.getByLabelText('Vencimento da 1ª parcela'), '10/08/2026');
  await fireEvent.press(screen.getByRole('button', { name: 'Gerar parcelas' }));

  expect(await screen.findByText('Esta pessoa já foi parcelada.')).toBeOnTheScreen();
});

it('lista as parcelas com vencimento, valor e status', async () => {
  preparar({ papel: 'diretoria', parcelas: PARCELAS });
  await render(<DetalheBrincante />);

  expect(screen.getByLabelText('1ª parcela, vence 10/08/2099, R$ 56,66, Aberta')).toBeOnTheScreen();
  expect(screen.getByLabelText('3ª parcela, vence 10/10/2099, R$ 56,68, Aberta')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Gerar parcelas' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Mudar vencimento/ })).toBeNull();
});

it('parcela vencida e não paga aparece como ATRASADA', async () => {
  preparar({
    papel: 'diretoria',
    parcelas: [{ id: 'p1', numero: 1, vencimento: '2000-01-10', valorCentavos: 17000 }],
  });
  await render(<DetalheBrincante />);

  expect(screen.getByLabelText('1ª parcela, vence 10/01/2000, R$ 170,00, ATRASADA')).toBeOnTheScreen();
});

it('gestor muda o vencimento de uma parcela', async () => {
  preparar({ parcelas: PARCELAS });
  await render(<DetalheBrincante />);

  await fireEvent.press(screen.getByRole('button', { name: 'Mudar vencimento da 2ª parcela' }));
  await fireEvent.changeText(screen.getByLabelText('Novo vencimento da 2ª parcela'), '15/09/2099');
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar vencimento' }));

  await waitFor(() => expect(alterar).toHaveBeenCalledWith({ id: 'p2', vencimento: '2099-09-15' }));
});

it('com o rateio aberto, explica que o parcelamento vem depois do fechamento', async () => {
  preparar({
    pessoa: { ...ANA, valorFigurinoCentavos: null },
    rateio: { fechadoEm: null, fechadoPor: null },
  });
  await render(<DetalheBrincante />);

  expect(screen.getByText('Figurino: Dama · valor definido no fechamento do rateio')).toBeOnTheScreen();
  expect(screen.getByText(/parcelamento é feito depois do fechamento/)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Gerar parcelas' })).toBeNull();
});

it('sem figurino, não há o que parcelar', async () => {
  preparar({ pessoa: { ...ANA, valorFigurinoCentavos: null, tipo: null } });
  await render(<DetalheBrincante />);

  expect(screen.getByText('Sem figurino no rateio.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Gerar parcelas' })).toBeNull();
});
