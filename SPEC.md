# Spec: Controle Financeiro de Quadrilha Junina — V1

Status: proposto (aguardando aprovação)

## Objetivo

Um app para celular que mostra, de forma transparente, quanto custou cada figurino da quadrilha e quanto cada brincante já pagou e ainda deve.

**Usuários**
| Papel | Quem | O que pode fazer |
|---|---|---|
| **Gestor** | **tesoureiro-chefe** e **figurinista** (os dois com os mesmos poderes) | **tudo**: cadastrar brincantes, tipos de figurino, gastos, parcelas, pagamentos, rifas, ajuda braçal, isenções, estornos e fechar o rateio |
| **Diretoria (consulta)** | demais membros da Diretoria (~18) | **ver tudo** (painel, brincantes, gastos, relatório, histórico de todos), mas **não lançam nem alteram nada** |
| **Brincante** | ~200 | ver **apenas** o próprio figurino, saldo e histórico |

- Os papéis são garantidos **no banco de dados (RLS)**, não só escondendo botões: mesmo por chamada direta à API, só um gestor consegue gravar.
- Um gestor atribui e muda o papel de cada pessoa. O app deve impedir que fique sem nenhum gestor.

Nas histórias e regras abaixo, "gestor" é quem altera dados, e "Diretoria" é quem pode ver os dados de todos (os gestores fazem parte da Diretoria).

**Tamanho:** cerca de **20 pessoas na Diretoria** e **200 brincantes**.
- Todo lançamento registra **qual gestor lançou e quando**, e isso aparece no histórico.
- As listas de brincantes, gastos e histórico têm **busca por nome** e carregam aos poucos (paginação).
- O plano gratuito do Supabase atende esse volume com folga: o limite é de 50 mil usuários ativos por mês, e o grupo tem cerca de 220.

**Histórias de usuário**
1. Como gestor, registro cada gasto de material ligado a um tipo de figurino, para saber quanto custa cada tipo.
2. Como gestor, registro despesas gerais (transporte, combustível, alimentação, outras), que são rateadas entre todos os figurinos.
3. Como Diretoria, vejo o custo detalhado de cada tipo de figurino: materiais, parte das despesas gerais e total.
3b. Como gestor, fecho o rateio. Gastos lançados depois do fechamento não mudam os débitos e aparecem no relatório como **GASTOS EXTRAS**.
3c. Como Diretoria, vejo o relatório de gastos: total por categoria, total rateado, GASTOS EXTRAS e total geral.
4. Como gestor, atribuo um tipo de figurino a cada brincante e defino em quantas parcelas ele vai pagar e quando cada uma vence.
5. Como gestor, lanço um pagamento e o sistema dá baixa sozinho: abate do saldo e mostra o valor pago e o restante.
6. Como gestor, lanço outras formas de abatimento: rifa, ajuda braçal (vira desconto) e isenção (total ou parcial).
7. Como gestor, cadastro uma rifa e lanço as vendas. O crédito vai para **quem vendeu**, mas em qualquer venda posso direcionar o valor recebido para **qualquer pessoa cadastrada** ou dividi-lo entre várias pessoas.
8. Como brincante, abro o app e vejo o total do meu figurino, quanto já paguei, quanto falta e as próximas parcelas.
9. Como Diretoria ou brincante, vejo o histórico completo de pagamentos e abatimentos. A Diretoria vê o de todos, com filtros; o brincante vê só o seu.

## Regras de negócio

**Custo do figurino**
- Cada **gasto** tem: descrição, categoria, valor, data, tipo de figurino (opcional) e, se quiser, quantidade e valor unitário.
- **Categorias:** `material`, `transporte`, `combustível`, `alimentação`, `outras despesas`.
- **Gasto de figurino**: gasto de material ligado a um tipo. Entra só no custo daquele tipo.
- **Despesa geral**: combustível, alimentação, outras despesas, ou qualquer gasto sem tipo. É **rateada igualmente entre todos os figurinos**, ou seja, entre todos os brincantes com figurino atribuído.
- **Custo do figurino de um brincante** = (gastos do seu tipo ÷ número de brincantes desse tipo) + (despesas gerais ÷ total de brincantes).
  - *Exemplo:* são 10 damas e 40 brincantes no total. Os materiais de dama somam R$ 1.500 e as despesas gerais somam R$ 800. Cada dama paga R$ 150 + R$ 20 = R$ 170.
