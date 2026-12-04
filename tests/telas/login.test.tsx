import { fireEvent, render, screen } from '@testing-library/react-native';

import Login from '@/app/login';
import { useSessao } from '@/data/auth';

jest.mock('@/data/auth', () => ({ useSessao: jest.fn() }));

function sessaoFalsa(respostas: { envio?: string | null; codigo?: string | null } = {}) {
  const sessao = {
    enviarCodigo: jest.fn().mockResolvedValue(respostas.envio ?? null),
    confirmarCodigo: jest.fn().mockResolvedValue(respostas.codigo ?? null),
  };
  jest.mocked(useSessao).mockReturnValue(sessao as unknown as ReturnType<typeof useSessao>);
  return sessao;
}

it('mostra o erro quando o código não pode ser enviado', async () => {
  sessaoFalsa({ envio: 'Não conseguimos enviar o código.' });
  await render(<Login />);

  await fireEvent.changeText(screen.getByLabelText('E-mail'), 'ninguem@gmail.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Receber código' }));

  expect(await screen.findByRole('alert')).toHaveTextContent('Não conseguimos enviar o código.');
  expect(screen.queryByLabelText('Código de 6 números')).toBeNull();
});

it('depois de enviar, pede o código e mostra para qual e-mail foi', async () => {
  const sessao = sessaoFalsa();
  await render(<Login />);

  await fireEvent.changeText(screen.getByLabelText('E-mail'), 'maria@gmail.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Receber código' }));

  expect(sessao.enviarCodigo).toHaveBeenCalledWith('maria@gmail.com');
  expect(await screen.findByLabelText('Código de 6 números')).toBeOnTheScreen();
  expect(screen.getByText(/maria@gmail.com/)).toBeOnTheScreen();
});

it('confere o código com o mesmo e-mail e mostra erro se estiver errado', async () => {
  const sessao = sessaoFalsa({ codigo: 'Código inválido ou expirado.' });
  await render(<Login />);
  await fireEvent.changeText(screen.getByLabelText('E-mail'), 'maria@gmail.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Receber código' }));

  await fireEvent.changeText(await screen.findByLabelText('Código de 6 números'), '123456');
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));

  expect(sessao.confirmarCodigo).toHaveBeenCalledWith('maria@gmail.com', '123456');
  expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido ou expirado.');
});

it('permite voltar e trocar o e-mail', async () => {
  sessaoFalsa();
  await render(<Login />);
  await fireEvent.changeText(screen.getByLabelText('E-mail'), 'maria@gmail.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Receber código' }));

  await fireEvent.press(await screen.findByRole('button', { name: 'Usar outro e-mail' }));

  expect(screen.getByLabelText('E-mail')).toBeOnTheScreen();
});
