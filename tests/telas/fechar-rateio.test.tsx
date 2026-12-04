import { fireEvent, render, screen } from '@testing-library/react-native';

import FecharRateio from '@/app/(diretoria)/fechar-rateio';
import { useCustosPorTipo, useResumoRateio } from '@/data/gastos';
import { useFecharRateio, useRateio } from '@/data/rateio';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));
jest.mock('@/data/gastos', () => ({ useCustosPorTipo: jest.fn(), useResumoRateio: jest.fn() }));
jest.mock('@/data/rateio', () => ({ useRateio: jest.fn(), useFecharRateio: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const custo = (nome: string, quantidade: number, cobrado: number, fixado: number | null = null) => ({
  tipoId: nome,
  nome,
  quantidade,
  materiaisCentavos: 0,
  parteMaterialCentavos: 0,
  parteGeralCentavos: 0,
  calculadoCentavos: cobrado,
  valorFixadoCentavos: fixado,
  cobradoCentavos: cobrado,
  diferencaCentavos: 0,
});

const RESUMO = {
  totalBrincantes: 41,
  despesasGeraisCentavos: 80000,
  parteGeralCentavos: 2000,
  totalRateadoCentavos: 230000,
  totalCalculadoCentavos: 230000,
  sobraArredondamentoCentavos: 0,
  totalCobradoCentavos: 255000,
  naoRateadoCentavos: 0,
};

function preparar({
  fechadoEm = null as string | null,
  resumo = RESUMO as object,
  resultado = 'ok' as 'ok' | Error,
} = {}) {
  jest.mocked(useRateio).mockReturnValue({
    isPending: false,
    isError: false,
    data: { fechadoEm, fechadoPor: fechadoEm ? { nome: 'Tesoureiro' } : null },
  } as never);
  jest.mocked(useCustosPorTipo).mockReturnValue({
    isPending: false,
    isError: false,
    data: [custo('Dama', 10, 17000), custo('Noiva', 1, 25000, 25000), custo('Rei', 0, 0)],
  } as never);
  jest.mocked(useResumoRateio).mockReturnValue({ isPending: false, isError: false, data: resumo } as never);
  const mutateAsync = jest.fn(async () => {
    if (resultado !== 'ok') throw resultado;
  });
  jest.mocked(useFecharRateio).mockReturnValue({ mutateAsync, isPending: false } as never);
  return mutateAsync;
}

it('antes de fechar, mostra o valor de cada figurino e o total rateado', async () => {
  preparar();
  await render(<FecharRateio />);

  expect(screen.getByText('Dama')).toBeOnTheScreen();
  expect(screen.getByText('10 brincantes × R$ 170,00 = R$ 1.700,00')).toBeOnTheScreen();
  expect(screen.getByText('1 brincante × R$ 250,00 (fixado) = R$ 250,00')).toBeOnTheScreen();
  expect(screen.queryByText('Rei')).toBeNull(); // ninguém usa: não tem o que cobrar
  expect(screen.getByText('Gastos rateados: R$ 2.300,00')).toBeOnTheScreen();
  expect(screen.getByText('Total a cobrar dos brincantes: R$ 2.550,00')).toBeOnTheScreen();
  expect(screen.getByText(/não pode ser reaberto/)).toBeOnTheScreen();
});

it('o botão só libera depois de digitar FECHAR', async () => {
  const fechar = preparar();
  await render(<FecharRateio />);

  const botao = screen.getByRole('button', { name: 'Fechar rateio' });
  expect(botao).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Digite FECHAR para confirmar'), 'fecha');
  expect(botao).toBeDisabled();

  await fireEvent.changeText(screen.getByLabelText('Digite FECHAR para confirmar'), 'fechar');
  expect(botao).toBeEnabled();
  await fireEvent.press(botao);
  expect(fechar).toHaveBeenCalledTimes(1);
});

it('mostra a recusa do banco', async () => {
  preparar({ resultado: new Error('O rateio já foi fechado.') });
  await render(<FecharRateio />);

  await fireEvent.changeText(screen.getByLabelText('Digite FECHAR para confirmar'), 'FECHAR');
  await fireEvent.press(screen.getByRole('button', { name: 'Fechar rateio' }));
  expect(screen.getByText('O rateio já foi fechado.')).toBeOnTheScreen();
});

it('avisa o que ainda não tem quem pague', async () => {
  preparar({ resumo: { ...RESUMO, naoRateadoCentavos: 5000 } });
  await render(<FecharRateio />);

  expect(screen.getByText(/R\$ 50,00 em gastos não têm quem pague/)).toBeOnTheScreen();
});

it('depois de fechado, só informa: não há como reabrir', async () => {
  preparar({ fechadoEm: '2026-06-10T15:00:00-03:00' });
  await render(<FecharRateio />);

  expect(screen.getByText('Rateio fechado em 10/06/2026 por Tesoureiro.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Fechar rateio' })).toBeNull();
  expect(screen.queryByRole('button', { name: /reabrir/i })).toBeNull();
  expect(screen.queryByLabelText('Digite FECHAR para confirmar')).toBeNull();
});
