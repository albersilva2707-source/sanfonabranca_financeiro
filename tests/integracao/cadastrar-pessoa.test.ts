// Edge Function cadastrar-pessoa contra o Supabase local (T4).
import { cadastrarPessoa, emailUnico, entrar } from './ambiente';

let tokenGestor: string;
let tokenDiretoria: string;
let tokenBrincante: string;

beforeAll(async () => {
  tokenGestor = (await entrar('figurinista@sanfona.test')).token;
  tokenDiretoria = (await entrar('diretoria@sanfona.test')).token;
  tokenBrincante = (await entrar('joao@sanfona.test')).token;
});

const novo = (papel = 'brincante') => ({ nome: 'Ana Teste', email: emailUnico('ana'), papel });

it('sem login, recusa', async () => {
  const r = await cadastrarPessoa(null, novo());
  expect(r.status).toBe(401);
});

it('brincante não cadastra ninguém (403)', async () => {
  const r = await cadastrarPessoa(tokenBrincante, novo());
  expect(r.status).toBe(403);
  expect(r.corpo.error.code).toBe('SEM_PERMISSAO');
});

it('Diretoria (consulta) não cadastra ninguém (403)', async () => {
  const r = await cadastrarPessoa(tokenDiretoria, novo());
  expect(r.status).toBe(403);
  expect(r.corpo.error.code).toBe('SEM_PERMISSAO');
});

it('gestor cadastra, e a pessoa consegue entrar em seguida e vê o próprio cadastro', async () => {
  const dados = novo('diretoria');
  const r = await cadastrarPessoa(tokenGestor, dados);

  expect(r.status).toBe(201);
  expect(r.corpo.pessoa).toMatchObject({ nome: 'Ana Teste', email: dados.email, papel: 'diretoria', ativo: true });

  const { cliente } = await entrar(dados.email);
  const { data } = await cliente.from('pessoas').select('id, papel').eq('email', dados.email).single();
  expect(data).toEqual({ id: r.corpo.pessoa.id, papel: 'diretoria' });
});

it('guarda o e-mail em minúsculas e sem espaços, e o nome sem espaços nas pontas', async () => {
  const email = emailUnico('Caixa.Alta');
  const r = await cadastrarPessoa(tokenGestor, { nome: '  Bia  ', email: `  ${email.toUpperCase()} `, papel: 'brincante' });
  expect(r.status).toBe(201);
  expect(r.corpo.pessoa.email).toBe(email.toLowerCase());
  expect(r.corpo.pessoa.nome).toBe('Bia');
});

it('e-mail já cadastrado dá 409 com mensagem amigável', async () => {
  const r = await cadastrarPessoa(tokenGestor, { nome: 'Maria de novo', email: 'maria@sanfona.test', papel: 'brincante' });
  expect(r.status).toBe(409);
  expect(r.corpo.error).toEqual({ code: 'EMAIL_JA_CADASTRADO', message: 'Já existe uma pessoa com este e-mail.' });
});

it('repetir o mesmo cadastro dá 409 e não cria outra pessoa', async () => {
  const dados = novo();
  expect((await cadastrarPessoa(tokenGestor, dados)).status).toBe(201);
  const repetido = await cadastrarPessoa(tokenGestor, dados);
  expect(repetido.status).toBe(409);
});

it.each([
  [{ nome: '', email: 'x@sanfona.test', papel: 'brincante' }, /nome/i],
  [{ nome: 'X', email: 'sem-arroba', papel: 'brincante' }, /e-mail/i],
  [{ nome: 'X', email: 'x@sanfona.test', papel: 'admin' }, /papel/i],
  ['não é objeto', /nome, e-mail e papel/i],
])('dados inválidos dão 422 (%p)', async (corpo, mensagem) => {
  const r = await cadastrarPessoa(tokenGestor, corpo);
  expect(r.status).toBe(422);
  expect(r.corpo.error.code).toBe('DADOS_INVALIDOS');
  expect(r.corpo.error.message).toMatch(mensagem);
});
