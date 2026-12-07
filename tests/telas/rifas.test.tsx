import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import DetalheRifa from '@/app/(diretoria)/rifas/[id]';
import EditarRifa from '@/app/(diretoria)/rifas/editar';
import Rifas from '@/app/(diretoria)/rifas/index';
import { useSessao } from '@/data/auth';
import { usePessoas } from '@/data/pessoas';
import {
  useEstornarVendaRifa,
  useRifa,
  useRifas,
  useSalvarRifa,
  useTrocarBeneficiarios,
  useVendasRifa,
} from '@/data/rifas';

const mockIr = jest.fn();
const mockVoltar = jest.fn();
let mockParametros: { id?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockIr, back: mockVoltar }),
  useLocalSearchParams: () => mockParametros,
  Stack: { Screen: () => null },
}));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/pessoas', () => ({ usePessoas: jest.fn() }));
jest.mock('@/data/rifas', () => ({
  useRifas: jest.fn(),
  useRifa: jest.fn(),
  useVendasRifa: jest.fn(),
  useSalvarRifa: jest.fn(),
  useTrocarBeneficiarios: jest.fn(),
  useEstornarVendaRifa: jest.fn(),
}));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const RIFA = { id: 'r1', nome: 'Rifa do São João', valorBilheteCentavos: 1000, bilhetes: 5, totalCentavos: 5000, vendas: 1 };

const VENDA = {
  id: 'v1',
  vendedorId: 'a',
  vendedorNome: 'Ana',
  quantidade: 5,
  valorCentavos: 5000,
  estornadaEm: null,
  motivoEstorno: null,
  criadoEm: '2026-06-10T15:00:00-03:00',
  beneficiarios: [{ pessoaId: 'b', nome: 'Bia', valorCentavos: 5000 }],
};

function comPapel(papel: 'gestor' | 'diretoria') {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'p', nome: 'Eu', papel, ativo: true } } as never);
}

const mutacao = () => jest.fn(async () => undefined);
let salvar: jest.Mock;
let trocar: jest.Mock;
let estornar: jest.Mock;

beforeEach(() => {
  mockIr.mockClear();
  mockVoltar.mockClear();
  mockParametros = {};
  comPapel('gestor');
  salvar = mutacao();
  trocar = mutacao();
  estornar = mutacao();
  jest.mocked(useSalvarRifa).mockReturnValue({ mutateAsync: salvar } as never);
  jest.mocked(useTrocarBeneficiarios).mockReturnValue({ mutateAsync: trocar } as never);
  jest.mocked(useEstornarVendaRifa).mockReturnValue({ mutateAsync: estornar } as never);
  jest.mocked(useRifas).mockReturnValue({ isPending: false, isError: false, data: [RIFA] } as never);
  jest.mocked(useRifa).mockReturnValue({ isPending: false, isError: false, data: RIFA } as never);
  jest.mocked(useVendasRifa).mockReturnValue({ isPending: false, isError: false, data: [VENDA] } as never);
  jest.mocked(usePessoas).mockReturnValue({
    isPending: false,
    isError: false,
    data: {
      pages: [
        [
          { id: 'b', nome: 'Bia', ativo: true },
          { id: 'c', nome: 'Caio', ativo: true },
          { id: 'd', nome: 'Duda', ativo: false },
        ],
      ],
    },
  } as never);
});

// Lista ---------------------------------------------------------------------------------

it('lista as rifas com bilhetes e total, e abre o detalhe', async () => {
  await render(<Rifas />);

  const item = screen.getByRole('button', { name: /^Rifa do São João/ });
  expect(screen.getByText('R$ 10,00 o bilhete · 5 bilhetes vendidos · total R$ 50,00')).toBeOnTheScreen();
  await fireEvent.press(item);
  expect(mockIr).toHaveBeenCalledWith({ pathname: '/rifas/[id]', params: { id: 'r1' } });
});

it('só o gestor cadastra rifa', async () => {
  await render(<Rifas />);
  await fireEvent.press(screen.getByRole('button', { name: 'Nova rifa' }));
  expect(mockIr).toHaveBeenCalledWith('/rifas/editar');

  comPapel('diretoria');
  await render(<Rifas />);
  expect(screen.queryByRole('button', { name: 'Nova rifa' })).toBeNull();
});

it('sem rifas, orienta a cadastrar', async () => {
  jest.mocked(useRifas).mockReturnValue({ isPending: false, isError: false, data: [] } as never);
  await render(<Rifas />);
  expect(screen.getByText('Nenhuma rifa cadastrada. Cadastre a rifa com o valor do bilhete.')).toBeOnTheScreen();
});

// Cadastro ------------------------------------------------------------------------------

