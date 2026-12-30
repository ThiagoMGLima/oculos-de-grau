/**
 * Versão web da prévia de medição: câmera frontal pelo navegador + MediaPipe
 * Face Landmarker em WebAssembly. Emite o mesmo QuadroBruto do lado nativo,
 * sem profundidade (só o método da íris).
 */
import type { FaceLandmarker, FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import * as React from 'react';
import { View } from 'react-native';

import type { MedicaoViewProps, MedicaoViewRef } from './Medicao.types';
import { obterConexoesMalha, obterDetector } from './web/detector';
import { emCinza, montarQuadro, regioesDosOlhos, type Regiao } from './web/quadro-web';

/** Intervalo mínimo entre quadros analisados (~15 por segundo). */
const INTERVALO_MS = 66;
/** Quanto tempo o tamanho do vídeo precisa ficar igual para a câmera ser considerada pronta. */
const TAMANHO_ESTAVEL_MS = 400;
/**
 * No iPhone o primeiro quadro às vezes chega deitado e só depois gira, o que
 * aparece como um zoom forte que some sozinho. Com a tela em pé, espera até
 * isto o vídeo ficar em pé também antes de mostrá-lo.
 */
const ESPERA_ORIENTACAO_MS = 1500;
/** Se a câmera abriu mas não entregou imagem neste tempo, ela é reaberta (uma vez). */
const ESPERA_IMAGEM_MS = 4000;
/** Com a câmera já aberta, depois disto avisa que a conexão está lenta (sem desistir). */
const AVISO_LENTO_MS = 12000;

const PUPILA_OD = 468;
const PUPILA_OE = 473;
const PONTE = 168;
const IRIS_OD = [469, 470, 471, 472];
const IRIS_OE = [474, 475, 476, 477];

export default function MedicaoView({
  ativa,
  onQuadro,
  onErro,
  onEtapa,
  malha = false,
  style,
  ref,
}: MedicaoViewProps & { ref?: React.Ref<MedicaoViewRef> }) {
  const video = React.useRef<HTMLVideoElement>(null);
  const tela = React.useRef<HTMLCanvasElement>(null);
  const [pronta, setPronta] = React.useState(false);
  const callbacks = React.useRef({ onQuadro, onErro, onEtapa, malha });
  callbacks.current = { onQuadro, onErro, onEtapa, malha };

  React.useImperativeHandle(ref, () => ({
    async salvarQuadro() {
      const v = video.current;
      if (!v || !v.videoWidth) return null;
      const copia = document.createElement('canvas');
      copia.width = v.videoWidth;
      copia.height = v.videoHeight;
      copia.getContext('2d')!.drawImage(v, 0, 0);
      return { uri: copia.toDataURL('image/jpeg', 0.9), largura: copia.width, altura: copia.height };
    },
  }));

  React.useEffect(() => {
    if (!ativa) return;
    let cancelado = false;
    let fluxo: MediaStream | null = null;
    let quadroPendente = 0;
    let ultimo = 0;
    let ultimoTimestamp = 0;
    const amostra = document.createElement('canvas');
    amostra.width = amostra.height = 24;
    const ctxAmostra = amostra.getContext('2d', { willReadFrequently: true })!;

    const olho = document.createElement('canvas');
    const ctxOlho = olho.getContext('2d', { willReadFrequently: true })!;
    const recortar = (v: HTMLVideoElement, r: Regiao) => {
      olho.width = r.largura;
      olho.height = r.altura;
      ctxOlho.drawImage(v, r.x, r.y, r.largura, r.altura, 0, 0, r.largura, r.altura);
      return { ...r, pixels: emCinza(ctxOlho.getImageData(0, 0, r.largura, r.altura).data) };
    };

    const luminancia = (v: HTMLVideoElement) => {
      ctxAmostra.drawImage(v, 0, 0, 24, 24);
      const { data } = ctxAmostra.getImageData(0, 0, 24, 24);
      let soma = 0;
      for (let i = 0; i < data.length; i += 4) {
        soma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      return soma / (data.length / 4) / 255;
    };

    const falhar = (erro: unknown) => {
      if (cancelado) return;
      cancelado = true;
      cancelAnimationFrame(quadroPendente);
      const nome = (erro as { name?: string })?.name;
      callbacks.current.onErro?.(
        nome === 'NotAllowedError'
          ? 'Sem permissão para usar a câmera. Libere o acesso nas configurações do navegador.'
          : erro instanceof Error
            ? erro.message
            : 'Não foi possível abrir a câmera.',
      );
    };

    const abrirCamera = async () => {
      fluxo?.getTracks().forEach((faixa) => faixa.stop());
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      if (cancelado || !video.current) {
        stream.getTracks().forEach((faixa) => faixa.stop());
        return;
      }
      fluxo = stream;
      video.current.srcObject = stream;
      // Não espera o play(): no iPhone a promessa às vezes demora; o laço abaixo vigia a imagem.
      video.current.play().catch(() => {});
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Este navegador não dá acesso à câmera. Abra o link pelo Safari ou Chrome, com https.');
        }
        callbacks.current.onEtapa?.('camera');
        // O detector carrega em paralelo (e talvez já venha da tela de instruções):
        // a câmera aparece sem esperar por ele.
        let detector: FaceLandmarker | null = null;
        obterDetector().then(
          (d) => {
            detector = d;
          },
          (erro) =>
            falhar(
              new Error(
                `Não foi possível carregar a análise do rosto. Confira a internet e tente de novo. (${
                  erro instanceof Error ? erro.message : String(erro)
                })`,
              ),
            ),
        );

        await abrirCamera();
        if (cancelado || !video.current) return;
        const v = video.current;

        let inicio = performance.now();
        let reaberta = false;
        let tamanho = '';
        let tamanhoDesde = inicio;
        let estavel = false;
        let estavelEm = 0;
        let avisouAnalise = false;
        let avisouLento = false;

        // Só mostra (e só analisa) depois que o tamanho do vídeo parou de mudar.
        const cameraPronta = (agora: number) => {
          if (estavel) return true;
          if (v.readyState < 2 || !v.videoWidth) return false;
          const atual = `${v.videoWidth}x${v.videoHeight}`;
          if (atual !== tamanho) {
            tamanho = atual;
            tamanhoDesde = agora;
            return false;
          }
          const telaEmPe = window.innerHeight > window.innerWidth;
          const videoEmPe = v.videoHeight > v.videoWidth;
          if (agora - tamanhoDesde < TAMANHO_ESTAVEL_MS) return false;
          if (telaEmPe !== videoEmPe && agora - inicio < ESPERA_ORIENTACAO_MS) return false;
          estavel = true;
          estavelEm = agora;
          setPronta(true);
          return true;
        };

        const passo = () => {
          if (cancelado) return;
          quadroPendente = requestAnimationFrame(passo);
          const agora = performance.now();
          if (agora - ultimo < INTERVALO_MS) return;
          ultimo = agora;

          if (!cameraPronta(agora)) {
            // Câmera aberta e tela preta: reabre uma vez.
            if (!reaberta && agora - inicio > ESPERA_IMAGEM_MS) {
              reaberta = true;
              inicio = agora;
              tamanho = '';
              abrirCamera().catch(falhar);
            }
            return;
          }

          if (!detector) {
            if (!avisouAnalise) {
              avisouAnalise = true;
              callbacks.current.onEtapa?.('analise');
            }
            if (!avisouLento && agora - estavelEm > AVISO_LENTO_MS) {
              avisouLento = true;
              callbacks.current.onEtapa?.('analise_lenta');
            }
            return;
          }

          // O MediaPipe exige timestamps estritamente crescentes.
          const t = Math.max(agora, ultimoTimestamp + 1);
          ultimoTimestamp = t;
          // O vídeo cru da câmera frontal não é espelhado: OD à esquerda, como o núcleo espera.
          const saida = detector.detectForVideo(v, t);
          if (tela.current) desenharMalha(tela.current, v, callbacks.current.malha ? saida : null);
          // O quadro na tela é o mesmo que foi analisado: a malha nunca fica atrasada em relação ao olho.
          const quadro = montarQuadro({
            t,
            largura: v.videoWidth,
            altura: v.videoHeight,
            luminancia: luminancia(v),
            saida,
          });
          if (quadro.rosto) {
            const { od, oe } = regioesDosOlhos(quadro.rosto, quadro.largura, quadro.altura);
            if (od.largura > 0 && od.altura > 0) quadro.recortes = { od: recortar(v, od), oe: recortar(v, oe) };
          }
          callbacks.current.onQuadro(quadro);
        };
        passo();
      } catch (erro) {
        falhar(erro);
      }
    })();

    return () => {
      cancelado = true;
      cancelAnimationFrame(quadroPendente);
      fluxo?.getTracks().forEach((faixa) => faixa.stop());
      if (video.current) video.current.srcObject = null;
    };
  }, [ativa]);

  return (
    <View style={[{ overflow: 'hidden', backgroundColor: '#000' }, style]}>
      <video
        ref={video}
        playsInline
        muted
        autoPlay
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          opacity: pronta ? 1 : 0,
          transition: 'opacity 200ms',
          // Prévia como espelho, que é o que a pessoa espera ver; a análise usa o vídeo cru.
          transform: 'scaleX(-1)',
        }}
      />
      <canvas
        ref={tela}
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
      />
    </View>
  );
}

