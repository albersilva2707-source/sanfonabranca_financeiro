import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { alvoToque, cores, espaco, raio } from './tema';

type Props = Omit<TextInputProps, 'style'> & { rotulo: string; erro?: string };

/** Campo com rótulo visível; o rótulo também é o nome lido pelo leitor de tela. */
export function CampoTexto({ rotulo, erro, ...props }: Props) {
  return (
    <View style={styles.grupo}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <TextInput
        accessibilityLabel={rotulo}
        accessibilityHint={erro}
        placeholderTextColor={cores.textoSecundario}
        style={[styles.campo, erro ? styles.campoComErro : null]}
        {...props}
      />
      {erro ? <Text style={styles.erroCampo}>{erro}</Text> : null}
    </View>
  );
}

/** Mensagem de erro anunciada pelo leitor de tela assim que aparece. */
export function MensagemErro({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={styles.erro}>
      {texto}
    </Text>
  );
}

const styles = StyleSheet.create({
  grupo: { gap: espaco.xs },
  rotulo: { fontSize: 14, fontWeight: '600', color: cores.texto },
  campo: {
    minHeight: alvoToque,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: raio.md,
    paddingHorizontal: espaco.md,
    fontSize: 18,
    color: cores.texto,
    backgroundColor: cores.fundo,
  },
  campoComErro: { borderColor: cores.erro, borderWidth: 2 },
  erroCampo: { fontSize: 14, color: cores.erro },
  erro: {
    color: cores.erro,
    backgroundColor: cores.fundoErro,
    padding: espaco.md,
    borderRadius: raio.sm,
    fontSize: 14,
  },
});
