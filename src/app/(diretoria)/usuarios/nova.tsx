// Cadastro de pessoa (só gestor). Validação local com Zod; o servidor valida de novo.
// React Hook Form + zodResolver: node_modules/@hookform/resolvers/README.md (Zod)
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Text } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { SeletorPapel } from '@/components/SeletorPapel';
import { Tela } from '@/components/Tela';
import { texto } from '@/components/tema';
import { useCadastrarPessoa } from '@/data/pessoas';
import { esquemaNovaPessoa, type NovaPessoa as Dados } from '@/lib/pessoa';

export default function NovaPessoa() {
  const router = useRouter();
  const cadastro = useCadastrarPessoa();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(esquemaNovaPessoa),
    defaultValues: { nome: '', email: '', papel: undefined },
  });

  async function enviar(dados: Dados) {
    setErroServidor(null);
    try {
      await cadastro.mutateAsync(dados);
      router.back();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível cadastrar agora. Tente de novo.');
    }
  }

  return (
    <Tela comCabecalho>
      <Text style={texto.pequeno}>
        A pessoa vai entrar no app com este e-mail, recebendo um código de 6 números.
      </Text>
      <Controller
        control={control}
        name="nome"
        render={({ field }) => (
          <CampoTexto
            rotulo="Nome"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.nome?.message}
            autoCapitalize="words"
            autoComplete="name"
          />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <CampoTexto
            rotulo="E-mail"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.email?.message}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
          />
        )}
      />
      <Controller
        control={control}
        name="papel"
        render={({ field }) => (
          <SeletorPapel valor={field.value} onChange={field.onChange} erro={errors.papel?.message} />
        )}
      />
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Cadastrar" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </Tela>
  );
}
