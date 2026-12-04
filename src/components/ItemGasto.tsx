import { StyleSheet, Text, View } from 'react-native';

import type { Gasto } from '@/data/gastos';
import { formatarData, ROTULO_CATEGORIA } from '@/lib/gasto';
import { formatarReais } from '@/lib/money';

import { cores, espaco, texto } from './tema';

/** Uma linha de gasto: descrição, data · categoria · figurino, valor e a marca de GASTO EXTRA. */
export function ItemGasto({ gasto }: { gasto: Gasto }) {
  const detalhe = [
    formatarData(gasto.data),
    ROTULO_CATEGORIA[gasto.categoria],
    gasto.tipo?.nome ?? 'Despesa geral',
  ].join(' · ');
  return (
    <View style={styles.item}>
      <View style={styles.textos}>
        <Text style={styles.descricao}>{gasto.descricao}</Text>
        <Text style={texto.pequeno}>{detalhe}</Text>
        {gasto.extra ? <Text style={styles.extra}>GASTO EXTRA</Text> : null}
      </View>
      <Text style={styles.valor}>{formatarReais(gasto.valorCentavos)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco.md, paddingVertical: espaco.md },
  textos: { flex: 1, gap: espaco.xs },
  descricao: { fontSize: 16, fontWeight: '600', color: cores.texto },
  valor: { fontSize: 16, fontWeight: '600', color: cores.texto },
  extra: { fontSize: 12, fontWeight: '700', color: cores.primaria, letterSpacing: 0.5 },
});
