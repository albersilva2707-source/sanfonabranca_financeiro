import { fireEvent, render, screen } from '@testing-library/react-native';

import NovoGasto from '@/app/(diretoria)/gastos/novo';
import { useLancarGasto } from '@/data/gastos';
import { useRateio } from '@/data/rateio';
import { useTipos } from '@/data/tipos';

const mockVoltar = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockVoltar, push: jest.fn() }) }));
jest.mock('@/data/gastos', () => ({ useLancarGasto: jest.fn() }));
jest.mock('@/data/tipos', () => ({ useTipos: jest.fn() }));
jest.mock('@/data/rateio', () => ({ useRateio: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/gasto', () => ({
  ...jest.requireActual('@/lib/gasto'),
  hojeNoCampo: () => '09/05/2026',
}));

function lancarFalso(resultado: 'ok' | Error = 'ok') {
  const mutateAsync = jest.fn(async () => {
    if (resultado !== 'ok') throw resultado;
  });
  jest.mocked(useLancarGasto).mockReturnValue({ mutateAsync, isPending: false } as never);
  return mutateAsync;
}

beforeEach(() => {
  mockVoltar.mockClear();
  jest.mocked(useRateio).mockReturnValue({ data: { fechadoEm: null, fechadoPor: null } } as never);
  jest.mocked(useTipos).mockReturnValue({
    isPending: false,
    isError: false,
    data: [{ id: 't1', nome: 'Dama', valorFixadoCentavos: null }],
  } as never);
});

it('não envia e mostra o que falta quando o formulário está vazio', async () => {
  const mutateAsync = lancarFalso();
  await render(<NovoGasto />);

  await fireEvent.press(screen.getByRole('button', { name: 'Lançar gasto' }));

  expect(await screen.findByText('Informe a descrição.')).toBeOnTheScreen();
  expect(screen.getByText('Escolha a categoria.')).toBeOnTheScreen();
  expect(screen.getByText('Informe o valor.')).toBeOnTheScreen();
  expect(mutateAsync).not.toHaveBeenCalled();
});

it('lança material de um tipo com a data de hoje e volta', async () => {
  const mutateAsync = lancarFalso();
  await render(<NovoGasto />);

  expect(screen.getByLabelText('Data')).toHaveDisplayValue('09/05/2026');
  await fireEvent.changeText(screen.getByLabelText('Descrição'), 'Cetim');
  await fireEvent.press(screen.getByRole('radio', { name: /^Material/ }));
  await fireEvent.changeText(screen.getByLabelText('Valor total'), '1.500,00');
  await fireEvent.press(screen.getByRole('radio', { name: /^Dama/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar gasto' }));

  expect(mutateAsync).toHaveBeenCalledWith({
    descricao: 'Cetim',
    categoria: 'material',
    valorCentavos: 150000,
    data: '2026-05-09',
    tipoFigurinoId: 't1',
    quantidade: null,
    valorUnitarioCentavos: null,
  });
  expect(mockVoltar).toHaveBeenCalled();
});

it('calcula o total pela quantidade e mostra a prévia', async () => {
  const mutateAsync = lancarFalso();
  await render(<NovoGasto />);

  await fireEvent.changeText(screen.getByLabelText('Descrição'), 'Fita');
  await fireEvent.press(screen.getByRole('radio', { name: /^Outras despesas/ }));
  await fireEvent.changeText(screen.getByLabelText('Quantidade (opcional)'), '2,5');
  await fireEvent.changeText(screen.getByLabelText('Valor unitário (opcional)'), '3,33');
  expect(screen.getByText('Quantidade × valor unitário = R$ 8,33')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Lançar gasto' }));
  expect(mutateAsync).toHaveBeenCalledWith(
    expect.objectContaining({ valorCentavos: 833, quantidade: 2.5, valorUnitarioCentavos: 333, tipoFigurinoId: null }),
  );
});

it('mostra o erro do servidor e fica na tela', async () => {
  lancarFalso(new Error('Só gestores podem lançar gastos.'));
  await render(<NovoGasto />);

  await fireEvent.changeText(screen.getByLabelText('Descrição'), 'Gasolina');
  await fireEvent.press(screen.getByRole('radio', { name: /^Combustível/ }));
  await fireEvent.changeText(screen.getByLabelText('Valor total'), '100');
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar gasto' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Só gestores podem lançar gastos.');
  expect(mockVoltar).not.toHaveBeenCalled();
});

it('com o rateio fechado, avisa que o gasto entra como GASTO EXTRA', async () => {
  lancarFalso();
  jest.mocked(useRateio).mockReturnValue({
    data: { fechadoEm: '2026-06-10T15:00:00-03:00', fechadoPor: { nome: 'Tesoureiro' } },
  } as never);
  await render(<NovoGasto />);

  expect(screen.getByText('RATEIO FECHADO EM 10/06/2026')).toBeOnTheScreen();
  expect(screen.getByText(/vai entrar como GASTO EXTRA/)).toBeOnTheScreen();
});

it('com o rateio aberto, não mostra o aviso', async () => {
  lancarFalso();
  await render(<NovoGasto />);

  expect(screen.queryByText(/RATEIO FECHADO/)).toBeNull();
});