import { fireEvent, render, screen } from '@testing-library/react-native';

import Painel from '@/app/(diretoria)/painel';
import { useSessao } from '@/data/auth';
import { useRateio } from '@/data/rateio';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockIr, back: jest.fn() }) }));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/rateio', () => ({ useRateio: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

function preparar(papel: 'gestor' | 'diretoria', fechadoEm: string | null) {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'p', nome: 'Ana', papel }, sair: jest.fn() } as never);
  jest.mocked(useRateio).mockReturnValue({ data: { fechadoEm, fechadoPor: null } } as never);
}

beforeEach(() => mockIr.mockClear());

it('gestor vê o rateio aberto e o caminho para fechar', async () => {
  preparar('gestor', null);
  await render(<Painel />);

  expect(screen.getByText('Rateio: aberto')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Fechar rateio' }));
  expect(mockIr).toHaveBeenCalledWith('/fechar-rateio');
});

it('Diretoria (consulta) vê a situação, mas não fecha', async () => {
  preparar('diretoria', null);
  await render(<Painel />);

  expect(screen.getByText('Rateio: aberto')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Fechar rateio' })).toBeNull();
});

it('depois de fechado, mostra a data e não oferece fechar nem reabrir', async () => {
  preparar('gestor', '2026-06-10T15:00:00-03:00');
  await render(<Painel />);

  expect(screen.getByText('Rateio: fechado em 10/06/2026')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Fechar rateio' })).toBeNull();
  expect(screen.queryByRole('button', { name: /reabrir/i })).toBeNull();
});

it('Diretoria (consulta) abre o relatório de gastos', async () => {
  preparar('diretoria', null);
  await render(<Painel />);

  await fireEvent.press(screen.getByRole('button', { name: 'Relatório de gastos' }));
  expect(mockIr).toHaveBeenCalledWith('/relatorio');
});

it('gestor vai para Lançar; Diretoria (consulta) não vê o botão', async () => {
  preparar('gestor', null);
  await render(<Painel />);
  await fireEvent.press(screen.getByRole('button', { name: 'Lançar' }));
  expect(mockIr).toHaveBeenCalledWith('/lancar');

  preparar('diretoria', null);
  await render(<Painel />);
  expect(screen.queryByRole('button', { name: 'Lançar' })).toBeNull();
});

it('todos da Diretoria abrem as rifas', async () => {
  preparar('diretoria', null);
  await render(<Painel />);

  await fireEvent.press(screen.getByRole('button', { name: 'Rifas' }));
  expect(mockIr).toHaveBeenCalledWith('/rifas');
});

it('todos da Diretoria abrem o histórico', async () => {
  preparar('diretoria', null);
  await render(<Painel />);

  await fireEvent.press(screen.getByRole('button', { name: 'Histórico' }));
  expect(mockIr).toHaveBeenCalledWith('/historico');
});
