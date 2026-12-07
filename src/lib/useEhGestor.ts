import { useSessao } from '@/data/auth';
import { ehGestor } from '@/lib/login';

/** A pessoa logada pode gravar? (gestor ativo; a Diretoria (consulta) só lê) */
export function useEhGestor(): boolean {
  return ehGestor(useSessao().pessoa);
}
