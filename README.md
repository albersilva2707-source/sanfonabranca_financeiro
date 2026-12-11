# Sanfona Branca — controle financeiro da quadrilha

App (Android e iPhone) para o controle financeiro da Quadrilha Sanfona Branca: gastos com
figurino, rateio entre os brincantes, parcelas, pagamentos, rifas e o saldo de cada um.
Feito com Expo (SDK 58) e Supabase. As regras estão em [SPEC.md](SPEC.md) e o plano em
[tasks/todo.md](tasks/todo.md).

- [Instalar no celular](#instalar-no-celular)
- [Desenvolvimento local](#desenvolvimento-local)
- [Produção: primeira vez](#produção-primeira-vez)
- [Produção: atualizar](#produção-atualizar)
- [Segredos](#segredos)

---

## Instalar no celular

**Android.** Quem cuida do app manda um link (ou um QR code) do Expo.

1. Abra o link no celular e toque em **Install**/**Baixar**.
2. Se o Android avisar que o arquivo vem de uma fonte desconhecida, permita a instalação
   para o navegador (Configurações → Instalar apps desconhecidos).
3. Abra **Sanfona Branca**, digite o seu e-mail e o código de 6 números que chega por e-mail.

Só entra quem um gestor cadastrou. Se o código não chegar em 1 minuto, olhe o spam.

**iPhone.** Pendente: precisa da conta Apple Developer (US$ 99 por ano). Com ela, o app vai
pelo TestFlight (ver [iOS](#5-ios-pendente-da-conta-apple)).

---

## Desenvolvimento local

Precisa de Node 20+, Docker Desktop e o app Expo Go no celular.

```bash
npm install
npx supabase start                 # banco, Auth e Edge Functions locais (Docker)
npx supabase status -o env         # copie a URL e a chave publicável para o .env.local
cp .env.example .env.local
npx expo start                     # abra no Expo Go pelo QR code
```

No celular, troque `127.0.0.1` pelo IP do computador na rede local, no `.env.local`.
Os e-mails com código aparecem no Mailpit: http://127.0.0.1:54324.

Usuários do seed (`supabase/seed.sql`): `tesoureiro@sanfona.test` e `figurinista@sanfona.test`
(gestores), `diretoria@sanfona.test` (consulta), `maria@sanfona.test` e `joao@sanfona.test`
(brincantes).

### Testes e verificações

```bash
npx jest                    # regras de domínio e telas
npm run test:rls            # banco: RLS, RPCs e auditoria por papel (pgTAP)
npm run test:integracao     # API e Edge Function contra o Supabase local
npx expo lint
npx tsc --noEmit
npx supabase db reset       # volta o banco local ao seed
```

---

## Produção: primeira vez

Ordem: Supabase → e-mail (Gmail) → Auth → primeiro gestor → build do app. Os comandos usam
o CLI do projeto (`npx supabase`, `npx eas-cli@latest`). No PowerShell do Windows, escreva
`npx.cmd` no lugar de `npx` (a política de scripts bloqueia o `npx.ps1`).

O CLI do Supabase é a versão 3: comandos de banco (`db push`, `db dump`, `migration list`)
vão para o banco **local** se não levarem `--remote`.

### 1. Supabase

1. Em https://supabase.com/dashboard, crie o projeto **sanfona-branca** na região
   **South America (São Paulo)**. Guarde a senha do banco num gerenciador de senhas.
2. No terminal:

   ```bash
   npx supabase login --token <token>                 # token em supabase.com/dashboard/account/tokens
   npx supabase link <ref-do-projeto>                 # pede a senha do banco
   npx supabase db push --remote                      # aplica supabase/migrations na nuvem
   npx supabase functions deploy cadastrar-pessoa
   npx supabase migration list --remote               # confere: Local e Remote iguais
   ```

   Não rode o `seed.sql` em produção: ele cria usuários de teste.
3. Em **Project Settings → API Keys**, copie a **Project URL** e a **publishable key**
   (`sb_publishable_...`). A **secret key** não sai do painel.

### 2. E-mail com o código (Gmail, grátis)

O projeto é mantido sem custo: sem domínio próprio, o código sai de um Gmail criado só para
o app (limite do Google: cerca de 500 e-mails por dia).

1. Crie um Gmail para a quadrilha e ligue a verificação em duas etapas
   (https://myaccount.google.com/security).
2. Gere uma **senha de app** em https://myaccount.google.com/apppasswords, logado **nesse**
   Gmail. O Google mostra 16 letras em blocos; use-as **sem espaços**.
3. No Supabase, **Authentication → Emails → SMTP Settings**, ligue o SMTP próprio:

   | Campo | Valor |
   |---|---|
   | Sender email | o Gmail da quadrilha |
   | Sender name | `Quadrilha Sanfona Branca` |
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | o Gmail da quadrilha (igual ao Sender email) |
   | Password | a senha de app |

   A senha de app fica só no painel do Supabase; não vai para o repositório nem para o app.
   Erro `535 ... Username and Password not accepted` nos logs do Auth
   (`npx supabase logs --remote --service auth`) é senha com espaços, senha normal no lugar
   da de app, ou senha gerada em outra conta Google.

### 3. Auth (igual ao `supabase/config.jsonc`)

Em **Authentication**:

- **Sign In / Providers**: *Allow new users to sign up* **desligado** (só entra quem um
  gestor cadastrou); *Confirm email* desligado; provedor **Email** ligado.
- **Email OTP**: tamanho **6**, validade **3600** segundos.
- **Emails → Templates**, em **Magic Link** e **Confirm signup**:
  assunto `Seu código de acesso: {{ .Token }}` e o corpo de
  [`supabase/templates/codigo.html`](supabase/templates/codigo.html).
- **Rate Limits**: e-mails por hora **60** (a sessão fica salva no celular, então cada pessoa
  pede código raramente).

Teste: em **Authentication → Users → Add user**, crie um usuário com o seu e-mail e peça o
código pelo app (passo 5). Ele deve chegar em menos de 1 minuto.

### 4. Primeiro gestor

O app só cadastra pessoas a partir de um gestor, então o primeiro é criado à mão:

1. **Authentication → Users → Add user → Create new user**, com o e-mail do tesoureiro e
   *Auto Confirm User* marcado.
2. **SQL Editor**:

   ```sql
   insert into public.pessoas (id, nome, email, papel)
   select id, 'Nome do Tesoureiro', email, 'gestor'
     from auth.users where email = 'tesoureiro@exemplo.com';
   ```

Daí em diante, as pessoas são cadastradas pelo app (Usuários e papéis).

### 5. Build Android (APK)

```bash
npx eas-cli@latest login
npx eas-cli@latest init            # liga o projeto ao Expo (grava o projectId no app.json: faça commit)

# variáveis do app no Expo (públicas por natureza: vão dentro do APK)
npx eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_SUPABASE_URL \
  --value https://<ref-do-projeto>.supabase.co --visibility plaintext
npx eas-cli@latest env:set --environment preview --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
  --value sb_publishable_... --visibility plaintext

npx eas-cli@latest build --platform android --profile preview
```


O `.env.local` **não** vai para o build na nuvem: o app usa as variáveis do ambiente
`preview` do Expo. Se alguém puser a chave secreta ali, o app não abre (ver
`src/lib/configuracao.ts`).

No fim, o Expo mostra o link e o QR code do APK. Teste de ponta a ponta antes de distribuir:
entrar como o gestor, cadastrar um brincante, lançar um pagamento e conferir o saldo.

### 6. iOS (pendente da conta Apple)

Com a conta Apple Developer:

```bash
npx eas-cli@latest env:set --environment production ...   # as mesmas duas variáveis
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform ios                      # envia para o TestFlight
```

Os brincantes instalam o **TestFlight** e entram pelo convite.

---

## Produção: atualizar

1. Rode todos os testes (acima).
2. Antes de mudar o banco, guarde uma cópia: `npx supabase db dump --remote --data-only -f backup.sql`
   (arquivo fora do repositório; ele tem dados pessoais).
3. `npx supabase db push --remote` e, se a função mudou, `npx supabase functions deploy cadastrar-pessoa`.
4. Novo APK: `npx eas-cli@latest build --platform android --profile preview` e mande o link.

As migrations só andam para frente: para desfazer uma, escreva outra migration. Lançamentos
financeiros nunca são apagados (o banco recusa).

---

## Segredos

| O quê | Onde fica | No repositório? | No app? |
|---|---|---|---|
| URL do projeto e chave publicável | `.env.local` (local) e variáveis do Expo | não | sim, é pública |
| Chave secreta / service_role | só no painel do Supabase (a Edge Function recebe sozinha) | **nunca** | **nunca** |
| Senha de app do Gmail | só no SMTP do Supabase | **nunca** | **nunca** |
| Senha do banco | gerenciador de senhas | **nunca** | **nunca** |

`.gitignore` exclui todo `.env*` menos o `.env.example`. A proteção dos dados é a RLS no banco
(`supabase/tests/database/rls_auditoria.test.sql`), não o app.

`npm audit` (dez/2026): 22 avisos moderados, todos do `minimatch` usado só por ferramentas de
build e teste (Jest, `@expo/fingerprint`), sem entrada de usuário. Nenhum alto ou crítico.
Não use `npm audit fix --force`: ele troca a versão do Expo.
