/**
 * Câmera de medição em tela cheia: oval-guia, mensagens das checagens e barra
 * de progresso. Usada pela jornada de compra e pelo modo teste de precisão.
 */
import * as Device from 'expo-device';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cores, espaco, LARGURA_MAXIMA, raio } from '../tema';
import { DISTANCIA_PEDIDA, OvalGuia, PEDIDO_DE_DISTANCIA } from './oval-guia';
import {
  aparelhoConferido,
  criarSessao,
  MedicaoView,
  PARAMETROS_PADRAO,
  PARAMETROS_WEB,
  problemaVisivel,
  type EstadoSessao,
  type EtapaAbertura,
  type Problema,
  type QuadroBruto,
  type ResultadoSessao,
  type Sessao,
} from '@medicao';

const MENSAGENS: Partial<Record<Problema, string>> = {
  ...PEDIDO_DE_DISTANCIA,
  sem_rosto: `Ponha o rosto no oval, a uns ${DISTANCIA_PEDIDA} do celular`,
  rosto_virado: 'Olhe reto para a câmera, sem inclinar a cabeça',
  olhos_fechados: 'Mantenha os olhos bem abertos',
  iris_encoberta: 'Abra mais os olhos',
  pouca_luz: 'Procure um lugar mais iluminado',
  luz_demais: 'Evite luz forte direto no rosto',
  fora_do_centro: 'Centralize o rosto no oval',
};

const TEXTO_ETAPA: Record<EtapaAbertura, string> = {
  camera: 'Abrindo a câmera…',
  analise: 'Preparando a análise do rosto…',
  analise_lenta: 'Conexão lenta, ainda carregando a análise…',
};

const novaMedicao = (temSensor: boolean) =>
  criarSessao(
    Platform.OS === 'web'
      ? PARAMETROS_WEB
      : { ...PARAMETROS_PADRAO, exigirMapa: temSensor, escalaConferida: aparelhoConferido(Device.modelName) },
  );

/** O que dizer enquanto a medição corre. */
function mensagemDaMedicao(estado: EstadoSessao): string {
  const problema = problemaVisivel(estado);
  const pedido = problema && MENSAGENS[problema];
  if (pedido) return pedido;
  if (estado.confirmando) return 'Quase lá, continue assim…';
  return estado.preparo < 1 ? 'Ótimo! Segure assim…' : 'Medindo… continue parado';
}

