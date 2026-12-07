import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Lancar from '@/app/(diretoria)/lancar';
import { useLancarAjudaBracal, useLancarIsencao, useLancarPagamento, useSaldo } from '@/data/lancamentos';
import { useFigurinoDaPessoa } from '@/data/parcelas';
import { usePessoas } from '@/data/pessoas';
import { useLancarVendaRifa, useRifas } from '@/data/rifas';

const mockVoltar = jest.fn();
let mockParametros: { pessoa?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockVoltar, push: jest.fn() }),
  useLocalSearchParams: () => mockParametros,
}));
jest.mock('@/data/lancamentos', () => ({
  useLancarPagamento: jest.fn(),
  useLancarAjudaBracal: jest.fn(),
  useLancarIsencao: jest.fn(),
  useSaldo: jest.fn(),
}));
jest.mock('@/data/parcelas', () => ({ useFigurinoDaPessoa: jest.fn() }));
jest.mock('@/data/pessoas', () => ({ usePessoas: jest.fn() }));
jest.mock('@/data/rifas', () => ({ useRifas: jest.fn(), useLancarVendaRifa: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

let lancar: jest.Mock;
let lancarAjuda: jest.Mock;
let lancarIsencao: jest.Mock;

beforeEach(() => {
  mockVoltar.mockClear();
  mockParametros = {};
  lancar = jest.fn(async () => undefined);
  jest.mocked(useLancarPagamento).mockReturnValue({ mutateAsync: lancar, isPending: false } as never);
  lancarAjuda = jest.fn(async () => undefined);
  jest.mocked(useLancarAjudaBracal).mockReturnValue({ mutateAsync: lancarAjuda, isPending: false } as never);
  lancarIsencao = jest.fn(async () => undefined);
  jest.mocked(useLancarIsencao).mockReturnValue({ mutateAsync: lancarIsencao, isPending: false } as never);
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

// Ajuda braçal e isenção (T13) --------------------------------------------------------

function semFigurinoFechado() {
  jest.mocked(useFigurinoDaPessoa).mockReturnValue({
    isPending: false,
    isError: false,
    data: { id: 'b1', nome: 'Ana', ativo: true, valorFigurinoCentavos: null, tipo: { nome: 'Dama' } },
  } as never);
}

it('ajuda braçal: descrição e valor, e volta', async () => {
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);

  await fireEvent.press(screen.getByRole('radio', { name: 'Ajuda braçal' }));
  expect(screen.queryByLabelText('Valor do pagamento')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Descrição do trabalho'), 'Costura das saias');
  await fireEvent.changeText(screen.getByLabelText('Valor da ajuda braçal'), '30');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar ajuda braçal' }));

  await waitFor(() =>
    expect(lancarAjuda).toHaveBeenCalledWith({ pessoaId: 'b1', descricao: 'Costura das saias', valorCentavos: 3000 }),
  );
  expect(mockVoltar).toHaveBeenCalled();
});

it('ajuda braçal sem descrição mostra o erro e não lança', async () => {
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);

  await fireEvent.press(screen.getByRole('radio', { name: 'Ajuda braçal' }));
  await fireEvent.changeText(screen.getByLabelText('Valor da ajuda braçal'), '30');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar ajuda braçal' }));

  expect(await screen.findByText('Descreva o trabalho (pelo menos 3 letras).')).toBeOnTheScreen();
  expect(lancarAjuda).not.toHaveBeenCalled();
});

it('isenção total: só o motivo (critério 5)', async () => {
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);

  await fireEvent.press(screen.getByRole('radio', { name: 'Isenção' }));
  await fireEvent.press(screen.getByRole('radio', { name: /^Total/ }));
  expect(screen.queryByLabelText('Valor da isenção')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Motivo da isenção'), 'Família');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar isenção' }));

  await waitFor(() => expect(lancarIsencao).toHaveBeenCalledWith({ pessoaId: 'b1', modo: 'total', motivo: 'Família' }));
  expect(mockVoltar).toHaveBeenCalled();
});

it('isenção sem motivo não é lançada (critério 5)', async () => {
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);

  await fireEvent.press(screen.getByRole('radio', { name: 'Isenção' }));
  await fireEvent.press(screen.getByRole('radio', { name: /^Em reais/ }));
  await fireEvent.changeText(screen.getByLabelText('Valor da isenção'), '20');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar isenção' }));

  expect(await screen.findByText('Informe o motivo (pelo menos 3 letras).')).toBeOnTheScreen();
  expect(lancarIsencao).not.toHaveBeenCalled();
});

