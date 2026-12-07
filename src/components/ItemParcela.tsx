// Uma parcela com vencimento, valor e situação (em texto, não só cor). Usada no detalhe
// do brincante (Diretoria) e em Meu figurino (brincante).
import { StyleSheet, Text, View } from 'react-native';

import type { ParcelaSituacao } from '@/domain/tipos';
import { formatarData } from '@/lib/gasto';
import { formatarReais } from '@/lib/money';
import { ROTULO_STATUS } from '@/lib/parcela';

import { cores, espaco, texto } from './tema';

export function ItemParcela({ parcela: p }: { parcela: ParcelaSituacao }) {
  const titulo = `${p.numero}ª parcela, vence ${formatarData(p.vencimento)}`;
  const valor = formatarReais(p.valorCentavos);
  const status =
    p.status === 'paga' || p.pagoCentavos + p.abatidoCentavos === 0
      ? ROTULO_STATUS[p.status]
      : `${ROTULO_STATUS[p.status]} · falta ${formatarReais(p.restanteCentavos)}`;
  return (
    <View accessible accessibilityLabel={`${titulo}, ${valor}, ${status}`} style={styles.linha}>
      <View style={styles.textos}>
        <Text style={texto.corpo}>{titulo}</Text>
        <Text style={p.status === 'atrasada' ? styles.atrasada : texto.pequeno}>{status}</Text>
      </View>
      <Text style={styles.valor}>{valor}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco.md },
  textos: { flex: 1, gap: espaco.xs },
  valor: { fontSize: 16, fontWeight: '600', color: cores.texto },
  atrasada: { fontSize: 14, fontWeight: '700', color: cores.erro },
});
