/** Tokens visuais da demonstração. Uma fonte só para cores, espaços e raios. */
export const cores = {
  fundo: '#f6f5f2',
  superficie: '#ffffff',
  texto: '#1c1c1e',
  textoSuave: '#6b6b70',
  borda: '#e4e2dd',
  primaria: '#14514a',
  primariaSuave: '#e3efec',
  destaque: '#c8742c',
  sucesso: '#2e7d4f',
  sucessoSuave: '#e5f3ea',
  alerta: '#a15c00',
  alertaSuave: '#fdf1df',
  erro: '#b3261e',
  lenteTinta: 'rgba(170, 200, 225, 0.28)',
} as const;

export const espaco = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const raio = { sm: 8, md: 12, lg: 18, pill: 999 } as const;

export const fonte = {
  titulo: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.4 },
  subtitulo: { fontSize: 18, fontWeight: '600' as const, letterSpacing: -0.2 },
  corpo: { fontSize: 15, lineHeight: 21 },
  pequeno: { fontSize: 13, lineHeight: 18 },
  rotulo: { fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.4, textTransform: 'uppercase' as const },
};

/** Largura máxima do conteúdo: no computador, a demo aparece como um celular. */
export const LARGURA_MAXIMA = 480;