export function CameraMedicao({
  aoConcluir,
  aoCancelar,
  temSensor = true,
}: {
  aoConcluir: (resultado: ResultadoSessao) => void;
  aoCancelar: () => void;
  /** No iPhone, se ele tem o sensor do Face ID: sem ele, os quadros valem mesmo sem o mapa. */
  temSensor?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [estado, setEstado] = useState<EstadoSessao | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [etapa, setEtapa] = useState<EtapaAbertura>('camera');
  // Muda a cada tentativa, para a câmera ser recriada do zero.
  const [tentativa, setTentativa] = useState(0);
  // Criada uma vez na montagem; vira null ao concluir, para não concluir duas vezes.
  const [primeira] = useState(() => novaMedicao(temSensor));
  const medicao = useRef<Sessao | null>(primeira);
  // ?depurar=1 mostra os números de cada quadro, para calibrar no aparelho.
  const depurar = useLocalSearchParams<{ depurar?: string }>().depurar === '1';
  const [ultimo, setUltimo] = useState<QuadroBruto | null>(null);
  const concluir = useRef(aoConcluir);
  useEffect(() => {
    concluir.current = aoConcluir;
  });

  function recomecar() {
    medicao.current = novaMedicao(temSensor);
    setEstado(null);
    setErro(null);
    setEtapa('camera');
    setTentativa((n) => n + 1);
  }

  const aoQuadro = useCallback((quadro: QuadroBruto) => {
    const m = medicao.current;
    if (!m) return;
    setUltimo(quadro);
    let novo: EstadoSessao;
    try {
      novo = m.adicionar(quadro);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      return;
    }
    setEstado(novo);
    if (novo.concluida) {
      medicao.current = null;
      concluir.current(m.resultado());
    }
  }, []);

  const ok = !!estado && !problemaVisivel(estado);
  const mensagem = erro ?? (estado ? mensagemDaMedicao(estado) : TEXTO_ETAPA[etapa]);

  return (
    <View style={estilos.camera}>
      <MedicaoView
        key={tentativa}
        ativa
        malha
        onQuadro={aoQuadro}
        onErro={setErro}
        onEtapa={setEtapa}
        style={StyleSheet.absoluteFill}
      />
      <OvalGuia quadro={ultimo} cor={ok ? '#5fd39b' : 'rgba(255,255,255,0.85)'} />

      <View style={[estilos.topo, { paddingTop: insets.top + espaco.xs }]}>
        {/* Colado à borda de cima, perto da lente: olhar para a própria imagem desloca as pupilas. */}
        <Text style={estilos.lente}>▲ Olhe para a lente da câmera</Text>
        <View style={[estilos.balao, ok && { backgroundColor: 'rgba(30,120,80,0.85)' }]}>
          <Text style={estilos.balaoTexto}>{mensagem}</Text>
        </View>
        {erro && (
          <Pressable onPress={recomecar} style={estilos.tentar}>
            <Text style={{ color: cores.primaria, fontSize: 16, fontWeight: '700' }}>Tentar de novo</Text>
          </Pressable>
        )}
      </View>

      {depurar && <Depuracao quadro={ultimo} estado={estado} />}

      <View style={[estilos.base, { paddingBottom: insets.bottom + espaco.lg }]}>
        <View style={estilos.barra}>
          <View style={[estilos.barraCheia, { width: `${Math.round((estado?.progresso ?? 0) * 100)}%` }]} />
        </View>
        <Pressable onPress={aoCancelar} style={estilos.cancelar}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '600' }}>Cancelar</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Depuracao({ quadro, estado }: { quadro: QuadroBruto | null; estado: EstadoSessao | null }) {
  const r = quadro?.rosto;
  const n = (v: number | undefined, casas = 1) => (v === undefined ? '–' : v.toFixed(casas));
  const iris = r ? Math.abs(r.irisOD[2].x - r.irisOD[0].x) : undefined;
  const distancia = r && iris ? (quadro!.intrinsecos.fx * 11.7) / iris : undefined;
  const linhas = [
    `quadro ${quadro?.largura ?? '–'}×${quadro?.altura ?? '–'} fx ${n(quadro?.intrinsecos.fx, 0)} luz ${n(quadro?.luminancia, 2)}`,
    r
      ? `guinada ${n(r.pose.guinada)} arfagem ${n(r.pose.arfagem)} rolagem ${n(r.pose.rolagem)}`
      : 'sem rosto',
    r ? `abertura OD ${n(r.aberturaOD, 2)} OE ${n(r.aberturaOE, 2)} · íris ${n(iris)} px · ~${n(distancia, 0)} mm` : '',
    `problemas: ${estado?.problemas.join(', ') || 'nenhum'} · válidos ${estado?.quadrosValidos ?? 0}`,
  ];
  return (
    <View pointerEvents="none" style={estilos.depuracao}>
      {linhas.map((l, i) => (
        <Text key={i} style={estilos.depuracaoTexto} testID={`depuracao-${i}`}>
          {l}
        </Text>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  depuracao: { position: 'absolute', left: 8, right: 8, top: 120, backgroundColor: 'rgba(0,0,0,0.6)', padding: 8, borderRadius: 8 },
  depuracaoTexto: { color: '#fff', fontSize: 11, fontFamily: 'monospace' },
  camera: { flex: 1, backgroundColor: '#000', width: '100%', maxWidth: LARGURA_MAXIMA, alignSelf: 'center' },
  topo: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center', paddingHorizontal: espaco.lg },
  lente: { color: '#fff', fontSize: 14, fontWeight: '700', marginBottom: espaco.sm },
  balao: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: raio.pill,
    paddingHorizontal: espaco.lg,
    paddingVertical: espaco.sm + 2,
  },
  balaoTexto: { color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center' },
  tentar: {
    marginTop: espaco.md,
    backgroundColor: '#fff',
    borderRadius: raio.pill,
    paddingHorizontal: espaco.xl,
    paddingVertical: espaco.sm + 2,
  },
  base: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: espaco.xl, gap: espaco.md },
  barra: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barraCheia: { height: '100%', backgroundColor: '#5fd39b', borderRadius: 4 },
  cancelar: { alignSelf: 'center', paddingVertical: espaco.sm, paddingHorizontal: espaco.xl },
});
