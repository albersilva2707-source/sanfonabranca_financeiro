# Roteiro de teste no celular (Expo Go)

Um cenário só, do cadastro ao histórico, que cobre os testes manuais pendentes da T3 à T18 e
o fluxo do Checkpoint 4. Os valores esperados foram conferidos no banco local com este
mesmo cenário. Leva cerca de 1 hora.

Marque cada caixa ao passar. Se algo não bater, anote o passo, o que apareceu e um print.

---

## 0. Preparar (no computador)

- [ ] Docker Desktop aberto.
- [ ] Banco limpo, só com o seed: `npx supabase db reset`.
- [ ] Descubra o IP do computador na rede: `ipconfig` → "Endereço IPv4" (ex.: `192.168.0.15`).
- [ ] No `.env.local`, troque `127.0.0.1` por esse IP em `EXPO_PUBLIC_SUPABASE_URL`
      (fica `http://192.168.0.15:54321`).
- [ ] `npx expo start` e leia o QR code com o Expo Go (celular e computador no mesmo Wi-Fi).
      Se o Windows perguntar sobre o firewall, permita a rede privada.
- [ ] Deixe aberto no navegador do computador o Mailpit: http://127.0.0.1:54324. Todos os
      códigos de login chegam ali.

Usuários: `tesoureiro@sanfona.test` (gestor), `diretoria@sanfona.test` (consulta),
`maria@sanfona.test` e `joao@sanfona.test` (brincantes). No seed, Maria é Dama, João é
Cavalheiro e o rateio está aberto com 4 gastos (total R$ 750,50).

---

## 1. Login e áreas (T3, T4)

- [ ] Digite `naoexiste@sanfona.test` → **Receber código**. Não entra (nenhum código no Mailpit).
- [ ] Entre como **tesoureiro**: e-mail → **Receber código** → código do Mailpit → **Entrar**.
      Abre o painel da Diretoria com "Você é gestor: pode lançar e alterar."
- [ ] Feche o Expo Go de vez (tire da lista de apps) e abra de novo: continua logado.
- [ ] **Sair** e entre como **diretoria**: painel com "Você tem acesso de consulta."
- [ ] **Sair** e entre como **maria**: abre "Meu figurino", sem nenhum botão da Diretoria.
- [ ] **Sair**.

## 2. Cadastrar uma pessoa e dar figurino (T4, T5)

Como **tesoureiro**:

- [ ] **Usuários e papéis** → **Cadastrar pessoa**: nome `Ana Teste`, e-mail `ana@sanfona.test`,
      papel Brincante → **Cadastrar**.
- [ ] Abra a Ana na lista e, em **Figurino**, escolha **Dama** → **Salvar**.
- [ ] **Figurinos**: Dama com 2 brincantes, **R$ 285,17** cada (R$ 225,00 de material + R$ 60,17
      das despesas gerais); Cavalheiro **R$ 180,17**; Noiva R$ 250,00 (fixado), 0 brincantes.
- [ ] O resumo mostra **R$ 0,01** de sobra de arredondamento (R$ 180,50 de gerais ÷ 3 =
      R$ 60,17 para cada).
- [ ] **Figurinos** → **Novo tipo**: `Caipira`, sem valor fixado → **Salvar**. Aparece com 0 brincantes.

Com outro celular, ou saindo e entrando:

- [ ] Entre como **ana@sanfona.test** (código no Mailpit). Abre "Meu figurino" com
      **R$ 285,17**, marcado como **VALOR PROVISÓRIO** (rateio aberto). **Sair**.

## 3. Gastos e estorno (T7, T8)

Como **tesoureiro**:

- [ ] **Gastos** → **Lançar gasto**: `Fita dourada`, Material, R$ 30,00, figurino Dama → **Salvar**.
- [ ] **Figurinos**: Dama passa para **R$ 300,17**.
- [ ] **Gastos** → abra "Fita dourada" → **Estornar gasto**, motivo `Lançado errado` →
      **Confirmar estorno**. O gasto fica riscado, com o motivo e quem estornou.
- [ ] **Figurinos**: Dama volta para **R$ 285,17**.

## 4. Relatório (T9)

- [ ] **Relatório de gastos**: total geral **R$ 750,50**. A Fita dourada estornada não entra.
- [ ] Os totais por categoria batem com a tela **Gastos**.

## 5. Diretoria (consulta) sem botões de edição (T18)

**Sair** e entre como **diretoria**. Em nenhuma tela pode aparecer botão de lançar, alterar ou estornar:

- [ ] Painel: sem **Lançar**, **Usuários e papéis** e **Fechar rateio**.
- [ ] **Brincantes** → Maria: vê saldo e lançamentos, sem **Novo lançamento**, **Gerar
      parcelas**, **Estornar** e **Marcar como inativo**.
- [ ] **Figurinos**: sem **Novo tipo**; dentro de Dama, sem **Editar tipo**.
- [ ] **Gastos**: sem **Lançar gasto**; dentro de um gasto, sem **Estornar gasto**.
- [ ] **Rifas**: sem **Nova rifa** e **Editar rifa**.
- [ ] **Histórico**: só leitura, com o filtro por brincante.
- [ ] **Sair**.

## 6. Fechar o rateio (T6)

