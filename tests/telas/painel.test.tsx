import { fireEvent, render, screen } from '@testing-library/react-native';

import Painel from '@/app/(diretoria)/painel';
import { useSessao } from '@/data/auth';
import { useInadimplentes, useTotaisPainel } from '@/data/painel';
import { useRateio } from '@/data/rateio';
import { useRelatorio } from '@/data/relatorio';
import { hojeIso } from '@/lib/parcela';

const mockIr = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockIr, back: jest.fn() }) }));
jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));
jest.mock('@/data/rateio', () => ({ useRateio: jest.fn() }));
jest.mock('@/data/painel', () => ({ useTotaisPainel: jest.fn(), useInadimplentes: jest.fn() }));
jest.mock('@/data/relatorio', () => ({ useRelatorio: jest.fn() }));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

const TOTAIS = {
  brincantes: 3,
  arrecadadoCentavos: 6666,
  abatimentosCentavos: 8500,
  aReceberCentavos: 36834,
  creditoAFavorCentavos: 1000,
};

const INADIMPLENTES = [
  { pessoaId: 'b1', nome: 'Ana', ativo: true, restanteCentavos: 11334, atrasadaDesde: '2026-02-28' },
  { pessoaId: 'b4', nome: 'Duda', ativo: false, restanteCentavos: 17000, atrasadaDesde: '2026-05-01' },
];

const ok = (data: unknown) => ({ isPending: false, isError: false, data, refetch: jest.fn() });

function preparar(papel: 'gestor' | 'diretoria', fechadoEm: string | null, ativo = true) {
  jest.mocked(useSessao).mockReturnValue({ pessoa: { id: 'p', nome: 'Ana', papel, ativo }, sair: jest.fn() } as never);
  jest.mocked(useRateio).mockReturnValue({ data: { fechadoEm, fechadoPor: null } } as never);
  jest.mocked(useTotaisPainel).mockReturnValue(ok(TOTAIS) as never);
  jest.mocked(useInadimplentes).mockReturnValue(ok(INADIMPLENTES) as never);
  jest.mocked(useRelatorio).mockReturnValue(ok({ totalGeralCentavos: 250000 }) as never);
}

beforeEach(() => mockIr.mockClear());

it('mostra os totais: gasto (do relatório), arrecadado, a receber, abatimentos e crédito a favor', async () => {
  preparar('diretoria', null);
  await render(<Painel />);

  expect(screen.getByLabelText('Total gasto: R$ 2.500,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Arrecadado: R$ 66,66')).toBeOnTheScreen();
  expect(screen.getByLabelText('A receber: R$ 368,34')).toBeOnTheScreen();
  expect(screen.getByLabelText('Rifas, ajuda braçal e isenções: R$ 85,00')).toBeOnTheScreen();
  expect(screen.getByLabelText('Crédito a favor: R$ 10,00')).toBeOnTheScreen();
  expect(screen.getByText('3 brincantes com figurino')).toBeOnTheScreen();
});

it('lista os inadimplentes de hoje (inativos marcados) e abre o brincante', async () => {
  preparar('diretoria', '2026-06-10T15:00:00-03:00');
  await render(<Painel />);

  expect(useInadimplentes).toHaveBeenCalledWith(hojeIso());
  expect(screen.getByText('Inadimplentes (2)')).toBeOnTheScreen();
  const duda = screen.getByRole('button', { name: /^Duda \(inativo\)/ });
  expect(screen.getByText('Atrasado desde 01/05/2026 · falta R$ 170,00')).toBeOnTheScreen();
  await fireEvent.press(duda);
  expect(mockIr).toHaveBeenCalledWith({ pathname: '/brincantes/[id]', params: { id: 'b4' } });
});

it('sem ninguém em atraso, diz isso', async () => {
  preparar('diretoria', null);
  jest.mocked(useInadimplentes).mockReturnValue(ok([]) as never);
  await render(<Painel />);

  expect(screen.getByText('Ninguém com parcela atrasada.')).toBeOnTheScreen();
});

it('erro nos totais: mensagem e tentar de novo', async () => {
  preparar('diretoria', null);
  const refetch = jest.fn();
  jest.mocked(useTotaisPainel).mockReturnValue({ isPending: false, isError: true, data: undefined, refetch } as never);
  await render(<Painel />);

  expect(screen.getByText('Não foi possível carregar os números do painel.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(refetch).toHaveBeenCalled();
});

it('abre a lista de brincantes', async () => {
  preparar('diretoria', null);
  await render(<Painel />);

  await fireEvent.press(screen.getByRole('button', { name: 'Brincantes' }));
  expect(mockIr).toHaveBeenCalledWith('/brincantes');
});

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

it('gestor inativo não vê nenhum botão de gestor (o banco também recusa)', async () => {
  preparar('gestor', null, false);
  await render(<Painel />);

  expect(screen.getByText('Você tem acesso de consulta.')).toBeOnTheScreen();
  for (const nome of ['Lançar', 'Usuários e papéis', 'Fechar rateio']) {
    expect(screen.queryByRole('button', { name: nome })).toBeNull();
  }
});
