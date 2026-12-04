import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Papel } from '@/lib/login';
import { DESCRICAO_PAPEL, PAPEIS, ROTULO_PAPEL } from '@/lib/pessoa';

import { alvoToque, cores, espaco, raio } from './tema';

type Props = { valor: Papel | undefined; onChange: (papel: Papel) => void; erro?: string };

/** Grupo de opções (radio) para escolher o papel; o selecionado tem marca e texto, não só cor. */
export function SeletorPapel({ valor, onChange, erro }: Props) {
  return (
    <View style={styles.grupo}>
      <Text style={styles.rotulo} nativeID="rotulo-papel">
        Papel
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabelledBy="rotulo-papel" style={styles.opcoes}>
        {PAPEIS.map((papel) => {
          const marcado = valor === papel;
          return (
            <Pressable
              key={papel}
              accessibilityRole="radio"
              accessibilityState={{ checked: marcado }}
              accessibilityLabel={`${ROTULO_PAPEL[papel]}. ${DESCRICAO_PAPEL[papel]}`}
              onPress={() => onChange(papel)}
              style={[styles.opcao, marcado && styles.opcaoMarcada]}
            >
              <View style={[styles.marca, marcado && styles.marcaMarcada]}>
                {marcado ? <View style={styles.ponto} /> : null}
              </View>
              <View style={styles.textos}>
                <Text style={styles.titulo}>{ROTULO_PAPEL[papel]}</Text>
                <Text style={styles.descricao}>{DESCRICAO_PAPEL[papel]}</Text>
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
