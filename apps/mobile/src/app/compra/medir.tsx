import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraMedicao } from '@/demo/componentes/camera-medicao';
import { CamposDnp, textoMm } from '@/demo/componentes/campos-dnp';
import { Aviso, Botao, Cartao, Etiqueta, Paragrafo, Rotulo, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { useDemo } from '@/demo/estado';
import { dnpValida, formatarMm, lerMm } from '@/demo/regras';
import { cores, espaco } from '@/demo/tema';
import {
  escolherResultado,
  Medicao,
  prepararMedicao,
  type Escolha,
  type MotivoRepetir,
  type ResultadoSessao,
} from '@medicao';

const TEXTO_CONFIANCA = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa' } as const;
const TOM_CONFIANCA = { alta: 'sucesso', media: 'primario', baixa: 'alerta' } as const;

const TEXTO_REPETIR: Record<MotivoRepetir, { motivo: string; dica: string }> = {
  sem_leitura: {
    motivo: 'O sensor do Face ID não conseguiu ler bem o seu rosto.',
    dica: 'Passe um pano na parte de cima da tela, onde fica a câmera, saia do sol direto e segure o celular a uns 30 cm do rosto.',
  },
  sensor_duvidoso: {
    motivo: 'O sensor do seu celular passou dados que não batem, e a medida não seria confiável.',
    dica: 'Neste aparelho, medir de novo pode não resolver. O mais seguro é medir numa ótica e informar os valores.',
  },
  olhos_encobertos: {
    motivo: 'A câmera não conseguiu ver bem o contorno dos seus olhos.',
    dica: 'Tire os óculos, afaste o cabelo do rosto, fique de frente para a luz e mantenha os olhos bem abertos.',
  },
  instavel: {
    motivo: 'A medição não ficou firme o bastante para fazer as lentes.',
    dica: 'Apoie os cotovelos numa mesa, abra bem os olhos e fique parado, olhando para a lente, até completar.',
  },
};

/** Tentativas sem resultado até a própria tela oferecer os campos para digitar as medidas. */
const FALHAS_PARA_DIGITAR = 2;

type Fase = 'instrucoes' | 'medindo' | 'resultado';

export default function TelaMedir() {
  const { atualizarCompra } = useDemo();
  const insets = useSafeAreaInsets();
  const [fase, setFase] = useState<Fase>('instrucoes');
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [falhas, setFalhas] = useState(0);
  // Só iPhone tem o sensor. Até o aparelho responder, vale o critério mais rígido.
  const [temSensor, setTemSensor] = useState(Platform.OS === 'ios');
  // Valores do resultado, editáveis na própria tela de conclusão, ou digitados quando não há resultado.
  const [dnpOD, setDnpOD] = useState('');
  const [dnpOE, setDnpOE] = useState('');
  // Começa a baixar a análise do rosto enquanto a pessoa lê as instruções.
  useEffect(() => prepararMedicao(), []);
  useEffect(() => {
    if (Platform.OS === 'ios') Medicao.disponibilidade().then((d) => setTemSensor(d.profundidade));
  }, []);

  const voltar = () => (router.canGoBack() ? router.back() : router.replace('/compra/medidas'));

  function comecar() {
    setEscolha(null);
    setFase('medindo');
  }

  function aoConcluir(r: ResultadoSessao) {
    const nova = escolherResultado(r, { temSensor });
    const medido = nova.tipo === 'pronta' ? nova.medida : null;
    setEscolha(nova);
    if (!medido) setFalhas((n) => n + 1);
    setDnpOD(medido ? textoMm(medido.dnpOD) : '');
    setDnpOE(medido ? textoMm(medido.dnpOE) : '');
    setFase('resultado');
  }

  const resultado = escolha?.tipo === 'pronta' ? escolha.medida : null;
  const od = lerMm(dnpOD);
  const oe = lerMm(dnpOE);
  const validas = dnpValida(od) && dnpValida(oe);
  const alteradas = !!resultado && validas && (od !== resultado.dnpOD || oe !== resultado.dnpOE);

  function usarMedidas() {
    if (!validas) return;
    atualizarCompra({
      medidas: {
        dnpOD: od,
        dnpOE: oe,
        origem: resultado ? 'app' : 'digitada',
        confianca: resultado?.confianca ?? null,
        alteradaPeloCliente: alteradas,
      },
    });
    voltar();
  }

  if (fase === 'instrucoes') {
    return (
      <Tela
        rodape={
          <>
            <Botao titulo="Começar a medição" onPress={comecar} />
            <Botao titulo="Voltar" variante="texto" onPress={voltar} />
          </>
        }
      >
        <View style={{ height: insets.top }} />
        <Titulo>Antes de começar</Titulo>
        {[
          ['👓', 'Tire os óculos', 'A armação atrapalha a câmera de ver as pupilas.'],
          ['💡', 'Fique num lugar iluminado', 'De frente para a luz, sem sombra no rosto.'],
          ['📱', 'Celular na altura dos olhos', 'Deixe a lente de frente para os olhos.'],
          ['📏', 'A uns 30 cm do rosto', 'É o comprimento de uma folha A4. Não precisa ser exato: a tela avisa se for preciso ajustar.'],
          ['👀', 'Olhe para a lente da câmera', 'Para a lente, não para a sua imagem na tela.'],
          ['⏱️', 'Leva poucos segundos', 'Fique parado até a barra completar. É uma medição só.'],
        ].map(([icone, titulo, texto]) => (
          <Cartao key={titulo} style={{ flexDirection: 'row', alignItems: 'center', gap: espaco.lg }}>
            <Text style={{ fontSize: 30 }}>{icone}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[base.corpo, base.forte]}>{titulo}</Text>
              <Text style={base.pequeno}>{texto}</Text>
            </View>
          </Cartao>
        ))}
        <Paragrafo suave>A imagem do seu rosto é analisada no próprio celular e não é guardada nem enviada.</Paragrafo>
      </Tela>
    );
  }

  if (fase === 'resultado' && escolha?.tipo === 'repetir') {
    const { motivo, dica } = TEXTO_REPETIR[escolha.motivo];
    const podeDigitar = falhas >= FALHAS_PARA_DIGITAR || escolha.motivo === 'sensor_duvidoso';
    return (
      <Tela
        rodape={
          <>
            <Botao titulo="Medir de novo" onPress={comecar} />
            <Botao titulo="Voltar" variante="texto" onPress={voltar} />
          </>
        }
      >
        <View style={{ height: insets.top }} />
        <Titulo>Não deu para medir desta vez</Titulo>
        <Paragrafo>{motivo}</Paragrafo>
        <Aviso tom="primario">💡 {dica}</Aviso>
        {podeDigitar && (
          <Cartao>
            <Rotulo>Já tem as medidas da ótica?</Rotulo>
            <CamposDnp od={dnpOD} oe={dnpOE} aoMudarOD={setDnpOD} aoMudarOE={setDnpOE} />
            <Text style={base.pequeno}>
              Se ainda não tem, peça a uma ótica para medir a sua DNP: a distância do centro do nariz até cada pupila.
            </Text>
            <Botao titulo="Usar estas medidas" variante="secundario" onPress={usarMedidas} desabilitado={!validas} />
          </Cartao>
        )}
      </Tela>
    );
  }

  if (fase === 'resultado') {
    return (
      <Tela
        rodape={
          <>
            <Botao titulo="Usar estas medidas" onPress={usarMedidas} desabilitado={!resultado || !validas} />
            <Botao titulo="Medir de novo" variante="texto" onPress={comecar} />
          </>
        }
      >
        <View style={{ height: insets.top }} />
        <View style={{ alignItems: 'center', gap: espaco.sm }}>
          <View style={estilos.check}>
            <Text style={{ color: '#fff', fontSize: 34, fontWeight: '700' }}>✓</Text>
          </View>
          <Titulo>Medição concluída</Titulo>
        </View>
        {resultado && (
          <Cartao>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Rotulo>Confira suas medidas</Rotulo>
              <Etiqueta texto={TEXTO_CONFIANCA[resultado.confianca]} tom={TOM_CONFIANCA[resultado.confianca]} />
            </View>
            <CamposDnp od={dnpOD} oe={dnpOE} aoMudarOD={setDnpOD} aoMudarOE={setDnpOE} />
            <View style={estilos.linhaDp}>
              <Text style={base.corpo}>DP (soma das duas)</Text>
              <Text style={[base.corpo, base.forte]}>{validas ? formatarMm(od + oe) : '–'}</Text>
            </View>
            <Text style={base.pequeno}>
              ✏️ Toque num valor para ajustar. Se você já tem as medidas da ótica, pode usá-las aqui.
            </Text>
            {alteradas && (
              <Aviso tom="primario">
                Você alterou o valor medido ({formatarMm(resultado.dnpOD)} / {formatarMm(resultado.dnpOE)}). A ótica
                será avisada e confere antes de produzir as lentes.
              </Aviso>
            )}
          </Cartao>
        )}
        {resultado?.narizPelaImagem && (
          <Aviso>
            Nesta medição, a divisão entre os dois olhos pode errar cerca de 1 mm. Confirme a DNP de cada olho numa
            ótica antes de encomendar as lentes.
          </Aviso>
        )}
        {resultado?.confianca === 'baixa' && (
          // Só acontece pela íris: com o sensor, confiança baixa pede para repetir.
          <Aviso>
            Sem o sensor de profundidade do Face ID, a medição pode errar alguns milímetros. Confirme as medidas numa
            ótica antes de encomendar as lentes.
          </Aviso>
        )}
        <Paragrafo suave>
          DNP é a distância do centro do nariz até cada pupila; DP é a soma das duas.
        </Paragrafo>
      </Tela>
    );
  }

  return <CameraMedicao aoConcluir={aoConcluir} aoCancelar={() => setFase('instrucoes')} temSensor={temSensor} />;
}

const estilos = StyleSheet.create({
  linhaDp: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: espaco.sm,
    borderTopWidth: 1,
    borderTopColor: cores.borda,
  },
  check: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: cores.sucesso,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
