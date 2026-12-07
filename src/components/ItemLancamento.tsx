import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { LancamentoDetalhe } from '@/data/lancamentos';
import { formatarDataLocal } from '@/lib/gasto';
import { descreverLancamento, formatarPercentual } from '@/lib/lancamento';
import { formatarReais } from '@/lib/money';

import { cores, espaco, texto } from './tema';

/**
 * Uma linha do livro-caixa: tipo, valor, data e quem lançou. A ajuda braçal mostra o
 * trabalho; a isenção em %, o percentual; estorno e isenção mostram o motivo; o lançamento estornado fica riscado e marcado (em texto, não só cor).
 */
export function ItemLancamento({
  lancamento: l,
  estornado,
  acao,
  extras = [],
}: {
  lancamento: LancamentoDetalhe;
  estornado: boolean;
  /** Ex.: o botão de estornar, só para gestor. */
  acao?: ReactNode;
  /** Linhas a mais abaixo do tipo (histórico: a pessoa, a rifa, o vínculo com o estorno). */
  extras?: (string | null)[];
}) {
  const linhas = extras.filter((e): e is string => Boolean(e));
  const nome = descreverLancamento(l);
  const valor = formatarReais(l.valorCentavos);
  const detalhe = [formatarDataLocal(new Date(l.criadoEm)), l.criadoPor ? `por ${l.criadoPor.nome}` : null]
    .filter(Boolean)
    .join(', ');
  const sobre =
    l.descricao ?? (l.percentualCentesimos ? `${formatarPercentual(l.percentualCentesimos)} do figurino` : null);
  const motivo = l.motivo ? `motivo: ${l.motivo}` : null;
  const rotulo = [nome, valor, ...linhas, sobre, detalhe, motivo, estornado ? 'estornado' : null]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={styles.item}>
      <View accessible accessibilityLabel={rotulo} style={styles.linha}>
        <View style={styles.textos}>
          <Text style={styles.nome}>{nome}</Text>
          {linhas.map((linha) => (
            <Text key={linha} style={texto.corpo}>
              {linha}
            </Text>
          ))}
          {sobre ? <Text style={texto.corpo}>{sobre}</Text> : null}
          <Text style={texto.pequeno}>{detalhe}</Text>
          {motivo ? <Text style={texto.pequeno}>{motivo}</Text> : null}
          {estornado ? <Text style={styles.marca}>ESTORNADO</Text> : null}
        </View>
        <Text style={[styles.valor, estornado && styles.riscado]}>{l.tipo === 'estorno' ? `−${valor}` : valor}</Text>
      </View>
      {acao}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: espaco.sm, gap: espaco.xs, borderBottomWidth: 1, borderBottomColor: cores.superficie },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco.md },
  textos: { flex: 1, gap: espaco.xs },
  nome: { fontSize: 16, fontWeight: '600', color: cores.texto },
  valor: { fontSize: 16, fontWeight: '600', color: cores.texto },
  riscado: { textDecorationLine: 'line-through', color: cores.textoSecundario },
  marca: { fontSize: 12, fontWeight: '700', color: cores.primaria, letterSpacing: 0.5 },
});