it('isenção em %: mostra a prévia em R$ sobre o valor do figurino e lança o percentual', async () => {
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);

  await fireEvent.press(screen.getByRole('radio', { name: 'Isenção' }));
  await fireEvent.press(screen.getByRole('radio', { name: /^Em percentual/ }));
  await fireEvent.changeText(screen.getByLabelText('Percentual do figurino'), '33,33');
  expect(screen.getByText('33,33% de R$ 170,00 = R$ 56,66')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Motivo da isenção'), 'Bolsa');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar isenção' }));

  await waitFor(() =>
    expect(lancarIsencao).toHaveBeenCalledWith({
      pessoaId: 'b1',
      modo: 'percentual',
      percentualCentesimos: 3333,
      motivo: 'Bolsa',
    }),
  );
});

it('antes do fechamento (sem valor do figurino), não oferece isenção em %', async () => {
  mockParametros = { pessoa: 'b1' };
  semFigurinoFechado();
  await render(<Lancar />);

  await fireEvent.press(screen.getByRole('radio', { name: 'Isenção' }));
  expect(screen.queryByRole('radio', { name: /^Em percentual/ })).toBeNull();
  expect(screen.getByText('Isenção em % só depois do fechamento do rateio.')).toBeOnTheScreen();
});

it('recusa do banco na isenção aparece na tela e não volta', async () => {
  mockParametros = { pessoa: 'b1' };
  lancarIsencao.mockRejectedValue(new Error('Esta pessoa já tem isenção total.'));
  await render(<Lancar />);

  await fireEvent.press(screen.getByRole('radio', { name: 'Isenção' }));
  await fireEvent.press(screen.getByRole('radio', { name: /^Total/ }));
  await fireEvent.changeText(screen.getByLabelText('Motivo da isenção'), 'Família');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar isenção' }));

  expect(await screen.findByText('Esta pessoa já tem isenção total.')).toBeOnTheScreen();
  expect(mockVoltar).not.toHaveBeenCalled();
});

// Rifa (T14) -------------------------------------------------------------------------

function comRifas() {
  const lancarVenda = jest.fn(async () => undefined);
  jest.mocked(useLancarVendaRifa).mockReturnValue({ mutateAsync: lancarVenda, isPending: false } as never);
  jest.mocked(useRifas).mockReturnValue({
    isPending: false,
    isError: false,
    data: [{ id: 'r1', nome: 'Rifa do São João', valorBilheteCentavos: 1000, bilhetes: 0, totalCentavos: 0, vendas: 0 }],
  } as never);
  jest.mocked(usePessoas).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      pages: [
        [
          { id: 'b1', nome: 'Ana', email: 'a@x', papel: 'brincante', ativo: true, tipoFigurinoId: 't1' },
          { id: 'b2', nome: 'Bia', email: 'b@x', papel: 'brincante', ativo: false, tipoFigurinoId: 't1' },
          { id: 'b3', nome: 'Caio', email: 'c@x', papel: 'brincante', ativo: true, tipoFigurinoId: 't1' },
        ],
      ],
    },
  } as never);
  return lancarVenda;
}

async function abrirVenda(quantidade: string) {
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Rifa' }));
  await fireEvent.press(screen.getByRole('radio', { name: /^Rifa do São João/ }));
  await fireEvent.changeText(screen.getByLabelText('Quantidade de bilhetes'), quantidade);
}

async function dividirComCaio() {
  await fireEvent.press(screen.getByRole('radio', { name: /^Dividir entre pessoas/ }));
  await fireEvent.changeText(screen.getByLabelText('Incluir pessoa na divisão'), 'a');
  await fireEvent.press(screen.getByRole('button', { name: 'Incluir Caio' }));
}

