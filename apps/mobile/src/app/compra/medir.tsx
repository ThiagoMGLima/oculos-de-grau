import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CameraMedicao } from '@/demo/componentes/camera-medicao';
import { CamposDnp, textoMm } from '@/demo/componentes/campos-dnp';
import { Aviso, Botao, Cartao, Etiqueta, Paragrafo, Rotulo, Tela, Titulo, estilos as base } from '@/demo/componentes/ui';
import { useDemo } from '@/demo/estado';
import { dnpValida, formatarMm, lerMm } from '@/demo/regras';
import { cores, espaco } from '@/demo/tema';
import { prepararMedicao, type ResultadoMetodo, type ResultadoSessao } from '@medicao';

const TEXTO_CONFIANCA = { alta: 'Confiança alta', media: 'Confiança média', baixa: 'Confiança baixa' } as const;
const TOM_CONFIANCA = { alta: 'sucesso', media: 'primario', baixa: 'alerta' } as const;

type Fase = 'instrucoes' | 'medindo' | 'resultado';

export default function TelaMedir() {
  const { atualizarCompra } = useDemo();
  const insets = useSafeAreaInsets();
  const [fase, setFase] = useState<Fase>('instrucoes');
  const [resultado, setResultado] = useState<ResultadoMetodo | null>(null);
  // Valores do resultado, editáveis na própria tela de conclusão.
  const [dnpOD, setDnpOD] = useState('');
  const [dnpOE, setDnpOE] = useState('');
  // Começa a baixar a análise do rosto enquanto a pessoa lê as instruções.
  useEffect(() => prepararMedicao(), []);

  const voltar = () => (router.canGoBack() ? router.back() : router.replace('/compra/medidas'));

  function comecar() {
    setResultado(null);
    setFase('medindo');
  }

  function aoConcluir(r: ResultadoSessao) {
    const medido = r.mapa ?? r.profundidade ?? r.iris ?? null;
    setResultado(medido);
    setDnpOD(medido ? textoMm(medido.dnpOD) : '');
    setDnpOE(medido ? textoMm(medido.dnpOE) : '');
    setFase('resultado');
  }

  const od = lerMm(dnpOD);
  const oe = lerMm(dnpOE);
  const validas = dnpValida(od) && dnpValida(oe);
  const alteradas = !!resultado && validas && (od !== resultado.dnpOD || oe !== resultado.dnpOE);

  function usarMedidas() {
    if (!resultado || !validas) return;
    atualizarCompra({
      medidas: {
        dnpOD: od,
        dnpOE: oe,
        origem: 'app',
        confianca: resultado.confianca,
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
          ['📱', 'Celular na altura dos olhos', 'Com o braço meio dobrado, a uns 40 cm do rosto.'],
          ['👀', 'Olhe para a lente da câmera', 'Para a lente, não para a sua imagem na tela. Fique parado até completar.'],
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
        {resultado?.confianca === 'baixa' && (
          <Aviso>
            {resultado.metodo === 'iris'
              ? 'Sem o sensor de profundidade do Face ID, a medição pode errar alguns milímetros. Confirme as medidas numa ótica antes de encomendar as lentes.'
              : 'Esta medição não é confiável o bastante para fazer as lentes. Meça de novo, parado e num lugar bem iluminado, ou confirme as medidas numa ótica.'}
          </Aviso>
        )}
        <Paragrafo suave>
          DNP é a distância do centro do nariz até cada pupila; DP é a soma das duas.
        </Paragrafo>
      </Tela>
    );
  }

  return <CameraMedicao aoConcluir={aoConcluir} aoCancelar={() => setFase('instrucoes')} />;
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
