// Lançar (só gestor): pagamento de um brincante pela RPC lancar_pagamento.
// Vindo do detalhe do brincante, a pessoa já vem escolhida; do painel, busca pelo nome.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { Tela } from '@/components/Tela';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { useLancarPagamento, useSaldo } from '@/data/lancamentos';
import { useFigurinoDaPessoa } from '@/data/parcelas';
import { usePessoas } from '@/data/pessoas';
import { esquemaPagamento, type DadosPagamento } from '@/lib/lancamento';
import { formatarReais } from '@/lib/money';

export default function Lancar() {
  const { pessoa } = useLocalSearchParams<{ pessoa?: string }>();
  const [pessoaId, setPessoaId] = useState<string | null>(pessoa ?? null);
  return (
    <Tela comCabecalho>
      <Text accessibilityRole="header" style={styles.secao}>
        Pagamento
      </Text>
      {pessoaId ? (
        <FormPagamento pessoaId={pessoaId} trocar={pessoa ? undefined : () => setPessoaId(null)} />
      ) : (
        <EscolherPessoa onEscolher={setPessoaId} />
      )}
    </Tela>
  );
}

function EscolherPessoa({ onEscolher }: { onEscolher: (id: string) => void }) {
  const [busca, setBusca] = useState('');
  const consulta = usePessoas(busca);
  const pessoas = consulta.data?.pages.flat() ?? [];
  return (
    <View style={styles.form}>
      <CampoTexto
        rotulo="Buscar pessoa pelo nome"
        value={busca}
        onChangeText={setBusca}
        placeholder="Ex.: Maria"
        autoCorrect={false}
      />
      {consulta.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando pessoas" color={cores.primaria} />
      ) : consulta.isError ? (
        <MensagemErro texto="Não foi possível carregar as pessoas." />
      ) : pessoas.length === 0 ? (
        <Text style={texto.pequeno}>Ninguém com esse nome.</Text>
      ) : (
        pessoas.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            onPress={() => onEscolher(p.id)}
            style={({ pressed }) => [styles.pessoa, pressed && styles.pressionado]}
          >
            <Text style={texto.corpo}>{p.ativo ? p.nome : `${p.nome} (inativo)`}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

function FormPagamento({ pessoaId, trocar }: { pessoaId: string; trocar?: () => void }) {
  const router = useRouter();
  const pessoa = useFigurinoDaPessoa(pessoaId);
  const saldo = useSaldo(pessoaId);
  const lancar = useLancarPagamento();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ valor: string }, unknown, DadosPagamento>({
    resolver: zodResolver(esquemaPagamento),
    defaultValues: { valor: '' },
  });

  async function enviar({ valorCentavos }: DadosPagamento) {
    setErroServidor(null);
    try {
      await lancar.mutateAsync({ pessoaId, valorCentavos });
      router.back();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível lançar o pagamento. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <View style={styles.pessoaEscolhida}>
        <Text style={styles.nome}>{pessoa.data?.nome ?? '…'}</Text>
        {saldo.data ? (
          <Text style={texto.pequeno}>Falta pagar: {formatarReais(saldo.data.restanteCentavos)}</Text>
        ) : null}
        {trocar ? <Botao titulo="Trocar pessoa" variante="link" onPress={trocar} /> : null}
      </View>
      <Controller
        control={control}
        name="valor"
        render={({ field }) => (
          <CampoTexto
            rotulo="Valor do pagamento"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.valor?.message}
            placeholder="Ex.: 80,00"
            keyboardType="decimal-pad"
          />
        )}
      />
      <Text style={texto.pequeno}>
        O pagamento abate as parcelas da mais antiga para a mais nova. Lançou errado? Estorne no detalhe do brincante.
      </Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Lançar pagamento" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </View>
  );
}

const styles = StyleSheet.create({
  secao: { fontSize: 18, fontWeight: '700', color: cores.texto },
  form: { gap: espaco.md },
  pessoa: { minHeight: alvoToque, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: cores.superficie },
  pressionado: { backgroundColor: cores.superficie },
  pessoaEscolhida: { gap: espaco.xs, padding: espaco.md, backgroundColor: cores.superficie },
  nome: { fontSize: 18, fontWeight: '600', color: cores.texto },
});