it('venda sem troca credita quem vendeu; não existe opção "grupo" (critério 4)', async () => {
  const lancarVenda = comRifas();
  await abrirVenda('5');

  expect(screen.getByText('5 bilhetes × R$ 10,00 = R$ 50,00')).toBeOnTheScreen();
  expect(screen.queryByRole('radio', { name: /grupo/i })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar venda' }));

  await waitFor(() =>
    expect(lancarVenda).toHaveBeenCalledWith({ vendedorId: 'b1', rifaId: 'r1', quantidade: 5, divisao: null }),
  );
  expect(mockVoltar).toHaveBeenCalled();
});

it('divisão R$ 30 + R$ 20 é lançada (critério 4c)', async () => {
  const lancarVenda = comRifas();
  await abrirVenda('5');
  await dividirComCaio();

  // só pessoas ativas podem ser incluídas
  expect(screen.queryByRole('button', { name: 'Incluir Bia' })).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Valor para Ana'), '30');
  await fireEvent.changeText(screen.getByLabelText('Valor para Caio'), '20');
  expect(screen.getByText('A divisão fecha com R$ 50,00.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar venda' }));

  await waitFor(() =>
    expect(lancarVenda).toHaveBeenCalledWith({
      vendedorId: 'b1',
      rifaId: 'r1',
      quantidade: 5,
      divisao: [
        { pessoaId: 'b1', valorCentavos: 3000 },
        { pessoaId: 'b3', valorCentavos: 2000 },
      ],
    }),
  );
});

it.each([
  ['29', 'Falta dividir R$ 1,00.', 'A divisão soma R$ 49,00; tem que ser R$ 50,00.'],
  ['31', 'A divisão passou R$ 1,00 do total.', 'A divisão soma R$ 51,00; tem que ser R$ 50,00.'],
])('divisão que não fecha (Ana R$ %s) é recusada no app (critério 4c)', async (valorAna, aviso, erro) => {
  const lancarVenda = comRifas();
  await abrirVenda('5');
  await dividirComCaio();

  await fireEvent.changeText(screen.getByLabelText('Valor para Ana'), valorAna);
  await fireEvent.changeText(screen.getByLabelText('Valor para Caio'), '20');
  expect(screen.getByText(aviso)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar venda' }));

  expect(await screen.findByText(erro)).toBeOnTheScreen();
  expect(lancarVenda).not.toHaveBeenCalled();
});

it('"dividir igualmente" preenche as partes, e dá para tirar uma pessoa', async () => {
  comRifas();
  await abrirVenda('5');
  await dividirComCaio();

  await fireEvent.press(screen.getByRole('button', { name: 'Dividir igualmente' }));
  expect(screen.getByLabelText('Valor para Ana').props.value).toBe('25,00');
  expect(screen.getByLabelText('Valor para Caio').props.value).toBe('25,00');

  await fireEvent.press(screen.getByRole('button', { name: 'Tirar Caio' }));
  expect(screen.queryByLabelText('Valor para Caio')).toBeNull();
});

it('sem rifa cadastrada, avisa', async () => {
  comRifas();
  jest.mocked(useRifas).mockReturnValue({ isPending: false, isError: false, data: [] } as never);
  mockParametros = { pessoa: 'b1' };
  await render(<Lancar />);

  await fireEvent.press(screen.getByRole('radio', { name: 'Rifa' }));
  expect(screen.getByText('Nenhuma rifa cadastrada. Cadastre a rifa na tela Rifas.')).toBeOnTheScreen();
});

it('recusa do banco na venda aparece na tela e não volta', async () => {
  const lancarVenda = comRifas();
  lancarVenda.mockRejectedValue(new Error('Pessoa inativa não entra em venda de rifa.'));
  await abrirVenda('1');

  await fireEvent.press(screen.getByRole('button', { name: 'Lançar venda' }));

  expect(await screen.findByText('Pessoa inativa não entra em venda de rifa.')).toBeOnTheScreen();
  expect(mockVoltar).not.toHaveBeenCalled();
});
