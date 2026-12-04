import type { Papel } from '@/lib/login';
import { DESCRICAO_PAPEL, PAPEIS, ROTULO_PAPEL } from '@/lib/pessoa';

import { GrupoRadio } from './GrupoRadio';

type Props = { valor: Papel | undefined; onChange: (papel: Papel) => void; erro?: string };

const OPCOES = PAPEIS.map((papel) => ({ valor: papel, titulo: ROTULO_PAPEL[papel], descricao: DESCRICAO_PAPEL[papel] }));

export function SeletorPapel({ valor, onChange, erro }: Props) {
  return <GrupoRadio rotulo="Papel" opcoes={OPCOES} valor={valor} onChange={onChange} erro={erro} />;
}
