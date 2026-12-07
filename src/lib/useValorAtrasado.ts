import { useEffect, useState } from 'react';

/** Espera a pessoa parar de digitar antes de buscar no servidor. */
export function useValorAtrasado(valor: string, ms = 300): string {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setAtrasado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return atrasado;
}
