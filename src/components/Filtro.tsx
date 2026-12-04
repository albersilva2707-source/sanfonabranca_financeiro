import { useId } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { alvoToque, cores, espaco, raio } from './tema';

type Props<T extends string> = {
  rotulo: string;
  /** Texto da opção que não filtra nada. */
  todos: string;
  opcoes: readonly { valor: T; titulo: string }[];
  valor: T | undefined;
  onChange: (valor: T | undefined) => void;
};

/** Fileira de opções compactas (radio) para filtrar uma lista; rola para o lado. */
export function Filtro<T extends string>({ rotulo, todos, opcoes, valor, onChange }: Props<T>) {
  const idRotulo = useId();
  const itens = [{ valor: undefined, titulo: todos }, ...opcoes];
  return (
    <View style={styles.grupo}>
      <Text style={styles.rotulo} nativeID={idRotulo}>
        {rotulo}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityRole="radiogroup"
        accessibilityLabelledBy={idRotulo}
        contentContainerStyle={styles.opcoes}
      >
        {itens.map((item) => {
          const marcado = valor === item.valor;
          return (
            <Pressable
              key={item.valor ?? '(todos)'}
              accessibilityRole="radio"
              accessibilityState={{ checked: marcado }}
              accessibilityLabel={item.titulo}
              onPress={() => onChange(item.valor)}
              style={[styles.opcao, marcado && styles.opcaoMarcada]}
            >
              <Text style={[styles.texto, marcado && styles.textoMarcado]}>{item.titulo}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: { gap: espaco.xs },
  rotulo: { fontSize: 14, fontWeight: '600', color: cores.texto },
  opcoes: { gap: espaco.sm },
  opcao: {
    minHeight: alvoToque,
    justifyContent: 'center',
    paddingHorizontal: espaco.lg,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: raio.md,
  },
  opcaoMarcada: { backgroundColor: cores.primaria, borderColor: cores.primaria },
  texto: { fontSize: 14, color: cores.texto },
  textoMarcado: { color: cores.sobrePrimaria, fontWeight: '600' },
});