- **Arredondamento:** cada parte do rateio é **arredondada para cima** no centavo (ex.: R$ 100 ÷ 3 → R$ 33,34 para cada um). A sobra (aqui, R$ 0,02) fica no caixa da quadrilha e aparece no relatório como **sobra de arredondamento**.
- **Gasto lançado errado** é **estornado** pelo gestor, com motivo: sai do custo dos figurinos e continua na lista marcado como estornado. Nunca é apagado nem editado; para corrigir, estorna-se e lança-se de novo.
- O gestor pode fixar manualmente o **valor do figurino** de um tipo (por exemplo, arredondar para R$ 200). Quando faz isso, o valor fixado substitui o calculado na cobrança, e o app mostra a diferença entre os dois.

**Fechamento do rateio e gastos extras**
- Enquanto o rateio está **aberto**, cada gasto lançado recalcula na hora o custo dos figurinos.
- O gestor **fecha o rateio**, por exemplo, quando terminam as compras e é hora de gerar as parcelas. Nesse momento o valor do figurino de cada brincante fica **congelado**.
- O fechamento é **definitivo**: o rateio **não pode ser reaberto**. Antes de fechar, o app mostra um resumo (valor de cada figurino e total rateado) e pede confirmação.
- Qualquer gasto lançado **depois do fechamento**, de qualquer categoria e inclusive material ligado a um tipo de figurino, é marcado automaticamente como **GASTO EXTRA**:
  - **não** entra no rateio e **não** muda o débito de ninguém;
  - aparece no relatório em uma seção própria, **GASTOS EXTRAS**, com o total e a lista detalhada.
- O relatório geral mostra: total rateado (separado por categoria) + total de GASTOS EXTRAS = total gasto pela quadrilha.

**Saldo do brincante**
```
Débito    = valor do figurino do brincante
Créditos  = pagamentos + rifas creditadas + ajuda braçal + isenções
Restante  = Débito − Créditos      (nunca menor que zero; o excedente aparece como "crédito a favor")
Pago      = soma dos pagamentos
```
- **Pagamento**: o valor abate as parcelas abertas **da mais antiga para a mais nova**. Pode ser parcial, e a parcela fica "parcialmente paga". Um valor maior que a parcela quita a parcela e já abate a seguinte.
- **Ajuda braçal**: o gestor registra a descrição do trabalho e o valor do abatimento **em R$**. Não há cálculo por hora.
- **Isenção**: total (zera o restante) ou parcial (em R$ ou %). O motivo é obrigatório.
- **Rifa**: cada rifa tem nome e valor do bilhete. O gestor lança quantos bilhetes cada brincante vendeu.
  - O crédito é **sempre individual**: por padrão, vai para quem vendeu.
  - **Não existe destino "grupo"**: o valor de uma rifa nunca vai para um caixa comum nem é rateado entre todos.
  - **Beneficiário livre**: em cada venda lançada, o gestor pode trocar quem recebe o crédito por **qualquer pessoa cadastrada**. Por exemplo, a venda é de A, mas o crédito vai para B. O histórico registra quem vendeu, quem recebeu e qual gestor fez a troca.
  - **Divisão entre várias pessoas**: o valor de uma venda pode ser repartido entre vários beneficiários cadastrados, em R$ (ex.: venda de R$ 50 → R$ 30 para B e R$ 20 para C). A soma das partes tem que ser **exatamente** o valor da venda, senão o app não deixa salvar. O formulário tem um atalho "dividir igualmente", e o centavo que sobrar vai para o primeiro da lista.
  - Trocar o beneficiário (ou a divisão) de uma venda já lançada gera um **estorno** do crédito antigo e um **novo crédito** para o novo beneficiário, mantendo a regra de nunca apagar.
- Descontos e créditos abatem o **restante** e são distribuídos nas parcelas finais, ou seja, encurtam o parcelamento.
- **Nada é apagado.** Um lançamento errado é **estornado**, com motivo, e o estorno aparece no histórico. Assim a auditoria fica completa.
- Todo valor é guardado em **centavos (inteiro)** e exibido como `R$ 1.234,56`.

**Brincante que sai do grupo**
- O gestor marca o brincante como **inativo**. A **dívida continua**: o débito, as parcelas e o histórico ficam como estão, e ele pode continuar pagando.
- O inativo continua contando no rateio, porque o figurino dele foi feito, e o valor dele **não** é redistribuído entre os outros.
- Ele continua podendo entrar no app para ver o próprio saldo.

**Parcelas**
- O gestor define o número de parcelas e o vencimento da primeira. Os vencimentos seguintes são mensais e podem ser editados.
- Status de cada parcela: `aberta`, `parcial`, `paga`, `atrasada` (vencida e não quitada).

## Telas

