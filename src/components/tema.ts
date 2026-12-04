// Tokens visuais do app. Contraste sobre fundo branco (WCAG AA):
// texto 15:1, textoSecundario 7:1, primaria 8:1, erro 6:1, borda 4.8:1 (controles exigem 3:1).

export const cores = {
  fundo: '#FFFFFF',
  superficie: '#F3F4F6',
  texto: '#1F2937',
  textoSecundario: '#4B5563',
  borda: '#6B7280',
  primaria: '#9B1C1C',
  sobrePrimaria: '#FFFFFF',
  erro: '#B91C1C',
  fundoErro: '#FEF2F2',
} as const;

export const espaco = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const raio = { sm: 6, md: 8 } as const;

export const texto = {
  titulo: { fontSize: 24, fontWeight: '700', color: cores.texto },
  corpo: { fontSize: 16, color: cores.texto },
  pequeno: { fontSize: 14, color: cores.textoSecundario },
} as const;

/** Área mínima de toque recomendada (Android 48dp, iOS 44pt). */
export const alvoToque = 48;
