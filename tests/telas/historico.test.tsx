import { fireEvent, render, screen } from '@testing-library/react-native';

import Historico from '@/app/historico';
import { useSessao } from '@/data/auth';
import { useHistorico } from '@/data/historico';
import { usePessoas } from '@/data/pessoas';

let mockParametros: { pessoa?: string; nome?: string } = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParametros,
  Stack: { Screen: () => null },
}));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/historico', () => ({ useHistorico: jest.fn() }));
jest.mock('@/data/pessoas', () => ({ usePessoas: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const VAZIO = {
  isencaoTotal: false,
  motivo: null,
  descricao: null,
  percentualCentesimos: null,
  rifaNome: null,
  vendedorNome: null,
  estornoDe: null,
  originalTipo: null,
  originalIsencaoTotal: null,
  originalValorCentavos: null,
  originalCriadoEm: null,
  estornoId: null,
  estornadoEm: null,
  estornadoPorNome: null,
  motivoEstorno: null,
};

const ESTORNADO = {
  ...VAZIO,
  id: 'l1',
  pessoaId: 'b1',
  pessoaNome: 'Ana',
  tipo: 'pagamento',
  valorCentavos: 3000,
  criadoEm: new Date(2026, 5, 5, 10).toISOString(),
  autorNome: 'Tesoureiro',
  estornoId: 'l2',
  estornadoEm: new Date(2026, 5, 6, 10).toISOString(),
  estornadoPorNome: 'Tesoureiro',
  motivoEstorno: 'Valor errado',
};

const ESTORNO = {
  ...VAZIO,
  id: 'l2',
  pessoaId: 'b1',
  pessoaNome: 'Ana',
  tipo: 'estorno',
  valorCentavos: 3000,
  motivo: 'Valor errado',
  criadoEm: new Date(2026, 5, 6, 10).toISOString(),
  autorNome: 'Tesoureiro',
  estornoDe: 'l1',
  originalTipo: 'pagamento',
  originalIsencaoTotal: false,
  originalValorCentavos: 3000,
  originalCriadoEm: new Date(2026, 5, 5, 10).toISOString(),
};

const RIFA = {
  ...VAZIO,
  id: 'l3',
  pessoaId: 'b2',
  pessoaNome: 'Bia',
  tipo: 'rifa',
  valorCentavos: 5000,
  criadoEm: new Date(2026, 5, 7, 10).toISOString(),
  autorNome: 'Tesoureiro',
  rifaNome: 'Rifa do São João',
  vendedorNome: 'Maria',
};

const proximaPagina = jest.fn();

function comHistorico(itens: object[], extra: object = {}) {
  jest.mocked(useHistorico).mockReturnValue({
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

function comPapel(papel: 'gestor' | 'diretoria' | 'brincante') {
  jest.mocked(useSessao).mockReturnValue({
    pessoa: { id: papel === 'brincante' ? 'b1' : 'g1', nome: 'Eu', papel },
    area: papel === 'brincante' ? 'brincante' : 'diretoria',
  } as never);
}

beforeEach(() => {
  mockParametros = {};
  proximaPagina.mockClear();
  comPapel('diretoria');
  comHistorico([RIFA, ESTORNO, ESTORNADO]);
  jest.mocked(usePessoas).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      pages: [
        [
          { id: 'b1', nome: 'Ana', ativo: true },
          { id: 'b2', nome: 'Bia', ativo: false },
        ],
      ],
    },
  } as never);
});

it('mostra autor, data, pessoa e o estorno ligado ao original (nos dois sentidos)', async () => {
  await render(<Historico />);

  expect(screen.getAllByText('05/06/2026, por Tesoureiro')).toHaveLength(1);
  expect(screen.getByText('Estornado em 06/06/2026 por Tesoureiro. Motivo: Valor errado')).toBeOnTheScreen();
  expect(screen.getByText('Estorna: Pagamento de R$ 30,00, lançado em 05/06/2026')).toBeOnTheScreen();
  expect(screen.getByText('ESTORNADO')).toBeOnTheScreen();
  expect(screen.getAllByText('Ana')).toHaveLength(2);
  expect(screen.getByText('Rifa do São João · vendida por Maria')).toBeOnTheScreen();
});

it('Diretoria: sem filtro, pede todos; filtra por tipo e período', async () => {
  await render(<Historico />);
  expect(useHistorico).toHaveBeenLastCalledWith({});

  await fireEvent.press(screen.getByRole('radio', { name: 'Pagamento' }));
  expect(useHistorico).toHaveBeenLastCalledWith({ tipo: 'pagamento' });

  await fireEvent.press(screen.getByRole('radio', { name: '30 dias' }));
  expect(useHistorico).toHaveBeenLastCalledWith({ tipo: 'pagamento', periodo: '30' });

  await fireEvent.press(screen.getByRole('radio', { name: 'Todos os tipos' }));
  expect(useHistorico).toHaveBeenLastCalledWith({ periodo: '30' });
});

it('Diretoria: filtra por brincante pela busca e volta a ver todos', async () => {
  await render(<Historico />);

  await fireEvent.changeText(screen.getByLabelText('Filtrar por brincante'), 'a');
  await fireEvent.press(screen.getByRole('button', { name: 'Ver só Bia (inativo)' }));
  expect(useHistorico).toHaveBeenLastCalledWith({ pessoaId: 'b2' });
  expect(screen.getByText('Brincante: Bia')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Ver todos os brincantes' }));
  expect(useHistorico).toHaveBeenLastCalledWith({});
});

it('vindo do detalhe do brincante, já abre filtrado nele', async () => {
  mockParametros = { pessoa: 'b1', nome: 'Ana' };
  await render(<Historico />);

  expect(useHistorico).toHaveBeenLastCalledWith({ pessoaId: 'b1' });
  expect(screen.getByText('Brincante: Ana')).toBeOnTheScreen();
});

it('brincante: só os próprios, sem filtro de pessoa (critério: não filtra para outro)', async () => {
  comPapel('brincante');
  mockParametros = { pessoa: 'b2', nome: 'Bia' }; // mesmo pedindo outra pessoa
  await render(<Historico />);

  expect(useHistorico).toHaveBeenLastCalledWith({ pessoaId: 'b1' });
  expect(screen.queryByLabelText('Filtrar por brincante')).toBeNull();
  // o próprio nome não se repete em cada item
  expect(screen.queryByText('Ana')).toBeNull();
  await fireEvent.press(screen.getByRole('radio', { name: 'Rifa' }));
  expect(useHistorico).toHaveBeenLastCalledWith({ pessoaId: 'b1', tipo: 'rifa' });
});

it('carrega a próxima página ao chegar no fim da lista', async () => {
  comHistorico([ESTORNADO], { hasNextPage: true });
  await render(<Historico />);

  await fireEvent(screen.getByTestId('lista-historico'), 'onEndReached');
  expect(proximaPagina).toHaveBeenCalled();
});

it('vazio com filtro: diz que nada foi encontrado', async () => {
  comHistorico([]);
  await render(<Historico />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Estorno' }));

  expect(screen.getByText('Nenhum lançamento com esses filtros.')).toBeOnTheScreen();
});

it('erro: mensagem e tentar de novo', async () => {
  const refetch = jest.fn();
  comHistorico([], { isError: true, data: undefined, refetch });
  await render(<Historico />);

  expect(screen.getByText('Não foi possível carregar o histórico.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(refetch).toHaveBeenCalled();
});
