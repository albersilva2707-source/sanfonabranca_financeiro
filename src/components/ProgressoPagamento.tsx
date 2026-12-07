// Quanto do figurino já foi coberto (pagamentos + abatimentos). A barra é decorativa
// para quem enxerga; o leitor de tela recebe o valor em texto (progressbar).
import { StyleSheet, Text, View } from 'react-native';

import { formatarReais } from '@/lib/money';

import { cores, espaco, raio, texto } from './tema';

type Props = {
  /** Pagamentos + rifas, ajuda braçal e isenções. */
  cobertoCentavos: number;
  totalCentavos: number;
};

/** Percentual coberto, arredondado para baixo (só mostra 100% quando quitou de verdade). */
export function percentualCoberto(cobertoCentavos: number, totalCentavos: number): number {
  if (totalCentavos <= 0) return 0;
  return Math.min(100, Math.floor((cobertoCentavos * 100) / totalCentavos));
}

export function ProgressoPagamento({ cobertoCentavos, totalCentavos }: Props) {
  const percentual = percentualCoberto(cobertoCentavos, totalCentavos);
  const coberto = formatarReais(Math.min(cobertoCentavos, totalCentavos));
  const descricao = `${coberto} de ${formatarReais(totalCentavos)} (${percentual}%)`;
  return (
    <View style={styles.grupo}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Progresso do pagamento"
        accessibilityValue={{ min: 0, max: 100, now: percentual, text: descricao }}
        style={styles.trilho}
      >
        <View style={[styles.preenchido, { width: `${percentual}%` }]} />
      </View>
      <Text style={texto.pequeno} importantForAccessibility="no" accessibilityElementsHidden>
        {descricao}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: { gap: espaco.xs },
  trilho: {
    height: 12,
    borderRadius: raio.sm,
    borderWidth: 1,
    borderColor: cores.borda,
    backgroundColor: cores.superficie,
    overflow: 'hidden',
  },
  preenchido: { height: '100%', backgroundColor: cores.primaria },
});
