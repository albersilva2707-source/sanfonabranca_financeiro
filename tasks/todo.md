# Tarefas: Controle Financeiro de Quadrilha Junina — V1

Plano: `tasks/plan.md` · Spec: `SPEC.md`
Comandos de verificação padrão: `npm test`, `npx tsc --noEmit`, `npm run lint`

---

## Fase 0: Ambiente

## T0: Preparar o computador e as contas
**Descrição:** instalar as ferramentas que faltam nesta máquina e criar as contas gratuitas necessárias para desenvolver.
**Critérios de aceite:**
- [x] `node --version` (LTS), `npm --version` e `git --version` funcionam no terminal: Node 26.14.0, npm 11.21.3, Git 2.56.1
- [x] Docker Desktop instalado e rodando: Docker 29.10.1, `hello-world` executou
- [x] App **Expo Go** instalado em um celular de teste (Android)
**Verificação:**
- [x] Manual: os comandos acima respondem com uma versão
**Dependências:** nenhuma
**Arquivos:** nenhum (instalações)
**Tamanho:** XS · ⚠️ instalar programas exige a sua permissão

---

## Fase 1: Fundação e acesso

## T1: Criar o projeto Expo, configurar lint e testes, e criar `money.ts`
**Descrição:** criar o app Expo com TypeScript e Expo Router, configurar ESLint e Jest, e criar `src/lib/money.ts` (centavos ↔ "R$ 1.234,56", e leitura do que o usuário digita).
**Critérios de aceite:**
- [x] `npx expo start` abre o app no Expo Go (conferido no celular, Expo Go, 10/12/2026)
- [x] `formatarReais(123456) === "R$ 1.234,56"` e `lerReais("1.234,56") === 123456`
- [x] Entradas inválidas são rejeitadas: vazio, negativo, mais de 2 casas decimais (`lerReais` devolve `null`; "10.50" também é recusado por ser ambíguo)
**Verificação:**
- [x] `npm test`, `npx tsc --noEmit` e `npm run lint` passam (19 testes, cobertura 100% em `money.ts`)
**Dependências:** T0
**Arquivos:** `package.json`, `src/app/_layout.tsx`, `src/lib/money.ts`, `tests/money.test.ts`, configs
**Tamanho:** S
**Notas:** Expo SDK 58 põe as telas em `src/app/` (não `app/`); os caminhos das próximas tarefas seguem essa pasta. Em T5, incluir `./src/domain/` no `coverageThreshold` do `package.json`.

## T2: Schema base de pessoas e papéis, com RLS
**Descrição:** `supabase init`, primeira migração com o enum `papel` (`gestor`, `diretoria`, `brincante`), a tabela `pessoas` (id = auth.users.id, nome, email, papel, ativo), as funções `papel_atual()`, `is_gestor()` e `is_diretoria()`, as políticas RLS e um trigger que impede ficar sem nenhum gestor. Também cria o roteiro de testes de RLS.
**Critérios de aceite:**
- [x] Brincante lê só a própria linha; Diretoria lê todas; só o gestor insere ou altera
- [x] Rebaixar ou inativar o último gestor gera um erro (também bloqueia apagar, mesmo com `service_role`)
- [x] Existe um roteiro de teste de RLS que roda contra o banco local
**Verificação:**
- [x] `npx supabase db reset` aplica a migração sem erro
- [x] `npm run test:rls` passa (19 testes pgTAP; falham sem a migração e quando a política de leitura é afrouxada)
**Dependências:** T1
**Arquivos:** `supabase/migrations/0001_pessoas.sql`, `supabase/seed.sql`, `supabase/tests/database/pessoas.test.sql`
**Tamanho:** M
**Notas:** os testes de RLS são **pgTAP** (`supabase test db`), não Jest: simulam cada papel dentro do Postgres, sem chaves nem dependências extras. Os próximos testes de RLS (T6, T8, T18…) ficam em `supabase/tests/database/`. Pessoa inativa perde poderes de gestor/Diretoria, mas continua lendo a própria linha. `email` e `id` não mudam pela API (a troca de e-mail fica para a Edge Function da T4).

