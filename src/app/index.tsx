// Ponto de entrada: manda cada um para a tela certa conforme a sessão e o papel.
import { Redirect } from 'expo-router';

import { useSessao } from '@/data/auth';

export default function Inicio() {
  const { carregando, session, area, semConexao } = useSessao();
  if (carregando) return null; // a splash continua visível
  if (!session) return <Redirect href="/login" />;
  if (semConexao) return <Redirect href="/sem-conexao" />;
  if (area === 'diretoria') return <Redirect href="/painel" />;
  if (area === 'brincante') return <Redirect href="/meu-figurino" />;
  return null;
}
