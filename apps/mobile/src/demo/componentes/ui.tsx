/** Componentes base da demonstração. */
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatarPreco } from '../regras';
import { cores, espaco, fonte, LARGURA_MAXIMA, raio } from '../tema';
import type { Otica } from '../tipos';

export function Tela({ children, rodape }: { children: ReactNode; rodape?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={estilos.tela}>
      <ScrollView contentContainerStyle={estilos.rolagem} keyboardShouldPersistTaps="handled">
        <View style={estilos.conteudo}>{children}</View>
      </ScrollView>
      {rodape && (
        <View style={[estilos.rodape, { paddingBottom: espaco.md + insets.bottom }]}>
          <View style={estilos.rodapeInterno}>{rodape}</View>
        </View>
      )}
    </View>
  );
}

export function Titulo({ children }: { children: ReactNode }) {
  return <Text style={estilos.titulo}>{children}</Text>;
}

export function Subtitulo({ children }: { children: ReactNode }) {
  return <Text style={estilos.subtitulo}>{children}</Text>;
}

export function Paragrafo({ children, suave }: { children: ReactNode; suave?: boolean }) {
  return <Text style={[estilos.corpo, suave && { color: cores.textoSuave }]}>{children}</Text>;
}

export function Rotulo({ children }: { children: ReactNode }) {
  return <Text style={estilos.rotulo}>{children}</Text>;
}

export function Cartao({
  children,
  selecionado,
  onPress,
  style,
}: {
  children: ReactNode;
  selecionado?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const conteudo = [estilos.cartao, selecionado && estilos.cartaoSelecionado, style];
  if (!onPress) return <View style={conteudo}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selecionado }}
      style={({ pressed }) => [...conteudo, pressed && { opacity: 0.85 }]}
    >
      {children}
    </Pressable>
  );
}

export function Botao({
  titulo,
  onPress,
  variante = 'primario',
  desabilitado,
  carregando,
}: {
  titulo: string;
  onPress: () => void;
  variante?: 'primario' | 'secundario' | 'texto';
  desabilitado?: boolean;
  carregando?: boolean;
}) {
  const inativo = desabilitado || carregando;
  return (
    <Pressable
      onPress={onPress}
      disabled={inativo}
      accessibilityRole="button"
      style={({ pressed }) => [
        estilos.botao,
        variante === 'secundario' && estilos.botaoSecundario,
        variante === 'texto' && estilos.botaoTexto,
        inativo && { opacity: 0.45 },
        pressed && { opacity: 0.8 },
      ]}
    >
      {carregando ? (
        <ActivityIndicator color={variante === 'primario' ? '#fff' : cores.primaria} />
      ) : (
        <Text style={[estilos.botaoRotulo, variante !== 'primario' && { color: cores.primaria }]}>{titulo}</Text>
      )}
    </Pressable>
  );
}

export function Campo({
  rotulo,
  erro,
  ajuda,
  ...props
}: TextInputProps & { rotulo: string; erro?: string | null; ajuda?: string }) {
  return (
    <View style={{ gap: espaco.xs, flex: 1 }}>
      <Text style={estilos.campoRotulo}>{rotulo}</Text>
      <TextInput
        placeholderTextColor={cores.textoSuave}
        {...props}
        style={[estilos.campo, erro ? { borderColor: cores.erro } : null]}
      />
      {erro ? <Text style={estilos.erro}>{erro}</Text> : ajuda ? <Text style={estilos.ajuda}>{ajuda}</Text> : null}
    </View>
  );
}

export function Etiqueta({ texto, tom = 'neutro' }: { texto: string; tom?: 'neutro' | 'sucesso' | 'alerta' | 'primario' }) {
  const fundo = { neutro: cores.fundo, sucesso: cores.sucessoSuave, alerta: cores.alertaSuave, primario: cores.primariaSuave }[tom];
  const cor = { neutro: cores.textoSuave, sucesso: cores.sucesso, alerta: cores.alerta, primario: cores.primaria }[tom];
  return (
    <View style={[estilos.etiqueta, { backgroundColor: fundo }]}>
      <Text style={[estilos.etiquetaTexto, { color: cor }]}>{texto}</Text>
    </View>
  );
}

/** Prazo, retirada e frete de uma ótica: o que o cliente compara antes de escolher. */
export function EtiquetasOtica({ otica }: { otica: Otica }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espaco.sm }}>
      <Etiqueta texto={`Produção em ~${otica.prazoBaseDias} dias úteis`} tom="primario" />
      <Etiqueta texto="Retirada na loja" />
      {otica.freteGratisAcimaDe !== null && (
        <Etiqueta texto={`Frete grátis acima de ${formatarPreco(otica.freteGratisAcimaDe)}`} tom="sucesso" />
      )}
    </View>
  );
}

