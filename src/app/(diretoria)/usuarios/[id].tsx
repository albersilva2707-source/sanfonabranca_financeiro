// Mudar o papel de uma pessoa (só gestor). O banco impede ficar sem gestor ativo.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { MensagemErro } from '@/components/CampoTexto';
import { SeletorPapel } from '@/components/SeletorPapel';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useMudarPapel, usePessoa } from '@/data/pessoas';
import type { Papel } from '@/lib/login';

export default function MudarPapel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { pessoa: eu, recarregarPessoa } = useSessao();
  const consulta = usePessoa(id);
  const mudar = useMudarPapel();
  const [escolhido, setEscolhido] = useState<Papel | undefined>(undefined);
  const [erro, setErro] = useState<string | null>(null);

  if (consulta.isPending) {
    return (
      <Tela comCabecalho>
        <ActivityIndicator accessibilityLabel="Carregando" color={cores.primaria} />
      </Tela>
    );
  }
  if (consulta.isError) {
    return (
      <Tela comCabecalho>
        <MensagemErro texto="Não foi possível carregar esta pessoa." />
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </Tela>
    );
  }

  const pessoa = consulta.data;
  const papel = escolhido ?? pessoa.papel;
  const souEu = pessoa.id === eu?.id;
  const perdeGestao = souEu && pessoa.papel === 'gestor' && papel !== 'gestor';

  async function salvar() {
    setErro(null);
    try {
      await mudar.mutateAsync({ id: pessoa.id, papel });
      if (souEu) recarregarPessoa();
      router.back();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível mudar o papel. Tente de novo.');
    }
  }

  return (
    <Tela comCabecalho>
      <View style={styles.cabecalho}>
        <Text accessibilityRole="header" style={texto.titulo}>
          {pessoa.nome}
        </Text>
        <Text style={texto.pequeno}>{pessoa.email}</Text>
      </View>
      <SeletorPapel valor={papel} onChange={setEscolhido} />
      {perdeGestao ? (
        <Text accessibilityLiveRegion="polite" style={styles.aviso}>
          Atenção: você vai deixar de ser gestor e perder o acesso a esta tela.
        </Text>
      ) : null}
      <MensagemErro texto={erro} />
      <Botao
        titulo="Salvar"
        onPress={salvar}
        carregando={mudar.isPending}
        desabilitado={papel === pessoa.papel}
      />
    </Tela>
  );
}

const styles = StyleSheet.create({
  cabecalho: { gap: espaco.xs },
  aviso: { fontSize: 14, color: cores.texto, backgroundColor: cores.superficie, padding: espaco.md },
});