| Tela | Quem vê | Conteúdo |
|---|---|---|
| Login | todos | e-mail → código de 6 dígitos enviado por e-mail |
| Painel | Diretoria | total gasto, total arrecadado, total a receber, inadimplentes, status do rateio (aberto/fechado) |
| Relatório de gastos | Diretoria | total por categoria, total rateado, seção **GASTOS EXTRAS** (lista e total), total geral |
| Figurinos | Diretoria | lista de tipos → detalhe com gastos, custo calculado, valor cobrado e brincantes |
| Gastos | Diretoria | lista e cadastro de gastos, filtro por tipo e categoria |
| Brincantes | Diretoria | lista com saldo de cada um → detalhe com parcelas e lançamentos |
| Lançar | **só gestor** | formulário único: pagamento / ajuda braçal / isenção / venda de rifa |
| Rifas | Diretoria | rifas, bilhetes vendidos por brincante e beneficiários |
| Usuários e papéis | **só gestor** | cadastrar pessoas (nome + e-mail) e definir o papel: gestor, Diretoria (consulta) ou brincante |
| Histórico | todos | lançamentos em ordem do mais recente; filtros por brincante, tipo de lançamento e período (o brincante vê só os seus) |
| Meu figurino | brincante | custo do figurino, pago, restante, barra de progresso, próximas parcelas |

As telas da Diretoria são somente leitura para quem é **Diretoria (consulta)**: os botões de cadastrar, lançar, estornar e fechar o rateio só aparecem para o **gestor**.

## Tech Stack

- **App:** React Native + **Expo** (SDK atual), TypeScript, Expo Router, roda em Android e iPhone
- **Backend:** **Supabase**: Postgres, autenticação e Row Level Security, para que cada brincante só leia os próprios dados. O plano gratuito atende um grupo de quadrilha.
- **Login por e-mail:** Supabase Auth com **código de 6 dígitos enviado por e-mail** (OTP), sem senha para esquecer.
  - Só entra quem tem o e-mail **pré-cadastrado por um gestor**; e-mails desconhecidos são recusados.
  - **Toda pessoa precisa de um e-mail.** Quem ainda não tem precisa criar um (ex.: Gmail) antes de ser cadastrado.
  - O envio de e-mail embutido no Supabase tem limite baixo por hora e serve só para testes. Em produção, usar um **provedor de e-mail (SMTP)**, como o Resend, que tem plano gratuito suficiente para ~220 pessoas.
  - A sessão fica aberta por muito tempo, e o código só é pedido de novo ao trocar de celular ou sair do app.
- **Dados no app:** TanStack Query
- **Formulários:** React Hook Form + Zod
- **Distribuição:** EAS Build. No começo, o app é distribuído por link interno (APK no Android, TestFlight no iPhone), sem publicar nas lojas.

## Commands

```
Instalar:      npm install
Dev:           npx expo start
Testes:        npm test -- --coverage
Lint:          npm run lint
Typecheck:     npx tsc --noEmit
Banco local:   npx supabase start
Migrações:     npx supabase db push
Build Android: npx eas build -p android --profile preview
Build iOS:     npx eas build -p ios --profile preview
```

## Project Structure

```
src/app/             → telas (Expo Router; padrão do Expo SDK 58)
  (diretoria)/       → telas da Diretoria (edição só para gestor)
  (brincante)/       → telas do brincante
src/domain/          → regras de negócio puras: rateio, saldo, baixa de parcelas (sem React, sem rede)
src/data/            → acesso ao Supabase e hooks de query
src/components/      → componentes de UI
src/lib/money.ts     → centavos ↔ R$
supabase/migrations/ → schema SQL e políticas RLS
tests/               → testes de unidade e integração
```

## Code Style

```ts
// src/domain/parcelas.ts — regras puras, valores em centavos
export function aplicarPagamento(parcelas: Parcela[], valorCentavos: number): Parcela[] {
  let restante = valorCentavos;
  return parcelas
    .slice()
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento))
    .map((p) => {
      const aberto = p.valorCentavos - p.pagoCentavos;
      const abate = Math.min(aberto, restante);
      restante -= abate;
      return { ...p, pagoCentavos: p.pagoCentavos + abate };
    });
}
```
- Nomes de domínio em português (`brincante`, `parcela`, `estorno`, `diretoria`); termos técnicos em inglês.
- Nunca usar `number` com casas decimais para dinheiro: sempre centavos inteiros.
- Regras de cálculo só em `src/domain/`, e as telas nunca calculam saldo por conta própria.

## Testing Strategy