export function LinhaValor({ rotulo, valor, forte }: { rotulo: string; valor: string; forte?: boolean }) {
  return (
    <View style={estilos.linhaValor}>
      <Text style={[estilos.corpo, { color: cores.textoSuave, flex: 1 }, forte && estilos.forte]}>{rotulo}</Text>
      <Text style={[estilos.corpo, forte && estilos.forte]}>{valor}</Text>
    </View>
  );
}

export function Aviso({ children, tom = 'alerta' }: { children: ReactNode; tom?: 'alerta' | 'sucesso' | 'primario' }) {
  const fundo = { alerta: cores.alertaSuave, sucesso: cores.sucessoSuave, primario: cores.primariaSuave }[tom];
  const cor = { alerta: cores.alerta, sucesso: cores.sucesso, primario: cores.primaria }[tom];
  return (
    <View style={[estilos.aviso, { backgroundColor: fundo }]}>
      <Text style={[estilos.pequeno, { color: cor }]}>{children}</Text>
    </View>
  );
}

const ETAPAS = ['Receita', 'Lentes', 'Medidas', 'Entrega', 'Pagamento'] as const;

/** Indicador das etapas da compra. */
export function Etapas({ atual }: { atual: (typeof ETAPAS)[number] }) {
  const indice = ETAPAS.indexOf(atual);
  return (
    <View style={{ gap: espaco.sm }}>
      <View style={estilos.etapas}>
        {ETAPAS.map((etapa, i) => (
          <View key={etapa} style={[estilos.etapa, i <= indice && { backgroundColor: cores.primaria }]} />
        ))}
      </View>
      <Text style={estilos.rotulo}>
        Etapa {indice + 1} de {ETAPAS.length} · {atual}
      </Text>
    </View>
  );
}

export function Separador() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: cores.borda, marginVertical: espaco.sm }} />;
}

export const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cores.fundo },
  rolagem: { flexGrow: 1, alignItems: 'center' },
  conteudo: { width: '100%', maxWidth: LARGURA_MAXIMA, padding: espaco.lg, gap: espaco.lg, paddingBottom: espaco.xxl },
  rodape: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: cores.borda,
    backgroundColor: cores.superficie,
    paddingTop: espaco.md,
    paddingHorizontal: espaco.lg,
    alignItems: 'center',
  },
  rodapeInterno: { width: '100%', maxWidth: LARGURA_MAXIMA - 2 * espaco.lg, gap: espaco.sm },
  titulo: { ...fonte.titulo, color: cores.texto },
  subtitulo: { ...fonte.subtitulo, color: cores.texto },
  corpo: { ...fonte.corpo, color: cores.texto },
  pequeno: { ...fonte.pequeno, color: cores.textoSuave },
  forte: { fontWeight: '700', color: cores.texto },
  rotulo: { ...fonte.rotulo, color: cores.textoSuave },
  cartao: {
    backgroundColor: cores.superficie,
    borderRadius: raio.lg,
    padding: espaco.lg,
    gap: espaco.sm,
    borderWidth: 1.5,
    borderColor: 'transparent',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
  },
  cartaoSelecionado: { borderColor: cores.primaria, backgroundColor: '#fbfdfc' },
  botao: {
    minHeight: 52,
    borderRadius: raio.md,
    backgroundColor: cores.primaria,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: espaco.lg,
  },
  botaoSecundario: { backgroundColor: cores.primariaSuave },
  botaoTexto: { backgroundColor: 'transparent', minHeight: 44 },
  botaoRotulo: { color: '#fff', fontSize: 16, fontWeight: '600' },
  campoRotulo: { ...fonte.pequeno, color: cores.textoSuave, fontWeight: '600' },
  campo: {
    borderWidth: 1,
    borderColor: cores.borda,
    borderRadius: raio.sm,
    paddingHorizontal: espaco.md,
    paddingVertical: espaco.sm + 2,
    fontSize: 16,
    color: cores.texto,
    backgroundColor: cores.superficie,
    minWidth: 0,
  },
  erro: { ...fonte.pequeno, color: cores.erro },
  ajuda: { ...fonte.pequeno, color: cores.textoSuave },
  etiqueta: { alignSelf: 'flex-start', borderRadius: raio.pill, paddingHorizontal: 10, paddingVertical: 3 },
  etiquetaTexto: { fontSize: 12, fontWeight: '600' },
  linhaValor: { flexDirection: 'row', alignItems: 'baseline', gap: espaco.md },
  aviso: { borderRadius: raio.md, padding: espaco.md },
  etapas: { flexDirection: 'row', gap: 6 },
  etapa: { flex: 1, height: 4, borderRadius: 2, backgroundColor: cores.borda },
});
