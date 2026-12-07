import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import DetalheBrincante from '@/app/(diretoria)/brincantes/[id]';
import { useSessao } from '@/data/auth';
import { useAlterarVencimento, useFigurinoDaPessoa, useGerarParcelas, useParcelas } from '@/data/parcelas';
import { useRateio } from '@/data/rateio';
import { useEstornarLancamento, useLancamentos, useSaldo } from '@/data/lancamentos';
import { useSalvarPessoa } from '@/data/pessoas';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockIr, back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b1' }),
  Stack: { Screen: () => null },
}));
jest.mock('@/data/parcelas', () => ({
  useFigurinoDaPessoa: jest.fn(),
  useParcelas: jest.fn(),
  useGerarParcelas: jest.fn(),
  useAlterarVencimento: jest.fn(),
}));
jest.mock('@/data/lancamentos', () => ({
  useSaldo: jest.fn(),
  useLancamentos: jest.fn(),
  useEstornarLancamento: jest.fn(),
}));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/pessoas', () => ({ useSalvarPessoa: jest.fn() }));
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

const SALDO_ZERADO = {
  debitoCentavos: 17000,
  pagoCentavos: 0,
  abatimentosCentavos: 0,
  creditosCentavos: 0,
  restanteCentavos: 17000,
  creditoAFavorCentavos: 0,
  isento: false,
};

let gerar: jest.Mock;
let alterar: jest.Mock;
let estornar: jest.Mock;

function preparar({
  papel = 'gestor',
  pessoa = ANA,
  parcelas = [] as object[],
  rateio = FECHADO as object,
  saldo = SALDO_ZERADO as object | null,
  lancamentos = [] as object[],
}: {
  papel?: 'gestor' | 'diretoria';
  pessoa?: object;
  parcelas?: object[];
  rateio?: object;
  saldo?: object | null;
  lancamentos?: object[];
} = {}) {
  jest.mocked(useSaldo).mockReturnValue({ isPending: false, isError: false, data: saldo } as never);
  jest.mocked(useLancamentos).mockReturnValue({ isPending: false, isError: false, data: lancamentos } as never);
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'g', papel, ativo: true } } as never);
  jest.mocked(useRateio).mockReturnValue({ data: rateio } as never);
  jest.mocked(useFigurinoDaPessoa).mockReturnValue({ isPending: false, isError: false, data: pessoa } as never);
  jest.mocked(useParcelas).mockReturnValue({ isPending: false, isError: false, data: parcelas } as never);
}