/**
 * Desenha no canvas o próprio quadro analisado e a malha por cima, espelhados
 * e com o mesmo corte do object-fit: cover do vídeo. Assim a malha fica colada
 * no rosto mesmo com movimento: o <video> ao vivo, por baixo, sempre está um
 * pouco à frente do quadro que o detector acabou de ver. Com saida null, só
 * limpa e deixa o vídeo ao vivo aparecer.
 */
function desenharMalha(tela: HTMLCanvasElement, v: HTMLVideoElement, saida: FaceLandmarkerResult | null) {
  const largura = tela.clientWidth;
  const altura = tela.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  if (tela.width !== Math.round(largura * dpr) || tela.height !== Math.round(altura * dpr)) {
    tela.width = Math.round(largura * dpr);
    tela.height = Math.round(altura * dpr);
  }
  const ctx = tela.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, largura, altura);
  if (!saida) return;

  const escala = Math.max(largura / v.videoWidth, altura / v.videoHeight);
  const dx = (largura - v.videoWidth * escala) / 2;
  const dy = (altura - v.videoHeight * escala) / 2;

  // O quadro analisado, espelhado como a prévia (o detector leu este mesmo quadro).
  ctx.save();
  ctx.translate(largura, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(v, dx, dy, v.videoWidth * escala, v.videoHeight * escala);
  ctx.restore();

  const pontos = saida.faceLandmarks[0];
  if (!pontos) return;
  const px = (i: number) => largura - (dx + pontos[i].x * v.videoWidth * escala);
  const py = (i: number) => dy + pontos[i].y * v.videoHeight * escala;

  ctx.lineWidth = 0.5;
  ctx.strokeStyle = 'rgba(160, 235, 215, 0.45)';
  ctx.beginPath();
  for (const { start, end } of obterConexoesMalha()) {
    ctx.moveTo(px(start), py(start));
    ctx.lineTo(px(end), py(end));
  }
  ctx.stroke();

  // Íris: círculo pelo contorno de 4 pontos.
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(95, 211, 155, 0.95)';
  for (const iris of [IRIS_OD, IRIS_OE]) {
    const cx = (px(iris[0]) + px(iris[2])) / 2;
    const cy = (py(iris[1]) + py(iris[3])) / 2;
    const r = Math.hypot(px(iris[0]) - px(iris[2]), py(iris[0]) - py(iris[2])) / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Linhas da DNP: da ponte do nariz a cada pupila.
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(px(PUPILA_OD), py(PUPILA_OD));
  ctx.lineTo(px(PONTE), py(PONTE));
  ctx.lineTo(px(PUPILA_OE), py(PUPILA_OE));
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  for (const i of [PUPILA_OD, PUPILA_OE, PONTE]) {
    ctx.beginPath();
    ctx.arc(px(i), py(i), 3, 0, Math.PI * 2);
    ctx.fill();
  }
}