- **Jest** para `src/domain/`, com cobertura **≥ 95%**: rateio, saldo, baixa de parcelas, rifas, isenções, estornos e casos de borda (pagamento maior que o saldo, isenção depois de pagamento, estorno de pagamento parcial).
- **React Native Testing Library** para as telas principais: Lançar, Meu figurino, Histórico.
- **Testes de RLS** no Supabase local, para provar que um brincante não lê dados de outro brincante e que a Diretoria (consulta) não grava nada.
- Teste manual em um Android e um iPhone antes de cada distribuição.

## Boundaries

- **Sempre:** valores em centavos; regras em `src/domain` com teste; estorno em vez de apagar; checar RLS a cada tabela nova; rodar testes e typecheck antes de commit.
- **Perguntar antes:** mudar regras de rateio ou saldo; mudar o schema depois que houver dados reais; adicionar dependências grandes; publicar nas lojas; contratar ou trocar o provedor de e-mail.
- **Nunca:** commitar chaves do Supabase (`service_role`) ou do provedor de e-mail; deixar um brincante ver o saldo de outro; apagar lançamentos financeiros.

## Success Criteria

1. Com o rateio aberto, cadastrar um gasto ligado a "Dama" atualiza na hora o custo do tipo Dama e o total geral.
2. Com 10 damas, 40 brincantes, R$ 1.500 de material de dama e R$ 800 de despesas gerais (combustível + alimentação + outras), cada dama tem débito de R$ 170.
2b. Depois de fechar o rateio, lançar R$ 100 de alimentação não muda o débito de nenhum brincante. O valor aparece em GASTOS EXTRAS no relatório, e o total geral aumenta R$ 100.
2c. Um gasto geral de R$ 100 com 3 brincantes gera R$ 33,34 para cada um, e o relatório mostra R$ 0,02 de sobra de arredondamento.
2d. Depois do fechamento, o app não oferece nenhuma forma de reabrir o rateio, e o banco de dados recusa a mudança mesmo por chamada direta.
3. Ao lançar R$ 80 para um brincante com parcelas de R$ 50, a 1ª parcela fica `paga`, a 2ª fica `parcial` (R$ 30), e o painel dele mostra o pago e o restante corretos.
4. Uma venda de rifa de R$ 50 feita por A, sem troca, aumenta o crédito de A em R$ 50. O app não oferece nenhuma opção de destinar uma rifa ao grupo.
4b. Uma venda de rifa de R$ 50 feita por A e direcionada a B aumenta o crédito de B em R$ 50 e não muda o saldo de A. Se depois o beneficiário for trocado para C, B perde os R$ 50 (por estorno), C ganha os R$ 50, e os três lançamentos aparecem no histórico.
4c. Uma venda de R$ 50 dividida em R$ 30 para B e R$ 20 para C aumenta o crédito de B em R$ 30 e o de C em R$ 20. Uma divisão que some R$ 49 ou R$ 51 é recusada.
5. Uma isenção total deixa o restante em R$ 0,00 e todas as parcelas abertas como quitadas por isenção.
6. Estornar um pagamento devolve o saldo ao estado anterior, e os dois lançamentos (original e estorno) aparecem no histórico.
7. Logado como brincante A, não é possível ver dados do brincante B, nem pelo app nem por chamada direta à API (garantido por RLS).
7b. Logado como Diretoria (consulta), é possível ver o saldo e o histórico de qualquer brincante. A tela não mostra nenhum botão de lançar ou alterar, e uma tentativa de gravar por chamada direta à API é recusada (RLS).
7c. Logado como figurinista, é possível fazer tudo que o tesoureiro-chefe faz, inclusive estornar e fechar o rateio.
7d. Uma pessoa com e-mail cadastrado entra informando o e-mail e o código recebido. Um e-mail que não foi cadastrado por um gestor não consegue entrar.
8. O app roda em Android e iPhone pela distribuição interna do EAS.

## Out of Scope (Deferred para V2)

- Pagamento via Pix integrado ou com QR Code: na V1 o gestor lança manualmente.
- Notificação de parcela vencendo: exige configurar push.
- Foto ou nota fiscal anexada a cada gasto: exige armazenamento de arquivos.
- Várias temporadas ou anos, e várias quadrilhas no mesmo app: na V1 há uma quadrilha e uma temporada ativa.
- Exportar relatório em PDF ou Excel.
- Uso offline com sincronização.
- Login por telefone (SMS), para quem não tem e-mail: tem custo por mensagem.

## Open Questions

Nenhuma em aberto. Todas as decisões foram respondidas e incorporadas acima.
