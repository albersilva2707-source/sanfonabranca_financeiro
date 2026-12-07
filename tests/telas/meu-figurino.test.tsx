import { fireEvent, render, screen, within } from '@testing-library/react-native';

import MeuFigurino from '@/app/(brincante)/meu-figurino';
import { useSessao } from '@/data/auth';
import { useSaldo } from '@/data/lancamentos';
import { useFigurinoDaPessoa, useParcelas } from '@/data/parcelas';
import { useRateio } from '@/data/rateio';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockIr }) }));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/parcelas', () => ({ useFigurinoDaPessoa: jest.fn(), useParcelas: jest.fn() }));
jest.mock('@/data/lancamentos', () => ({ useSaldo: jest.fn() }));
jest.mock('@/data/rateio', () => ({ useRateio: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const sair = jest.fn();
const ABERTO = { fechadoEm: null, fechadoPor: null };
const FECHADO = { fechadoEm: '2026-06-10T15:00:00-03:00', fechadoPor: null };

const ok = (data: unknown) => ({ isPending: false, isError: false, data, refetch: jest.fn() });

function preparar({
  rateio = ABERTO as { fechadoEm: string | null; fechadoPor: null },
  valorFigurinoCentavos = null as number | null,
  tipo = { nome: 'Dama' } as { nome: string } | null,
  saldo = {
    debitoCentavos: 17000,
    pagoCentavos: 8000,
    abatimentosCentavos: 0,
    creditosCentavos: 8000,
    restanteCentavos: 9000,
    creditoAFavorCentavos: 0,
    isento: false,
  } as object | null,
  parcelas = [] as object[],
} = {}) {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'b1', nome: 'Ana', papel: 'brincante' }, sair } as never);
  jest.mocked(useRateio).mockReturnValue(ok(rateio) as never);
  jest
    .mocked(useFigurinoDaPessoa)
    .mockReturnValue(ok({ id: 'b1', nome: 'Ana', ativo: true, valorFigurinoCentavos, tipo }) as never);
  jest.mocked(useSaldo).mockReturnValue(ok(saldo) as never);
  jest.mocked(useParcelas).mockReturnValue(ok(parcelas) as never);
}

beforeEach(() => sair.mockClear());

it('lê os dados da própria pessoa (os mesmos que a Diretoria vê no detalhe)', async () => {
  preparar();
  await render(<MeuFigurino />);

  expect(useSaldo).toHaveBeenCalledWith('b1');
  expect(useFigurinoDaPessoa).toHaveBeenCalledWith('b1');
  expect(useParcelas).toHaveBeenCalledWith('b1');
});

it('rateio aberto: mostra o valor como provisório, o progresso e o que falta', async () => {
  preparar();
  await render(<MeuFigurino />);

  expect(screen.getByText('Dama')).toBeOnTheScreen();
  expect(screen.getByText('R$ 170,00')).toBeOnTheScreen();
  expect(screen.getByText('VALOR PROVISÓRIO')).toBeOnTheScreen();
  expect(
    screen.getByText('O rateio ainda está aberto: o valor pode mudar até o fechamento, quando fica definitivo.'),
  ).toBeOnTheScreen();

  const barra = screen.getByRole('progressbar');
  expect(barra.props.accessibilityValue).toEqual({
    min: 0,
    max: 100,
    now: 47,
    text: 'R$ 80,00 de R$ 170,00 (47%)',
  });
  expect(screen.getByLabelText('Já pago: R$ 80,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Falta pagar: R$ 90,00')).toBeOnTheScreen();
  expect(screen.getByText('As parcelas são definidas depois do fechamento do rateio.')).toBeOnTheScreen();
});

