import type { ReactNode } from 'react';

import { useEhGestor } from '@/lib/useEhGestor';

/**
 * Mostra o conteúdo (botões de lançar, alterar, estornar) só para o gestor ativo.
 * A Diretoria (consulta) não vê nada disso; o banco recusa a gravação de qualquer forma.
 */
export function SoGestor({ children, senao = null }: { children: ReactNode; senao?: ReactNode }) {
  return useEhGestor() ? children : senao;
}
