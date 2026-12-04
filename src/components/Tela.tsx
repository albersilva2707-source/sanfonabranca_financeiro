import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cores, espaco } from './tema';

type Props = PropsWithChildren<{
  /** Tela com barra de título do Stack: conteúdo no topo e a barra cuida da área segura de cima. */
  comCabecalho?: boolean;
}>;

/** Contêiner padrão das telas: área segura, rolagem e teclado não cobre os campos. */
export function Tela({ children, comCabecalho = false }: Props) {
  return (
    <SafeAreaView style={styles.area} edges={comCabecalho ? ['left', 'right', 'bottom'] : undefined}>
      <KeyboardAvoidingView style={styles.area} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.conteudo, comCabecalho ? styles.topo : styles.centro]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, backgroundColor: cores.fundo },
  conteudo: {
    flexGrow: 1,
    padding: espaco.xl,
    gap: espaco.lg,
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  centro: { justifyContent: 'center' },
  topo: { justifyContent: 'flex-start' },
});