it('rateio fechado: valor definitivo e as próximas parcelas em aberto (até 3)', async () => {
  preparar({
    rateio: FECHADO,
    valorFigurinoCentavos: 17000,
    saldo: {
      debitoCentavos: 17000,
      pagoCentavos: 4000,
      abatimentosCentavos: 0,
      creditosCentavos: 4000,
      restanteCentavos: 13000,
      creditoAFavorCentavos: 0,
      isento: false,
    },
    parcelas: [
      { id: 'p1', numero: 1, vencimento: '2000-01-10', valorCentavos: 3400 },
      { id: 'p2', numero: 2, vencimento: '2000-02-10', valorCentavos: 3400 },
      { id: 'p3', numero: 3, vencimento: '2099-03-10', valorCentavos: 3400 },
      { id: 'p4', numero: 4, vencimento: '2099-04-10', valorCentavos: 3400 },
      { id: 'p5', numero: 5, vencimento: '2099-05-10', valorCentavos: 3400 },
    ],
  });
  await render(<MeuFigurino />);

  expect(screen.queryByText('VALOR PROVISÓRIO')).toBeNull();
  const lista = screen.getByLabelText('Próximas parcelas');
  // a 1ª está paga (R$ 34 dos R$ 40); a 2ª atrasada com R$ 6 pagos; depois 3ª e 4ª
  expect(within(lista).queryByText(/^1ª parcela/)).toBeNull();
  expect(within(lista).getByText('ATRASADA · falta R$ 28,00')).toBeOnTheScreen();
  expect(within(lista).getByText('3ª parcela, vence 10/03/2099')).toBeOnTheScreen();
  expect(within(lista).getByText('4ª parcela, vence 10/04/2099')).toBeOnTheScreen();
  expect(within(lista).queryByText(/^5ª parcela/)).toBeNull();
});

it('tudo quitado e crédito a favor: barra cheia e o valor a favor', async () => {
  preparar({
    rateio: FECHADO,
    valorFigurinoCentavos: 17000,
    saldo: {
      debitoCentavos: 17000,
      pagoCentavos: 18000,
      abatimentosCentavos: 0,
      creditosCentavos: 18000,
      restanteCentavos: 0,
      creditoAFavorCentavos: 1000,
      isento: false,
    },
    parcelas: [{ id: 'p1', numero: 1, vencimento: '2099-01-10', valorCentavos: 17000 }],
  });
  await render(<MeuFigurino />);

  expect(screen.getByRole('progressbar').props.accessibilityValue.now).toBe(100);
  expect(screen.getByLabelText('Crédito a favor: R$ 10,00')).toBeOnTheScreen();
  expect(screen.getByText('Figurino quitado. Nenhuma parcela em aberto.')).toBeOnTheScreen();
});

it('mostra rifas, ajuda braçal e isenções separados do pago, e a marca de isento', async () => {
  preparar({
    saldo: {
      debitoCentavos: 17000,
      pagoCentavos: 2000,
      abatimentosCentavos: 15000,
      creditosCentavos: 17000,
      restanteCentavos: 0,
      creditoAFavorCentavos: 0,
      isento: true,
    },
  });
  await render(<MeuFigurino />);

  expect(screen.getByText('ISENTO')).toBeOnTheScreen();
  expect(screen.getByLabelText('Rifas, ajuda braçal e isenções: R$ 150,00')).toBeOnTheScreen();
});

it('fechado e ainda sem parcelas: avisa que a Diretoria vai parcelar', async () => {
  preparar({ rateio: FECHADO, valorFigurinoCentavos: 17000 });
  await render(<MeuFigurino />);

  expect(screen.getByText('Ainda não parcelado. A Diretoria define as parcelas.')).toBeOnTheScreen();
});

it('sem figurino: explica e não mostra barra', async () => {
  preparar({ tipo: null, saldo: null });
  await render(<MeuFigurino />);

  expect(screen.getByText('Você ainda não tem figurino. Fale com a Diretoria.')).toBeOnTheScreen();
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('erro ao carregar: mensagem e tentar de novo', async () => {
  preparar();
  const refetch = jest.fn();
  jest.mocked(useSaldo).mockReturnValue({ isPending: false, isError: true, data: undefined, refetch } as never);
  await render(<MeuFigurino />);

  expect(screen.getByText('Não foi possível carregar o seu figurino.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(refetch).toHaveBeenCalled();
});

it('sai da conta', async () => {
  preparar();
  await render(<MeuFigurino />);

  await fireEvent.press(screen.getByRole('button', { name: 'Sair' }));
  expect(sair).toHaveBeenCalled();
});

it('abre o próprio histórico', async () => {
  preparar();
  await render(<MeuFigurino />);

  await fireEvent.press(screen.getByRole('button', { name: 'Meu histórico' }));
  expect(mockIr).toHaveBeenCalledWith('/historico');
});