Como **tesoureiro**:

- [ ] Painel → **Fechar rateio**. A tela lista Dama 2 × R$ 285,17 e Cavalheiro 1 × R$ 180,17,
      e avisa que não dá para reabrir. Digite `FECHAR` no campo de confirmação (o botão só
      libera depois disso) → **Fechar rateio**.
- [ ] Painel: "Rateio fechado em …", sem nenhuma opção de reabrir.
- [ ] **Gastos** → **Lançar gasto**: `Pipoca`, Alimentação, R$ 100,00 → **Salvar**.
- [ ] **Figurinos**: os valores **não mudam** (Dama R$ 285,17, Cavalheiro R$ 180,17).
- [ ] **Relatório**: a Pipoca aparece em **gastos extras**, e o total geral vai para **R$ 850,50**.

## 7. Parcelas (T11)

- [ ] **Brincantes** → Maria → **Gerar parcelas**: 3 parcelas, 1ª em **10/11/2026** (já vencida).
      Ficam R$ 95,05, R$ 95,05 e R$ 95,07 (10/11, 10/12 e 10/01).
- [ ] Mude o vencimento da 3ª para 15/01/2027 → **Salvar vencimento**.
- [ ] João → **Gerar parcelas**: 2 parcelas a partir de 10/01/2027 (R$ 90,08 e R$ 90,09).
- [ ] Painel: Maria aparece em **inadimplentes**, atrasada desde 10/11/2026.

## 8. Pagamento e estorno (T12)

- [ ] Maria → **Novo lançamento** → Pagamento, **R$ 120,00** → **Lançar pagamento**.
- [ ] A 1ª parcela fica **paga**, a 2ª **parcial** (R$ 24,95 pagos). Falta pagar **R$ 165,17**.
- [ ] Painel: Maria sai dos inadimplentes.
- [ ] Estorne o pagamento (motivo `Teste de estorno`): o saldo volta para R$ 285,17 a pagar, e o
      histórico mostra os dois lançamentos (o pagamento e o estorno).
- [ ] Lance de novo os **R$ 120,00** (para os próximos passos).

## 9. Ajuda braçal e isenção (T13)

- [ ] João → **Novo lançamento** → Ajuda braçal, `Costura das saias`, R$ 50,00. Falta pagar
      **R$ 130,17**. A ajuda abate da última parcela para a primeira.
- [ ] Ana → **Novo lançamento** → Isenção **total**, motivo `Filha da costureira`. Falta pagar
      R$ 0,00, e ela aparece como **isenta** na lista de brincantes.

## 10. Rifas (T14)

- [ ] **Rifas** → **Nova rifa**: `Rifa do São João`, bilhete R$ 5,00.
- [ ] **Lançar** → pessoa Maria → Rifa, 10 bilhetes (R$ 50,00). Em **Quem recebe o crédito**,
      divida: Maria R$ 30,00 e João R$ 20,00 → **Lançar venda**.
- [ ] Tente uma divisão que some R$ 49,00: o app não deixa lançar.
- [ ] Maria falta pagar **R$ 135,17**; João **R$ 110,17**.
- [ ] Na rifa, troque os beneficiários da venda: tudo (R$ 50,00) para o João → **Confirmar troca**.
      Maria volta para R$ 165,17 e João vai para **R$ 80,17**. O histórico mostra o estorno
      dos créditos antigos e os novos.
- [ ] Não existe opção de mandar a rifa "para o grupo".

## 11. Visão do brincante (T15, T16)

**Sair** e entre como **maria**:

- [ ] "Meu figurino": Dama, R$ 285,17 (não é mais provisório), pago R$ 120,00, falta R$ 165,17,
      com a barra de progresso e as próximas parcelas.
- [ ] **Meu histórico**: só lançamentos dela, com quem lançou; nada do João nem da Ana.
- [ ] **Sair**.

## 12. Painel, busca e inativação (T17)

Como **tesoureiro**:

- [ ] Painel: 3 brincantes, arrecadado **R$ 120,00**; os números batem com a lista de brincantes.
- [ ] **Brincantes**: busque `jo` → aparece João. Busque `BRINC` → Maria e João (sem
      diferenciar maiúsculas).
- [ ] João → **Marcar como inativo** → **Confirmar inativação**. O saldo e as parcelas continuam;
      na lista ele aparece como inativo.
- [ ] **Sair**, entre como **joao**: continua vendo o próprio saldo. **Sair**.
- [ ] Como tesoureiro, João → **Reativar**.

## 13. Histórico grande (T16)

No computador:

```
docker exec -i supabase_db_quadrilha-financeiro psql -U postgres < supabase/seeds/historico_grande.sql
```

- [ ] Como **tesoureiro**, **Histórico**: role até o fim. A rolagem fica fluida e carrega mais
      ao chegar no fim da lista.
- [ ] Filtre por brincante (Maria), tipo (Estorno) e período (7 dias): a lista acompanha.

## Depois

- [ ] Volte o banco ao normal: `npx supabase db reset`.
- [ ] Desfaça a troca de IP no `.env.local`, se quiser.
- [ ] Me diga o que passou e o que falhou. Eu marco os itens no `tasks/todo.md` e corrijo o resto.
