# Plano de Implementação: Controle Financeiro de Quadrilha Junina — V1

Spec de origem: `SPEC.md` (aprovada em 2026-12-04)
Lista de tarefas: `tasks/todo.md`

## Visão geral

App Expo (Android + iPhone) com backend Supabase. Ele calcula o custo de cada figurino por rateio, congela esse valor no fechamento e controla o saldo de cada brincante por meio de um **livro-caixa imutável**: pagamentos, rifas, ajuda braçal, isenções e estornos. Há três papéis: gestor, Diretoria (consulta) e brincante. As permissões são garantidas pelo banco de dados.

A construção é feita em **fatias verticais**. Cada tarefa entrega uma funcionalidade completa (banco + regra + tela) que pode ser testada.

## Decisões de arquitetura

1. **Livro-caixa só de inclusão.** A tabela `lancamentos` só recebe `INSERT`. Um trigger bloqueia `UPDATE` e `DELETE`. Correção é sempre um novo lançamento do tipo `estorno`, que aponta para o original. O saldo é sempre **derivado** do livro-caixa e nunca guardado solto. *Por quê:* a spec pede que nada seja apagado e que a auditoria seja completa.
2. **Gravações por funções no banco (RPC).** Operações com várias etapas são funções Postgres que rodam numa única transação e checam `is_gestor()`. Exemplos: fechar o rateio, lançar uma venda de rifa dividida, trocar o beneficiário (estorno + novo crédito), estornar. *Por quê:* garante atomicidade com dois gestores lançando ao mesmo tempo, e a regra fica do lado do servidor.
3. **RLS por papel.** Funções auxiliares `papel_atual()`, `is_gestor()` e `is_diretoria()`. A leitura é liberada para a Diretoria em tudo e para o brincante só nas próprias linhas. A gravação é liberada só para o gestor. Não existe política de `DELETE`.
4. **Regras de cálculo duplicadas de propósito, e testadas.** A parte do rateio que precisa de listagem (saldo resumido dos 200 brincantes) fica numa *view* SQL. A distribuição em parcelas e o status de cada parcela ficam em `src/domain` (TypeScript puro). Um teste compara os dois para os mesmos dados. *Por quê:* listar 200 saldos no celular a partir do livro-caixa bruto seria lento.
5. **Fechamento do rateio = foto dos valores.** `fechar_rateio()` grava `valor_figurino_centavos` de cada brincante e a data/hora do fechamento numa tabela de uma linha só. Um trigger impede reabrir. Outro trigger marca `extra = true` em todo gasto inserido depois do fechamento.
6. **Arredondamento para cima por componente.** As partes do tipo e da despesa geral são calculadas separadamente, cada uma arredondada para cima (`ceil`). Sobra = soma cobrada − total gasto rateado.
7. **Cadastro de pessoas por Edge Function.** O gestor cadastra nome, e-mail e papel. Uma Edge Function com a chave `service_role` cria o usuário no Supabase Auth. O app chama `signInWithOtp({ shouldCreateUser: false })`, então um e-mail não cadastrado não consegue entrar. *Por quê:* a chave `service_role` nunca vai para o celular.
8. **Dinheiro em centavos inteiros** em todo o caminho: colunas `bigint` com sufixo `_centavos`, e `src/lib/money.ts` cuida da exibição.

## Grafo de dependências

```
Ambiente (T0)
  └─ Scaffold + money (T1)
       └─ Schema base + papéis + RLS (T2)
            ├─ Login e-mail OTP (T3)
            │    └─ Usuários e papéis (T4)
            └─ Domínio rateio (T5)
                 └─ Tipos de figurino (T6)
                      └─ Gastos + custo por tipo (T7)
                           └─ Estorno de gastos (T7b)
                                └─ Fechamento do rateio (T8)
                                ├─ Relatório de gastos (T9)
                                └─ Domínio saldo/parcelas (T10)
                                     └─ Parcelamento (T11)
                                          └─ Livro-caixa + pagamento + estorno (T12)
                                               ├─ Ajuda braçal + isenção (T13)
                                               ├─ Rifas (T14)
                                               ├─ Meu figurino (T15)
                                               ├─ Histórico (T16)
                                               └─ Painel + lista de brincantes (T17)
                                                    └─ Auditoria de RLS e modo consulta (T18)
                                                         └─ Produção + builds (T19)
```

## Lista de tarefas (resumo; detalhes em `tasks/todo.md`)

### Fase 0: Ambiente
- [ ] T0: Preparar o computador e as contas

