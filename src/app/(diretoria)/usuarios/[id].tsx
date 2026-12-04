// Editar papel e figurino de uma pessoa (só gestor). O banco impede ficar sem gestor ativo.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { MensagemErro } from '@/components/CampoTexto';
import { GrupoRadio } from '@/components/GrupoRadio';
import { SeletorPapel } from '@/components/SeletorPapel';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { usePessoa, useSalvarPessoa, type MudancasPessoa } from '@/data/pessoas';
import { useTipos } from '@/data/tipos';
import type { Papel } from '@/lib/login';
import { textoValorTipo } from '@/lib/tipo';

/** Valor do rádio "Sem figurino" (o rádio só trabalha com texto). */
const SEM_FIGURINO = '';

export default function EditarPessoa() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { pessoa: eu, recarregarPessoa } = useSessao();
  const consulta = usePessoa(id);
  const tipos = useTipos();
  const salvar = useSalvarPessoa();
  const [papelEscolhido, setPapelEscolhido] = useState<Papel | undefined>(undefined);
  const [tipoEscolhido, setTipoEscolhido] = useState<string | undefined>(undefined);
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
  const papel = papelEscolhido ?? pessoa.papel;
  const tipo = tipoEscolhido ?? pessoa.tipoFigurinoId ?? SEM_FIGURINO;
  const tipoFigurinoId = tipo === SEM_FIGURINO ? null : tipo;
  const souEu = pessoa.id === eu?.id;
  const perdeGestao = souEu && pessoa.papel === 'gestor' && papel !== 'gestor';

  const mudancas: MudancasPessoa = { id: pessoa.id };
  if (papel !== pessoa.papel) mudancas.papel = papel;
  if (tipoFigurinoId !== pessoa.tipoFigurinoId) mudancas.tipoFigurinoId = tipoFigurinoId;
  const mudouAlgo = Object.keys(mudancas).length > 1;

  async function enviar() {
    setErro(null);
    try {
      await salvar.mutateAsync(mudancas);
      if (souEu) recarregarPessoa();
      router.back();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.');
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
      <SeletorPapel valor={papel} onChange={setPapelEscolhido} />
      {perdeGestao ? (
        <Text accessibilityLiveRegion="polite" style={styles.aviso}>
          Atenção: você vai deixar de ser gestor e perder o acesso a esta tela.
        </Text>
      ) : null}
      {tipos.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando figurinos" color={cores.primaria} />
      ) : tipos.isError ? (
        <View>
          <MensagemErro texto="Não foi possível carregar os figurinos." />
          <Botao titulo="Tentar de novo" variante="link" onPress={() => void tipos.refetch()} />
        </View>
      ) : (
        <GrupoRadio
          rotulo="Figurino"
          valor={tipo}
          onChange={setTipoEscolhido}
          opcoes={[
            { valor: SEM_FIGURINO, titulo: 'Sem figurino', descricao: 'Não entra no rateio.' },
            ...tipos.data.map((t) => ({ valor: t.id, titulo: t.nome, descricao: textoValorTipo(t.valorFixadoCentavos) })),
          ]}
        />
      )}
      <MensagemErro texto={erro} />
      <Botao titulo="Salvar" onPress={enviar} carregando={salvar.isPending} desabilitado={!mudouAlgo} />
    </Tela>
  );
}

const styles = StyleSheet.create({
  cabecalho: { gap: espaco.xs },
  aviso: { fontSize: 14, color: cores.texto, backgroundColor: cores.superficie, padding: espaco.md },
});
