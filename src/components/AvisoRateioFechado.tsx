import { StyleSheet, Text, View } from 'react-native';

import { useRateio } from '@/data/rateio';
import { formatarDataLocal } from '@/lib/gasto';

import { cores, espaco, texto as estiloTexto } from './tema';

/** Faixa que só aparece com o rateio fechado, explicando o efeito na tela atual. */
export function AvisoRateioFechado({ texto }: { texto: string }) {
  const { data } = useRateio();
  if (!data?.fechadoEm) return null;
  return (
    <View style={styles.faixa}>
      <Text style={styles.marca}>{`RATEIO FECHADO EM ${formatarDataLocal(new Date(data.fechadoEm))}`}</Text>
      <Text style={estiloTexto.pequeno}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  faixa: { gap: espaco.xs, padding: espaco.md, backgroundColor: cores.superficie },
  marca: { fontSize: 12, fontWeight: '700', color: cores.primaria, letterSpacing: 0.5 },
});
