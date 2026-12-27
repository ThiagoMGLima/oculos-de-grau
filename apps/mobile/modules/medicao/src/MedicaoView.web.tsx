/**
 * Versão web da prévia de medição: câmera frontal pelo navegador + MediaPipe
 * Face Landmarker em WebAssembly. Emite o mesmo QuadroBruto do lado nativo,
 * sem profundidade (só o método da íris).
 */
import * as React from 'react';
import { View } from 'react-native';

import type { MedicaoViewProps, MedicaoViewRef } from './Medicao.types';
import { obterDetector } from './web/detector';
import { montarQuadro } from './web/quadro-web';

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

export default function MedicaoView({
  ativa,
  onQuadro,
  onErro,
  style,
  ref,
}: MedicaoViewProps & { ref?: React.Ref<MedicaoViewRef> }) {
  const video = React.useRef<HTMLVideoElement>(null);
  const [pronta, setPronta] = React.useState(false);
  const callbacks = React.useRef({ onQuadro, onErro });
  callbacks.current = { onQuadro, onErro };

  React.useImperativeHandle(ref, () => ({
    async salvarQuadro() {
      const v = video.current;
      if (!v || !v.videoWidth) return null;
      const tela = document.createElement('canvas');
      tela.width = v.videoWidth;
      tela.height = v.videoHeight;
      tela.getContext('2d')!.drawImage(v, 0, 0);
      return { uri: tela.toDataURL('image/jpeg', 0.9), largura: tela.width, altura: tela.height };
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

    const luminancia = (v: HTMLVideoElement) => {
      ctxAmostra.drawImage(v, 0, 0, 24, 24);
      const { data } = ctxAmostra.getImageData(0, 0, 24, 24);
      let soma = 0;
      for (let i = 0; i < data.length; i += 4) {
        soma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      return soma / (data.length / 4) / 255;
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Este navegador não dá acesso à câmera. Abra o link pelo Safari ou Chrome, com https.');
        }
        const [detector, stream] = await Promise.all([
          obterDetector(),
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } },
          }),
        ]);
        fluxo = stream;
        const v = video.current;
        if (cancelado || !v) return;
        v.srcObject = stream;
        await v.play();

        const inicio = performance.now();
        let tamanho = '';
        let tamanhoDesde = inicio;
        let estavel = false;
        // Só analisa (e só mostra) depois que o tamanho do vídeo parou de mudar.
        const cameraPronta = (agora: number) => {
          if (estavel) return true;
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
          setPronta(true);
          return true;
        };

        const passo = () => {
          if (cancelado) return;
          quadroPendente = requestAnimationFrame(passo);
          const agora = performance.now();
          if (agora - ultimo < INTERVALO_MS || v.readyState < 2 || !v.videoWidth) return;
          if (!cameraPronta(agora)) return;
          ultimo = agora;
          // O MediaPipe exige timestamps estritamente crescentes.
          const t = Math.max(agora, ultimoTimestamp + 1);
          ultimoTimestamp = t;
          // O vídeo cru da câmera frontal não é espelhado: OD à esquerda, como o núcleo espera.
          const saida = detector.detectForVideo(v, t);
          callbacks.current.onQuadro(
            montarQuadro({
              t,
              largura: v.videoWidth,
              altura: v.videoHeight,
              luminancia: luminancia(v),
              saida,
            }),
          );
        };
        passo();
      } catch (erro) {
        if (cancelado) return;
        const nome = (erro as { name?: string })?.name;
        callbacks.current.onErro?.(
          nome === 'NotAllowedError'
            ? 'Sem permissão para usar a câmera. Libere o acesso nas configurações do navegador.'
            : erro instanceof Error
              ? erro.message
              : 'Não foi possível abrir a câmera.',
        );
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
    </View>
  );
}
