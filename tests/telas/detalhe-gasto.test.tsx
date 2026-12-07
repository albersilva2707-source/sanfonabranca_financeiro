import { fireEvent, render, screen } from '@testing-library/react-native';

import DetalheGasto from '@/app/(diretoria)/gastos/[id]';
import { useSessao } from '@/data/auth';
import { useEstornarGasto, useGasto } from '@/data/gastos';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'g1' }),
}));
jest.mock('@/data/gastos', () => ({ useGasto: jest.fn(), useEstornarGasto: jest.fn() }));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const GASTO = {
  id: 'g1',
  descricao: 'Cetim',
  categoria: 'material',
  valorCentavos: 833,
  data: '2026-05-02',
  extra: false,
  tipoFigurinoId: 't1',
  quantidade: 2.5,
  valorUnitarioCentavos: 333,
  tipo: { nome: 'Dama' },
  criadoPor: { nome: 'Tesoureiro' },
  estornadoEm: null,
  motivoEstorno: null,
  estornadoPor: null,
};

function preparar(papel: 'gestor' | 'diretoria', gasto: object = GASTO, resultado: 'ok' | Error = 'ok') {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'p', papel, ativo: true } } as never);
  jest.mocked(useGasto).mockReturnValue({ isPending: false, isError: false, data: gasto } as never);
  const mutateAsync = jest.fn(async () => {
    if (resultado !== 'ok') throw resultado;
  });
  jest.mocked(useEstornarGasto).mockReturnValue({ mutateAsync, isPending: false } as never);
  return mutateAsync;
}

it('mostra o gasto com quantidade, valor unitário e quem lançou', async () => {
  preparar('diretoria');
  await render(<DetalheGasto />);

  expect(screen.getByText('Cetim')).toBeOnTheScreen();
  expect(screen.getByText('R$ 8,33')).toBeOnTheScreen();
  expect(screen.getByText('2,5 × R$ 3,33')).toBeOnTheScreen();
  expect(screen.getByText('Lançado por Tesoureiro')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Estornar gasto' })).toBeNull();
});

it('gestor estorna informando o motivo', async () => {
  const mutateAsync = preparar('gestor');
  await render(<DetalheGasto />);

  await fireEvent.press(screen.getByRole('button', { name: 'Estornar gasto' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar estorno' }));
  expect(await screen.findByText('Informe o motivo (pelo menos 3 letras).')).toBeOnTheScreen();
  expect(mutateAsync).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText('Motivo do estorno'), ' Valor digitado errado ');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar estorno' }));
  expect(mutateAsync).toHaveBeenCalledWith({ id: 'g1', motivo: 'Valor digitado errado' });
});

it('desistir do estorno esconde o formulário', async () => {
  preparar('gestor');
  await render(<DetalheGasto />);

  await fireEvent.press(screen.getByRole('button', { name: 'Estornar gasto' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByLabelText('Motivo do estorno')).toBeNull();
});

it('mostra o erro do servidor', async () => {
  preparar('gestor', GASTO, new Error('Este gasto já foi estornado.'));
  await render(<DetalheGasto />);

  await fireEvent.press(screen.getByRole('button', { name: 'Estornar gasto' }));
  await fireEvent.changeText(screen.getByLabelText('Motivo do estorno'), 'Valor errado');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar estorno' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Este gasto já foi estornado.');
});

it('gasto estornado mostra motivo, quem estornou e não oferece novo estorno', async () => {
  preparar('gestor', {
    ...GASTO,
    estornadoEm: '2026-05-03T14:00:00+00:00',
    motivoEstorno: 'Valor digitado errado',
    estornadoPor: { nome: 'Figurinista' },
  });
  await render(<DetalheGasto />);

  expect(screen.getByText('ESTORNADO')).toBeOnTheScreen();
  expect(screen.getByText('Motivo: Valor digitado errado')).toBeOnTheScreen();
  expect(screen.getByText(/Estornado por Figurinista em 03\/05\/2026/)).toBeOnTheScreen();
  expect(screen.getByText('Não entra no custo dos figurinos.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Estornar gasto' })).toBeNull();
});