### Fase 1: Fundação e acesso
- [ ] T1: Criar o projeto Expo, configurar lint e testes, e criar `money.ts`
- [ ] T2: Schema base de pessoas e papéis, com RLS
- [ ] T3: Login por e-mail com código, levando cada papel à sua tela
- [ ] T4: Tela "Usuários e papéis"

**Checkpoint 1:** login funcionando para os 3 papéis, RLS de `pessoas` testada, revisão com você.

### Fase 2: Custos e rateio
- [ ] T5: Domínio do rateio (funções puras)
- [ ] T6: Tipos de figurino e atribuição aos brincantes
- [ ] T7: Gastos e custo por tipo (tela Figurinos)
- [ ] T7b: Estorno de gastos (corrigir gasto lançado errado sem apagar)
- [ ] T8: Fechamento definitivo do rateio e GASTOS EXTRAS
- [ ] T9: Relatório de gastos

**Checkpoint 2:** critérios 1, 2, 2b, 2c e 2d da spec passando, revisão com você.

### Fase 3: Financeiro
- [ ] T10: Domínio do saldo e das parcelas (funções puras)
- [ ] T11: Gerar parcelamento e editar vencimentos
- [ ] T12: Livro-caixa, lançamento de pagamento com baixa automática, e estorno
- [ ] T13: Ajuda braçal e isenção
- [ ] T14: Rifas (beneficiário livre, divisão, troca)

**Checkpoint 3:** critérios 3, 4, 4b, 4c, 5 e 6 passando, view SQL igual ao domínio TS, revisão com você.

### Fase 4: Visões
- [ ] T15: Tela "Meu figurino" (brincante)
- [ ] T16: Histórico com filtros, autor e paginação
- [ ] T17: Painel da Diretoria, lista de brincantes com busca, e inativação
- [ ] T18: Auditoria de RLS e modo somente leitura da Diretoria (consulta)

**Checkpoint 4:** critérios 7, 7b, 7c e 7d passando, fluxo completo testado no celular, revisão com você.

### Fase 5: Entrega
- [ ] T19: Supabase de produção, provedor de e-mail e builds Android/iOS

**Checkpoint final:** todos os critérios da spec, app instalado em um Android e um iPhone reais.

## Paralelização

- Depois de T2: **T3/T4** (acesso) e **T5** (domínio do rateio) são independentes.
- Depois de T12: **T13, T14, T15, T16 e T17** podem andar em paralelo. Todas leem o mesmo livro-caixa, cujo contrato é definido em T12.
- As migrações de banco são sempre **sequenciais**.

## Riscos e mitigações

| Risco | Impacto | Mitigação |
|---|---|---|
| Node, Git e Docker não estão instalados nesta máquina | Alto (bloqueia tudo) | T0 instala tudo antes. Sem Docker, usar um projeto Supabase de desenvolvimento na nuvem no lugar do banco local. |
| iPhone exige **conta Apple Developer (US$ 99/ano)** para TestFlight | Alto para iOS | Desenvolver com o Expo Go (gratuito). Decidir a conta antes de T19. Android funciona sem custo (APK). |
| Saldo calculado em SQL diverge do calculado em TS | Alto (valor errado para o brincante) | Teste de paridade em T12 e no checkpoint 3. Toda regra nova entra nos dois com o mesmo caso de teste. |
| Brincantes sem e-mail | Médio | A Diretoria ajuda a criar o e-mail no cadastro. Login por SMS já está previsto para a V2. |
| Envio de e-mail embutido do Supabase tem limite baixo | Médio | Provedor SMTP (Resend) em T19. Em desenvolvimento, usar o Inbucket local, que captura os e-mails. |
| Fechamento irreversível feito por engano | Alto | Tela de resumo + confirmação digitando "FECHAR". Testar bem em T8 antes de existirem dados reais. |
| Dois gestores lançando ao mesmo tempo | Médio | Gravações por RPC transacional (decisão 2). Nenhum saldo fica guardado solto. |

## Perguntas em aberto

1. **Conta Apple Developer:** a quadrilha tem ou vai criar uma (US$ 99/ano)? Sem ela, o iPhone só roda pelo Expo Go durante o desenvolvimento.
2. **Cadastro inicial dos 200 brincantes:** digitar um por um no app, ou incluir na V1 uma **importação por planilha (CSV)** com nome, e-mail e tipo de figurino? Isso não está na spec; se quiser, entra como tarefa T4b.
3. **Contas na nuvem:** em nome de quem ficam o Supabase, o Resend e o Expo/EAS? O ideal é um e-mail da própria quadrilha, para não depender de uma pessoa.
