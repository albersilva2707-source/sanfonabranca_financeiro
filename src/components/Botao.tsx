import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { alvoToque, cores, espaco, raio } from './tema';

type Props = {
  titulo: string;
  onPress: () => void;
  variante?: 'principal' | 'link';
  carregando?: boolean;
  desabilitado?: boolean;
};

export function Botao({ titulo, onPress, variante = 'principal', carregando = false, desabilitado = false }: Props) {
  const inativo = desabilitado || carregando;
  const principal = variante === 'principal';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={titulo}
      accessibilityState={{ disabled: inativo, busy: carregando }}
      disabled={inativo}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        principal ? styles.principal : styles.link,
        pressed && styles.pressionado,
        inativo && styles.inativo,
      ]}
    >
      {carregando ? (
        <ActivityIndicator color={principal ? cores.sobrePrimaria : cores.primaria} />
      ) : (
        <Text style={principal ? styles.textoPrincipal : styles.textoLink}>{titulo}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: alvoToque,
    paddingHorizontal: espaco.lg,
    borderRadius: raio.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  principal: { backgroundColor: cores.primaria },
  link: { backgroundColor: 'transparent' },
  pressionado: { opacity: 0.8 },
  inativo: { opacity: 0.6 },
  textoPrincipal: { color: cores.sobrePrimaria, fontSize: 16, fontWeight: '600' },
  textoLink: { color: cores.primaria, fontSize: 16, fontWeight: '600', textDecorationLine: 'underline' },
});
