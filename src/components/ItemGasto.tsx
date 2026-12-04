import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Gasto } from '@/data/gastos';
import { formatarData, ROTULO_CATEGORIA } from '@/lib/gasto';
import { formatarReais } from '@/lib/money';

import { alvoToque, cores, espaco, texto } from './tema';

/**
 * Uma linha de gasto: descrição, data · categoria · figurino, valor e as marcas
 * GASTO EXTRA / ESTORNADO (em texto, não só cor). Com onPress, abre o detalhe.
 */
export function ItemGasto({ gasto, onPress }: { gasto: Gasto; onPress?: () => void }) {
  const estornado = gasto.estornadoEm !== null;
  const detalhe = [
    formatarData(gasto.data),
    ROTULO_CATEGORIA[gasto.categoria],
    gasto.tipo?.nome ?? 'Despesa geral',
  ].join(' · ');
  const valor = formatarReais(gasto.valorCentavos);
  const conteudo = (
    <>
      <View style={styles.textos}>
        <Text style={styles.descricao}>{gasto.descricao}</Text>
        <Text style={texto.pequeno}>{detalhe}</Text>
        {gasto.extra ? <Text style={styles.marca}>GASTO EXTRA</Text> : null}
        {estornado ? <Text style={styles.marca}>ESTORNADO · {gasto.motivoEstorno}</Text> : null}
      </View>
      <Text style={[styles.valor, estornado && styles.riscado]}>{valor}</Text>
    </>
  );
  if (!onPress) return <View style={styles.item}>{conteudo}</View>;

  const marcas = [gasto.extra && 'gasto extra', estornado && 'estornado'].filter(Boolean).join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${gasto.descricao}, ${valor}, ${detalhe}${marcas ? `, ${marcas}` : ''}`}
      accessibilityHint="Abre o detalhe do gasto"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressionado]}
    >
      {conteudo}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: { minHeight: alvoToque, flexDirection: 'row', alignItems: 'center', gap: espaco.md, paddingVertical: espaco.md },
  itemPressionado: { backgroundColor: cores.superficie },
  textos: { flex: 1, gap: espaco.xs },
  descricao: { fontSize: 16, fontWeight: '600', color: cores.texto },
  valor: { fontSize: 16, fontWeight: '600', color: cores.texto },
  riscado: { textDecorationLine: 'line-through', color: cores.textoSecundario },
  marca: { fontSize: 12, fontWeight: '700', color: cores.primaria, letterSpacing: 0.5 },
});
