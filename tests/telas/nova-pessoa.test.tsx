import { fireEvent, render, screen } from '@testing-library/react-native';

import NovaPessoa from '@/app/(diretoria)/usuarios/nova';
import { ErroCadastro, useCadastrarPessoa } from '@/data/pessoas';

const mockVoltar = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockVoltar, push: jest.fn() }) }));
jest.mock('@/data/pessoas', () => ({
  ...jest.requireActual('@/data/pessoas'),
  useCadastrarPessoa: jest.fn(),
}));
jest.mock('@/data/supabase', () => ({ supabase: {} }));

function cadastroFalso(resultado: 'ok' | Error = 'ok') {
  const mutateAsync = jest.fn(async () => {
    if (resultado !== 'ok') throw resultado;
    return { id: '1' };
  });
  jest.mocked(useCadastrarPessoa).mockReturnValue({ mutateAsync, isPending: false } as never);
  return mutateAsync;
}

beforeEach(() => mockVoltar.mockClear());

it('não envia e mostra o que falta quando o formulário está vazio', async () => {
  const mutateAsync = cadastroFalso();
  await render(<NovaPessoa />);

  await fireEvent.press(screen.getByRole('button', { name: 'Cadastrar' }));

  expect(await screen.findByText('Informe o nome.')).toBeOnTheScreen();
  expect(screen.getByText('E-mail inválido.')).toBeOnTheScreen();
  expect(screen.getByText('Escolha um papel.')).toBeOnTheScreen();
  expect(mutateAsync).not.toHaveBeenCalled();
});

it('envia os dados limpos e volta para a lista', async () => {
  const mutateAsync = cadastroFalso();
  await render(<NovaPessoa />);

  await fireEvent.changeText(screen.getByLabelText('Nome'), '  Ana Souza ');
  await fireEvent.changeText(screen.getByLabelText('E-mail'), ' Ana@Gmail.com ');
  await fireEvent.press(screen.getByRole('radio', { name: /^Brincante/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cadastrar' }));

  expect(mutateAsync).toHaveBeenCalledWith({ nome: 'Ana Souza', email: 'ana@gmail.com', papel: 'brincante' });
  expect(mockVoltar).toHaveBeenCalled();
});

it('mostra a mensagem do servidor quando o e-mail já existe e fica na tela', async () => {
  cadastroFalso(new ErroCadastro('EMAIL_JA_CADASTRADO'));
  await render(<NovaPessoa />);

  await fireEvent.changeText(screen.getByLabelText('Nome'), 'Maria');
  await fireEvent.changeText(screen.getByLabelText('E-mail'), 'maria@gmail.com');
  await fireEvent.press(screen.getByRole('radio', { name: /^Diretoria/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cadastrar' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Já existe uma pessoa com este e-mail.');
  expect(mockVoltar).not.toHaveBeenCalled();
});
