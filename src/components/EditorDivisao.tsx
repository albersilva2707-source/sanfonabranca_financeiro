// Divisão de uma venda de rifa entre pessoas: um campo de valor por pessoa, o atalho
// "dividir igualmente" e quanto falta para fechar o total. Só pessoas ativas entram
// (o banco recusa as inativas: QFE15).
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { faltaNaDivisao } from '@/domain/divisao';
import { usePessoas } from '@/data/pessoas';
import { formatarReais, lerReais } from '@/lib/money';
import { type ParteTexto, partesIguais } from '@/lib/rifa';

import { Botao } from './Botao';
import { CampoTexto } from './CampoTexto';
import { alvoToque, cores, espaco, raio, texto } from './tema';

type Props = {
  /** Total da venda; null enquanto a quantidade não vale. */
  totalCentavos: number | null;
  partes: ParteTexto[];
  onChange: (partes: ParteTexto[]) => void;
  erro?: string;
};

export function EditorDivisao({ totalCentavos, partes, onChange, erro }: Props) {
  const mudarValor = (pessoaId: string, valor: string) =>
    onChange(partes.map((p) => (p.pessoaId === pessoaId ? { ...p, valor } : p)));
  const tirar = (pessoaId: string) => onChange(partes.filter((p) => p.pessoaId !== pessoaId));
  const incluir = (pessoa: { id: string; nome: string }) =>
    onChange([...partes, { pessoaId: pessoa.id, nome: pessoa.nome, valor: '' }]);

  return (
    <View style={styles.grupo}>
      <Text style={styles.rotulo}>Divisão do crédito</Text>
      {partes.map((parte) => (
        <View key={parte.pessoaId} style={styles.parte}>
          <CampoTexto
            rotulo={`Valor para ${parte.nome}`}
            value={parte.valor}
            onChangeText={(valor) => mudarValor(parte.pessoaId, valor)}
            placeholder="Ex.: 25,00"
            keyboardType="decimal-pad"
          />
          <Botao titulo={`Tirar ${parte.nome}`} variante="link" onPress={() => tirar(parte.pessoaId)} />
        </View>
      ))}
      {totalCentavos !== null && partes.length > 1 ? (
        <Botao
          titulo="Dividir igualmente"
          variante="link"
          onPress={() => onChange(partesIguais(totalCentavos, partes))}
        />
      ) : null}
      {totalCentavos !== null ? <Falta totalCentavos={totalCentavos} partes={partes} /> : null}
      {erro ? <Text style={styles.erro}>{erro}</Text> : null}
      <IncluirPessoa jaIncluidas={partes.map((p) => p.pessoaId)} onIncluir={incluir} />
    </View>
  );
}

function Falta({ totalCentavos, partes }: { totalCentavos: number; partes: ParteTexto[] }) {
  const valores = partes.map((p) => lerReais(p.valor));
  if (valores.some((v) => v === null)) {
    return <Text style={texto.pequeno}>Total da venda: {formatarReais(totalCentavos)}</Text>;
  }
  const falta = faltaNaDivisao(totalCentavos, valores as number[]);
  const mensagem =
    falta === 0
      ? `A divisão fecha com ${formatarReais(totalCentavos)}.`
      : falta > 0
        ? `Falta dividir ${formatarReais(falta)}.`
        : `A divisão passou ${formatarReais(-falta)} do total.`;
  return (
    <Text accessibilityLiveRegion="polite" style={falta === 0 ? texto.corpo : styles.aviso}>
      {mensagem}
    </Text>
  );
}

function IncluirPessoa({
  jaIncluidas,
  onIncluir,
}: {
  jaIncluidas: string[];
  onIncluir: (pessoa: { id: string; nome: string }) => void;
}) {
  const [busca, setBusca] = useState('');
  const consulta = usePessoas(busca);
  const achadas = busca.trim()
    ? (consulta.data?.pages.flat() ?? []).filter((p) => p.ativo && !jaIncluidas.includes(p.id))
    : [];
  return (
    <View style={styles.grupo}>
      <CampoTexto
        rotulo="Incluir pessoa na divisão"
        value={busca}
        onChangeText={setBusca}
        placeholder="Buscar pelo nome"
        autoCorrect={false}
      />
      {achadas.map((p) => (
        <Pressable
          key={p.id}
          accessibilityRole="button"
          accessibilityLabel={`Incluir ${p.nome}`}
          onPress={() => {
            onIncluir(p);
            setBusca('');
          }}
          style={({ pressed }) => [styles.achada, pressed && styles.pressionado]}
        >
          <Text style={texto.corpo}>{p.nome}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grupo: { gap: espaco.sm },
  rotulo: { fontSize: 14, fontWeight: '600', color: cores.texto },
  parte: { gap: espaco.xs, padding: espaco.sm, borderWidth: 1, borderColor: cores.superficie, borderRadius: raio.md },
  aviso: { fontSize: 16, fontWeight: '600', color: cores.erro },
  erro: { fontSize: 14, color: cores.erro },
  achada: { minHeight: alvoToque, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: cores.superficie },
  pressionado: { backgroundColor: cores.superficie },
});