## T3: Login por e-mail com código, levando cada papel à sua tela
**Descrição:** tela de login (e-mail → código de 6 dígitos) usando `signInWithOtp({ shouldCreateUser: false })`, sessão persistente, e roteamento: gestor e Diretoria vão para `(diretoria)`, brincante vai para `(brincante)`. Inclui o botão "Sair".
**Critérios de aceite:**
- [x] E-mail cadastrado recebe o código (no Mailpit local, http://127.0.0.1:54324) e entra
- [x] E-mail não cadastrado vê uma mensagem clara e não entra (critério 7d): recusado com `shouldCreateUser: false` e também com `enable_signup: false`, sem criar conta
- [x] Fechar e reabrir o app mantém a sessão (conferido no celular, Expo Go, 10/12/2026)
**Verificação:**
- [x] Teste de tela do login com o Supabase simulado (4 testes) + regras puras (`src/lib/login.ts`, 15 testes) + armazenamento cifrado (4 testes)
- [x] Script ponta a ponta contra o Supabase local: código chega sem link, brincante vê só a si, gestor vê todos, código errado e e-mail desconhecido recusados
- [x] Manual: entrar com os 3 papéis do seed e ver a área certa (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T2
**Arquivos:** `src/data/supabase.ts`, `src/data/armazenamentoSeguro.ts`, `src/data/auth.tsx`, `src/lib/login.ts`, `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/login.tsx`, `src/app/sem-conexao.tsx`, `src/app/(diretoria)/painel.tsx`, `src/app/(brincante)/meu-figurino.tsx`, `src/components/*`, `supabase/templates/codigo.html`
**Tamanho:** M
**Notas:** sessão guardada cifrada (AES no AsyncStorage, chave no SecureStore), com a chave gerada pelo `expo-crypto` porque o `react-native-get-random-values` não vem no Expo Go. Sem internet ao abrir, o app mostra "Sem conexão" em vez de deslogar. Gestor/Diretoria inativos vão para a área do brincante. No celular, o `.env.local` precisa do IP do computador na rede em vez de 127.0.0.1.

## T4: Tela "Usuários e papéis"
**Descrição:** criar uma Edge Function `cadastrar-pessoa`, que valida se quem chama é gestor e cria o usuário no Auth e a linha em `pessoas`. Criar também a tela, só para gestor, que lista, cadastra e muda o papel de cada pessoa.
**Critérios de aceite:**
- [x] Gestor cadastra nome, e-mail e papel, e a pessoa consegue entrar em seguida
- [x] Diretoria (consulta) e brincante recebem erro 403 da função e não veem a tela
- [x] E-mail duplicado gera uma mensagem amigável (409 `EMAIL_JA_CADASTRADO`)
**Verificação:**
- [x] Teste da Edge Function (gestor permitido; outros papéis negados): `npm run test:integracao` (15 testes, contra o Supabase local)
- [x] Prova da segunda camada: sem a checagem na função, a RLS barra a gravação e o login criado é desfeito
- [x] Manual: cadastrar um brincante e entrar com ele no celular (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T3
**Arquivos:** `supabase/functions/cadastrar-pessoa/index.ts`, `src/app/(diretoria)/usuarios/{index,nova,[id]}.tsx`, `src/data/pessoas.ts`, `src/lib/pessoa.ts`, `src/components/SeletorPapel.tsx`, `tests/integracao/*`
**Tamanho:** M
**Notas:** a função usa `withSupabase({ auth: 'user' })` (`@supabase/server`); a chave de administrador só cria/desfaz o login, e a linha em `pessoas` é gravada como o gestor (RLS confere de novo). Busca remove `*` porque o PostgREST o transforma em curinga. Ao sair, o cache de dados do app é apagado.

### ✅ Checkpoint 1
- [x] Testes, typecheck e lint passam (59 unitários, 15 integração, 19 RLS)
- [x] Login funciona para os 3 papéis; e-mail desconhecido é barrado (automatizado econferido no celular, Expo Go, 10/12/2026)
- [ ] Revisão com você antes da Fase 2

---

## Fase 2: Custos e rateio

## T5: Domínio do rateio (funções puras)
**Descrição:** em `src/domain/rateio.ts`, calcular o custo por brincante: parte do tipo + parte das despesas gerais, cada uma arredondada para cima; aplicar o valor fixado manualmente; calcular a sobra de arredondamento. Inativos contam no rateio.
**Critérios de aceite:**
- [x] Exemplo da spec: 10 damas / 40 brincantes / R$ 1.500 / R$ 800 → R$ 170 (critério 2)
- [x] R$ 100 ÷ 3 → R$ 33,34 cada e sobra de R$ 0,02 (critério 2c)
- [x] O valor fixado substitui o calculado, e a diferença é informada
**Verificação:**
- [x] `npm test -- rateio` com cobertura ≥ 95% (20 testes, 100%; `./src/domain/` entrou no `coverageThreshold`); mutações de arredondamento e de categoria são pegas
**Dependências:** T1
**Arquivos:** `src/domain/rateio.ts`, `src/domain/tipos.ts`, `tests/domain/rateio.test.ts`
**Tamanho:** S
**Notas (decisões a confirmar):** gasto de figurino = `material` **e** ligado a um tipo; qualquer outro gasto (inclusive transporte marcado com tipo) é despesa geral. Material de um tipo sem brincantes, ou despesas gerais sem nenhum brincante, ficam como **não rateado** (não somem nem viram sobra). A sobra de arredondamento usa o valor calculado; a diferença do valor fixado é informada à parte. Categorias sem acento: `material`, `transporte`, `combustivel`, `alimentacao`, `outras`.

## T6: Tipos de figurino e atribuição aos brincantes
**Descrição:** criar a tabela `tipos_figurino` (nome, valor_fixado_centavos opcional) e a coluna `tipo_figurino_id` em `pessoas`, com RLS. Criar a tela de cadastro de tipos e a escolha do tipo no detalhe do brincante.
**Critérios de aceite:**
- [x] Gestor cria os tipos "Dama", "Cavalheiro" e "Noiva" e atribui um tipo a cada brincante
- [x] Diretoria vê os tipos, mas não edita
**Verificação:**
- [x] Teste RLS de `tipos_figurino` (pgTAP, 18 testes) + integração pela API
- [x] Manual: criar um tipo e atribuir a um brincante (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T2, T5
**Arquivos:** `supabase/migrations/0002_tipos.sql`, `app/(diretoria)/figurinos/index.tsx`, `src/data/tipos.ts`, `tests/rls/tipos.test.ts`
**Tamanho:** M
**Notas:** brincante lê **só o tipo do próprio figurino** (a SPEC diz "ver apenas o próprio figurino"); Diretoria lê todos; só gestor grava; nada é apagado (tipo em uso nem com service_role). Nome único sem diferenciar maiúsculas/espaços. Valor fixado vazio = cobra o calculado. A escolha do figurino fica na tela "Editar pessoa" (antes "Mudar papel"), que grava papel e figurino num só update enviando só o que mudou. Testes pgTAP em `supabase/tests/database/tipos.test.sql`. O seed traz Dama, Cavalheiro e Noiva (R$ 250 fixado), com Maria = Dama e João = Cavalheiro. Ainda falta (T8): impedir troca de figurino depois do rateio fechado.

## T7: Gastos e custo por tipo (tela Figurinos)
**Descrição:** criar a tabela `gastos` (descrição, categoria, valor_centavos, data, tipo opcional, quantidade e valor unitário opcionais, extra, criado_por), a view `custo_por_tipo`, a tela Gastos (lista, cadastro e filtros) e o detalhe do tipo de figurino com materiais, parte geral e total.
**Critérios de aceite:**
- [x] Com o rateio aberto, um gasto de "Dama" atualiza na hora o custo de Dama e o total geral (critério 1)
- [x] As 5 categorias da spec estão disponíveis; sem tipo = despesa geral
- [x] O valor da view bate com o `src/domain/rateio.ts` para o mesmo conjunto de dados
**Verificação:**
- [x] Teste de paridade SQL × domínio (`tests/integracao/paridade-rateio.test.ts` + exemplo da spec em pgTAP)
- [x] Manual: lançar gastos e conferir a tela Figurinos (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T6
**Arquivos:** `supabase/migrations/0003_gastos.sql`, `app/(diretoria)/gastos.tsx`, `app/(diretoria)/figurinos/[id].tsx`, `src/data/gastos.ts`, `tests/paridade/rateio.test.ts`
**Tamanho:** M
**Notas:** views `custo_por_tipo` e `resumo_rateio` (security_invoker; só Diretoria/gestor veem algo) ignoram gastos `extra`; a coluna `extra` não pode ser gravada pela API (a T8 marca). Brincante não vê gastos. Quantidade e valor unitário são opcionais e andam juntos; o banco confere total = round(quantidade × unitário) e o app faz a mesma conta em milésimos inteiros. Gasto lançado **não é alterado nem apagado** pela API — correção de gasto errado ainda não existe (decisão pendente: estorno de gasto). A paridade roda em `tests/integracao/` (`npm run test:integracao`). O seed traz 4 gastos de exemplo.

## T7b: Estorno de gastos
**Descrição:** permitir que o gestor corrija um gasto lançado errado sem apagá-lo. O gestor **estorna** o gasto informando o motivo; o gasto sai do custo dos figurinos (views `custo_por_tipo` e `resumo_rateio`) e continua na lista, marcado como **ESTORNADO**, com motivo, data e quem estornou. Para corrigir um valor, estorna-se e lança-se de novo. Gravado por uma RPC `estornar_gasto(id, motivo)` (só gestor), sem dar UPDATE na tabela pela API.
**Critérios de aceite:**
- [x] Gestor estorna um gasto com motivo (obrigatório, 3–200 caracteres) e o custo de Dama e o total geral voltam na hora ao que eram antes do gasto
- [x] O gasto estornado continua visível na lista e no detalhe do tipo, marcado ESTORNADO com o motivo; nenhum gasto é apagado nem tem o valor alterado
- [x] Um gasto não pode ser estornado duas vezes; Diretoria (consulta) e brincante não conseguem estornar
**Verificação:**
- [x] pgTAP: RPC só para gestor, motivo obrigatório, não estorna duas vezes, views ignoram estornados, UPDATE/DELETE direto continuam recusados (`estorno_gastos.test.sql`, 22 testes)
- [x] Paridade SQL × domínio continua passando com gastos estornados no banco
- [x] Tela: confirmar o estorno pedindo o motivo; filtro da lista mostra ou esconde estornados
- [x] Manual: lançar um gasto errado, estornar e conferir a tela Figurinos (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T7
**Arquivos:** `supabase/migrations/0004_estorno_gastos.sql`, `supabase/tests/database/estorno_gastos.test.sql`, `src/lib/gasto.ts`, `src/data/gastos.ts`, `src/components/ItemGasto.tsx`, `src/app/(diretoria)/gastos/[id].tsx`
**Tamanho:** M
**Decisão a confirmar na T8:** estornar um gasto **depois do fechamento** não muda os débitos já congelados (como um gasto extra); o estorno aparece no relatório. A T8 renumera a migration para `0005_fechamento.sql`.
**Notas:** o trigger `gastos_proteger` vale até para a chave service_role: recusa DELETE (QFE03), qualquer mudança fora das colunas do estorno e qualquer mudança em gasto já estornado. A RPC `estornar_gasto` (security definer) confere `is_gestor()`, faz trim no motivo e, se dois estornos chegarem juntos, o segundo recebe QFE01 ("já foi estornado"). Os testes pgTAP que limpam `gastos` usam `session_replication_role = replica` só dentro da transação do teste. Mutações conferidas: tirar o filtro de estornado das views e tirar a checagem de gestor da RPC derrubam o pgTAP.

## T8: Fechamento definitivo do rateio e GASTOS EXTRAS
**Descrição:** criar a tabela `rateio` (uma linha só, com `fechado_em`); a RPC `fechar_rateio()`, que grava `valor_figurino_centavos` de cada brincante; um trigger que impede reabrir; e um trigger que marca `extra = true` em gastos inseridos após o fechamento. Tela de resumo com confirmação digitando "FECHAR".
**Critérios de aceite:**
- [x] Depois de fechar, um gasto de R$ 100 não muda nenhum débito e fica marcado como extra (critério 2b)
- [x] Não existe botão de reabrir, e `UPDATE rateio SET fechado_em = null` é recusado pelo banco (critério 2d)
- [x] Só o gestor consegue chamar `fechar_rateio()`
**Verificação:**
- [x] Testes SQL dos triggers e da RPC (`supabase/tests/database/fechamento.test.sql`, 26 testes) + integração sem fechar de verdade (`tests/integracao/fechamento.test.ts`)
- [x] Fechar no banco local com um gasto lançado ao mesmo tempo: o gasto espera o fechamento e entra como extra
- [x] Manual: fechar pelo app e tentar lançar um gasto (conferido no celular, Expo Go, 10/12/2026). Achou um bug: fechar pela API falhava (safeupdate recusa UPDATE sem WHERE); corrigido na migração 0016, com teste de integração que fecha pela API
**Dependências:** T7b
**Arquivos:** `supabase/migrations/0005_fechamento.sql`, `src/app/(diretoria)/fechar-rateio.tsx`, `src/data/rateio.ts`, `src/lib/fechamento.ts`, `src/components/AvisoRateioFechado.tsx`
**Tamanho:** M
**Notas:** o débito congelado fica em `pessoas.valor_figurino_centavos` (o "cobrado" de `custo_por_tipo`: calculado ou fixado), inclusive para inativos com figurino; quem não tem figurino fica vazio. Não fecha se ninguém tiver figurino (QFE05). Depois de fechar, nem a chave service_role reabre ou apaga o rateio, troca figurino, muda o valor congelado ou dá figurino a quem entrou depois (QFE04). Inativar continua possível. Estorno depois do fechamento é aceito e não muda os débitos (decisão da T7b); as telas Figurinos e Lançar gasto avisam que o rateio está fechado. (Atualizado na T9: depois do fechamento as views mostram o rateio congelado.) Os triggers leem o rateio com `for share`, então um gasto ou troca de figurino feitos durante o fechamento esperam por ele. A confirmação aceita "fechar" em minúsculas e com espaços nas pontas. Mutações conferidas: tirar a checagem de gestor, a marcação de extra e o congelamento do figurino derrubam o pgTAP.

## T9: Relatório de gastos
**Descrição:** tela com o total por categoria, o total rateado, a sobra de arredondamento, a seção **GASTOS EXTRAS** (lista e total) e o total geral.
**Critérios de aceite:**
- [x] Total rateado + GASTOS EXTRAS = total geral
- [x] A sobra de arredondamento aparece (critério 2c)
**Verificação:**
- [x] Teste de tela com dados fixos (`tests/telas/relatorio.test.tsx`) + regra pura (`tests/relatorio.test.ts`) + pgTAP da view (`relatorio.test.sql`, 8 testes) + integração (somas da view = gastos não estornados)
- [x] Manual: conferir os números com a tela de Gastos (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T8
**Arquivos:** `supabase/migrations/0006_relatorio_view.sql`, `supabase/migrations/0007_rateio_congelado.sql`, `src/app/(diretoria)/relatorio.tsx`, `src/data/relatorio.ts`, `src/lib/relatorio.ts`
**Tamanho:** S
**Notas:** a view `gastos_por_categoria` (security_invoker, só Diretoria/gestor) soma por categoria os gastos não estornados e os estornados depois do fechamento (marcados), separando `extra`. "Total rateado" = gastos de antes do fechamento (as 5 categorias, sempre listadas); se parte dele não tiver quem pague (tipo sem brincantes), a tela avisa o valor. A sobra e o não rateado vêm de `resumo_rateio`. A lista de extras reaproveita `useGastos` com o novo filtro `extra` e abre o detalhe do gasto. Atalho "Relatório de gastos" no painel para toda a Diretoria. Mutação conferida: tirar o filtro de estornados da view derruba o pgTAP. **Decisão do Checkpoint 2 — valores congelados:** depois do fechamento, Figurinos e relatório mostram o rateio congelado (migration 0007). Entra no rateio o gasto não extra e não estornado, ou estornado depois do fechamento (`gastos.estorno_pos_fechamento`, gravado pela RPC, que espera o fechamento com `for share`; comparar horários não serve, porque `now()` é o início da transação). Esse estorno continua no total rateado e aparece numa linha à parte, "Estornado depois do fechamento", que sai do total geral: total geral = rateado − estornado depois do fechamento + extras. O valor fixado de um tipo não muda depois do fechamento (QFE04, até com service_role); renomear e criar tipo continuam possíveis. pgTAP `rateio_congelado.test.sql` (17 testes): views iguais às do fechamento e ao débito congelado; tirar o estorno pós-fechamento das views ou a trava do valor fixado derruba o teste. As migrations das próximas tarefas foram renumeradas (T11 = `0008_parcelas.sql` … T17 = `0012_painel_view.sql`).

### ✅ Checkpoint 2
- [ ] Critérios 1, 2, 2b, 2c e 2d passando
- [ ] Revisão com você (em especial a tela de fechamento, por ser irreversível)

---

## Fase 3: Financeiro

## T10: Domínio do saldo e das parcelas (funções puras)
**Descrição:** em `src/domain/saldo.ts` e `parcelas.ts`, calcular débito, créditos, pago, restante e crédito a favor. Pagamento abate da parcela mais antiga para a mais nova; outros créditos abatem a partir das parcelas finais. Status das parcelas `aberta`, `parcial`, `paga`, `atrasada`. Isenção total ou parcial (R$ ou %). Estornos anulam o lançamento original.
**Critérios de aceite:**
- [x] R$ 80 com parcelas de R$ 50 → 1ª `paga`, 2ª `parcial` (R$ 30) (critério 3)
- [x] Isenção total → restante R$ 0,00 (critério 5)
- [x] Estorno de pagamento parcial volta ao estado anterior (critério 6)
**Verificação:**
- [x] `npm test -- domain` com cobertura ≥ 95% (48 testes, 100% em `src/domain/`); mutações conferidas: abatimento a partir do início, "atrasada" no próprio dia do vencimento, sem status "atrasada" e isenção total valendo o débito inteiro derrubam os testes
**Dependências:** T5
**Arquivos:** `src/domain/saldo.ts`, `src/domain/parcelas.ts`, `src/domain/centavos.ts`, `src/domain/tipos.ts`, `tests/domain/saldo.test.ts`, `tests/domain/parcelas.test.ts`
**Tamanho:** S
**Notas (decisões confirmadas):** isenção em % é sobre o **valor do figurino**, arredondada para baixo, e vira R$ no lançamento (`isencaoPercentualEmCentavos`, percentual em centésimos de ponto: 50% = 5000). Isenção **total** é uma marca: enquanto não for estornada, zera o restante (vale o que faltar, inclusive se um pagamento anterior for estornado depois) e nunca gera crédito a favor. "Pago" = só pagamentos; rifa, ajuda braçal e isenção são "abatimentos". Quando o crédito passa do parcelamento, o pagamento tem a preferência em cada parcela. Parcelas são ordenadas por vencimento (desempate pelo número), porque o vencimento pode ser editado; vencida e não quitada fica `atrasada` mesmo com pagamento parcial; no dia do vencimento ainda não está atrasada. `hoje` entra como parâmetro (aaaa-mm-dd no fuso do celular). Estorno de estorno, estorno duplicado e estorno de lançamento desconhecido são recusados.

## T11: Gerar parcelamento e editar vencimentos
**Descrição:** criar a tabela `parcelas` e a RPC `gerar_parcelas(brincante, quantidade, primeiro_vencimento)`, permitida só depois do fechamento. As parcelas são mensais, com vencimentos editáveis. A tela fica no detalhe do brincante.
**Critérios de aceite:**
- [x] R$ 170 em 3 parcelas soma exatamente R$ 170 (o centavo de ajuste fica na última)
- [x] Gerar parcelas antes do fechamento é recusado
- [x] Gestor edita um vencimento; Diretoria só vê
**Verificação:**
- [x] Testes da RPC e de RLS (`parcelas.test.sql`, 29 testes) + integração pela API (rateio aberto: recusa) + testes de tela (`tests/telas/brincante.test.tsx`)
- [x] Manual: parcelar um brincante (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T8, T10
**Arquivos:** `supabase/migrations/0008_parcelas.sql`, `src/app/(diretoria)/brincantes/[id].tsx`, `src/data/parcelas.ts`, `src/lib/parcela.ts`, `src/domain/parcelas.ts` (`valoresDasParcelas`)
**Tamanho:** M
**Notas (escolhas, mudar se preciso):** de 1 a 12 parcelas; cada uma = débito ÷ quantidade para baixo, com o ajuste na última (R$ 56,66 + 56,66 + 56,68), igual em SQL e em `valoresDasParcelas` (prévia na tela). Vencimentos mensais contados do primeiro: dia 31 vira o último dia dos meses curtos (31/01 → 28/02 → 31/03). O parcelamento de cada pessoa é gerado **uma vez só** (QFE07): não há "refazer"; se for preciso, entra numa tarefa nova. Recusas: rateio aberto (QFE06), sem figurino no rateio fechado (QFE08), quantidade/data inválidas (22023). Inativo também é parcelado e continua vendo as próprias parcelas. Só o vencimento muda, e só pelo gestor; parcela não é apagada nem tem valor/número alterado, nem com service_role (QFE09). A RPC espera um fechamento em andamento (`for share`) e trava a pessoa (`for update`) contra dois parcelamentos ao mesmo tempo. Acesso à tela: tocar no nome em Figurinos → tipo → "Quem usa" (a lista de brincantes vem na T17). O status das parcelas usa `distribuirNasParcelas` sem créditos até a T12 trazer os lançamentos. Mutações conferidas: tirar a checagem de gestor, a de rateio aberto e o ajuste na última parcela derrubam o pgTAP.

## T12: Livro-caixa, lançamento de pagamento com baixa automática, e estorno
**Descrição:** criar a tabela `lancamentos` (tipo, valor_centavos, brincante, criado_por, criado_em, estorno_de, motivo), com trigger que bloqueia UPDATE/DELETE; a view `saldo_brincante`; as RPCs `lancar_pagamento` e `estornar`; a tela Lançar (aba Pagamento); e o pago/restante no detalhe do brincante.
**Critérios de aceite:**
- [x] Lançar um pagamento atualiza na hora o pago, o restante e o status das parcelas (critério 3)
- [x] Estornar exige motivo; o original e o estorno aparecem; o saldo volta ao estado anterior (critério 6)
- [x] `DELETE`/`UPDATE` em `lancamentos` é recusado pelo banco
**Verificação:**
- [x] Teste de paridade: `saldo_brincante` (SQL) = `src/domain/saldo.ts` (`tests/integracao/paridade-saldo.test.ts`; tirar o filtro de estorno da view derruba o teste)
- [x] Testes de RLS e dos triggers (`lancamentos.test.sql`, 38 testes) + testes de tela (detalhe do brincante e Lançar)
- [x] Manual: pagar e estornar no celular (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T11
**Arquivos:** `supabase/migrations/0009_lancamentos.sql`, `src/app/(diretoria)/lancar.tsx`, `src/app/(diretoria)/brincantes/[id].tsx`, `src/data/lancamentos.ts`, `src/lib/lancamento.ts`, `src/components/ItemLancamento.tsx`, `tests/integracao/paridade-saldo.test.ts`
**Tamanho:** M
**Notas:** **pagamento a qualquer hora** (decisão confirmada): antes do fechamento o débito é o cobrado atual do tipo (provisório); depois, o congelado. O enum `tipo_lancamento` já tem `rifa`, `ajuda_bracal`, `isencao` e `estorno`, e a view já trata todos (T13/T14 só criam as RPCs); `isencao_total` é uma coluna. A RPC de estorno é `estornar_lancamento(id, motivo)` e serve para qualquer tipo: o estorno repete o valor do original (para o histórico), aponta para ele (`estorno_de` único: estorna uma vez só; dois estornos ao mesmo tempo → QFE01) e estorno não se estorna (QFE11). Livro-caixa imutável até com service_role (QFE10). Pessoa sem figurino pode pagar (fica a favor). A view lista quem tem figurino, valor congelado ou lançamento. **Pendente para a T15:** o débito provisório vem de `custo_por_tipo`, que só a Diretoria lê; para o brincante, com o rateio aberto, o débito aparece como 0. Tela Lançar: só a aba Pagamento por enquanto; abre com a pessoa escolhida (vindo do detalhe) ou com busca pelo nome (vindo do painel). Os testes pgTAP passam a limpar `lancamentos` no início, porque a paridade deixa lançamentos no banco local.

## T13: Ajuda braçal e isenção
**Descrição:** abas "Ajuda braçal" (descrição + R$) e "Isenção" (total, ou parcial em R$ ou %, com motivo obrigatório) na tela Lançar, por RPC. A isenção em % é convertida para R$ no momento do lançamento.
**Critérios de aceite:**
- [x] Ajuda braçal de R$ 30 reduz o restante em R$ 30 a partir das parcelas finais (`abatimentos.test.sql`; a ordem das parcelas está em `src/domain/parcelas.ts`)
- [x] Isenção total zera o restante; sem motivo, não salva (critério 5): recusado pela RPC (22023), pela constraint (até com service_role) e pelo formulário
**Verificação:**
- [x] Testes das RPCs (`abatimentos.test.sql`, 33 testes) + paridade com ajuda braçal e isenção em R$ + testes de tela (Lançar e detalhe do brincante)
- [x] Manual: lançar os dois tipos (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T12
**Arquivos:** `supabase/migrations/0010_abatimentos.sql`, `app/(diretoria)/lancar.tsx`, `src/data/lancamentos.ts`
**Tamanho:** S

**Notas:** isenção em % **sobre o valor do figurino** (decisão confirmada), arredondada para baixo, e **só depois do fechamento** (antes, o valor ainda não existe: QFE06; sem figurino no rateio fechado: QFE08). O app nem oferece a opção % sem valor congelado. O valor vira R$ no lançamento e o % fica guardado em `percentual_centesimos` para o histórico ("33,33% do figurino"). **Isenção total sempre zera** (decisão confirmada): é uma marca, com valor 0; só uma valendo por vez (a segunda é recusada com QFE12, com trava na pessoa contra duas ao mesmo tempo); estornada, o restante volta e pode lançar outra. Ajuda braçal e isenção valem a qualquer hora e abatem das parcelas finais. A tela Lançar ganhou "Tipo de lançamento" (Pagamento | Ajuda braçal | Isenção); o botão no detalhe do brincante virou "Novo lançamento".

## T14: Rifas (beneficiário livre, divisão, troca)
**Descrição:** criar as tabelas `rifas` e `vendas_rifa`; a RPC `lancar_venda_rifa(venda, divisao[])`, que valida soma = valor da venda e gera um crédito por beneficiário; e a RPC `trocar_beneficiarios`, que estorna e cria novos créditos. Criar a tela Rifas e a aba "Rifa" em Lançar, com o atalho "dividir igualmente".
**Critérios de aceite:**
- [x] Venda sem troca credita quem vendeu; não existe opção "grupo" (critério 4): `rifas.test.sql` e teste da tela Lançar
- [x] Trocar o beneficiário de B para C gera 3 lançamentos e o saldo de A não muda (critério 4b): `rifas.test.sql` e teste do detalhe da rifa
- [x] Divisão R$ 30 + R$ 20 funciona; somas de R$ 49 ou R$ 51 são recusadas no app e no banco (critério 4c): app (`rifa.test.ts`, telas Lançar e detalhe) e banco (QFE14)
**Verificação:**
- [x] Testes das RPCs (incluindo soma inválida chamada direto no banco): `rifas.test.sql` + integração `tests/integracao/rifas.test.ts` (rodados de novo depois do app: pgTAP 288/288, integração 36/36)
- [x] Manual: lançar, dividir e trocar (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T12
**Arquivos:** `supabase/migrations/0011_rifas.sql`, `app/(diretoria)/rifas/{index,editar,[id]}.tsx`, `app/(diretoria)/lancar.tsx`, `src/components/EditorDivisao.tsx`, `src/data/rifas.ts`, `src/lib/rifa.ts`, `src/domain/divisao.ts`
**Tamanho:** M

**Notas:** a tela Rifas virou a pasta `rifas/` (lista, cadastro/edição e detalhe), como `figurinos/`. A venda é lançada na aba "Rifa" de Lançar, na pessoa que vendeu: crédito para ela ou dividido entre pessoas ativas (o editor de divisão começa com o vendedor). "Dividir igualmente" dá o centavo que sobra para o primeiro da lista. No detalhe da rifa, o gestor troca os beneficiários (a divisão atual vem preenchida) ou estorna a venda inteira com motivo; a Diretoria só vê. Com venda, o valor do bilhete fica travado no formulário (o banco recusa com QFE13).

### ✅ Checkpoint 3
- [ ] Critérios 3, 4, 4b, 4c, 5 e 6 passando
- [ ] Paridade SQL × domínio verde
- [ ] Revisão com você

---

## Fase 4: Visões

## T15: Tela "Meu figurino" (brincante)
**Descrição:** tela inicial do brincante, com tipo e valor do figurino, pago, restante, barra de progresso, crédito a favor e próximas parcelas.
**Critérios de aceite:**
- [x] Os valores batem com os que a Diretoria vê para o mesmo brincante: `meu_figurino.test.sql` e integração `tests/integracao/meu-figurino.test.ts` (saldo, tipo e parcelas iguais; com o rateio aberto)
- [x] Mostra corretamente o estado "rateio ainda aberto" (valor provisório)
**Verificação:**
- [x] Teste de tela (`tests/telas/meu-figurino.test.tsx`, 9 testes)
- [x] Manual: entrar como brincante do seed (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T12
**Arquivos:** `supabase/migrations/0012_debito_provisorio.sql`, `app/(brincante)/meu-figurino.tsx`, `src/components/ProgressoPagamento.tsx`, `src/components/ItemParcela.tsx`
**Tamanho:** S

**Notas:** resolvido o pendente da T12: com o rateio aberto, o débito do brincante saía 0 porque o provisório vinha de `custo_por_tipo`, que só a Diretoria lê. Agora `debito_provisorio(tipo)` (security definer) devolve só o valor cobrado do tipo, e só para a Diretoria ou para quem é daquele tipo; o brincante continua sem ver custos, materiais e despesas gerais. Para isso, `rateio_base` passou a responder também a código do servidor (`current_user` fora de `anon`/`authenticated`); pela API, nada muda. A tela continua em `meu-figurino.tsx` (o nome que a T3 já usava). A barra conta pagamentos + abatimentos sobre o débito, arredondada para baixo (100% só quando quitou); para o leitor de tela é um `progressbar` com o valor em texto. "Próximas parcelas" mostra até 3 parcelas não pagas (atrasadas primeiro, pela ordem de vencimento), com a mesma distribuição da Diretoria.

## T16: Histórico com filtros, autor e paginação
**Descrição:** tela única de histórico. A Diretoria vê todos, com filtros por brincante, tipo e período; o brincante vê só o seu. Cada lançamento mostra o autor, a data e o vínculo com o estorno. A lista carrega aos poucos.
**Critérios de aceite:**
- [x] O estorno aparece ligado ao lançamento original (nos dois sentidos): `historico.test.sql`, integração `tests/integracao/historico.test.ts` e teste de tela
- [x] O brincante não consegue filtrar para outro brincante (a RLS garante): pgTAP e integração (filtrar pelo João devolve vazio para a Maria); a tela do brincante nem oferece o filtro e sempre pede o próprio id
- [x] A rolagem com 1.000 lançamentos de seed fica fluida: no banco, cada página de 30 leva de 2 a 14 ms com ~1.090 lançamentos; no celular, fluida com 1.034 (conferido no celular, Expo Go, 10/12/2026)
**Verificação:**
- [x] Teste de tela com filtros (`tests/telas/historico.test.tsx`, 8 testes)
- [x] Manual: rolar o histórico com o seed grande (`supabase/seeds/historico_grande.sql`) (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T12
**Arquivos:** `supabase/migrations/0013_historico.sql`, `app/historico.tsx`, `src/data/historico.ts`, `src/lib/historico.ts`, `src/components/ItemLancamento.tsx`, `supabase/seeds/historico_grande.sql`
**Tamanho:** M

**Notas:** view `historico_lancamentos` (security_invoker): pessoa, autor, rifa e vendedor, e o estorno ligado ao original nos dois sentidos. **O brincante vê o nome de quem lançou** (a SPEC pede que todo lançamento mostre o gestor): `nome_do_autor` só revela nomes de quem é da Diretoria; e-mail e o resto continuam fechados (decisão para revisar). Quem vendeu a rifa só aparece para quem pode ver a venda (Diretoria e o próprio vendedor). A rota é `src/app/historico.tsx`, na raiz, para os dois papéis; o brincante tem filtro de tipo e período, sem o de pessoa. Página de 30, na ordem do índice `(criado_em desc, id)`. Ponto de atenção: com os joins da view o banco ordena todas as linhas visíveis antes de cortar a página; com milhares é rápido, mas se o livro-caixa passar de dezenas de milhares, trocar a paginação por cursor (keyset). O seed grande **não** entra no `db reset`; lançamento não se apaga, então para limpar é `npx supabase db reset`.

## T17: Painel da Diretoria, lista de brincantes com busca, e inativação
**Descrição:** painel com total gasto, arrecadado e a receber, inadimplentes e status do rateio. Lista de brincantes com busca por nome, paginação e saldo de cada um. Ação "marcar inativo", só para gestor.
**Critérios de aceite:**
- [x] Com 200 brincantes de seed, a busca por nome responde em menos de 1 s: com `supabase/seeds/brincantes_grande.sql` (220 na view), ~9 ms no banco; `tests/integracao/brincantes.test.ts` mede pela API (< 1 s)
- [x] Um inativo mantém a dívida, as parcelas e o acesso ao app: `painel.test.sql` e `tests/integracao/inativacao.test.ts` (o João inativo entra, lê o mesmo saldo e ainda pode pagar)
- [x] Os totais do painel batem com o relatório e com a soma dos saldos: o total gasto é o total geral do próprio relatório (`montarRelatorio`); arrecadado e a receber vêm somados da `saldo_brincante` (pgTAP confere com a soma)
**Verificação:**
- [x] Teste de tela do painel (`tests/telas/painel.test.tsx`), da lista (`brincantes.test.tsx`) e da inativação (`brincante.test.tsx`)
- [x] Manual: inativar um brincante e conferir o saldo (conferido no celular, Expo Go, 10/12/2026)
**Dependências:** T12
**Arquivos:** `supabase/migrations/0014_painel.sql`, `app/(diretoria)/painel.tsx`, `app/(diretoria)/brincantes/index.tsx`, `app/(diretoria)/brincantes/[id].tsx`, `src/data/painel.ts`, `src/data/brincantes.ts`, `supabase/seeds/brincantes_grande.sql`
**Tamanho:** M

**Notas:** o painel continua em `painel.tsx` (a rota inicial da Diretoria) e a migração é a `0014` (a `0012` virou o débito provisório da T15). **Arrecadado = só pagamentos** (o dinheiro que entrou); rifas, ajuda braçal e isenções aparecem à parte, e o crédito a favor também. **Inadimplente** = tem parcela vencida e não quitada, na data do celular; a função `inadimplentes(hoje)` usa a mesma distribuição do domínio (pagamento quita da mais antiga, abatimento das últimas), e a equivalência está provada pelos casos do pgTAP (não há paridade por integração porque o rateio local está aberto e fechá-lo é irreversível). No dia do vencimento ainda não está atrasada. Inativos aparecem nos inadimplentes, marcados. A lista de brincantes vem da `saldo_brincante` (quem tem figurino ou lançamento). Inativar pede confirmação e fica no fim do detalhe, só para gestor; reativar é direto. O seed de 200 brincantes **não** entra no `db reset`.

## T18: Auditoria de RLS e modo somente leitura da Diretoria (consulta)
**Descrição:** revisar todas as tabelas, views e RPCs. Completar os testes de RLS por papel. Esconder todos os botões de edição para a Diretoria (consulta).
**Critérios de aceite:**
- [x] O brincante A não lê nada do brincante B, em nenhuma tabela ou view (critério 7)
- [x] A Diretoria (consulta) lê tudo e não grava nada, nem por chamada direta à API (critério 7b)
- [x] O figurinista (gestor) faz tudo que o tesoureiro-chefe faz (critério 7c)
**Verificação:**
- [x] `npm run test:rls` cobre todas as tabelas e RPCs
- [x] Manual: navegar como Diretoria (consulta) sem ver nenhum botão de edição (conferido no celular, Expo Go, 10/12/2026)
**Notas:** `supabase/tests/database/rls_auditoria.test.sql` (93 asserções): catálogo (RLS em toda tabela, views security_invoker, nada para anon, search_path fixo, listas exatas de RPCs e colunas graváveis por authenticated — objeto novo sem grant explícito quebra o teste), brincante × outro brincante em cada tabela/view/RPC, Diretoria lendo tudo e recusada em todo insert/update/delete/RPC, figurinista fazendo todas as ações de gestor, gestor inativo sem poderes, anon sem acesso. `tests/integracao/rls.test.ts` repete o essencial pela API. Migration 0015 revoga EXECUTE de duas funções de trigger e os privilégios padrão do schema public. No app, `ehGestor` (= `is_gestor()`: gestor **ativo**) e `SoGestor` substituem `papel === 'gestor'` repetido.
**Decisão para revisar:** o brincante beneficiado por uma venda de rifa vê a linha dessa venda (com o id de quem vendeu, sem o nome), porque é a origem do próprio crédito. Rifas (nome e valor do bilhete) e a data de fechamento do rateio são visíveis a todos.
**Dependências:** T13, T14, T15, T16, T17
**Arquivos:** `tests/rls/*.test.ts`, `src/components/SoGestor.tsx`, ajustes pontuais nas telas
**Tamanho:** M

### ✅ Checkpoint 4
- [ ] Critérios 7, 7b, 7c e 7d passando
- [x] Fluxo completo testado no Expo Go: cadastro → gastos → fechamento → parcelas → pagamentos → histórico (roteiro `tasks/roteiro-celular.md`, 10/12/2026)
- [ ] Revisão com você

---

## Fase 5: Entrega

## T19: Supabase de produção, provedor de e-mail e builds Android/iOS
**Descrição:** criar o projeto Supabase de produção e aplicar as migrações; configurar o SMTP (Resend) e o modelo do e-mail com o código; gerar os builds EAS `preview` para Android (APK) e iOS (TestFlight, se houver conta Apple). Documentar no README como instalar.
**Critérios de aceite:**
- [ ] O código de login chega no e-mail real em menos de 1 minuto
- [ ] O APK instala e funciona em um Android real; o iOS funciona via TestFlight, ou fica registrado como pendente da conta Apple (critério 8)
- [x] Nenhuma chave secreta no repositório nem no app
**Verificação:**
- [ ] Manual: login e um pagamento de ponta a ponta em produção
- [x] Varredura de segredos no repositório
**Notas (preparação feita, 07/12/2026):** decisões do usuário: identificador `br.com.sanfonabranca.financeiro`; e-mail pelo Resend com domínio próprio; iOS **pendente da conta Apple** (critério 8 fica pendente para iPhone); o usuário cria as contas (Supabase, Resend, Expo) seguindo o roteiro do README. Feito: `eas.json` (preview = APK interno, ambiente `preview` do Expo), identificadores no `app.json`, `src/lib/configuracao.ts` (o app não abre com chave secreta), README com desenvolvimento, roteiro de produção e instalação. Varredura de segredos no conteúdo e no histórico: limpa. `npm audit`: 22 moderados (minimatch, só ferramentas de build/teste), nenhum alto/crítico. `expo-doctor`: 20/20.
**Notas (produção, 11/12/2026):** decisão do usuário: **projeto 100% gratuito**. Troca o Resend (exige domínio pago) por SMTP do Gmail com senha de app; iOS fica fora (conta Apple paga); Android por APK em link (sem Google Play). Feito: Supabase Free `pldldugtuxbyxsvnpfsl` (us-east-1) com as 16 migrações e `cadastrar-pessoa`; `db advisors` só aponta as RPCs `security definer` chamáveis por `authenticated`, todas conferem o papel por dentro; SMTP Gmail e Auth configurados no painel; primeiro gestor (Alber) cadastrado; pedido de código pela API respondeu 200. Riscos do plano Free: o projeto pausa após 1 semana sem uso (Resume no painel, dados preservados) e não há backup automático (`db dump --remote`).
**Falta:** `eas init` + `eas env:set` + build do APK; teste de ponta a ponta no Android real.
**Dependências:** T18 · ⚠️ **perguntar antes:** contratar o provedor de e-mail e a conta Apple
**Arquivos:** `eas.json`, `app.json`, `README.md`, `.env.example`
**Tamanho:** M

### ✅ Checkpoint final
- [ ] Todos os critérios de aceite da spec passando
- [ ] App instalado em um Android e um iPhone reais
- [ ] Pronto para a Diretoria usar
