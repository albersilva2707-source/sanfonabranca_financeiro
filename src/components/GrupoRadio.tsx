import { useId } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { alvoToque, cores, espaco, raio } from './tema';

export type OpcaoRadio<T extends string> = { valor: T; titulo: string; descricao?: string };

type Props<T extends string> = {
  rotulo: string;
  opcoes: readonly OpcaoRadio<T>[];
  valor: T | undefined;
  onChange: (valor: T) => void;
  erro?: string;
};

/** Grupo de opções (radio); o selecionado tem marca e borda, não só cor. */
export function GrupoRadio<T extends string>({ rotulo, opcoes, valor, onChange, erro }: Props<T>) {
  const idRotulo = useId();
  return (
    <View style={styles.grupo}>
      <Text style={styles.rotulo} nativeID={idRotulo}>
        {rotulo}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabelledBy={idRotulo} style={styles.opcoes}>
        {opcoes.map((opcao) => {
          const marcado = valor === opcao.valor;
          return (
            <Pressable
              key={opcao.valor}
              accessibilityRole="radio"
              accessibilityState={{ checked: marcado }}
              accessibilityLabel={opcao.descricao ? `${opcao.titulo}. ${opcao.descricao}` : opcao.titulo}
              onPress={() => onChange(opcao.valor)}
              style={[styles.opcao, marcado && styles.opcaoMarcada]}
            >
              <View style={[styles.marca, marcado && styles.marcaMarcada]}>
                {marcado ? <View style={styles.ponto} /> : null}
              </View>
              <View style={styles.textos}>
                <Text style={styles.titulo}>{opcao.titulo}</Text>
                {opcao.descricao ? <Text style={styles.descricao}>{opcao.descricao}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {erro ? <Text style={styles.erro}>{erro}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: { gap: espaco.xs },
  rotulo: { fontSize: 14, fontWeight: '600', color: cores.texto },
  opcoes: { gap: espaco.sm },
  opcao: {
    minHeight: alvoToque,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.md,
    padding: espaco.md,
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: raio.md,
  },
  opcaoMarcada: { borderColor: cores.primaria, borderWidth: 2, backgroundColor: cores.superficie },
  marca: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: cores.borda,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marcaMarcada: { borderColor: cores.primaria },
  ponto: { width: 10, height: 10, borderRadius: 5, backgroundColor: cores.primaria },
  textos: { flex: 1 },
  titulo: { fontSize: 16, fontWeight: '600', color: cores.texto },
  descricao: { fontSize: 14, color: cores.textoSecundario },
  erro: { fontSize: 14, color: cores.erro },
});