it('cria uma rifa com o valor do bilhete em centavos', async () => {
  await render(<EditarRifa />);

  await fireEvent.changeText(screen.getByLabelText('Nome da rifa'), ' Rifa da fogueira ');
  await fireEvent.changeText(screen.getByLabelText('Valor do bilhete'), '2,50');
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  await waitFor(() => expect(salvar).toHaveBeenCalledWith({ nome: 'Rifa da fogueira', valorBilheteCentavos: 250 }));
  expect(mockVoltar).toHaveBeenCalled();
});

it('bilhete de R$ 0 não é aceito', async () => {
  await render(<EditarRifa />);

  await fireEvent.changeText(screen.getByLabelText('Nome da rifa'), 'Rifa');
  await fireEvent.changeText(screen.getByLabelText('Valor do bilhete'), '0');
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText('O bilhete tem que valer mais que zero.')).toBeOnTheScreen();
  expect(salvar).not.toHaveBeenCalled();
});

it('rifa com venda: o valor do bilhete fica travado, o nome muda', async () => {
  mockParametros = { id: 'r1' };
  await render(<EditarRifa />);

  expect(screen.getByLabelText('Valor do bilhete').props.editable).toBe(false);
  expect(screen.getByText('Esta rifa já tem venda: o valor do bilhete não muda.')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Nome da rifa'), 'Rifa junina');
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));

  await waitFor(() =>
    expect(salvar).toHaveBeenCalledWith({ id: 'r1', nome: 'Rifa junina', valorBilheteCentavos: 1000 }),
  );
});

// Detalhe: vendas, troca e estorno ------------------------------------------------------

it('mostra as vendas e quem tem o crédito hoje', async () => {
  mockParametros = { id: 'r1' };
  await render(<DetalheRifa />);

  expect(screen.getByText('R$ 50,00 vendidos')).toBeOnTheScreen();
  expect(screen.getByText('Ana · 5 bilhetes · R$ 50,00')).toBeOnTheScreen();
  expect(screen.getByText('Crédito: Bia R$ 50,00')).toBeOnTheScreen();
});

it('troca o beneficiário de B para C (critério 4b)', async () => {
  mockParametros = { id: 'r1' };
  await render(<DetalheRifa />);

  await fireEvent.press(screen.getByRole('button', { name: 'Trocar beneficiários da venda de Ana' }));
  expect(screen.getByLabelText('Valor para Bia').props.value).toBe('50,00');
  await fireEvent.press(screen.getByRole('button', { name: 'Tirar Bia' }));
  await fireEvent.changeText(screen.getByLabelText('Incluir pessoa na divisão'), 'a');
  expect(screen.queryByRole('button', { name: 'Incluir Duda' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Incluir Caio' }));
  await fireEvent.changeText(screen.getByLabelText('Valor para Caio'), '50');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar troca' }));

  await waitFor(() =>
    expect(trocar).toHaveBeenCalledWith({ vendaId: 'v1', divisao: [{ pessoaId: 'c', valorCentavos: 5000 }] }),
  );
  expect(screen.queryByRole('button', { name: 'Confirmar troca' })).toBeNull();
});

it('troca com soma errada é recusada no app (critério 4c)', async () => {
  mockParametros = { id: 'r1' };
  await render(<DetalheRifa />);

  await fireEvent.press(screen.getByRole('button', { name: 'Trocar beneficiários da venda de Ana' }));
  await fireEvent.changeText(screen.getByLabelText('Valor para Bia'), '49');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar troca' }));

  expect(await screen.findByText('A divisão soma R$ 49,00; tem que ser R$ 50,00.')).toBeOnTheScreen();
  expect(trocar).not.toHaveBeenCalled();
});

it('estorna a venda com motivo', async () => {
  mockParametros = { id: 'r1' };
  await render(<DetalheRifa />);

  await fireEvent.press(screen.getByRole('button', { name: 'Estornar venda de Ana' }));
  await fireEvent.changeText(screen.getByLabelText('Motivo do estorno'), 'Bilhetes devolvidos');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar estorno' }));

  await waitFor(() => expect(estornar).toHaveBeenCalledWith({ vendaId: 'v1', motivo: 'Bilhetes devolvidos' }));
});

it('venda estornada aparece marcada e sem ações', async () => {
  mockParametros = { id: 'r1' };
  jest.mocked(useVendasRifa).mockReturnValue({
    isPending: false,
    isError: false,
    data: [{ ...VENDA, estornadaEm: '2026-06-11T10:00:00-03:00', motivoEstorno: 'Devolvida', beneficiarios: [] }],
  } as never);
  await render(<DetalheRifa />);

  expect(screen.getByText('ESTORNADA: Devolvida')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /Estornar venda/ })).toBeNull();
});

it('Diretoria (consulta) vê as vendas, mas não troca nem estorna', async () => {
  mockParametros = { id: 'r1' };
  comPapel('diretoria');
  await render(<DetalheRifa />);

  expect(screen.getByText('Crédito: Bia R$ 50,00')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /Trocar beneficiários/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Editar rifa' })).toBeNull();
});