beforeEach(() => {
  mockIr.mockClear();
  estornar = jest.fn(async () => undefined);
  jest.mocked(useEstornarLancamento).mockReturnValue({ mutateAsync: estornar, isPending: false } as never);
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

// Livro-caixa (T12) ----------------------------------------------------------------

const PAGAMENTO = (id: string, valorCentavos: number, criadoEm: string) => ({
  id,
  tipo: 'pagamento',
  valorCentavos,
  isencaoTotal: false,
  estornoDe: null,
  motivo: null,
  descricao: null,
  percentualCentesimos: null,
  criadoEm,
  criadoPor: { nome: 'Tesoureiro' },
});

it('R$ 80 pagos com parcelas de R$ 50: 1ª paga, 2ª parcial, e o saldo mostra pago e restante (critério 3)', async () => {
  preparar({
    papel: 'diretoria',
    parcelas: [
      { id: 'p1', numero: 1, vencimento: '2099-08-10', valorCentavos: 5000 },
      { id: 'p2', numero: 2, vencimento: '2099-09-10', valorCentavos: 5000 },
    ],
    pessoa: { ...ANA, valorFigurinoCentavos: 10000 },
    saldo: {
      ...SALDO_ZERADO,
      debitoCentavos: 10000,
      pagoCentavos: 8000,
      creditosCentavos: 8000,
      restanteCentavos: 2000,
    },
  });
  await render(<DetalheBrincante />);

  expect(screen.getByLabelText('Pago: R$ 80,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Falta pagar: R$ 20,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('1ª parcela, vence 10/08/2099, R$ 50,00, Paga')).toBeOnTheScreen();
  expect(screen.getByLabelText('2ª parcela, vence 10/09/2099, R$ 50,00, Parcial · falta R$ 20,00')).toBeOnTheScreen();
});

it('mostra abatimentos, crédito a favor e isenção quando existem', async () => {
  preparar({
    saldo: {
      ...SALDO_ZERADO,
      pagoCentavos: 15000,
      abatimentosCentavos: 4000,
      creditosCentavos: 19000,
      restanteCentavos: 0,
      creditoAFavorCentavos: 2000,
      isento: true,
    },
  });
  await render(<DetalheBrincante />);

  expect(screen.getByLabelText('Rifas, ajuda braçal e isenções: R$ 40,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Crédito a favor: R$ 20,00')).toBeOnTheScreen();
  expect(screen.getByText('ISENTO')).toBeOnTheScreen();
});

it('lista os lançamentos; o estornado fica marcado e o estorno aparece com o motivo (critério 6)', async () => {
  preparar({
    papel: 'diretoria',
    lancamentos: [
      {
        id: 'e1',
        tipo: 'estorno',
        valorCentavos: 3000,
        isencaoTotal: false,
        estornoDe: 'l2',
        motivo: 'Valor errado',
        criadoEm: '2026-08-12T10:00:00-03:00',
        criadoPor: { nome: 'Tesoureiro' },
      },
      PAGAMENTO('l2', 3000, '2026-08-11T10:00:00-03:00'),
      PAGAMENTO('l1', 8000, '2026-08-10T10:00:00-03:00'),
    ],
  });
  await render(<DetalheBrincante />);

  expect(
    screen.getByLabelText('Estorno, R$ 30,00, 12/08/2026, por Tesoureiro, motivo: Valor errado'),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText('Pagamento, R$ 30,00, 11/08/2026, por Tesoureiro, estornado')).toBeOnTheScreen();
  expect(screen.getByLabelText('Pagamento, R$ 80,00, 10/08/2026, por Tesoureiro')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /Estornar/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Novo lançamento' })).toBeNull();
});

it('gestor estorna um lançamento informando o motivo', async () => {
  preparar({ lancamentos: [PAGAMENTO('l1', 3000, '2026-08-11T10:00:00-03:00')] });
  await render(<DetalheBrincante />);

  await fireEvent.press(screen.getByRole('button', { name: 'Estornar pagamento de R$ 30,00' }));
  await fireEvent.changeText(screen.getByLabelText('Motivo do estorno'), 'Valor errado');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar estorno' }));

  await waitFor(() => expect(estornar).toHaveBeenCalledWith({ id: 'l1', motivo: 'Valor errado' }));
});

it('estorno sem motivo mostra o erro e não envia', async () => {
  preparar({ lancamentos: [PAGAMENTO('l1', 3000, '2026-08-11T10:00:00-03:00')] });
  await render(<DetalheBrincante />);

  await fireEvent.press(screen.getByRole('button', { name: 'Estornar pagamento de R$ 30,00' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar estorno' }));

  expect(await screen.findByText('Informe o motivo (pelo menos 3 letras).')).toBeOnTheScreen();
  expect(estornar).not.toHaveBeenCalled();
});

it('gestor vai para a tela de lançar com a pessoa escolhida', async () => {
  preparar();
  await render(<DetalheBrincante />);

  await fireEvent.press(screen.getByRole('button', { name: 'Novo lançamento' }));
  expect(mockIr).toHaveBeenCalledWith({ pathname: '/lancar', params: { pessoa: 'b1' } });
});

it('ajuda braçal mostra a descrição; isenção em % mostra o percentual e o motivo (T13)', async () => {
  preparar({
    papel: 'diretoria',
    lancamentos: [
      {
        ...PAGAMENTO('i1', 5666, '2026-08-12T10:00:00-03:00'),
        tipo: 'isencao',
        motivo: 'Bolsa',
        percentualCentesimos: 3333,
      },
      { ...PAGAMENTO('a1', 3000, '2026-08-11T10:00:00-03:00'), tipo: 'ajuda_bracal', descricao: 'Costura das saias' },
    ],
  });
  await render(<DetalheBrincante />);

  expect(
    screen.getByLabelText('Isenção parcial, R$ 56,66, 33,33% do figurino, 12/08/2026, por Tesoureiro, motivo: Bolsa'),
  ).toBeOnTheScreen();
  expect(
    screen.getByLabelText('Ajuda braçal, R$ 30,00, Costura das saias, 11/08/2026, por Tesoureiro'),
  ).toBeOnTheScreen();
});

it('abre o histórico já filtrado neste brincante', async () => {
  preparar({ papel: 'diretoria' });
  await render(<DetalheBrincante />);

  await fireEvent.press(screen.getByRole('button', { name: 'Ver no histórico' }));
  expect(mockIr).toHaveBeenCalledWith({ pathname: '/historico', params: { pessoa: 'b1', nome: 'Ana' } });
});

// Inativar e reativar (T17) ----------------------------------------------------------------

function salvarFalso() {
  const mutateAsync = jest.fn(async () => undefined);
  jest.mocked(useSalvarPessoa).mockReturnValue({ mutateAsync } as never);
  return mutateAsync;
}

it('gestor inativa depois de confirmar, sabendo que a dívida continua', async () => {
  const salvar = salvarFalso();
  preparar();
  await render(<DetalheBrincante />);

  await fireEvent.press(screen.getByRole('button', { name: 'Marcar como inativo' }));
  expect(
    screen.getByText(
      'A dívida, as parcelas e o histórico continuam. Ana segue entrando no app para ver o saldo e pode continuar pagando.',
    ),
  ).toBeOnTheScreen();
  expect(salvar).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar inativação' }));

  await waitFor(() => expect(salvar).toHaveBeenCalledWith({ id: 'b1', ativo: false }));
});

it('gestor pode desistir da inativação', async () => {
  const salvar = salvarFalso();
  preparar();
  await render(<DetalheBrincante />);

  await fireEvent.press(screen.getByRole('button', { name: 'Marcar como inativo' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByRole('button', { name: 'Confirmar inativação' })).toBeNull();
  expect(salvar).not.toHaveBeenCalled();
});

it('gestor reativa um inativo', async () => {
  const salvar = salvarFalso();
  preparar({ pessoa: { ...ANA, ativo: false } });
  await render(<DetalheBrincante />);

  expect(screen.queryByRole('button', { name: 'Marcar como inativo' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Reativar' }));
  await waitFor(() => expect(salvar).toHaveBeenCalledWith({ id: 'b1', ativo: true }));
});

it('recusa do banco ao inativar aparece na tela', async () => {
  const salvar = salvarFalso();
  salvar.mockRejectedValue(new Error('Não é possível ficar sem nenhum gestor ativo. Promova outra pessoa a gestor antes.'));
  preparar();
  await render(<DetalheBrincante />);

  await fireEvent.press(screen.getByRole('button', { name: 'Marcar como inativo' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar inativação' }));
  expect(await screen.findByText(/nenhum gestor ativo/)).toBeOnTheScreen();
});

it('Diretoria (consulta) não inativa nem reativa', async () => {
  salvarFalso();
  preparar({ papel: 'diretoria' });
  await render(<DetalheBrincante />);

  expect(screen.queryByRole('button', { name: 'Marcar como inativo' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reativar' })).toBeNull();
});
